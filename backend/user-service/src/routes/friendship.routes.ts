import { Router } from "express";
import { requireSession } from "../middleware/require-auth";
import { createFriendRequest, acceptRequest, declineRequest,
    cancelRequest, deleteFriend, getFriends, getPendingRequests } from "../controllers/friendship.controller";
import { createMessage, listMessages } from "../controllers/message.controller";

const friendshipRouter = Router();

friendshipRouter.post("/requests", requireSession, createFriendRequest); // Create a new friend request
friendshipRouter.patch("/requests/:id/accept", requireSession, acceptRequest); // Accept a friend request
friendshipRouter.delete("/requests/:id/decline", requireSession, declineRequest); // Decline a friend request
friendshipRouter.delete("/requests/:id/cancel", requireSession, cancelRequest); // Cancel a friend request
friendshipRouter.delete("/:id", requireSession, deleteFriend); // Remove a friend
friendshipRouter.get("/", requireSession, getFriends); // Get a list of friends
friendshipRouter.get("/requests", requireSession, getPendingRequests); // Get a list of pending friend requests
friendshipRouter.post("/:id/messages", requireSession, createMessage); // Send a message to a friend
friendshipRouter.get("/:id/messages", requireSession, listMessages); // List messages in a friendship

export default friendshipRouter;