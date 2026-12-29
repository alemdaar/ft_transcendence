import express from "express";
import authRouter from "./routes/auth.routes";
import usersRouter from "./routes/users.routes";
import { sessionMiddleware } from "./config/session";
import { trustProxy } from "./config/runtime";
import { sameOrigin } from "./middleware/same-origin";
import { errorHandler } from "./middleware/error-handler";
import friendshipRouter from "./routes/friendship.routes";

const app = express();
app.disable("x-powered-by"); // Disable the X-Powered-By header for security reasons which can reveal information about the server technology being used.
app.set("trust proxy", trustProxy);
app.use((_req, res, next) => { res.set("X-Content-Type-Options", "nosniff"); next(); }); // Prevent MIME type sniffing by setting the X-Content-Type-Options header to "nosniff".
// This helps mitigate certain types of attacks where the browser tries to guess the content type of a resource.
app.use(sameOrigin); // Apply the same-origin policy middleware to ensure that requests are coming from the same origin, enhancing security by preventing cross-origin requests.
app.use(express.json({ limit: "16kb" })); // Limit the size of incoming JSON payloads to 16 kilobytes to prevent denial-of-service attacks that exploit large request bodies.
app.use(sessionMiddleware); // Apply session management middleware to handle user sessions, enabling features like authentication and maintaining user state across requests.
app.use("/auth", authRouter); // Mount the authentication routes under the "/auth" path, allowing users to access authentication-related endpoints such as login, registration, and password reset.
app.use("/users", usersRouter); // Mount the user-related routes under the "/users" path, providing endpoints for user lookup, profile management, and other user-related functionalities.
app.use("/friends", friendshipRouter); // Mount the friendship-related routes under the "/friends" path, enabling users to manage friend requests, accept or decline requests, and view their friends list.
app.use((_req, res) => res.status(404).json({ error: "Not found" })); // Handle requests to undefined routes by returning a 404 Not Found response with a JSON error message, improving user experience and providing clear feedback for invalid endpoints.
app.use(errorHandler); // Apply a centralized error handling middleware to catch and process errors that occur during request handling, ensuring consistent error responses and logging for debugging purposes.
export default app;
