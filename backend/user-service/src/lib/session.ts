import type { Request, Response } from "express";
import type { User } from "../generated/prisma/client";
import { withAccountLock } from "./account-transaction";
import { HttpError } from "./http-error";

export function saveSession(req: Request): Promise<void> {
    return new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
}

export async function signIn(req: Request, user: User) {
    await withAccountLock(user.email, async tx => {
        const current = await tx.user.findUnique({
            where: { id: user.id, authVersion: user.authVersion },
            select: { id: true }
        });
        if (!current) throw new HttpError(401, "Account changed. Please sign in again.");
        await new Promise<void>((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
        req.session.userId = user.id;
        req.session.authVersion = user.authVersion;
        await saveSession(req);
    });
}

export async function destroySession(req: Request, res: Response) {
    await new Promise<void>((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
    res.clearCookie("ft.sid", { path: "/" });
}
