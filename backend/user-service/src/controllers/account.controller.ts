import type { Request, Response } from "express";
import type { User } from "../generated/prisma/client";
import argon2 from "argon2";
import { profileSchema, changePasswordSchema, deleteAccountSchema, emailSchema, resetPasswordSchema } from "../schema/auth.schema";
import { updateProfile, changeUserPassword } from "../services/auth.service";
import { requestAccountDeletion } from "../services/account-deletion.service";
import type { Server } from "socket.io";
import { userRoom } from "../socket";
import { requestPasswordReset, resetUserPassword } from "../services/password-reset.service";
import { HttpError } from "../lib/http-error";
import { destroySession } from "../lib/session";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { saveAvatar, removeLocalAvatar } from "../services/avatar.service";

export async function editProfile(req: Request, res: Response) {
    const result = profileSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({
            error: "Invalid profile data",
            details: result.error.issues
        });
    }

    const user = res.locals.user as User;
    const updatedUser = await updateProfile(user, result.data);

    if (
        result.data.avatarUrl !== undefined &&
        result.data.avatarUrl !== user.avatarUrl
    ) {
        await removeLocalAvatar(user.avatarUrl, user.id)
            .catch(error => {
                console.error("Failed to remove previous avatar:", error);
            });
    }

    return res.json({ user: updatedUser });
}

export async function changePassword(req: Request, res: Response) {
    const result = changePasswordSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Invalid password data", details: result.error.issues });
    const user = res.locals.user as User;
    if (!user.passwordHash) throw new HttpError(400, "Use forgot-password to set a password for your 42 account.");
    if (!await argon2.verify(user.passwordHash, result.data.currentPassword)) throw new HttpError(401, "Incorrect current password");
    await changeUserPassword(user, await argon2.hash(result.data.password));
    await destroySession(req, res);
    return res.json({ message: "Password changed. Please sign in again." });
}

export async function forgotPassword(req: Request, res: Response) {
    const result = emailSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Invalid email address" });
    await requestPasswordReset(result.data.email);
    return res.json({ message: "If an account exists, password reset instructions will be sent." });
}

export async function resetPassword(req: Request, res: Response) {
    const result = resetPasswordSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Invalid password reset data", details: result.error.issues });
    await resetUserPassword(result.data.token, await argon2.hash(result.data.password));
    await destroySession(req, res);
    return res.json({ message: "Password reset. Please sign in again." });
}

export async function deleteAccount(req: Request, res: Response) {
    const result = deleteAccountSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Confirm deletion with confirmation: DELETE", details: result.error.issues });
    const user = res.locals.user as User;
    if (user.passwordHash) {
        if (!result.data.currentPassword || !await argon2.verify(user.passwordHash, result.data.currentPassword)) {
            throw new HttpError(401, "Incorrect current password");
        }
    } else if (req.session.authMethod !== "42" || !req.session.authenticatedAt || Date.now() - req.session.authenticatedAt > 600000) {
        throw new HttpError(403, "Sign in with 42 again before deleting your account.");
    }
    await requestAccountDeletion(user);

    // The job is durable and the account is already revoked.
    await destroySession(req, res).catch(error => {
        console.error("Failed to clear session after deletion request:", error);
        res.clearCookie("ft.sid", { path: "/" });
    });

    const io = req.app.locals.io as Server | undefined;
    try {
        io?.in(userRoom(user.id)).disconnectSockets(true);
    } catch (error) {
        console.error("Failed to disconnect deleted account sockets:", error);
    }

    const response = res.status(202).json({ message: "Account deletion requested" });
    // The HTTP server installs this hook; integration tests invoke the worker explicitly.
    req.app.locals.runDeletionWorker?.();
    return response;
}

export async function uploadAvatar(req: Request, res: Response) {
    if (!req.file) {
        throw new HttpError(400, "Avatar image is required");
    }

    const user = res.locals.user as User;
    const avatarUrl = await saveAvatar(req.file.buffer, user.id);

    let updatedUser;

    try {
        updatedUser = await updateProfile(user, { avatarUrl });
    } catch (error) {
        // Database update failed: remove the newly uploaded file.
        await removeLocalAvatar(avatarUrl, user.id)
            .catch(cleanupError => {
                console.error("Failed to roll back avatar:", cleanupError);
            });

        throw error;
    }

    // Database update succeeded: remove the previous local avatar.
    await removeLocalAvatar(user.avatarUrl, user.id)
        .catch(error => {
            console.error("Failed to remove previous avatar:", error);
        });

    return res.status(200).json({ user: updatedUser });
}