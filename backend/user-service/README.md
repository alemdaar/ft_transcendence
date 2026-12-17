
# User Service (B1) — ft_transcendence

The User Service handles authentication, account management, user profiles and user lookup for other microservices.

## Technology Stack

- Node.js, TypeScript, Express
- PostgreSQL, Prisma
- Express Session, JWT
- Argon2, Zod
- Nodemailer
- Multer, Sharp
- 42 OAuth 2.0
- Socket.IO

## Local Setup

Requirements: Node.js 22.12+, PostgreSQL 17, Docker, Gmail app password and 42 API credentials.

From the project root, configure the database environment variables and start PostgreSQL:

```bash
docker compose up -d postgres
```

Then:

```bash
cd backend/user-service
npm ci
test -f .env || cp .env.example .env
```

Configure `.env`, then run:

```bash
npm run prisma:generate
npm run db:deploy
npm run dev
```

The service runs on `http://localhost:3001` by default.

## Environment Variables

| Variable | Description |
| --- | --- |
| DATABASE_URL | PostgreSQL connection URL |
| SESSION_SECRET | Session signing secret |
| JWT_SECRET | JWT signing secret |
| SMTP_USER | Gmail address |
| SMTP_PASS | Gmail app password |
| FORTYTWO_CLIENT_ID | 42 application ID |
| FORTYTWO_CLIENT_SECRET | 42 application secret |
| FORTYTWO_REDIRECT_URI | Registered OAuth callback URL |
| FRONTEND_URL | Frontend URL |
| PORT | Server port (default: 3001) |
| NODE_ENV | Application environment |
| TRUST_PROXY | Trusted proxy addresses |
| AVATAR_UPLOAD_DIR | Optional avatar storage directory |
| TEST_DATABASE_URL | Optional integration test database connection |
| GROUP_SERVICE_URL | Internal Group Service origin |
| STUDY_SERVICE_URL | Internal Study Service origin |
| GROUP_DELETION_SECRET | Separate backend-only Group Service deletion credential |
| STUDY_DELETION_SECRET | Separate backend-only Study Service deletion credential |

Generate independent session and JWT secrets:

```bash
openssl rand -hex 32
```

Both secrets must contain at least 32 characters.

Never commit `.env` or expose backend secrets to the frontend.

## API Reference

JSON requests use `Content-Type: application/json` with a maximum body size of 16 KiB.

| Method | Endpoint | Authentication | Body |
| --- | --- | --- | --- |
| POST | `/auth/register` | None | `{email, password, confirmpassword}` |
| POST | `/auth/verify-email` | None | `{email, code}` |
| POST | `/auth/resend-code` | None | `{email}` |
| POST | `/auth/login` | None | `{email, password}` |
| GET | `/auth/me` | Session or JWT | None |
| PATCH | `/auth/me` | Session | `{displayname?, location?, avatarUrl?}` |
| POST | `/auth/me/avatar` | Session | Multipart file: `avatar` |
| GET | `/auth/avatars/:filename` | Public | None |
| POST | `/auth/logout` | Session | None |
| POST | `/auth/token` | Session | None |
| POST | `/auth/change-password` | Session | `{currentPassword, password, confirmpassword}` |
| POST | `/auth/forgot-password` | None | `{email}` |
| POST | `/auth/reset-password` | None | `{token, password, confirmpassword}` |
| DELETE | `/auth/me` | Session | `{confirmation, currentPassword?}` |
| GET | `/auth/42` | None | None |
| GET | `/auth/42/callback` | OAuth state | Query: `code`, `state` |
| POST | `/users/batch` | Session or JWT | `{ids: [...]}` |
| GET | `/users/search?q=...` | Session or JWT | None |
| GET | `/users/:id` | Session or JWT | None |
| POST | `/friends/requests` | Session | `{receiverId}` |
| PATCH | `/friends/requests/:id/accept` | Session | None |
| DELETE | `/friends/requests/:id/decline` | Session | None |
| DELETE | `/friends/requests/:id/cancel` | Session | None |
| DELETE | `/friends/:id` | Session | None |
| GET | `/friends` | Session | None |
| GET | `/friends/requests` | Session | None |
| POST | `/friends/:id/messages` | Session | `{content}` |
| GET | `/friends/:id/messages?before=...` | Session | None |

## Endpoint Behavior

### Registration

- Any valid email address is accepted.
- Emails are trimmed and lowercased.
- Passwords must contain 8–128 characters.
- Password confirmation must match.
- `/auth/register` returns `201` and sends a six-digit verification code.
- Verification codes expire after 5 minutes.
- Registration and resend share a 60-second cooldown.
- An active pending registration cannot be overwritten.
- `/auth/verify-email` verifies email ownership and returns `200` with an `authorizationUrl`.
- The frontend must redirect the user to this URL to authenticate through 42 OAuth.
- The user has 10 minutes after email verification to complete 42 authentication.
- The backend retrieves the authenticated 42 profile using `/v2/me` and checks 1337 student eligibility.
- The account is created only after successful email and 42 verification.
- The verified personal email is stored alongside the user's 42 identity.
- Successful registration automatically creates an authenticated session and redirects to the frontend.
- Users can subsequently log in using either their verified email and password or 42 OAuth.

### Login and Logout

`POST /auth/login` returns:

```json
{
    "message": "Login successful",
    "user": {}
}
```

The `user` field contains the public user object described below.

Successful login creates a session and sets the `ft.sid` cookie.

Logout destroys the current session and clears its cookie. Previously issued JWTs remain valid until expiration unless account-wide revocation is enforced.

### User Profile

`GET /auth/me` returns the authenticated user's profile.

Example public user object:

```json
{
    "id": 15,
    "email": "student@student.1337.ma",
    "username": "student",
    "intraId": 123456,
    "avatarUrl": null,
    "campus": "Tétouan",
    "points": 0,
    "displayname": "Student Name",
    "location": null
}
```

Profile retrieval and updates return this object inside `{user: ...}`.

`PATCH /auth/me` accepts:

- `displayname`: 1–80 characters.
- `location`: up to 80 characters or null.
- `avatarUrl`: null only, to remove the current avatar. Use the avatar upload endpoint to set a new image.

At least one field is required. Identity fields, campus and points cannot be modified.

### Avatar Upload

`POST /auth/me/avatar` accepts `multipart/form-data`:

- File field: `avatar`
- Maximum size: 3 MiB
- Maximum files: 1
- Formats: JPEG, PNG, WebP
- Maximum input pixels: 20 million
- Output: 512 × 512 WebP, quality 80
- Rate limit: 5 requests per account per 15 minutes
- When `avatarUrl` is null, the frontend displays a default avatar.

Returns `200` with `{user: ...}`.

Uploaded images are served publicly through `/auth/avatars/:filename`.

The database stores the image URL, while the actual file is stored in `uploads/avatars/` by default.

Previous local avatars are removed on a best-effort basis after successful replacement.

### Password Management

`POST /auth/change-password` verifies the current password before updating it.

`POST /auth/forgot-password` sends a password reset link:

```text
http://localhost:5173/reset-password?token=<token>
```

The reset token is:

- 64 lowercase hexadecimal characters.
- Valid for 15 minutes.
- Stored as a SHA-256 hash.
- Single-use.

Password recovery requests have a 60-second cooldown. Unknown accounts and requests within cooldown receive the same generic success response.

The frontend extracts the token from the URL and submits it with the new password to `/auth/reset-password`.

Password changes and resets invalidate previous authentication versions and require the user to log in again.

OAuth-only accounts can establish a password through password recovery.

### Account Deletion

`DELETE /auth/me` requires:

```json
{
    "confirmation": "DELETE",
    "currentPassword": "ExamplePassword123"
}
```

OAuth-only accounts without a password must have authenticated through 42 within the previous 10 minutes. They do not need to provide `currentPassword`.

Successful requests return HTTP 202 with `{"message":"Account deletion requested"}`.
The account is marked `DELETION_PENDING`, its authentication version is incremented,
sessions and password reset records are revoked, and a durable deletion job is created in one transaction.
Pending accounts cannot log in (including 42 OAuth), reset passwords, issue new JWTs or appear in user lookup.

A background worker is woken after a new deletion request, runs on startup and retries every 60 seconds.
If it is already processing jobs, newly queued work is picked up on a subsequent run.
It calls each configured service using:

```http
DELETE /internal/users/:userId
Authorization: Bearer <service-specific-deletion-secret>
```

Only HTTP 204 means that cleanup is complete. Requests have a five-second timeout and do not follow redirects.
Completion and failures are stored independently for each service. Only unfinished services are retried.
Once both confirm, B1 removes the local avatar and permanently deletes the user and job.
If configuration is missing, the initial request returns 503 rather than disabling the account.

**B2/B3 requirements:** Each service authenticates the dedicated backend-only secret, does not expose this route publicly,
and returns 204 only after committing its own idempotent cleanup (including when already cleaned).
Each must persist a deleted-user ID/tombstone and reject subsequent user-data writes, including writes using old JWTs.
The marker, cleanup, and protection against concurrent writes must be coordinated in the service's own database transaction.
Requests accepted before the service receives the deletion command may still complete; its cleanup must handle them.
Use a private trusted network and HTTPS on untrusted links; never send these secrets to the frontend.
B1 does not call other services on normal authenticated requests.
The frontend must treat 202 as accepted, clear login state, disconnect Socket.IO, and display that deletion is in progress.

### 42 OAuth

Start OAuth through browser navigation:

```javascript
window.location.href = "/auth/42";
```

The backend validates a session-bound OAuth state, retrieves the 42 profile, finds or creates the local account and establishes a session.

Local callback URL:

```text
http://localhost:5173/auth/42/callback
```

The registered 42 redirect URI must match `FORTYTWO_REDIRECT_URI`.

After successful authentication, the backend redirects to `FRONTEND_URL`.

Existing accounts are identified by their unique Intra ID,
regardless of their registered email address.

### Batch User Lookup (B2/B3)

`POST /users/batch`

Request:

```json
{
    "ids": [12, 25, 38]
}
```

Response:

```json
[
    {
        "id": 12,
        "username": "student12",
        "avatarUrl": null
    },
    {
        "id": 25,
        "username": "student25",
        "avatarUrl": "https://example.com/avatar.jpg"
    }
]
```

- Returns a JSON array, not a wrapped object.
- IDs are local user IDs, not Intra IDs.
- Accepts positive 32-bit integers.
- Unknown IDs are omitted.
- Duplicate IDs are returned once.
- First-occurrence order is preserved.
- Empty arrays are accepted.
- No explicit array-length limit; the 16 KiB JSON limit applies.

Calling services must enforce their own authorization rules.

## Session Authentication

- Cookie: `ft.sid`
- Storage: PostgreSQL
- Lifetime: 7 days, rolling expiration
- HTTP-only: enabled
- SameSite: Lax
- Secure: enabled in production

Session IDs are regenerated after successful authentication.

Frontend requests requiring a session should include:

```javascript
credentials: "include"
```

## JWT Authentication

Request a JWT using an authenticated session:

```http
POST /auth/token
```

Response:

```json
{
    "accessToken": "<JWT>",
    "tokenType": "Bearer",
    "expiresIn": 120
}
```

JWT configuration:

| Property | Value |
| --- | --- |
| Algorithm | HS256 |
| Issuer | user-service |
| Audience | ft-transcendence-services |
| Expiration | 120 seconds |

Example decoded payload:

```json
{
    "sub": "15",
    "version": 0,
    "campus": "Tétouan",
    "iat": 1796000000,
    "exp": 1796000120,
    "iss": "user-service",
    "aud": "ft-transcendence-services"
}
```

Send the token to other services using:

```http
Authorization: Bearer <accessToken>
```

There is no separate refresh token. Request a new JWT through `/auth/token` when necessary.

### Authentication Middlewares

- `requireAuth`: accepts a session or Bearer JWT. Bearer authentication takes priority when an Authorization header is provided.
- `requireSession`: accepts only session authentication.

Other microservices must verify the JWT signature, algorithm, issuer, audience, expiration and identity claims.

To check account existence and authentication version, call `GET /auth/me` with the Bearer token.

Signature verification alone does not enforce revocation.

HS256 secrets must only be shared with trusted backend services because any holder can sign tokens.

## Authentication Error Codes

All the following middleware errors return HTTP `401`.

| Code | Meaning |
| --- | --- |
| NOT_AUTHENTICATED | Missing authentication |
| TOKEN_INVALID | Invalid or malformed JWT |
| TOKEN_EXPIRED | Expired JWT |
| TOKEN_REVOKED | Invalidated JWT |
| SESSION_REVOKED | Invalidated session |

Example:

```json
{
    "error": "Access token expired",
    "code": "TOKEN_EXPIRED"
}
```

On token expiration, request a new JWT using the session. If token issuance returns `401`, require login again.

Other errors generally return:

```json
{
    "error": "Error description"
}
```

Validation errors may include `details`. Account rate-limit and verification cooldown errors include `retryAfter` in seconds and the `Retry-After` header.

## Rate Limits

| Endpoint | Per IP | Per Email |
| --- | --- | --- |
| register | 5/15min | 5/15min |
| verify-email | 10/5min | 10/5min |
| resend-code | 3/15min | 3/15min |
| login | 10/15min | 10/15min |
| forgot-password | 5/15min | 3/15min |
| reset-password | 5/15min | — |
| change-password | 10/15min | — |
| delete account | 10/15min | — |
| 42 OAuth | 30/15min | — |
| Avatar upload | — | 5/15min |

Shared IP limits:

- Forgot-password and reset-password.
- Change-password and account deletion.
- OAuth authorization and callback.

Account-based limits are stored in PostgreSQL.

## Frontend Integration

Configure frontend proxies for `/auth`, `/users`, `/friends` and `/socket.io` to port 3001. Enable WebSocket proxying for `/socket.io`.

Use same-origin requests. Cross-origin credential sharing is not configured.

For avatar uploads, use `FormData`:

```javascript
const body = new FormData();

body.append("avatar", selectedFile);

await fetch("/auth/me/avatar", {
    method: "POST",
    credentials: "include",
    body
});
```

Do not manually set the multipart Content-Type header.

The frontend must implement the password reset page, extract its token and submit the new password. Do not expose reset tokens to logs or analytics.

## Security and Storage

- Passwords are hashed using Argon2.
- Password hashes and authentication versions are excluded from profile responses.
- Password changes and resets increment `authVersion`.
- Sensitive account operations use database transactions and advisory locks.
- Cross-site mutation requests identified by origin checks are rejected.
- Expired rate limits, reset tokens and old pending registrations are cleaned every five minutes.
- Email delivery failure rolls back the corresponding code or token update, although SMTP delivery and database commits are not fully atomic.
- Uploaded avatars are stored on disk; their URLs are stored in PostgreSQL.

## Testing

```bash
npm run build
npm test
npm run test:integration
```

Integration tests require PostgreSQL with `CREATEDB` permission.

They use `TEST_DATABASE_URL` or `DATABASE_URL`, create an isolated temporary database and remove it afterward.

SMTP and 42 API responses are mocked.

## Docker

From `backend/user-service`:

```bash
docker build --target build -t user-service-migrations .

docker run --rm --env-file .env \
    user-service-migrations npm run db:deploy

docker build -t user-service .
```

Run with persistent avatar storage:

```bash
docker run --rm \
    --env-file .env \
    -e NODE_ENV=production \
    -e AVATAR_UPLOAD_DIR=/app/avatar-data \
    --mount type=bind,source=/path/to/avatars,target=/app/avatar-data \
    -p 3001:3001 \
    user-service
```

Create the host avatar directory and ensure it is writable by the container's `node` user.

Configure database networking, HTTPS termination and trusted proxy addresses before deployment.

The root Compose configuration currently starts PostgreSQL only.

## Known Limitations

- Avatar storage requires a writable persistent directory.
- Multi-instance deployments require shared avatar storage.
- Concurrent avatar replacements or failed cleanup may leave unused files.
- Uploaded avatars are publicly accessible.
- Logout does not immediately revoke previously issued JWTs.
- Other services must implement and secure the internal deletion endpoint and local deleted-user write protection.
- The deletion worker is single-instance. Multi-instance deployment requires distributed job claiming.

## Friends, Search and Messaging Responses

All `/friends` endpoints require a valid session.

The `:id` parameter in `/friends/:id` and
`/friends/:id/messages` represents the friendship ID,
not the friend's user ID.

| Endpoint | Success response |
| --- | --- |
| GET /users/search?q=... | 200 `{ users: [...] }` |
| GET /users/:id | 200 `{ user: {...} }` |
| POST /friends/requests | 201 `{ friendship: {...} }` |
| PATCH /friends/requests/:id/accept | 200 `{ friendship: {...} }` |
| DELETE friend request or friendship | 204 No Content |
| GET /friends | 200 `{ friends: [...] }` |
| GET /friends/requests | 200 `{ incoming: [...], outgoing: [...] }` |
| POST /friends/:id/messages | 201 `{ message: {...} }` |
| GET /friends/:id/messages | 200 `{ messages: [...] }` |

User search accepts 2–80 characters and returns up to
20 results matching username or display name.

Messages accept 1–2000 characters.

## Real-Time Communication

Socket.IO uses the existing `ft.sid` session cookie for authentication.

Events sent by the server:

| Event | Payload | Description |
| --- | --- | --- |
| `message:new` | Message object | New private message |
| `presence:changed` | `{userId}` | Refresh friends' online status |

- Send messages through POST /friends/:id/messages.
- Retrieve message history through GET /friends/:id/messages.
- History returns up to 50 messages, newest first.
- Use the optional `before` cursor to retrieve older messages.
- Only accepted friends can exchange messages.
- Removing a friendship also deletes its conversation history.
- Deduplicate received messages by message ID.
- Refresh message history after reconnecting.
- GET /friends includes the `friend.online` boolean.
- Refresh the friends list on presence events and periodically.
- Disconnect the socket when logging out.
- Real-time delivery currently supports a single User Service instance.
