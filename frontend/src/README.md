# Frontend

Keep the existing structure:

- `pages`: route screens and page composition.
- `components`: small UI pieces grouped by feature.
- `hooks`: loading data and managing screen state.
- `services`: authenticated API requests.
- `context`: current account state.
- `utils`: shared data formatting and permissions.
- `mocks`: all demo data, preview servers, and automated tests.

Run the real frontend with `npm run dev` (backend services required).
Run the isolated preview with `npm run dev:mock`, then open `http://localhost:5192`.
See [mock instructions](mocks/README.md) for sample sessions and groups.

Validate changes with `npm test`, `npm run lint`, and `npm run build`.

Group announcements/chat/resources and video calls are marked **Coming soon**. Their controls send no requests until their endpoints are provided.
