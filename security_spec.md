# FeshoraBD Firestore Security Specification (Phase 0)

## 1. Data Invariants
- Only verified primary admins (`nushratnafiz@gmail.com`, `jannatarajinu9696@gmail.com` with `email_verified == true`) or explicitly registered admins in `/admins/{uid}` may create/update/delete catalog products, varieties, promotions, or shop settings, or read/list/update/delete customer orders.
- Customer orders contain PII (`customerName`, `phone`, `address`, `location`). Unauthenticated or non-admin users may **create** an order with `status == 'pending'` and `createdAt == request.time`, but **cannot** read, list, update, or delete any order document.
- Public shoppers may read products, varieties, promotions, settings, and reviews, and may create reviews with bounded rating (`1..5`), bounded comment length, and `createdAt == request.time`.
- All document IDs are validated with `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) on single-doc operations.
- Every string field enforces `.size()` limits, every list enforces `.size()` limits, and every write enforces exact `keys().hasAll(...)` + `keys().hasOnly(...)` to block shadow fields.

## 2. Adversarial "Dirty Dozen" Payloads Blocked
1. Unauthenticated product creation -> `PERMISSION_DENIED` (`isAdmin()` false).
2. Unverified email spoofing `nushratnafiz@gmail.com` (`email_verified: false`) -> `PERMISSION_DENIED`.
3. Non-admin reading `/orders` (`list` or `get`) -> `PERMISSION_DENIED` (PII isolation).
4. Order creation with pre-approved `status: 'confirmed'` -> `PERMISSION_DENIED`.
5. Order creation with shadow field `isPaid: true` -> `PERMISSION_DENIED` (`hasOnly` check).
6. Order creation with forged past `createdAt` timestamp -> `PERMISSION_DENIED` (`== request.time`).
7. Order creation with >20 items or invalid `orderType` -> `PERMISSION_DENIED`.
8. Review creation with `rating: 99` or `rating: 0` -> `PERMISSION_DENIED`.
9. Review creation with 10KB spam comment -> `PERMISSION_DENIED` (`size() <= 800`).
10. Document ID poisoning (`../../etc/passwd` or 500-char ID) -> `PERMISSION_DENIED` (`isValidId`).
11. Self-promotion by writing `/admins/{uid}` -> `PERMISSION_DENIED` (admin-only write).
12. Modifying immutable `createdAt` on order status update -> `PERMISSION_DENIED` (`incoming().createdAt == existing().createdAt`).
