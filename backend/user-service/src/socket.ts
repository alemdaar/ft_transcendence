import type { Server as HttpServer } from "node:http";
import type { Request } from "express";
import { Server } from "socket.io";
import { sessionMiddleware } from "./config/session";
import { findUserById } from "./services/auth.service";
import { frontendUrl } from "./config/runtime";
import type { Socket } from "socket.io";
import type { SessionData } from "express-session";
import { listFriends } from "./services/friendship.service";

export function userRoom(userId: number): string {
    return `user:${userId}`;
}

export function createSocketServer(httpServer: HttpServer) {
    const io = new Server(httpServer, {
        cors: {
            origin: frontendUrl.origin,
            credentials: true
        },
        allowRequest: (req, callback) => {
            const origin = req.headers.origin;

            callback(null,
                origin === frontendUrl.origin ||
                (origin === undefined &&
                    req.headers["sec-fetch-site"] !== "cross-site")
            );
        }
    });

    io.engine.use(sessionMiddleware);

    io.use(async (socket, next) => {
        const req = socket.request as Request;

        const userId = req.session?.userId;
        const authVersion = req.session?.authVersion;

        if (!userId || authVersion === undefined)
            return next(new Error("Not authenticated"));

        try {
            const user = await findUserById(userId);

            if (!user || user.authVersion !== authVersion)
                return next(new Error("Session revoked"));

            socket.data.userId = user.id;

            next();
        } catch (error) {
            console.error("Socket authentication failed:", error);
            next(new Error("Authentication failed"));
        }
    });

    io.on("connection", socket => {
        const userId = socket.data.userId;

        socket.join(userRoom(userId));

        const notify = () => {
            notifyPresenceChange(io, userId).catch(error => {
                console.error("Presence notification failed:", error);
            });
        };

        socket.on("disconnect", reason => {
            if (reason !== "server shutting down")
                notify();
        });

        notify();
    });
    return io;
}

export async function isSocketSessionValid(socket: Socket) {
    const req = socket.request as Request;

    const session = await new Promise<SessionData | null | undefined>(
        (resolve, reject) => {
            req.sessionStore.get(req.sessionID, (error, session) => {
                if (error)
                    reject(error);
                else
                    resolve(session);
            });
        }
    );

    if (!session?.userId ||
        session.userId !== socket.data.userId ||
        session.authVersion === undefined)
        return false;

    const user = await findUserById(session.userId);

    return !!user && user.authVersion === session.authVersion;
}

export async function emitToUser(
    io: Server,
    userId: number,
    event: string,
    data: unknown
) {
    const socketIds = io.sockets.adapter.rooms.get(userRoom(userId));

    if (!socketIds)
        return;

    for (const socketId of socketIds) {
        const socket = io.sockets.sockets.get(socketId);

        if (!socket)
            continue;

        try {
            if (!(await isSocketSessionValid(socket))) {
                socket.disconnect(true);
                continue;
            }

            socket.emit(event, data);

        } catch (error) {
            console.error("Socket delivery failed:", error);
        }
    }
}

export async function isUserOnline(io: Server, userId: number) {
    const socketIds = io.sockets.adapter.rooms.get(userRoom(userId));

    if (!socketIds)
        return false;

    for (const socketId of socketIds) {
        const socket = io.sockets.sockets.get(socketId);

        if (socket && await isSocketSessionValid(socket) && socket.connected)
            return true;
    }

    return false;
}

async function notifyPresenceChange(io: Server, userId: number) {
    if (io.sockets.sockets.size === 0)
        return;

    const friends = await listFriends(userId);

    for (const entry of friends) {
        await emitToUser(io, entry.friend.id, "presence:changed", {
            userId
        });
    }
}
