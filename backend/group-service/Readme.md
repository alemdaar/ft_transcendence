# StudyPeer — Group Service (`B2`)

![Node.js](https://img.shields.io/badge/Node.js-ESM-339933?style=flat-square&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.2.1-000000?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_ORM-6.19.3-2D3748?style=flat-square&logo=prisma&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4.6.5-3E67B1?style=flat-square&logo=zod&logoColor=white)
![JWT](https://img.shields.io/badge/Auth-Stateless_JWT-000000?style=flat-square&logo=jsonwebtokens&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)

> **Location:** `ft_transcendence/backend/group-service`
>
> **Service Role:** B2 Microservice — Study Communities, Campus Isolation & Membership Workflows

The **Group Service** is an isolated backend microservice within the **StudyPeer** (`ft_transcendence`) ecosystem. It manages study group lifecycles across two community tiers (`general` and `team`), enforces campus-level visibility boundaries (`Rabat`, `Tetouan`, `Benguerir`, `Khouribga`), orchestrates atomic join-request approval workflows and role-based member management, and enriches membership data via fault-tolerant inter-service communication with the **Users Service (`B1`)**.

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
│  Client / Postman  │                           │  Express 5 · Zod · Prisma ORM    │
│                    │ ◀──────────────────────── │                                  │
└────────────────────┘        JSON + Meta        └───────────┬──────────────────────┘
                                                             │
                                     ┌───────────────────────┴───────────────────────┐
                                     │                                               │
                                     ▼                                               ▼
                     ┌───────────────────────────────┐               ┌───────────────────────────────┐
                     │   PostgreSQL 17 (postgres-b2) │               │      Users Service (B1)       │
                     │       groups_database         │               │   POST /users/batch           │
                     │   Dedicated Service Storage   │               │   (Graceful Fallback Enabled) │
                     └───────────────────────────────┘               └───────────────────────────────┘
```

- **Database-per-Service Isolation:** Owns its dedicated PostgreSQL 17 instance (`groups_database`) managed via Prisma ORM migrations and cascade deletion rules.
- **Stateless JWT Verification:** Authenticates incoming requests locally via `JWTauth.js` using a shared `JWT_SECRET`. Extracts `sub` (42 student user ID) and `campus` directly from verified token claims without synchronous database or auth-service round-trips.
- **Fault-Tolerant Profile Enrichment:** Endpoints returning user lists (`GET /groups/:id/members` and `GET /groups/:id/join-request`) batch-fetch user profiles from the B1 Users Service (`POST http://localhost:3000/users/batch`). If B1 is unreachable or returns missing records, the service degrades gracefully (`ProfilesLoaded: false` or `"Unknown user"` fallback) rather than failing the request.

## Engineering Highlights & Implemented Modules

- **Dual-Tier Study Communities (`Organization` — Major Module):**
  - **`general` groups:** Campus-wide open study hubs with instant membership (`POST /groups/:id/join`), owner-editable details (`PATCH /groups/:id`), and no capacity cap.
  - **`team` groups:** Restricted squads requiring `memberLimit` (`2–6` members), strict same-campus visibility/join isolation, and owner/admin-moderated join requests.
- **Multi-Scope Discovery & Filtering (`Advanced Search` — Minor Module):**
  - Unified `GET /groups` endpoint supporting `mine`, `pending`, and `discover` scopes, dynamic `type` filtering, case-insensitive substring `search`, chronological `sort` (`newest`/`oldest`), and offset pagination (`take`/`skip`) with metadata.
- **Role-Based Access Control & Atomic Transactions (`Advanced Permissions` — Major Module):**
  - **Role Promotion & Admin Caps:** Group owners can promote members to `ADMIN` or demote them to `MEMBER` (`PATCH /groups/:id/members/:memberId/role`), guarded by row-level `FOR UPDATE` locks enforcing per-group admin limits (`1` for `team`, `3` for `general`).
  - **Hierarchical Member Removal & Self-Leave:** Unified `DELETE /groups/:id/members/:memberId` endpoint supporting self-leave (`ADMIN`/`MEMBER`) and moderation kicks (`OWNER` can remove `ADMIN`/`MEMBER`; `ADMIN` can remove `MEMBER` only), while blocking `OWNER` self-leave.
  - **Atomic Membership Approvals:** Owner/admin approval endpoints (`PATCH /groups/:id/join-request/:requestId/approve`) use Prisma `$transaction` with `FOR UPDATE` row locking to delete the pending join request and insert the member atomically while enforcing `memberLimit`.
- **Schema-First Validation & Error Handling:**
  - Centralized Zod middleware (`validate.js`) validating `params`, `query`, and `body` payloads with structured field-level error reporting before database execution, paired with Prisma error code handling (`P2025`).

## Project Structure

```text
group-service/
├── prisma/
│   └── schema.prisma             # PostgreSQL models, enums, and cascade relations
├── src/
│   ├── appRouter/
│   │   └── appRouter.js          # Route definitions, auth gate, RBAC, and Zod bindings
│   ├── controller/
│   │   ├── control_groups.js     # Group CRUD, discovery, member listing, role updates & removal
│   │   ├── healthcheck.js        # Service & database liveness check
│   │   └── joinGroup.js          # Instant join, team join requests, and approvals/rejections
│   ├── middleware/
│   │   ├── JWTauth.js            # Bearer token verification & req.user extraction
│   │   ├── requireRole.js        # Group membership & role-based authorization gate
│   │   └── validate.js           # Reusable Zod validation middleware (body, params, query)
│   ├── utils/
│   │   └── AppError.js           # Custom application error & centralized error handler
│   ├── ZODSchema/
│   │   └── GroupSchema.js        # Schemas & refinements for groups, updates, roles, IDs & pagination
│   ├── db.js                     # Singleton PrismaClient instance
│   └── server.js                 # Express application entry point
├── .env.example                  # Environment variable template
├── docker-compose.yml            # PostgreSQL 17 container definition
└── package.json                  # ES Module configuration, scripts, and dependencies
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
        String title
        String description
        String content
        DateTime createdAt
    }
```

> **Note:** `join_team` acts as a self-cleaning pending queue—rows are inserted upon request and deleted upon approval or rejection. `message` and `resources` tables are provisioned in `schema.prisma` with `onDelete: Cascade` relations ready for upcoming real-time chat and resource-vault endpoints.

## Local Setup & Running with Docker

### Prerequisites

- **Node.js** `v18+` (required for native `--watch` mode in `npm run dev`)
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
POSTGRES_USER=your_db_user
POSTGRES_PASSWORD=your_db_password
POSTGRES_DB=groupsDB
POSTGRES_PORT=5432
DATABASE_PATH=your_path_to_your_database_volume

# Prisma Database Connection
DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:${POSTGRES_PORT}/${POSTGRES_DB}?schema=public"

# Authentication
JWT_SECRET="your_shared_jwt_secret"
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

All `/groups` routes require an `Authorization: Bearer <token>` header.

| Method | Endpoint | Auth / Role | Parameters / Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | None | Verifies server and PostgreSQL liveness. |
| `POST` | `/groups` | JWT User | **Body:** `name`, `type` (`general`\|`team`), `description?`, `memberLimit?` (`2–6` for `team` only) | Creates a study group using JWT `campus` and assigns creator as `OWNER`. |
| `GET` | `/groups` | JWT User | **Query:** `scope` (`mine`\|`pending`\|`discover`), `page?`, `type?`, `search?`, `sort?` (`oldest`) | Retrieves paginated study groups (4/page) with campus isolation on `team` groups. |
| `GET` | `/groups/:id` | Group Member | **Path:** `id` | Fetches group details for active group members. |
| `PATCH` | `/groups/:id` | Group `OWNER` | **Path:** `id` · **Body:** `name?`, `description?` | Updates `name` and/or `description` on `general` groups (blocked for `team` groups). |
| `DELETE` | `/groups/:id` | Group `OWNER` | **Path:** `id` | Deletes a group and cascades deletion to members and pending requests. |
| `POST` | `/groups/:id/join` | JWT User | **Path:** `id` | Instantly joins a `general` group as `MEMBER`. |
| `POST` | `/groups/:id/join-request` | Same-Campus User | **Path:** `id` | Inserts a pending request row into `join_team` for a same-campus `team` group. |
| `GET` | `/groups/:id/members` | Group Member | **Path:** `id` | Lists group members enriched with B1 user profiles (with fallback). |
| `PATCH` | `/groups/:id/members/:memberId/role` | Group `OWNER` | **Path:** `id`, `memberId` · **Body:** `role` (`ADMIN`\|`MEMBER`) | Promotes a `MEMBER` to `ADMIN` or demotes an `ADMIN` to `MEMBER` within per-group admin caps. |
| `DELETE` | `/groups/:id/members/:memberId` | Group Member | **Path:** `id`, `memberId` | Allows `ADMIN`/`MEMBER` self-leave, or lets `OWNER`/`ADMIN` remove lower-ranked members. |
| `GET` | `/groups/:id/join-request` | `OWNER` / `ADMIN` | **Path:** `id` | Lists pending rows in `join_team` for a `team` group enriched with B1 profiles. |
| `PATCH` | `/groups/:id/join-request/:requestId/approve` | `OWNER` / `ADMIN` | **Path:** `id`, `requestId` | Atomically deletes the `join_team` row and inserts the user into `member` as `MEMBER`. |
| `PATCH` | `/groups/:id/join-request/:requestId/reject` | `OWNER` / `ADMIN` | **Path:** `id`, `requestId` | Deletes the pending join request row from `join_team`. |

## Testing & Verification Guide

### 1. Generate a Local Test JWT

To test endpoints independently without running the B1 authentication service, generate a signed token matching the expected JWT payload (`sub` and `campus`) using your `.env` `JWT_SECRET`:

```bash
node -e '
import("dotenv/config").then(async () => {
  const { default: jwt } = await import("jsonwebtoken");
  const token = jwt.sign(
    { sub: "12", campus: "Rabat" },
    process.env.JWT_SECRET,
    { expiresIn: "24h" }
  );
  console.log("\nBearer Token:\n" + token + "\n");
});
'
```

### 2. Recommended Edge-Case Test Matrix

- **Campus Isolation:** Sign a second JWT with `"campus": "Tetouan"` and verify `GET /groups?scope=discover&type=team` and `POST /groups/:id/join-request` block access (`403`) to `Rabat` team groups while permitting `Rabat` general groups.
- **Role Hierarchy & Admin Caps:** Verify only `OWNER` can promote/demote roles (`PATCH /groups/:id/members/:memberId/role`), admin counts cap at `1` (`team`) and `3` (`general`), and `ADMIN`s can approve/reject requests or kick `MEMBER`s without being able to kick `OWNER` or peer `ADMIN`s.
- **Capacity Enforcement:** Create a `team` group with `"memberLimit": 2`, approve one join request, and verify subsequent join requests or concurrent approvals return `409 Conflict`.
- **Input & Param Guardrails:** Send non-numeric IDs (`/groups/abc`), negative pages (`/groups?scope=discover&page=-1`), or a `memberLimit` on a `general` group to verify Zod `400` validation responses.
- **Graceful B1 Degradation:** Stop the B1 Users service and call `GET /groups/:id/members` to confirm the endpoint still returns `200 OK` with `"ProfilesLoaded": false`.