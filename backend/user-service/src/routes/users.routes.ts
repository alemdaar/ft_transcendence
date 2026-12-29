import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import { batchUsers, search, publicProfile } from "../controllers/user-lookup.controller";

const usersRouter = Router();

usersRouter.post("/batch", requireAuth, batchUsers); // Batch lookup of users by IDs
usersRouter.get("/search", requireAuth, search); // Search for users by username or display name
usersRouter.get("/:id", requireAuth, publicProfile); // Get public profile of a user by ID

export default usersRouter;
