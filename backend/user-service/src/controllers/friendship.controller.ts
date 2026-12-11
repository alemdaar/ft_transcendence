import { Request, Response } from "express";
import { friendRequestSchema } from "../schema/friendship.schema";
import { sendFriendRequest } from "../services/friendship.service";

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