import { prisma } from "../lib/prisma";
import { HttpError } from "../lib/http-error";

export async function sendFriendRequest(senderId: number, receiverId: number) {
    if (senderId === receiverId)
        throw new HttpError(400, "Cannot send a friend request to yourself");

    const receiver = await prisma.user.findUnique({
        where: { id: receiverId, status: "ACTIVE" }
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
            status: "PENDING",
            sender: { status: "ACTIVE" },
            receiver: { status: "ACTIVE" }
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

export async function listFriends(userId: number) {
    const friendships = await prisma.friendship.findMany({
        where: {
            status: "ACCEPTED",
            sender: { status: "ACTIVE" },
            receiver: { status: "ACTIVE" },
            OR: [
                { senderId: userId },
                { receiverId: userId }
            ]
        },
        select: {
            id: true,
            senderId: true,
            sender: {
                select: {
                    id: true,
                    username: true,
                    avatarUrl: true
                }
            },
            receiver: {
                select: {
                    id: true,
                    username: true,
                    avatarUrl: true
                }
            }
        }
    });

    return friendships.map(friendship => ({
        friendshipId: friendship.id,
        friend: friendship.senderId === userId
            ? friendship.receiver
            : friendship.sender
    }));
}

export async function listPendingRequests(userId: number) {
    const incoming = await prisma.friendship.findMany({
        where: {
            receiverId: userId,
            status: "PENDING",
            sender: { status: "ACTIVE" }
        },
        select: {
            id: true,
            createdAt: true,
            sender: {
                select: {
                    id: true,
                    username: true,
                    avatarUrl: true
                }
            }
        }
    });

    const outgoing = await prisma.friendship.findMany({
        where: {
            senderId: userId,
            status: "PENDING",
            receiver: { status: "ACTIVE" }
        },
        select: {
            id: true,
            createdAt: true,
            receiver: {
                select: {
                    id: true,
                    username: true,
                    avatarUrl: true
                }
            }
        }
    });

    return { incoming, outgoing };
}
