import { Request, Response } from "express";
import { friendshipIdSchema } from "../schema/friendship.schema";
import { sendMessageSchema, beforeSchema } from "../schema/message.schema";
import { sendMessage, getMessages } from "../services/message.service";

export async function createMessage(req: Request, res: Response) {
    const idResult = friendshipIdSchema.safeParse(req.params.id);

    if (!idResult.success)
        return res.status(400).json({
            error: "Invalid friendship ID"
        });

    const result = sendMessageSchema.safeParse(req.body);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid message data",
            details: result.error.issues
        });

    const senderId = res.locals.user.id;

    const message = await sendMessage(
        idResult.data,
        senderId,
        result.data.content
    );

    return res.status(201).json({ message });
}

export async function listMessages(req: Request, res: Response) {
    const result = friendshipIdSchema.safeParse(req.params.id);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid friendship ID"
        });

    const before = beforeSchema.safeParse(req.query.before);

    if (!before.success)
        return res.status(400).json({
            error: "Invalid pagination cursor"
        });

    const userId = res.locals.user.id;

    const messages = await getMessages(
        result.data,
        userId,
        before.data
    );

    return res.status(200).json({ messages });
}
