import { prisma } from "../lib/prisma";
import { HttpError } from "../lib/http-error";

export async function sendFriendRequest(senderId: number, receiverId: number) {
    if (senderId === receiverId)
        throw new HttpError(400, "Cannot send a friend request to yourself");

    const receiver = await prisma.user.findUnique({
        where: { id: receiverId }
    });

    if (!receiver)
        throw new HttpError(404, "User not found");

    return await prisma.friendship.create({
        data: {
            senderId,
            receiverId
        }
    });
}

export async function acceptFriendRequest(friendshipId: number, userId: number) {
    const [friendship] = await prisma.friendship.updateManyAndReturn({
        where: {
            id: friendshipId,
            receiverId: userId,
            status: "PENDING"
        },
        data: {
            status: "ACCEPTED"
        }
    });

    if (!friendship)
        throw new HttpError(404, "Pending friend request not found");

    return friendship;
}

export async function declineFriendRequest(friendshipId: number, userId: number) {
    const result = await prisma.friendship.deleteMany({
        where: {
            id: friendshipId,
            receiverId: userId,
            status: "PENDING"
        }
    });

    if (result.count === 0)
        throw new HttpError(404, "Pending friend request not found");
}

export async function cancelFriendRequest(friendshipId: number, userId: number) {
    const result = await prisma.friendship.deleteMany({
        where: {
            id: friendshipId,
            senderId: userId,
            status: "PENDING"
        }
    });

    if (result.count === 0)
        throw new HttpError(404, "Pending friend request not found");
}

export async function removeFriend(friendshipId: number, userId: number) {
    const result = await prisma.friendship.deleteMany({
        where: {
            id: friendshipId,
            status: "ACCEPTED",
            OR: [
                { senderId: userId },
                { receiverId: userId }
            ]
        }
    });

    if (result.count === 0)
        throw new HttpError(404, "Friendship not found");
}
