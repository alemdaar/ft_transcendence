import { prisma } from "../lib/prisma";
import { HttpError } from "../lib/http-error";

export function findUsersByIds(ids: number[]) {
    return prisma.user.findMany({
        where: { id: { in: ids }, status: "ACTIVE" },
        select: { id: true, username: true, avatarUrl: true }
    });
}

export async function searchUsers(query: string, userId: number) {
    return await prisma.user.findMany({
        where: {
            id: { not: userId },
            status: "ACTIVE",
            OR: [
                {
                    username: {
                        contains: query, // The "contains" operator is used to perform a substring search. It checks if the specified query string is present anywhere within the username field of the user records in the database.
                        mode: "insensitive" // Case-insensitive search which means that the search will match regardless of whether the letters are uppercase or lowercase.
                    }
                },
                {
                    displayname: {
                        contains: query,
                        mode: "insensitive"
                    }
                }
            ]
        },
        select: {
            id: true,
            username: true,
            displayname: true,
            avatarUrl: true
        },
        take: 20,
        orderBy: { username: "asc" }
    });
}

export async function getPublicProfile(userId: number) {
    const user = await prisma.user.findUnique({
        where: { id: userId, status: "ACTIVE" },
        select: {
            id: true,
            username: true,
            displayname: true,
            avatarUrl: true,
            campus: true,
            location: true,
            points: true
        }
    });

    if (!user)
        throw new HttpError(404, "User not found");

    return user;
}
