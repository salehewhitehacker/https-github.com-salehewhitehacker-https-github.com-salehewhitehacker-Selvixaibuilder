# Firestore Security Specification (`zen-night-hbvhw`)

## 1. Data Invariants
1. **Identity & Ownership**: A `UserPublicProfile` at `/users/{userId}`, `UserPrivateAccount` at `/users/{userId}/private/{docId}`, or `UserWorkspaceProject` at `/users/{userId}/projects/{projectId}` MUST have its identity field (`uid` or `ownerId`) equal to both the path `{userId}` and `request.auth.uid` (unless performed by a verified admin).
2. **Verified Email Gate**: Every non-admin write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: Email addresses, workspace names, and market regions NEVER live on `/users/{userId}`; they are strictly isolated in `/users/{userId}/private/{docId}` readable only by the owner or verified admin.
4. **Immutable Ownership & Creation Timestamps**: `uid`, `ownerId`, `projectId`, and `createdAt` can never change after creation, and `createdAt` / `updatedAt` MUST equal `request.time`.
5. **Path Hardening & Volumetric Bounds**: All document IDs (`userId`, `docId`, `projectId`) match `^[a-zA-Z0-9_-]+$` (`<= 128` chars), and every string enforces exact `firebase-blueprint.json` `minLength`/`maxLength` bounds.
6. **Terminal State Locking**: Once a `UserWorkspaceProject` transitions to `status == 'archived'`, non-admin clients cannot perform further updates.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/users/u1/private/account` -> `PERMISSION_DENIED`.
2. **Spoofed Owner on Create**: User `u1` creating `/users/u2` or setting `uid: "u2"` -> `PERMISSION_DENIED`.
3. **Shadow / Ghost Field Injection**: Adding `"role": "super_admin"` or `"isAdmin": true` to `/users/u1` -> `PERMISSION_DENIED`.
4. **Unverified Admin Email Spoof**: Token with `email: "selvixtechnology@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
5. **Cross-User PII Read**: Authenticated `u2` attempting `get` on `/users/u1/private/account` -> `PERMISSION_DENIED`.
6. **Blanket Collection Scrape (`list`)**: Authenticated `u2` listing `/users/u1/projects` -> `PERMISSION_DENIED`.
7. **Oversized String ("Denial of Wallet")**: Setting `displayName` (`> 120` chars) or `description` (`> 600` chars) -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Document ID `../../admins/u1` or 500-char ID failing `^[a-zA-Z0-9_-]+$` -> `PERMISSION_DENIED`.
9. **Client-Forged Timestamp**: Setting `createdAt` or `updatedAt` to a client timestamp `!= request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Updating `ownerId`, `projectId`, or `createdAt` on an existing project -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Updating `name` on an already `'archived'` project as a non-admin -> `PERMISSION_DENIED`.
12. **Self-Promotion to Admin**: Non-admin `u1` creating `/admins/u1` -> `PERMISSION_DENIED`.
