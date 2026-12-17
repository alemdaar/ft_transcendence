import "dotenv/config";
import app from "./app";
import { port } from "./config/runtime";
import { cleanupAuthData } from "./services/cleanup.service";
import { processAccountDeletionJobs } from "./services/account-deletion.service";
import { createServer } from "node:http";
import { createSocketServer } from "./socket";

const httpServer = createServer(app);

app.locals.io = createSocketServer(httpServer);

httpServer.listen(port, () => {
    console.log(`User service running on port ${port}`);
});

setInterval(() => {
    cleanupAuthData().catch(error => {
        console.error("Authentication cleanup failed:", error);
    });
}, 5 * 60 * 1000);

function runDeletionWorker() {
    processAccountDeletionJobs().catch(error => {
        console.error("Account deletion worker failed:", error);
    });
}

// Wake the worker after a new accepted request, recover jobs on startup and retry every minute.
app.locals.runDeletionWorker = runDeletionWorker;
runDeletionWorker();
setInterval(runDeletionWorker, 60_000);
