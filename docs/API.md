# TeleVault REST API Documentation

Base prefix: `/api/v1`

## Authentication & Security

- **Dashboard Endpoints**: Authenticated via `HttpOnly` cookie (`televault_session`). All mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require the `X-CSRF-Token` header returned by `/auth/login`, `/auth/register`, or `/auth/me`.
- **Android Automation Endpoint**: Authenticated via `X-Device-Key: tv_dev_...` header (no cookie or CSRF required).

---

## Auth & Users

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/auth/registration-status` | Public | Returns `{ allowRegistration, hasUsers }` |
| `POST` | `/auth/register` | Public | Creates user account, sets session cookie, returns `{ user, csrfToken }` |
| `POST` | `/auth/login` | Public | Authenticates email/password, sets session cookie |
| `POST` | `/auth/logout` | Session + CSRF | Revokes current session and clears cookie |
| `GET` | `/auth/me` | Session | Returns current `{ user, csrfToken }` |
| `PATCH` | `/users/profile` | Session + CSRF | Updates display name |
| `POST` | `/users/change-password` | Session + CSRF | Changes password and revokes other sessions |
| `GET` | `/users/sessions` | Session | Lists active sessions |
| `DELETE` | `/users/sessions/:id` | Session + CSRF | Revokes a specific session |

## Dashboard & Health

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Checks PostgreSQL and Redis connectivity (`200` or `503`) |
| `GET` | `/dashboard` | Session | Aggregated KPIs, 14-day chart, Telegram status, device summary, recent activity |

## Uploads & Photo Library

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/uploads/manual` | Session + CSRF | Multipart upload (`files[]`, optional `uploadMode`). Validates magic bytes, SHA-256 duplicates, enqueues BullMQ job. |
| `POST` | `/uploads/automatic` | `X-Device-Key` | Android multipart upload (`file`, `source`, `deviceId`, `idempotencyKey`). Enforces auto-backup toggle, daily quota, magic bytes, and idempotency. |
| `GET` | `/uploads` | Session | Paginated Photo Library (`page`, `limit`, `search`, `source`, `status`, `dateFrom`, `dateTo`) |
| `GET` | `/uploads/:id` | Session | Detailed metadata for a backed-up file |
| `GET` | `/uploads/:id/preview` | Session | Authenticated image preview proxy (never exposes Telegram bot token) |
| `DELETE` | `/uploads/:id` | Session + CSRF | Deletes file record from TeleVault |

## Queue Jobs & Upload History

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/jobs` | Session | Paginated job history (`page`, `limit`, `status`, `source`, `search`) |
| `POST` | `/jobs/:id/retry` | Session + CSRF | Re-queues a failed or cancelled job if temp file is still available |
| `POST` | `/jobs/:id/cancel` | Session + CSRF | Cancels a queued/pending job and removes its temporary file |

## Telegram, Settings & Devices

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/telegram/config` | Session | Masked Telegram config (bot token is never returned) |
| `PUT` | `/telegram/config` | Session + CSRF | Encrypts & stores bot token, channel ID, and upload mode |
| `POST` | `/telegram/test` | Session + CSRF | Verifies bot & channel admin permissions via Telegram Bot API |
| `GET` | `/settings` | Session | Retrieves backup policy settings |
| `PUT` | `/settings` | Session + CSRF | Updates size limits, MIME filters, retry attempts, duplicate policy |
| `GET` | `/automation/overview` | Session | Returns automation policy, endpoint URL, and registered devices |
| `PATCH` | `/automation/toggle` | Session + CSRF | Enables or pauses automatic Android backups (`{ enabled }`) |
| `GET` | `/devices` | Session | Lists registered Android devices |
| `POST` | `/devices` | Session + CSRF | Registers device and returns raw `apiKey` once |
| `PATCH` | `/devices/:id` | Session + CSRF | Updates device folders, daily limit, or active status |
| `POST` | `/devices/:id/rotate-key` | Session + CSRF | Rotates device API key and returns new raw `apiKey` once |
| `POST` | `/devices/:id/revoke` | Session + CSRF | Immediately revokes a device's API key |
| `DELETE` | `/devices/:id` | Session + CSRF | Deletes a device record |
