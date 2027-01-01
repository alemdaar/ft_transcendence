# StudyPeer — Group Service (`B2`)

![Node.js](https://img.shields.io/badge/Node.js-ESM-339933?style=flat-square&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.2.1-000000?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_ORM-6.19.3-2D3748?style=flat-square&logo=prisma&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4.6.5-3E67B1?style=flat-square&logo=zod&logoColor=white)
![Multer](https://img.shields.io/badge/Uploads-Multer-FF6600?style=flat-square)
![JWT](https://img.shields.io/badge/Auth-Stateless_JWT-000000?style=flat-square&logo=jsonwebtokens&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-144%2F144_Passing-4ade80?style=flat-square)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)

> **Location:** `ft_transcendence/backend/group-service`
>
> **Service Role:** B2 Microservice — Study Communities, Campus Isolation, Membership Workflows, Message History & Resources Vault

The **Group Service** is an isolated backend microservice within the **StudyPeer** (`ft_transcendence`) ecosystem. It manages study group lifecycles across two community tiers (`general` and `team`), enforces campus-level visibility boundaries (`Rabat`, `Tetouan`, `Benguerir`, `Khouribga`), orchestrates atomic join-request approval workflows and role-based member management, serves cursor-paginated group chat message history (`GET /groups/:id/messages`), provides a shared per-group **Resources Vault** (`NOTE`, `LINK`, and `FILE` uploads with protected attachment downloads and cascading disk cleanup), and enriches membership, message, and resource records via fault-tolerant inter-service communication with the **Users Service (`B1`)**.

## Table of Contents

- [Architecture & Inter-Service Design](#architecture--inter-service-design)
- [Engineering Highlights & Implemented Modules](#engineering-highlights--implemented-modules)
- [Project Structure](#project-structure)
- [Database Schema](#database-schema)
- [Local Setup & Running with Docker](#local-setup--running-with-docker)
- [API Endpoints Reference](#api-endpoints-reference)
- [Testing & Verification Guide](#testing--verification-guide)

## Architecture & Inter-Service Design

```text
┌────────────────────┐        Bearer JWT         ┌──────────────────────────────────┐
│                    │ ────────────────────────▶ │       Group Service (B2)         │
│  Client / Postman  │                           │ Express 5 · Zod · Prisma · Multer│
│                    │ ◀──────────────────────── │                                  │
└────────────────────┘   JSON + Meta / Stream    └──────┬──────────┬──────────┬─────┘
                                                        │          │          │
                          ┌─────────────────────────────┘          │          └──────────────────────────────┐
                          ▼                                        ▼                                         ▼
          ┌───────────────────────────────┐      ┌─────────────────────────────────┐      ┌───────────────────────────────┐
          │   PostgreSQL 17 (postgres-b2) │      │    Private Local Disk Storage   │      │      Users Service (B1)       │
          │       groups_database         │      │      uploads/resources/         │      │   POST /users/batch           │
          │   Dedicated Service Storage   │      │  UUID filenames · attachment    │      │   (Graceful Fallback Enabled) │
          └───────────────────────────────┘      └─────────────────────────────────┘      └───────────────────────────────┘
```

- **Database-per-Service Isolation:** Owns its dedicated PostgreSQL 17 instance (`groups_database`) managed via Prisma ORM migrations and cascade deletion rules.
- **Stateless JWT Verification (`B1` Contract):** Authenticates incoming requests locally via `src/middleware/auth.js` using a shared `JWT_SECRET` (`HS256`, issuer `user-service`, audience `ft-transcendence-services`). Extracts `sub` (42 student user ID) and `campus` directly from verified token claims without synchronous database or auth-service round-trips. Returns `401 Unauthorized` with `WWW-Authenticate: Bearer` and machine-readable `code` values (`NOT_AUTHENTICATED`, `TOKEN_INVALID`, `TOKEN_EXPIRED`).
- **Private File Storage & Cascading Cleanup:** Stores uploaded `FILE` resources on disk under `uploads/resources/` using UUID filenames (never exposed publicly), serves them through authenticated endpoints with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, and removes orphaned files on errors, resource deletion, and group deletion.
- **Fault-Tolerant Profile Enrichment:** Endpoints returning user lists (`GET /groups/:id/members`, `GET /groups/:id/join-request`, `GET /groups/:id/resources`, and `GET /groups/:id/messages`) batch-fetch user profiles from the B1 Users Service (`POST /users/batch`). If B1 is unreachable or returns missing records, the service degrades gracefully (`ProfilesLoaded: false` or `"Unknown user"` fallback) rather than failing the request.

## Engineering Highlights & Implemented Modules

- **Dual-Tier Study Communities (`Organization System` — Major Module, 2 pts):**
  - **`general` groups:** Campus-wide open study hubs with instant membership (`POST /groups/:id/join`), owner-editable details (`PATCH /groups/:id`), and no capacity cap.
  - **`team` groups:** Restricted squads requiring `memberLimit` (`2–6` members), strict same-campus visibility/join isolation, and owner/admin-moderated join requests.
  - **Group-Level RBAC & Atomic Transactions:** Owners can promote/demote members (`PATCH /groups/:id/members/:memberId/role`) under row-level `FOR UPDATE` locks enforcing admin caps (`1` for `team`, `3` for `general`). Unified `DELETE /groups/:id/members/:memberId` handles both self-leave (`ADMIN`/`MEMBER`) and moderation kicks (`OWNER`/`ADMIN`). Approvals (`PATCH /groups/:id/join-request/:requestId/approve`) atomically delete the pending request and insert the member while respecting `memberLimit`.
- **Multi-Scope Discovery & Filtering (`Advanced Search` — Minor Module, 1 pt):**
  - Unified `GET /groups` endpoint supporting `mine`, `pending`, and `discover` scopes, dynamic `type` filtering, case-insensitive substring `search`, chronological `sort` (`newest`/`oldest`), and offset pagination (`take`/`skip`) with metadata.
- **Group Chat Message History (Cursor Pagination):**
  - `GET /groups/:id/messages` serves member-only chat history ordered ascending, with cursor-based pagination (`before`, `limit` up to 100, default 30) returning `hasMore` and `nextCursor` so new messages inserted between pages never shift cursors or duplicate rows.
- **Shared Resources Vault (`File Upload & Management System` — Minor Module, 1 pt):**
  - Supports `NOTE` entries (up to 10,000 characters), `LINK` entries (`https://`-only URLs), and `FILE` uploads via Multer (5 MB max: `PDF`, `PNG`, `JPEG`, `WEBP`, `TXT`, `MD`).
  - Organizes resources by category (`TUTORIAL`, `EXERCISE`, `DOCUMENTATION`, `OTHER`) with `?type=` and `?category=` query filtering.
  - Enforces author-or-moderator permissions (`OWNER` / `ADMIN` or creator) on `PATCH` and `DELETE`, locks `content` edits on `FILE` resources, and supports `description: null` to clear descriptions.
  - **Protected Downloads & Cleanup:** `GET /groups/:id/resources/:resourceId/file` verifies disk availability and responds with `Content-Disposition: attachment` (sanitized UTF-8 filename) and `X-Content-Type-Options: nosniff`. Uses `cleanupFileOnError` for failed uploads, unlinks files after DB deletion in `deleteResource`, and cascades physical file cleanup when deleting a group (`ENOENT`-safe).
- **Schema-First Validation, Error Handling & Testability:**
  - Centralized Zod middleware (`src/middleware/validate.js`) validating `params`, `query`, and `body` payloads with structured field-level errors, paired with Prisma (`P2025`) and `multer.MulterError` handling.
  - Express app configuration is separated into `src/app.js` while `src/server.js` owns port binding so Supertest can test the API directly.

## Project Structure

```text
group-service/
├── prisma/
│   └── schema.prisma               # PostgreSQL models, enums, unique & cascade relations
├── src/
│   ├── appRouter/
│   │   └── appRouter.js            # Route definitions, auth gate, RBAC, Multer & Zod bindings
│   ├── controller/
│   │   ├── controll_groups.js      # Group CRUD & discovery
│   │   ├── controll_members.js     # Member listing, role updates & removal/leave
│   │   ├── controll_messages.js    # Group message history & cursor pagination
│   │   ├── controll_requests.js    # Instant join, team join requests & approvals/rejections
│   │   └── controll_resources.js   # NOTE/LINK/FILE CRUD, upload handling & safe downloads
│   ├── middleware/
│   │   ├── auth.js                 # B1-aligned Bearer JWT verification & req.user extraction
│   │   ├── healthcheck.js          # Service & database liveness check
│   │   ├── multer_config.js        # Multer disk storage, MIME/size limits & cleanupFileOnError
│   │   ├── requireRole.js          # Group membership & role-based authorization gate
│   │   └── validate.js             # Reusable Zod validation middleware (body, params, query)
│   ├── utils/
│   │   ├── AppError.js             # Custom application error & centralized error handler
│   │   └── utils.js                # Shared utilities (fetchProfiles with idField & fallback)
│   ├── ZODSchema/
│   │   └── sch_groups.js           # Zod schemas for groups, updates, roles, IDs, messages & resources
│   ├── app.js                      # Express app, routes & global JSON/Multer error handler
│   ├── db.js                       # Singleton PrismaClient instance
│   └── server.js                   # Entry point binding HTTP listener
├── tests/
│   ├── groups.test.js              # Automated integration, RBAC, concurrency & cleanup suite
│   └── messages.test.js            # Message history, cursor pagination & cascade delete suite
├── uploads/
│   └── resources/                  # Private disk storage for uploaded FILE resources
├── .env.example                    # Environment variable template
├── docker-compose.yml              # PostgreSQL 17 container definition
└── package.json                    # ES Module configuration, scripts, and dependencies
```

## Database Schema

```mermaid
erDiagram
    Group ||--o{ member : "has"
    Group ||--o{ join_team : "receives"
    Group ||--o{ message : "contains"
    Group ||--o{ resources : "stores"

    Group {
        Int id PK
        String name
        GroupType type "general | team"
        String description
        CampusName campus "Rabat | Tetouan | Benguerir | Khouribga"
        Int memberLimit "2-6 for team, null for general"
        Int ownerID
        DateTime createdAt
    }

    member {
        Int id PK
        Int groupID FK
        Int userID
        MemberRole role "OWNER | ADMIN | MEMBER"
        DateTime joinedAt
    }

    join_team {
        Int id PK
        Int groupID FK
        Int userID
        DateTime requestedAt
    }

    message {
        Int id PK
        Int groupID FK
        Int senderID
        String content
        DateTime createdAt
    }

    resources {
        Int id PK
        Int groupID FK
        Int addedBy
        ResourceType type "NOTE | LINK | FILE"
        ResourceCategory category "TUTORIAL | EXERCISE | DOCUMENTATION | OTHER"
        String title
        String description
        String content "text, URL, or disk path"
        String fileName "nullable (FILE only)"
        String mimeType "nullable (FILE only)"
        Int fileSize "nullable (FILE only)"
        DateTime createdAt
    }
```

> **Note:** `join_team` acts as a self-cleaning pending queue with a unique `[groupID, userID]` constraint—rows are inserted upon request and deleted upon approval or rejection. The `message` table stores group chat messages with `onDelete: Cascade` relations and powers `GET /groups/:id/messages`.

## Local Setup & Running with Docker

### Prerequisites

- **Node.js** `v18+` (required for native `--watch` mode in `npm run dev` and `node:test`)
- **Docker** & **Docker Compose**

### 1. Configure Environment Variables

Navigate to the service directory and create your `.env` file from `.env.example`:

```bash
cd backend/group-service
cp .env.example .env
```

Update `.env` with your local database credentials and shared JWT secret:

```env
# PostgreSQL Docker Configuration
POSTGRES_USER=transcendence_user
POSTGRES_PASSWORD=pwd
POSTGRES_DB=db-name
POSTGRES_PORT=5432
DATABASE_PATH=path/to/db

# Prisma Database Connection
DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:${POSTGRES_PORT}/${POSTGRES_DB}?schema=public"

# Authentication
JWT_SECRET="secret"
```

### 2. Start PostgreSQL & Sync Prisma Schema

```bash
# 1. Install dependencies
npm install

# 2. Start the PostgreSQL 17 container
docker compose up -d

# 3. Push the Prisma schema to the database & generate the client
npx prisma db push
```

### 3. Run the Server

```bash
# Development mode (auto-reloads on file changes)
npm run dev

# Production mode
npm start
```

## API Endpoints Reference

All `/groups` routes require an `Authorization: Bearer <token>` header matching the B1 JWT contract.

### Health, Groups, Membership, Join Requests & Messages

| Method | Endpoint | Auth / Role | Parameters / Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | None | Verifies server and PostgreSQL liveness. |
| `POST` | `/groups` | JWT User | **Body:** `name`, `type` (`general`\|`team`), `description?`, `memberLimit?` (`2–6` for `team` only) | Creates a study group using JWT `campus` and assigns creator as `OWNER`. |
| `GET` | `/groups` | JWT User | **Query:** `scope` (`mine`\|`pending`\|`discover`), `page?`, `type?`, `search?`, `sort?` (`oldest`) | Retrieves paginated study groups (4/page) with campus isolation on `team` groups. |
| `GET` | `/groups/:id` | Group Member | **Path:** `id` | Fetches group details for active group members. |
| `PATCH` | `/groups/:id` | Group `OWNER` | **Path:** `id` · **Body:** `name?`, `description?` (nullable) | Updates `name` and/or `description` on `general` groups (blocked for `team` groups). |
| `DELETE` | `/groups/:id` | Group `OWNER` | **Path:** `id` | Deletes a group, cascades DB rows, and unlinks attached `FILE` uploads from disk. |
| `POST` | `/groups/:id/join` | JWT User | **Path:** `id` | Instantly joins a `general` group as `MEMBER`. |
| `POST` | `/groups/:id/join-request` | Same-Campus User | **Path:** `id` | Inserts a pending request row into `join_team` for a same-campus `team` group. |
| `GET` | `/groups/:id/members` | Group Member | **Path:** `id` | Lists group members enriched with B1 user profiles (with fallback). |
| `PATCH` | `/groups/:id/members/:memberId/role` | Group `OWNER` | **Path:** `id`, `memberId` · **Body:** `role` (`ADMIN`\|`MEMBER`) | Promotes a `MEMBER` to `ADMIN` or demotes an `ADMIN` to `MEMBER` within per-group admin caps. |
| `DELETE` | `/groups/:id/members/:memberId` | Group Member | **Path:** `id`, `memberId` | Allows `ADMIN`/`MEMBER` self-leave, or lets `OWNER`/`ADMIN` remove lower-ranked members. |
| `GET` | `/groups/:id/join-request` | `OWNER` / `ADMIN` | **Path:** `id` | Lists pending rows in `join_team` for a `team` group enriched with B1 profiles. |
| `PATCH` | `/groups/:id/join-request/:requestId/approve` | `OWNER` / `ADMIN` | **Path:** `id`, `requestId` | Atomically deletes the `join_team` row and inserts the user into `member` as `MEMBER`. |
| `PATCH` | `/groups/:id/join-request/:requestId/reject` | `OWNER` / `ADMIN` | **Path:** `id`, `requestId` | Deletes the pending join request row from `join_team`. |
| `GET` | `/groups/:id/messages` | Group Member | **Path:** `id` · **Query:** `limit?` (1–100, default 30), `before?` | Fetches group message history ordered ascending with cursor pagination (`hasMore`, `nextCursor`). |

### Resources Vault

| Method | Endpoint | Auth / Role | Parameters / Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/groups/:id/resources` | Group Member | **Path:** `id` · **Body:** `type` (`NOTE`\|`LINK`), `category`, `title`, `description?`, `content` | Creates a `NOTE` (max 10,000 chars) or `LINK` (`https://`-only URL) resource. |
| `POST` | `/groups/:id/resources/file` | Group Member | **Path:** `id` · **Multipart:** `file` (max 5 MB), `category`, `title`, `description?` | Uploads a `FILE` resource to private disk storage; auto-deletes orphan file on error. |
| `GET` | `/groups/:id/resources` | Group Member | **Path:** `id` · **Query:** `type?`, `category?` | Lists group resources enriched with uploader profiles from B1 (`ProfilesLoaded`). |
| `GET` | `/groups/:id/resources/:resourceId/file` | Group Member | **Path:** `id`, `resourceId` | Downloads a `FILE` resource with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. |
| `PATCH` | `/groups/:id/resources/:resourceId` | Author / `OWNER` / `ADMIN` | **Path:** `id`, `resourceId` · **Body:** `category?`, `title?`, `description?`, `content?` | Updates metadata or content (`content` blocked for `FILE`; `LINK` requires `https://`; `NOTE` max 10,000 chars). |
| `DELETE` | `/groups/:id/resources/:resourceId` | Author / `OWNER` / `ADMIN` | **Path:** `id`, `resourceId` | Deletes the DB record first, then performs best-effort `unlink()` for `FILE` resources. |

## Testing & Verification Guide

### 1. Automated Integration & Stress Suite

Run the full `node:test` + `supertest` suite from `backend/group-service/`:

```bash
npm test
```

The test suite covers both `tests/groups.test.js` and `tests/messages.test.js`:

- **Auth & Server Guardrails:** Missing/malformed/expired/tampered JWTs (`NOT_AUTHENTICATED`, `TOKEN_INVALID`, `TOKEN_EXPIRED`), malformed JSON payloads, and unknown routes.
- **Groups, Membership & Isolation:** Campus isolation, pagination/search/sort, discovery exclusions, role hierarchy & admin caps, self-leave/kick, and cross-group ID mismatch (`404`).
- **Concurrency & Race Conditions:** Simultaneous join-request approvals against `memberLimit`, concurrent admin promotions, and parallel resource read/write bursts.
- **Message History & Pagination (`tests/messages.test.js`):** Member-only access (`OWNER`, `ADMIN`, `MEMBER`), `limit` & `before` validation, empty groups, cursor pagination without duplicates or shifting when new messages arrive, cross-group isolation, and cascade deletion on `DELETE /groups/:id`.
- **Resources Vault & Disk Cleanup:** `NOTE` / `LINK` / `FILE` CRUD, `https://`-only link validation, `FILE` content edit lock, Multer size/type rejections, `X-Content-Type-Options: nosniff` + `Content-Disposition: attachment` headers, orphan cleanup on error, resource file deletion, and cascading disk cleanup on `DELETE /groups/:id` (including `ENOENT` tolerance).
- **B1 Fallback:** Stubbed `globalThis.fetch` verifying both `ProfilesLoaded: true` (including `"Unknown user"` fallback for missing IDs) and `ProfilesLoaded: false` when B1 fails.

To run a single section with Node's test filter:

```bash
node --env-file=.env --test --test-name-pattern="15. File Resources" tests/groups.test.js
```

### 2. Generate a Local Test JWT

To test endpoints independently without running the B1 authentication service, generate a signed token matching the B1 signing contract using your `.env` `JWT_SECRET`:

```bash
node -e '
import("dotenv/config").then(async () => {
  const { default: jwt } = await import("jsonwebtoken");
  const token = jwt.sign(
    { sub: "12", campus: "Rabat" },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: "user-service",
      audience: "ft-transcendence-services",
      expiresIn: "24h",
    }
  );
  console.log("\nBearer Token:\n" + token + "\n");
});
'
```

### 3. Manual Smoke Checks

- **Live B1 Integration:** Hit `GET /groups/:id/members` and `GET /groups/:id/resources` once with B1 running (`ProfilesLoaded: true`) and once stopped (`200 OK`, `ProfilesLoaded: false`).
- **Clean Disk Check:** Run `ls -la uploads/resources` after `npm test` to confirm no leftover test files remain on disk.