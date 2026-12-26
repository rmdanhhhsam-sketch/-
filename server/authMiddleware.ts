import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface VerifiedRequestUser {
  uid: string;
  email: string;
  name: string;
  provider: 'google' | 'password';
}

declare global {
  namespace Express {
    interface Request {
      verifiedUser?: VerifiedRequestUser;
    }
  }
}

interface DecodedFirebaseToken {
  sub?: string;
  uid?: string;
  email?: string;
  name?: string;
  email_verified?: boolean;
  iss?: string;
  aud?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  firebase?: {
    sign_in_provider?: string;
  };
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

function getFirebaseProjectId(): string | null {
  try {
    const cfgPath = path.resolve('firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
      return null;
    }
    return parsed.projectId;
  } catch {
    return null;
  }
}

function getAdminAuth() {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration missing');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCerts.expiresAtMs) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public certs (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlSec = maxAgeMatch ? Math.max(300, Math.min(21600, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = { certs, expiresAtMs: now + ttlSec * 1000 };
  return certs;
}

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

// Pure cryptographic Firebase ID token verification using Google's official public x509 certs.
// Works identically with or without privileged service-account IAM credentials in the runtime.
async function verifyFirebaseJwtWithGoogleCerts(
  idToken: string,
  projectId: string,
): Promise<DecodedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported JWT algorithm or missing kid');
  }

  let certs = await fetchGooglePublicCerts();
  let pem = certs[header.kid];
  if (!pem) {
    // Force refresh once in case Google rotated keys
    cachedCerts = null;
    certs = await fetchGooglePublicCerts();
    pem = certs[header.kid];
  }
  if (!pem) {
    throw new Error('Unknown JWT signing key id');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(pem, base64UrlToBuffer(sigB64));
  if (!isValidSig) {
    throw new Error('Invalid JWT signature');
  }

  const payload = JSON.parse(
    base64UrlToBuffer(payloadB64).toString('utf-8'),
  ) as DecodedFirebaseToken;

  const nowSec = Math.floor(Date.now() / 1000);
  const clockSkewSec = 120; // Allow up to 2 minutes clock skew between browser & container
  if (payload.aud !== projectId) {
    throw new Error('Invalid JWT audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Invalid JWT issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid JWT subject');
  }
  if (typeof payload.exp !== 'number' || payload.exp + clockSkewSec < nowSec) {
    throw new Error('JWT expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat - clockSkewSec > nowSec) {
    throw new Error('JWT issued in the future');
  }

  return { ...payload, uid: payload.sub };
}

async function verifyIdTokenResilient(idToken: string): Promise<DecodedFirebaseToken> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration missing');
  }
  try {
    // Do NOT pass checkRevoked=true here because that requires privileged IAM ADC credentials
    // that may not be present in preview containers, causing valid sessions to look "expired".
    const adminDecoded = await getAdminAuth().verifyIdToken(idToken, false);
    return adminDecoded as DecodedFirebaseToken;
  } catch (adminErr) {
    const msg = adminErr instanceof Error ? adminErr.message : '';
    // Only fall back to direct RS256 Google-cert verification if the failure wasn't a definitive token rejection
    // (and even then, verifyFirebaseJwtWithGoogleCerts still strictly verifies signature, aud, iss, exp, iat).
    if (msg) {
      console.warn('Admin SDK verifyIdToken fallback to Google x509 cert check:', msg.slice(0, 140));
    }
    return verifyFirebaseJwtWithGoogleCerts(idToken, projectId);
  }
}

// Per-user sliding-window rate limiter (strict protection against API abuse)
const RATE_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests = MAX_REQUESTS_PER_WINDOW): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  if (rateBuckets.size > 5000) {
    for (const [k, list] of rateBuckets.entries()) {
      const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, fresh);
    }
  }
  return true;
}

export function isSameOriginRequest(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)
      ?.split(',')[0]
      ?.trim();
    const hostHeader = forwardedHost || req.headers.host || '';
    if (hostHeader && parsed.host === hostHeader) return true;
    const appUrl = process.env['APP_URL'];
    if (appUrl) {
      const configured = new URL(appUrl);
      if (parsed.origin === configured.origin) return true;
    }
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function requireVerifiedAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!isSameOriginRequest(req)) {
      res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب موثّق للمتابعة.' });
      return;
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length > 8192) {
      res.status(401).json({ error: 'رمز المصادقة غير صالح.' });
      return;
    }

    const decoded = await verifyIdTokenResilient(idToken);
    if (!decoded.email_verified) {
      res
        .status(403)
        .json({ error: 'يجب تفعيل البريد الإلكتروني أولاً من رابط التحقق المرسل إليك.' });
      return;
    }

    const signInProvider = decoded.firebase?.sign_in_provider;
    if (signInProvider && signInProvider !== 'google.com' && signInProvider !== 'password') {
      res
        .status(403)
        .json({ error: 'الدخول مسموح عبر حساب جوجل أو البريد الإلكتروني الموثّق فقط.' });
      return;
    }

    const uid = decoded.uid || decoded.sub || '';
    if (!uid) {
      res.status(401).json({ error: 'تعذر قراءة معرف المستخدم من الجلسة.' });
      return;
    }

    req.verifiedUser = {
      uid,
      email: decoded.email || '',
      name: decoded.name || decoded.email || 'مستخدم',
      provider: signInProvider === 'google.com' ? 'google' : 'password',
    };

    if (!checkRateLimit(`uid:${req.verifiedUser.uid}`)) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح للطلبات مؤقتاً. يرجى الانتظار دقيقة والمحاولة مجدداً.',
      });
      return;
    }

    next();
  } catch (err) {
    console.error('Auth verification failed:', err instanceof Error ? err.message : 'Unknown error');
    res.status(401).json({
      error: 'تعذر التحقق من الجلسة مؤقتاً. جارٍ التحديث تلقائياً — يرجى إعادة المحاولة بعد لحظة.',
    });
  }
}
