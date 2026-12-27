# Frontend

Keep the existing structure:

- `pages`: route screens and page composition.
- `components`: small UI pieces grouped by feature.
- `hooks`: loading data and managing screen state.
- `services`: authenticated API requests.
- `context`: current account state.
- `utils`: shared data formatting and permissions.
- `tests`: automated checks for frontend components, API calls, and routing.

Run the frontend and user-service together using the [root quick start](../../README.md). To run just the frontend, use `npm run dev` in this directory.

Validate changes with `npm test`, `npm run lint`, and `npm run build`.

Group announcements/chat/resources and video calls are marked **Coming soon**. Their controls send no requests until their endpoints are provided.
