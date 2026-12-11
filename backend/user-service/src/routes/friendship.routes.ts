import { Router } from "express";
import { requireSession } from "../middleware/require-auth";
import { createFriendRequest } from "../controllers/friendship.controller";

const friendshipRouter = Router();

friendshipRouter.post("/requests", requireSession, createFriendRequest);

export default friendshipRouter;