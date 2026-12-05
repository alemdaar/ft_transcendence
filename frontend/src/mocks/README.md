# Frontend testing

All test-only files live here. Normal mode (`npm run dev`) uses the real services.

```powershell
npm run dev:mock
```

Open `http://localhost:5192`. This preview uses fake authentication and group data, plus the Study Requests demo. It does not call the backend or change a real database.

- `/study-request`: requests and the existing Student One / Student Two selector.
- `/sessions/104`: online chat and future video UI.
- `/sessions/105`: proposed meetup and arrival actions.
- `/groups/7`: group members, roles, join requests, and future workspace tabs.

Group management uses the sample owner (user 65). Study Requests uses the selected demo student. Restart the preview to reset groups; use **Reset study data** to reset requests and messages.

Mock email verification uses `123456`; no email is sent. The group fixture covers members and join requests. Creating, deleting, or joining groups must be tested against the real service.

To test on-site approval, select **Student One** and propose a spot and time for **Minishell study meetup**. The helper opens a waiting screen. Select **Student Two**, open **My Activity → My Requests → Review proposal**: **Accept proposal** starts the session; **Decline proposal** reopens the request. My Activity refreshes every 10 seconds while visible. Online claims still start immediately.

`npm test` runs all automated tests from `mocks/tests`. `study-token` remains the optional manual JWT test mode enabled through `.env.localdev`.

Features marked **Coming soon** have no network actions. Add their real services only after receiving the endpoints.
