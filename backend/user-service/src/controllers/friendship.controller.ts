import { Request, Response } from "express";
import { friendRequestSchema, friendshipIdSchema } from "../schema/friendship.schema";
import { sendFriendRequest, acceptFriendRequest, declineFriendRequest,
    cancelFriendRequest, removeFriend, listFriends, listPendingRequests } from "../services/friendship.service";
import type { Server } from "socket.io";
import { isUserOnline } from "../socket";

export async function createFriendRequest(req: Request, res: Response) {
    const result = friendRequestSchema.safeParse(req.body);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid friend request data",
            details: result.error.issues
        });

    const senderId = res.locals.user.id;
    const { receiverId } = result.data;

    const friendship = await sendFriendRequest(senderId, receiverId);

    return res.status(201).json({ friendship });
}

export async function acceptRequest(req: Request, res: Response) {
    const result = friendshipIdSchema.safeParse(req.params.id);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid friendship ID"
        });

    const userId = res.locals.user.id;

    const friendship = await acceptFriendRequest(result.data, userId);

    return res.status(200).json({ friendship });
}

export async function declineRequest(req: Request, res: Response) {
    const result = friendshipIdSchema.safeParse(req.params.id);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid friendship ID"
        });

    const userId = res.locals.user.id;

    await declineFriendRequest(result.data, userId);

    return res.status(204).send();
}

export async function cancelRequest(req: Request, res: Response) {
    const result = friendshipIdSchema.safeParse(req.params.id);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid friendship ID"
        });

    const userId = res.locals.user.id;

    await cancelFriendRequest(result.data, userId);

    return res.status(204).send();
}

export async function deleteFriend(req: Request, res: Response) {
    const result = friendshipIdSchema.safeParse(req.params.id);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid friendship ID"
        });

    const userId = res.locals.user.id;

    await removeFriend(result.data, userId);

    return res.status(204).send();
}

export async function getFriends(req: Request, res: Response) {
    const userId = res.locals.user.id;
    const io = req.app.locals.io as Server;

    const friends = await listFriends(userId);
    const result = [];

    for (const entry of friends) {
        result.push({
            friendshipId: entry.friendshipId,
            friend: {
                ...entry.friend,
                online: await isUserOnline(io, entry.friend.id)
            }
        });
    }

    return res.status(200).json({ friends: result });
}

export async function getPendingRequests(req: Request, res: Response) {
    const userId = res.locals.user.id;

    const requests = await listPendingRequests(userId);

    return res.status(200).json(requests);
}
