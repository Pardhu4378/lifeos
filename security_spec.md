# LIFEOS Security Specification & Payload-First TDD

## 1. Data Invariants
1. Strict Per-User Isolation: Every document lives under `/users/{userId}` (or a direct subcollection under `/users/{userId}`) and requires `request.auth != null`, `request.auth.uid == userId`, and `request.auth.token.email_verified == true` for writes.
2. Owner Field Integrity: Every document stores `ownerId == request.auth.uid`; `ownerId` and `createdAt` are immutable after creation.
3. No Shadow Fields: Every entity enforces strict `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` on update.
4. Bounded Strings & Arrays: Every string has a `.size()` limit, and every array (`fixedConstraints`, `followUpQuestions`, `milestones`, `blocks`, `wins`, `gaps`, `nextWeekFocus`) has an explicit `.size() <= MAX` bound.
5. ID Hardening: Document IDs on single-document operations match `^[a-zA-Z0-9_\-]+$` and `.size() <= 128`.
6. Temporal Integrity: `createdAt` and `updatedAt` are server timestamps validated against `request.time` (or `request.time` on create/update) — wait: for offline-friendly or direct ISO updates we use `serverTimestamp()` in client writes and enforce `== request.time` in rules!
7. PII Isolation: User email lives solely on `/users/{userId}`, readable and writable strictly by `userId == request.auth.uid`.
8. Parent Existence: Subcollection messages under `/users/{userId}/subjects/{subjectId}/messages/{messageId}` verify the parent subject exists and is owned by `request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-User Profile Read**: User B reads `/users/userA`. Must return `PERMISSION_DENIED`.
2. **Owner Spoofing on Task Create**: User A creates `/users/userA/tasks/t1` with `ownerId: "userB"`. Must return `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: User A updates `/users/userA` with `{ isAdmin: true }`. Must return `PERMISSION_DENIED`.
4. **Unverified Email Write**: User with `email_verified: false` attempts to write a task. Must return `PERMISSION_DENIED`.
5. **Poisoned Document ID**: User A creates `/users/userA/tasks/` + 200-char ID. Must return `PERMISSION_DENIED`.
6. **Oversized Title Resource Attack**: User A creates a task with a 10KB `title`. Must return `PERMISSION_DENIED`.
7. **Unbounded Blocks Array**: User A writes a `scheduleDays` document with 100 blocks. Must return `PERMISSION_DENIED`.
8. **Immutable Owner Mutation**: User A updates task `ownerId` from `userA` to `userB`. Must return `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A creates a task with backdated `createdAt`. Must return `PERMISSION_DENIED`.
10. **Invalid Enum Status**: User A creates a task with `status: "Hacked"`. Must return `PERMISSION_DENIED`.
11. **Orphaned Tutor Message**: User A writes `/users/userA/subjects/nonexistent/messages/m1`. Must return `PERMISSION_DENIED`.
12. **Blanket Unauthenticated List**: Unauthenticated client lists `/users/userA/tasks`. Must return `PERMISSION_DENIED`.
