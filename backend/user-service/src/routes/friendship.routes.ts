import { Router } from "express";
import { requireSession } from "../middleware/require-auth";
import { createFriendRequest, acceptRequest } from "../controllers/friendship.controller";

const friendshipRouter = Router();

friendshipRouter.post("/requests", requireSession, createFriendRequest);
friendshipRouter.patch("/requests/:id/accept", requireSession, acceptRequest);

export default friendshipRouter;