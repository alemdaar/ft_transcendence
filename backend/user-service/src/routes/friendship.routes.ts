import { Router } from "express";
import { requireSession } from "../middleware/require-auth";
import { createFriendRequest, acceptRequest, declineRequest,
    cancelRequest, deleteFriend } from "../controllers/friendship.controller";

const friendshipRouter = Router();

friendshipRouter.post("/requests", requireSession, createFriendRequest); // Create a new friend request
friendshipRouter.patch("/requests/:id/accept", requireSession, acceptRequest); // Accept a friend request
friendshipRouter.delete("/requests/:id/decline", requireSession, declineRequest); // Decline a friend request
friendshipRouter.delete("/requests/:id/cancel", requireSession, cancelRequest); // Cancel a friend request
friendshipRouter.delete("/:id", requireSession, deleteFriend); // Remove a friend
export default friendshipRouter;