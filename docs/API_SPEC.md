# API Specification

Base URL: `https://api.<domain>/v1`. JSON only. Authentication uses `Authorization: Bearer <accessToken>`. Money endpoints require an `Idempotency-Key` header.

## Standard error format

```json
{
  "error": {
    "code": "BOOKING_DATES_TAKEN",
    "message": "Readable message",
    "details": {}
  }
}
```

### Error codes:

- **400 Bad Request**: `VALIDATION_ERROR`, `BAD_REQUEST`, `INVALID_IDEMPOTENCY_KEY`, `QR_INVALID`, `QR_EXPIRED`, `HANDOVER_TOO_FAR`, `HANDOVER_CODE_INVALID`, `HANDOVER_PHOTO_WINDOW_CLOSED`, `HANDOVER_PHOTO_LIMIT`, `DISPUTE_DECISION_INVALID`, `APPEAL_WINDOW_CLOSED`, `APPEAL_SHORTFALL_NOT_ACKNOWLEDGED`, `ADS_CONFIG_INVALID`
- **401 Unauthorized**: `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED`, `TOKEN_REVOKED`, `TOTP_REQUIRED`, `INVALID_TOTP`
- **403 Forbidden**: `FORBIDDEN`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_BANNED`, `ACCOUNT_FROZEN`, `ACCOUNT_SUSPENDED`, `HANDOVER_LOCKED`, `RATING_NOT_ALLOWED`, `UNDERAGE`, `DISPUTE_NOT_ALLOWED`, `DISPUTE_NOT_ASSIGNED_TO_YOU`, `REPORT_NOT_ALLOWED`, `CONFLICT_OF_INTEREST`, `CANNOT_MODIFY_STAFF`
- **404 Not Found**: `NOT_FOUND`, `USER_NOT_FOUND`, `ITEM_NOT_FOUND`, `COMMUNITY_NOT_FOUND`, `BOOKING_NOT_FOUND`, `DISPUTE_NOT_FOUND`, `REPORT_NOT_FOUND`, `APPEAL_NOT_FOUND`
- **409 Conflict**: `CONFLICT`, `BOOKING_DATES_TAKEN`, `INVALID_BOOKING_TRANSITION`, `INSUFFICIENT_FUNDS`, `WALLET_CAP_EXCEEDED`, `IDEMPOTENCY_KEY_REUSE`, `IDEMPOTENCY_IN_PROGRESS`, `OPERATION_ALREADY_APPLIED`, `QR_ALREADY_USED`, `RATING_ALREADY_SUBMITTED`, `DISPUTE_ALREADY_EXISTS`, `DISPUTE_INVALID_STATE`, `DISPUTE_ALREADY_ASSIGNED`, `APPEAL_ALREADY_SUBMITTED`, `APPEAL_NOT_PENDING`, `USER_HAS_ACTIVE_BOOKINGS`, `LAST_ADMIN`, `REPORT_ALREADY_FILED`
- **429 Rate Limited**: `RATE_LIMITED`, `RECONCILIATION_COOLDOWN`
- **500 Server Error**: `INTERNAL_ERROR`, `LEDGER_INVARIANT_VIOLATION`

## Pagination

`?limit=20&cursor=<opaque>`. Responses include `nextCursor`.

## Auth

- `POST /auth/register` name, email, password, photoUrl
- `POST /auth/verify-email`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/forgot-password`, `POST /auth/reset-password`
- `POST /portal/auth/login` and `POST /portal/auth/totp` (agents and admin)

## Uploads

- `POST /uploads/sign` returns a signed upload request for the image service (type: profile, item, handover).

## Users

- `GET /users/me`, `PATCH /users/me`
- `GET /users/:id` public profile with trust score and ratings
- `POST /users/:id/block`, `DELETE /users/:id/block`
- `DELETE /users/me` blocked while bookings are open or money is frozen

## Communities

- `GET /communities/mine` (authenticated, returns all active joined communities)
- `GET /communities/nearby?lat&lng&radius`
- `GET /communities/:id`
- `POST /communities`
- `POST /communities/:id/join`, `DELETE /communities/:id/join`
- `GET /communities/:id/requests`, `POST /communities/:id/requests/:userId/approve|reject` (private, owner)
- `DELETE /communities/:id/members/:userId` (owner)

## Items

- `GET /items?q&category&lat&lng&radius&communityId&minPrice&maxPrice&from&to`
- `GET /items/:id`
- `GET /items/:id/availability?month=`
- `POST /items`, `PATCH /items/:id`, `DELETE /items/:id` (blocked while a booking is open)
- `GET /users/me/items`

## Wallet (demo)

All wallet endpoints require authentication (`Authorization: Bearer <token>`) and verified email (`EMAIL_NOT_VERIFIED` 403 returned otherwise). Blocked for banned or frozen accounts.

### Headers

- `Idempotency-Key`: Required on `POST /wallet/add` and `POST /wallet/withdraw`. Must be 8-128 characters, matching `/^[A-Za-z0-9_-]+$/`.
- `X-Idempotent-Replay`: Returned as `true` on duplicate request replay.

### Endpoints

- `GET /wallet`
  - Response: `{ "availablePaise": 50000, "frozenPaise": 0, "pendingPaise": 0, "demo": true }`
- `GET /wallet/transactions?limit=20&cursor=<base64>`
  - Keyset cursor pagination sorted descending by `(createdAt, _id)`.
  - Filters strictly to authenticated user's entries (counterparty IDs stripped).
  - Response: `{ "items": [{ "id": "...", "amountPaise": 50000, "balanceAfterPaise": 50000, "account": "available", "type": "deposit_funds", "createdAt": "..." }], "nextCursor": "...", "demo": true }`
- `POST /wallet/add`
  - Request body: `{ "amountPaise": 50000 }` (min ₹100, max ₹50,000, balance cap ₹50,000)
  - Response: `{ "availablePaise": 50000, "frozenPaise": 0, "pendingPaise": 0, "addedPaise": 50000, "demo": true }`
- `POST /wallet/withdraw`
  - Request body: `{ "amountPaise": 20000 }` (min ₹100, max ₹50,000, must be <= available balance)
  - Response: `{ "availablePaise": 30000, "frozenPaise": 0, "pendingPaise": 0, "withdrawnPaise": 20000, "demo": true }`

## Bookings

All booking lifecycle endpoints require authentication (`Authorization: Bearer <token>`) and verified email (`EMAIL_NOT_VERIFIED` 403 returned otherwise). Blocked for banned or frozen accounts. Mutating endpoints require an `Idempotency-Key` header (8-128 characters matching `/^[A-Za-z0-9_-]+$/`).

### Headers

- `Idempotency-Key`: Required on `POST /bookings`, `PATCH /bookings/:id/dates`, `POST /bookings/:id/accept`, `POST /bookings/:id/reject`, `POST /bookings/:id/cancel`, `POST /bookings/:id/extensions`, `POST /bookings/:id/extensions/accept`, `POST /bookings/:id/extensions/reject`.
- `X-Idempotent-Replay`: Returned as `true` on duplicate request replay.

### Endpoints

- `POST /bookings`
  - Request body: `{ "itemId": "64f1...", "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" }`
  - Validation: dates in YYYY-MM-DD format, `startDate <= endDate`, within item min/max days, borrower not owner, borrower member of item's community.
  - Response: `{ "booking": { ... }, "demo": true }` (status `requested`)
- `GET /bookings?role=borrower|lender&status=&limit=20&cursor=`
  - Keyset cursor pagination sorted descending by `(createdAt, _id)`.
  - Response: `{ "items": [ ... ], "nextCursor": "...", "demo": true }`
- `GET /bookings/:id`
  - Accessible only to booking borrower, booking lender, or admins.
  - Response: `{ "booking": { ... }, "demo": true }`
- `POST /bookings/:id/accept`
  - Lender only. Secures `ItemDayLock` for all days in range and freezes funds via `ledgerService.freezeBookingFunds`.
  - Concurrency protected: auto-rejects overlapping pending requests; fails with `409 BOOKING_DATES_TAKEN` if another booking locked any day.
  - Response: `{ "booking": { ... }, "demo": true }` (status `accepted`)
- `PATCH /bookings/:id/dates`
  - Borrower or Lender (while status is `requested`).
  - Request body: `{ "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" }`
  - Validation: dates in YYYY-MM-DD format, `startDate <= endDate`, within item min/max days, no locked day conflicts, borrower wallet balance sufficient. Recalculates `days` and `rentPaise`.
  - Response: `{ "booking": { ... }, "demo": true }`
- `POST /bookings/:id/reject`
  - Lender only (status `requested`).
  - Request body: `{ "reason": "Optional rejection reason" }`
  - Response: `{ "booking": { ... }, "demo": true }` (status `cancelled`)
- `POST /bookings/:id/cancel`
  - Borrower or Lender.
  - Request body: `{ "reason": "Required cancellation reason" }`
  - Refund: If cancelled when `accepted` before pickup, full refund is issued via `ledgerService.refundCancelledBooking` and all day locks are released. Late cancellations trigger trust score penalty event.
  - Response: `{ "booking": { ... }, "demo": true }` (status `cancelled`)
- `POST /bookings/:id/extensions`
  - Borrower only (when status is `accepted` or `picked_up`).
  - Request body: `{ "requestedEndDate": "YYYY-MM-DD" }` (must be > current `endDate`, within max 3 extensions).
  - Holds additional rental funds via `ledgerService.holdExtensionFunds`.
  - Response: `{ "booking": { ... }, "extension": { ... }, "demo": true }`
- `POST /bookings/:id/extensions/accept`
  - Lender only. Acquires additional `ItemDayLock` records and marks extension accepted.
  - Response: `{ "booking": { ... }, "demo": true }`
- `POST /bookings/:id/extensions/reject`
  - Lender only. Releases extension funds hold back to borrower available balance.
  - Request body: `{ "reason": "Optional reason" }`
  - Response: `{ "booking": { ... }, "demo": true }`

## Handover and return

All mutating handover and return endpoints require authenticated user, verified email, and participant authorization. Endpoints modifying booking state require an `Idempotency-Key` header (8-128 chars matching `/^[A-Za-z0-9_-]+$/`).

- `POST /v1/bookings/:id/handover/qr`
  - Lender only (status `accepted`). Rate limited (`rl:handover:issue_qr`).
  - Response: `{ qrToken, expiresAt, fallbackCode, expiresInSeconds: 25 }`.
- `POST /v1/bookings/:id/handover/scan`
  - Borrower only (status `accepted`). Header: `Idempotency-Key`.
  - Body: `{ qrToken, lat?, lng?, accuracyM? }`.
  - Atomically validates single-use QR nonce, verifies proximity (within 200m allowance), transitions booking to `picked_up`, stamps `pickupAt`, and records handover.
  - Response: `{ booking, handover }`.
- `POST /v1/bookings/:id/handover/code`
  - Borrower only (status `accepted`). Header: `Idempotency-Key`.
  - Body: `{ code: "123456" }`. Max 3 attempts before 15-minute lockout.
  - Response: `{ booking, fallbackCodeUsed: true }`.
- `POST /v1/bookings/:id/return/qr`
  - Borrower only (status `picked_up`). Rate limited.
  - Response: `{ qrToken, expiresAt, fallbackCode, expiresInSeconds: 25 }`.
- `POST /v1/bookings/:id/return/scan`
  - Lender only (status `picked_up`). Header: `Idempotency-Key`.
  - Body: `{ qrToken, lat?, lng?, accuracyM? }`.
  - Atomically validates token, records `returnAt`, sets `returnConfirmDeadline = returnAt + 24h`, computes final `lateChargePaise`, and transitions to `returned`.
  - Response: `{ booking, handover }`.
- `POST /v1/bookings/:id/return/code`
  - Lender only (status `picked_up`). Header: `Idempotency-Key`.
  - Body: `{ code: "123456" }`. Max 3 attempts before lockout.
  - Response: `{ booking, fallbackCodeUsed: true }`.
- `POST /v1/bookings/:id/photos`
  - Participants only (status `accepted`, `picked_up`, or `returned`).
  - Body: `{ stage: 'pickup' | 'return', photos: [{ publicId, url }] }` (max 6 photos per party, within 30 min of scan).
  - Response: `{ photos: [...] }`.
- `GET /v1/bookings/:id/handovers`
  - Participants only. Returns recorded handover details and photos.
  - Response: `{ handovers: [...] }`.
- `POST /v1/bookings/:id/return/confirm`
  - Lender only (status `returned`). Header: `Idempotency-Key`.
  - Body: `{ outcome: 'ok' | 'problem', note?: string }` (note required for problem).
  - If `ok`: executes double-entry settlement (`settleBookingCompletion`), releases unused day locks, marks `completedAt` and `completedBy: 'lender'`, writes trust events, emits `booking.completed`.
  - If `problem`: sets `disputeReason: 'damage'`, transitions to `disputed`, no money moves, emits `dispute.requested`.
  - Response: `{ booking, outcome, settlement? }`.

## Ratings

- `POST /v1/bookings/:id/rating`
  - Participants only (status `completed`). Header: `Idempotency-Key`.
  - Body: `{ stars: 1-5, comment?: string }`.
  - Blind submission: ratings remain hidden until both parties submit or 7 days elapse from completion. When revealed, updates user & item rating averages and triggers trust score recalculation.
  - Response: `{ ratingSubmitted: true, isRevealed: boolean }`.
- `GET /v1/users/:id/ratings`
  - Public keyset cursor pagination of revealed ratings for a user.
  - Response: `{ items: [...], nextCursor }`.
- `GET /v1/bookings/:id/ratings`
  - Participants only. Returns revealed ratings (plus caller's own unrevealed rating).
  - Response: `{ ratings: [...] }`.

## Chat

- `GET /v1/bookings/:id/messages` (Query: `limit`, `before`, `after`, `cursor`):
  - Returns `{ messages: [...], nextCursor, hasMore }`.
  - Accessible only to booking participants (`borrowerId` or `lenderId`).
  - Read-only history when booking status is terminal (`completed`, `cancelled`, `expired`).
- `POST /v1/bookings/:id/messages`:
  - Body: `{ clientMessageId, type: "text" | "pin", text, pin: { latitude, longitude, addressText } }`.
  - Header: `Idempotency-Key` or body `clientMessageId` (enforced via unique index per conversation and sender).
  - Proposing a new pin automatically marks prior proposed pins as `superseded`, while preserving any existing confirmed pin in `conversation.confirmedPin` until a new pin is confirmed.
  - Sending refused with `400 BOOKING_TERMINAL_CHAT_CLOSED` if booking status is `completed`, `cancelled`, or `expired`.
- `POST /v1/bookings/:id/pin/confirm`:
  - Body: `{ messageId }`.
  - Proposer cannot confirm their own pin (`403 CANNOT_CONFIRM_OWN_PIN`); only the other participant can confirm.
  - Atomically marks target pin as `confirmed`, prior confirmed pins as `superseded`, and sets `conversation.confirmedPin`.
- `POST /v1/bookings/:id/messages/read`:
  - Body: `{ messageIds?: string[] }`. Marks unread messages as read by current participant and broadcasts `message:read`.
- Socket Events: `message:new`, `pin:proposed`, `pin:confirmed`, `booking:updated`, `notification:new`, `message:read`.
  - Inbound: `conversation:join` (`{ conversationId }`), `message:send` (`{ conversationId, clientMessageId, type, text, pin }`, ack callback), `pin:confirm` (`{ conversationId, messageId }`, ack callback), `message:read` (`{ conversationId, messageIds }`).
  - Outbound: `message:new`, `pin:proposed`, `pin:confirmed`, `booking:updated` (emitted on all booking lifecycle transitions), `notification:new`, `message:read`.
- Error Codes: `CANNOT_CONFIRM_OWN_PIN`, `PIN_OUT_OF_BOUNDS`, `BOOKING_TERMINAL_CHAT_CLOSED`, `MESSAGE_ALREADY_EXISTS`, `TOO_MANY_CONNECTIONS`, `RATE_LIMITED`.

## Ratings

- `POST /bookings/:id/rating`
- `GET /users/:id/ratings`

## Reports and blocks

- `POST /reports` targetType ('item'|'user'|'message'), targetId, reason, details. Idempotency-Key. Verified active users only. Automatically hides item on 3rd distinct pending reporter.

## Notifications

- `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`

## Disputes (users)

- `POST /bookings/:id/disputes` { reason: 'condition_mismatch'|'no_show', details, photos[] }. Idempotency-Key. Participants only.
- `GET /disputes/:id` and `GET /bookings/:id/dispute` (participants only). Full case details, evidence, and public decision note.
- `POST /disputes/:id/evidence` { notes, photos[] }. Participants only, allowed until decision.
- `POST /disputes/:id/appeal` { reason }. One-time appeal within 7 days of decision. Idempotency-Key.

## Care portal (authenticate TOKEN_AUDIENCES.PORTAL, role care_agent or admin)

- Every read and write endpoint writes an AuditLog row and fails closed.
- `GET /care/disputes?status=&limit=&cursor=` paginated queue, oldest first, overdue indicator.
- `GET /care/disputes/:id` full case file (timeline, photos, chat transcript, money summary, no raw emails/coordinates).
- `POST /care/disputes/:id/assign` agent claims dispute.
- `POST /care/disputes/:id/decision` { depositToLenderPaise, depositToBorrowerPaise, applyLateCharge, rentOutcome, faultUserId?, penaltyKind, borrowerAccountAction?, note, internalNote? }. Idempotency-Key.
- `GET /care/reports?status=&targetType=&limit=&cursor=` moderation queue.
- `POST /care/reports/:id/action` { action, note }. Actions: dismiss, hide_item, remove_item, restore_item, warn_user, strike_user. Idempotency-Key.
- `GET /care/users/:id` and `GET /care/users?q=` user lookup with sanitized trust, strike, booking, and dispute history.

## Admin portal (role admin, authenticate TOKEN_AUDIENCES.PORTAL)

- `GET /admin/analytics/overview` users (total, active, frozen, banned), items, bookings, rented now, volume, deposits held, commission earned, open disputes, pending appeals, dispute ratio (Demo money).
- `GET /admin/users?q=&role=&status=&limit=&cursor=`, `GET /admin/users/:id` (audited read).
- `POST /admin/users/:id/ban`, `POST /admin/users/:id/unban`, `POST /admin/users/:id/reverse-strike` { reason }. Idempotency-Key.
- `GET /admin/communities?status=&type=&limit=&cursor=`, `POST /admin/communities/:id/suspend`, `POST /admin/communities/:id/restore` { reason }. Idempotency-Key.
- `GET /admin/agents`, `POST /admin/agents` { userId, reason }, `DELETE /admin/agents/:id` { reason }.
- `GET /admin/appeals?status=&limit=&cursor=` (pending first).
- `POST /admin/appeals/:id/preview` { revisedDecision } (returns deltas, commission change, shortfall).
- `POST /admin/appeals/:id/decide` { decision: 'upheld'|'overturned', note, revisedDecision?, acknowledgeShortfall? }. Idempotency-Key.
- `GET /admin/ads`, `PATCH /admin/ads/:placement` { enabled?, adsenseSlotId?, reason }, `POST /admin/ads/master` { enabled, confirm?, clientId?, reason }.
- `GET /admin/audit-log?actorId=&action=&targetType=&from=&to=&limit=&cursor=`.
- `GET /admin/ledger/reconciliation?limit=&cursor=`, `POST /admin/ledger/reconciliation/run`. Idempotency-Key.

## Public Ads Configuration

- `GET /ads/config` public, cached, rate-limited: `{ enabled, clientId, placements: [...] }`.

## Health

- `GET /health`, `GET /ready`
