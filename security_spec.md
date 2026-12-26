# Lumina Studio — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership (`users`, `projects`, `luts`, `shares`)**: Every top-level document MUST carry an immutable `ownerId` (or `uid` on `/users/{userId}`) equal to `request.auth.uid`. Verified email (`request.auth.token.email_verified == true`) is mandatory for all writes.
2. **PII Isolation**: `/users/{userId}` stores email and display details and is readable/writable ONLY by `isOwner(userId)` or `isAdmin()`. Blanket `isSignedIn()` reads are forbidden.
3. **Referential Integrity & Master Gate**:
   - Creating a `/shares/{shareId}` requires `exists(/databases/$(database)/documents/projects/$(incoming().projectId))` and verifies the parent project belongs to `request.auth.uid` (or admin).
   - Creating/reading `/shares/{shareId}/comments/{commentId}` validates the parent `/shares/$(shareId)` exists via `get()`. Writes to comments are blocked once the parent share reaches terminal state `status == 'approved'`.
4. **Temporal & Structural Integrity**:
   - `createdAt == request.time` on creation and `incoming().createdAt == existing().createdAt` on update.
   - `updatedAt == request.time` on creation and update.
   - Strict `keys().hasAll(...) && keys().hasOnly(...)` on create, and action-gated `affectedKeys().hasOnly(...)` on update.
5. **Path & Size Guarding**: Every document ID matches `^[a-zA-Z0-9_\\-]+$` and `<= 128` chars; every string field enforces `.size()` limits to prevent payload exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/projects/p1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Create `/projects/p1` with `email == 'adaopg93@gmail.com'` and `email_verified == false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: Create `/projects/p1` with `ownerId: 'victim_uid'` as `'attacker_uid'` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Create `/users/u1` with `{ ..., isAdmin: true, role: 'superadmin' }` -> `PERMISSION_DENIED`.
5. **PII Cross-User Read**: Get `/users/victim_uid` as authenticated `'attacker_uid'` -> `PERMISSION_DENIED`.
6. **Unauthorized Query Scraping (`allow list`)**: List `/projects` without `ownerId == request.auth.uid` filter (or reading another user's project) -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/projects/bad$id..traversal` or 300-char ID -> `PERMISSION_DENIED`.
8. **Value Poisoning on Update**: Update `/projects/p1` changing `name` to a 500-char string or non-string boolean -> `PERMISSION_DENIED`.
9. **Immortal Field Tampering**: Update `/projects/p1` attempting to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
10. **Client-Forged Timestamp**: Create `/luts/lut1` with `createdAt` set to a past ISO/Timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Orphaned Share Creation**: Create `/shares/s1` referencing non-existent `projectId: 'missing_proj'` -> `PERMISSION_DENIED`.
12. **Terminal State Bypass**: Update `/shares/s1` or add comment under `/shares/s1/comments/c1` after `status == 'approved'` (as non-admin) -> `PERMISSION_DENIED`.
