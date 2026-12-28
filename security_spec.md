# Security Specification (`open-container-load-calculator`)

## 1. Data Invariants
1. **Owner & RBAC Integrity**: Every `load_plans` document must carry `ownerId == request.auth.uid`. Non-admin users cannot elevate their own `role` to `ADMIN` or `FINANCE` when creating their `/users/{userId}` document.
2. **Freight Rate Isolation on Public Shares**: Public `/shared_plans/{shareCode}` documents are strictly `get`-only (no `list` scraping) and physically exclude `estimatedCostUsd` and `ownerEmail`.
3. **Immutable Audit Trail**: `/audit_logs/{logId}` permits creation only when `actorUid == request.auth.uid` and `createdAt == request.time`, and unconditionally denies all `update` and `delete` operations.
4. **Strict Timestamps & Bounds**: Every create sets `createdAt == request.time` and `updatedAt == request.time`; every update preserves `createdAt == existing().createdAt` and `ownerId == existing().ownerId`, and sets `updatedAt == request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/load_plans/plan1` -> `PERMISSION_DENIED`
2. Unverified email (`email_verified: false`) attempting admin read/write -> `PERMISSION_DENIED`
3. User creating `/users/{uid}` with `role: "ADMIN"` -> `PERMISSION_DENIED`
4. User updating own `/users/{uid}` `role` field -> `PERMISSION_DENIED`
5. Shadow field injection (`isAdmin: true` or `extra: 1`) on `/load_plans/{planId}` -> `PERMISSION_DENIED`
6. Spoofed `ownerId` on `/load_plans/{planId}` create -> `PERMISSION_DENIED`
7. Client-forged `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
8. Unbounded `skus` list (`size > 100`) on `/load_plans/{planId}` -> `PERMISSION_DENIED`
9. Blank or >160 char `title` on `/load_plans/{planId}` -> `PERMISSION_DENIED`
10. Public `list` query on `/shared_plans` -> `PERMISSION_DENIED`
11. Including `estimatedCostUsd` or `ownerEmail` in `/shared_plans/{shareCode}` -> `PERMISSION_DENIED`
12. Attempted `update` or `delete` on `/audit_logs/{logId}` -> `PERMISSION_DENIED`
