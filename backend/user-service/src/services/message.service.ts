import { prisma } from "../lib/prisma";
import { HttpError } from "../lib/http-error";

export async function sendMessage(friendshipId: number, senderId: number, content: string) {
    const friendship = await prisma.friendship.findFirst({
        where: {
            id: friendshipId,
            status: "ACCEPTED",
            sender: { status: "ACTIVE" },
            receiver: { status: "ACTIVE" },
            OR: [
                { senderId: senderId },
                { receiverId: senderId }
            ]
        }
    });

    if (!friendship)
        throw new HttpError(404, "Friendship not found");

    const recipientId = friendship.senderId === senderId
        ? friendship.receiverId
        : friendship.senderId;

    const message = await prisma.message.create({
        data: {
            friendshipId,
            senderId,
            content
        }
    });

    return { message, recipientId };
}

export async function getMessages(friendshipId: number, userId: number, before?: number) {
    const friendship = await prisma.friendship.findFirst({
        where: {
            id: friendshipId,
            status: "ACCEPTED",
            sender: { status: "ACTIVE" },
            receiver: { status: "ACTIVE" },
            OR: [
                { senderId: userId },
                { receiverId: userId }
            ]
        }
    });

    if (!friendship)
        throw new HttpError(404, "Friendship not found");

    return await prisma.message.findMany({
        where: {
            friendshipId,
            ...(before !== undefined && {
                id: { lt: before }
            })
        },
        orderBy: { id: "desc" },
        take: 50
    });
}
