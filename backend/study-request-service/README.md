# B3: Study Requests Service (quick start)

This service handles study requests: posting, claiming, the session hub, chat and video calls (online via MiroTalk P2P), meetup buttons (in-site), and gamification (XP, levels, badges, and leaderboard).

**Stack:** Node.js, Express, Prisma 6, PostgreSQL, zod, jsonwebtoken, MiroTalk P2P.

You run the Node server on your machine. Docker is used for the database and MiroTalk P2P.

---

## What you need

- Node.js 20 or newer
- Docker
- Git (to clone MiroTalk P2P)
- A `JWT_SECRET` that the whole team shares (see the `.env` step)
- B1 running locally (for user profiles and avatars, e.g. `http://localhost:3001`)

---

## Run it

**1. Install the packages**

```bash
npm install
```

**2. Create a `.env` file** in this folder. Do not commit it. Add `.env` and `pgdata` to `.gitignore`.

```dotenv
POSTGRES_USER="admin"
POSTGRES_PASSWORD="mysecretpassword"
POSTGRES_DB="study_hub"
HOST_DATA_PATH=./pgdata
DB_PORT=2450
DATABASE_URL=postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:${DB_PORT}/${POSTGRES_DB}?schema=public
JWT_SECRET=choose-a-long-random-dev-secret-32-chars-min
PORT=3005
MIROTALK_BASE_URL=http://localhost:3000
AVATAR_BASE_URL=http://localhost:3001
```

| Variable | What it is |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | the database user, password and name. Docker reads them to create the database |
| `HOST_DATA_PATH` | a folder on your machine where the database files are saved |
| `DB_PORT` | the host port mapped to PostgreSQL's port `5432` |
| `DATABASE_URL` | how the server connects. It must use the same user, password, name and `DB_PORT` as above |
| `JWT_SECRET` | the secret used to sign and check tokens (32 characters or more). Must match B1's |
| `PORT` | the port of this server (`3005`, so it does not clash with MiroTalk on `3000`) |
| `MIROTALK_BASE_URL` | browser URL of the MiroTalk P2P service (no trailing slash) |
| `AVATAR_BASE_URL` | browser URL of B1 where `/auth/avatars/...` is served (no trailing slash) |

**3. Start the database.** This is the `docker-compose.yml` in this folder:

```yaml
services:
  postgres:
    image: postgres:15
    container_name: studyreq-db
    restart: always
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports:
      - "${DB_PORT}:5432"
    volumes:
      - ${HOST_DATA_PATH}:/var/lib/postgresql/data
```

```bash
docker compose up -d
```

Docker reads the variables from `.env` by itself. If one is missing, compose fails with an error.

**4. Create the tables**

```bash
npx prisma generate
npx prisma db push
```

**5. Start the server**

```bash
npm run dev
```

**6. Start MiroTalk P2P** *(needed only for online video calls)*

```bash
git clone [https://github.com/miroslavpejic85/mirotalk.git](https://github.com/miroslavpejic85/mirotalk.git)
cd mirotalk
cp .env.template .env
cp docker-compose.template.yml docker-compose.yml
```

Update only these keys in MiroTalk's `.env` (keep `PORT=3000`, `HOST_PROTECTED=false`, and `HOST_USER_AUTH=false`):

```dotenv
JWT_KEY=<run: openssl rand -hex 32>
API_KEY_SECRET=<run: openssl rand -hex 32>
ROOM_MAX_PARTICIPANTS=2
SHOW_ACTIVE_ROOMS=false
LOBBY_ENABLED=false
ROOM_BAN_ENABLED=false
BREAKOUT_ROOMS_ENABLED=false
STATS_ENABLED=false
PWA_ENABLED=false
```

*(For calls across different networks, keep `TURN_SERVER_ENABLED=true` and replace the sample `TURN_SERVER_*` values with your own free credentials from Metered.)*

Then run it:

```bash
docker compose up -d
```

**7. Check it works.** Build a token (see "Get a token"), then:

```bash
API=http://localhost:3005
TOKEN=paste-your-token-here
curl -i $API/peer-request -H "Authorization: Bearer $TOKEN"
```

You should get `200` and `{"succes":[]}`.

---

## Get a token

Build a test token on **jwt.io**. `auth.js` strictly checks the algorithm, `iss`, and `aud` (wrong `aud` returns `401 TOKEN_INVALID`), and converts `sub` to a number.

1. Open [jwt.io](https://jwt.io) and go to the encoder.
2. Algorithm: `HS256`.
3. Payload (`sub` is the user id as a string; change it for a second user):

```json
{
    "sub": "7",
    "campus": "Tétouan",
    "version": 0,
    "exp": 1893456000,
    "iss": "user-service",
    "aud": "ft-transcendence-services"
}
```

4. Secret: the same value as `JWT_SECRET` in your `.env`.
5. Copy the token and send it in the header on every request:

```text
Authorization: Bearer <token>
```

---

## Endpoints

Every endpoint requires the Bearer token. Pay close attention to which ID each route takes:
- `/peer-request/.../:id` takes the **post ID** (`StudentRequest.id`).
- `/sessions/:id/...` takes the **session ID** (`StudySession.id`, returned as `session_id` by `POST /peer-request/:id/claim`).
- `/gamification/users/:id` takes the **user ID**.

| Method | Path | ID | Who | Notes |
|---|---|---|---|---|
| `POST` | `/peer-request` | — | any user | create a post (body below) |
| `GET` | `/peer-request` | — | any user | the feed: open posts, never your own |
| `GET` | `/peer-request/:id` | post | any user | details of one post |
| `POST` | `/peer-request/:id/claim` | post | any user except asker | claim an open post; returns `session_id`. In-site needs a body (below) |
| `GET` | `/peer-request/myactivity/mine` | — | you | your posts (includes `session.id` if claimed) |
| `GET` | `/peer-request/myactivity/claimed` | — | you | posts you claimed/pending (includes `session.id`) |
| `PATCH` | `/peer-request/myactivity/:id` | post | asker, while `open` | edit `topic` and `description` |
| `DELETE` | `/peer-request/myactivity/:id` | post | asker, while `open` | delete the post |
| `GET` | `/sessions/:id` | session | asker or helper | session hub info + B1 profiles |
| `POST` | `/sessions/:id/completed` | session | asker | mark done; awards +10 XP and checks badges for the helper |
| `POST` | `/sessions/:id/leaveit` | session | asker or helper | deletes the session and reopens the post (`helper` cannot cancel while `pending`) |
| `GET` | `/sessions/:id/messages` | session | asker or helper | **online & `claimed` only.** Saved messages |
| `POST` | `/sessions/:id/messages` | session | asker or helper | **online & `claimed` only.** Send a message (body below) |
| `POST` | `/sessions/:id/join` | session | asker or helper | **online & `claimed` only.** Returns `{ "meetingUrl": "..." }` for MiroTalk P2P |
| `POST` | `/sessions/:id/accept` | session | asker | **in-site only.** Accept the helper's plan (`pending` → `claimed`) |
| `POST` | `/sessions/:id/on-the-way` | session | asker or helper | **in-site & `claimed` only.** Set your flag |
| `POST` | `/sessions/:id/arrived` | session | asker or helper | **in-site & `claimed` only.** Requires `on-the-way` first |
| `GET` | `/gamification/users/:id` | user | any user | user XP, level progress, and earned badges |
| `GET` | `/gamification/leaderboard` | — | any user | top 10 helpers ordered by total XP (with B1 profile info) |

**Post status:**

```text
online:   open --claim--> claimed --completed--> completed
in-site:  open --claim--> pending --accept--> claimed --completed--> completed
leaveit:  pending or claimed --leaveit--> open (deletes StudySession, meetup, and messages)
```

**Gamification rules:** `10 XP` per completed session (awarded to the helper).
- **Levels:** Newcomer (`0`), Contributor (`50`), Knowledge Sharer (`150`), Mentor (`300`), Expert Mentor (`500`), Community Champion (`750`), Grandmaster (`1000`).
- **Badges:** First Impact (`1`), Helping Hand (`5`), Knowledge Sharer (`10`), Peer Mentor (`25`), Campus Hero (`50`), The Legend (`100`).

**Bodies**

Create a post:

```json
{ "topic": "C pointers", "description": "need help with pointers", "mode": "online" }
```

Claim an in-site post (an online claim has no body):

```json
{ "specificSpot": "Library, 2nd floor", "meetTime": "14:00" }
```

Send a message:

```json
{ "msg": "hello" }
```

---

## Try it

### Automated tests

With the database running and `JWT_SECRET` set:

```bash
npm test                                  # starts src/server.js on TEST_PORT (default 3005)
API_URL=http://localhost:3005 npm test    # run against a server that is already running
```

### Manual curl flow

Use two tokens from jwt.io with different `sub` values: `TOKEN_A` (`"42"`) is the asker, `TOKEN_B` (`"43"`) is the helper.

```bash
API=http://localhost:3005
TOKEN_A=paste-the-token-with-sub-42
TOKEN_B=paste-the-token-with-sub-43

# A creates an online post (copy the returned post id into POST_ID)
curl -X POST $API/peer-request -H "Authorization: Bearer $TOKEN_A" \
  -H "Content-Type: application/json" \
  -d '{"topic":"C pointers","description":"need help with pointers","mode":"online"}'

POST_ID=1

# B claims the post (copy the returned session_id into SESSION_ID — it differs from POST_ID)
curl -X POST $API/peer-request/$POST_ID/claim -H "Authorization: Bearer $TOKEN_B"

SESSION_ID=1

# B sends a message in the session (note the key is "msg", not "text")
curl -X POST $API/sessions/$SESSION_ID/messages -H "Authorization: Bearer $TOKEN_B" \
  -H "Content-Type: application/json" \
  -d '{"msg":"hello"}'

# A (or B) gets the shared MiroTalk P2P room link
curl -X POST $API/sessions/$SESSION_ID/join -H "Authorization: Bearer $TOKEN_A"

# A completes the session (awards +10 XP and checks badges for helper 43)
curl -X POST $API/sessions/$SESSION_ID/completed -H "Authorization: Bearer $TOKEN_A"

# Check helper 43's gamification stats and the leaderboard
curl -i $API/gamification/users/43 -H "Authorization: Bearer $TOKEN_A"
curl -i $API/gamification/leaderboard -H "Authorization: Bearer $TOKEN_A"
```

---

## Useful commands

```bash
docker compose ps                 # is the database running?
docker compose logs -f postgres   # database logs
docker compose down               # stop the database (the data stays)
npx prisma studio                 # look at the tables in the browser
npx prisma db push --force-reset  # DELETE everything and recreate the tables (dev only)
```

To delete the database files completely: `docker compose down`, then `sudo rm -rf ./pgdata`.

---

## Not done yet

- Real-time updates (WebSocket): the frontend reloads with the GET endpoints.