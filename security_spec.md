# Security Spec for CastL

## Data Invariants
1. A user profile (`/users/{uid}`) can only be created by the authenticated user with that UID.
2. A user's `userType` is initially 'reader'. Becoming a 'reporter' requires a verification process (system-mediated).
3. A `ReporterProfile` is only accessible to the owner or admins (if any). Trust scores are updated by the system/aggregation logic.
4. `posts` can only be created by 'reporters'. Readers can only view and interact (comment/verify).
5. A `Verification` vote can only be cast by a user once per post.
6. `disputes` and `verifications` should be atomic updates to the post's stats using `existsAfter` logic or similar constraints where possible.
7. `createdAt` and `updatedAt` field integrity.

## The Dirty Dozen Payloads (Attack Vectors)
1. User A trying to create a profile for User B.
2. User A (Reader) trying to create a `Post` (should be Reporter only).
3. User A trying to modify User B's `ReporterProfile` trust score.
4. User A trying to cast multiple `Verification` votes for the same post.
5. User A trying to set their own `earnings` in `ReporterProfile`.
6. User A trying to update a `Post`'s content after it's been published (only author should be able to, with limitations).
7. User A trying to delete a `Post` they don't own.
8. Injection of massive IDs (1MB strings).
9. Spoofing `createdAt` timestamp with a past date.
10. Reader trying to upgrade themselves to 'reporter' via a direct update to their `User` document.
11. User trying to join a private community without permission.
12. User trying to read comments of a deleted post.

## Test Runner (Draft)
I will implement `firestore.rules.test.ts` (conceptual or actual if I had a test runner environment, but I'll focus on the rules themselves and the audit).
