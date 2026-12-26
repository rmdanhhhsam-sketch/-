# Security Specification — مكتبة الباشمهندس حسام رمضان

## Data Invariants
1. **Strict Tenant Isolation**: Every document lives under `/users/{userId}/...`. Only the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may read, list, create, update, or delete their own records.
2. **PII Isolation**: User email lives exclusively under `/users/{userId}/private/profile`, readable and writable only by the owner.
3. **Immutable Ownership & Timestamps**: `ownerId`, `bookId` (on subcollections), and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must match `request.time`.
4. **Master Gate Relational Integrity**: Subcollections (`chunks`, `modules`, `messages`, `diagrams`) verify parent `/users/{userId}/books/{bookId}` exists on create and belongs to `request.auth.uid`.
5. **Bounded Payloads**: Every string, array (`sectionIds.size() <= 10`), numeric value (`fileSizeBytes <= 52428800`, `readingProgress <= 100`), and document ID (`^[a-zA-Z0-9_\-]+$`, max 128 chars) is strictly bounded to prevent resource poisoning.
6. **Zero Shadow Fields**: All `create` rules enforce `hasAll` + `hasOnly`, and all `update` rules enforce `affectedKeys().hasOnly(...)` inside named action branches wrapped by `isValid[Entity](incoming())`.

## Dirty Dozen Attack Payloads (All Rejected with `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/userA/books/book1`.
2. Authenticated `userB` attempting `get` or `list` on `/users/userA/books`.
3. Spoofed `ownerId: "userA"` written by `userB` into `/users/userB/books/book1`.
4. Unverified email (`email_verified: false`) writing to `/users/userA/sections/sec1`.
5. Shadow field injection (`{ ..., isAdmin: true }`) on book create.
6. Shadow update injection (`{ ..., isAdmin: true }`) on book update.
7. Oversized ID poisoning (`bookId` length 500 or containing spaces/symbols).
8. Client-forged timestamp (`createdAt: new Date("2020-01-01")`) instead of `serverTimestamp()`.
9. Mutating immutable `ownerId` or `createdAt` on update.
10. Unbounded array attack (`sectionIds` with 11+ items).
11. Type poisoning (`readingProgress: "100%"` or `fileSizeBytes: -50`).
12. Orphaned subcollection write (`messages/msg1` referencing a non-existent `bookId`).
