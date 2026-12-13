import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import { batchUsers, search, publicProfile } from "../controllers/user-lookup.controller";

const usersRouter = Router();

usersRouter.post("/batch", requireAuth, batchUsers);
usersRouter.get("/search", requireAuth, search);
usersRouter.get("/:id", requireAuth, publicProfile);

export default usersRouter;
