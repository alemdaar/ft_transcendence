import crypto from "node:crypto";
import { prisma } from "../lib/prisma";
import { withAccountLock } from "../lib/account-transaction";
import { HttpError } from "../lib/http-error";
import { sendVerificationEmail } from "./email.service";
import type { PendingRegistration, User } from "../generated/prisma/client";
import type { FortyTwoUser } from "./fortytwo.service";
import { saveAvatar, removeLocalAvatar } from "./avatar.service";

export const publicUserSelect = {
    id: true, email: true, username: true, intraId: true, avatarUrl: true,
    campus: true, displayname: true, location: true
};

export function publicUser(user: User) {
    const { id, email, username, intraId, avatarUrl, campus, displayname, location } = user;
    return { id, email, username, intraId, avatarUrl, campus, displayname, location };
}

function checkCooldown(pending: PendingRegistration) {
    const retryAfter = Math.ceil((pending.codeSentAt.getTime() + 60000 - Date.now()) / 1000);
    if (retryAfter > 0) throw new HttpError(429, "Please wait before requesting another code.", retryAfter);
}

export async function deliverRegistrationCode(email: string, passwordHash?: string) {
    return withAccountLock(email, async tx => {
        if (await tx.user.findUnique({ where: { email } })) {
            if (passwordHash) throw new HttpError(409, "User already exists");
            return;
        }
        const pending = await tx.pendingRegistration.findUnique({ where: { email } });
        if (pending?.emailVerifiedAt && !passwordHash) // Ignore resend requests if the email is already verified.
            return;
        if (!pending && !passwordHash) // Ignore resend requests if no pending registration exists.
            return;
        if (pending) {
            checkCooldown(pending);
            // Preserve the password associated with an active registration's code.
            if (passwordHash && pending.expiresAt > new Date()) {
                throw new HttpError(409, "Registration pending. Verify your email or request a new code.");
            }
        }
        const code = crypto.randomInt(100000, 1000000).toString();
        const codeSentAt = new Date();
        const data = {
            passwordHash: passwordHash ?? pending!.passwordHash,
            code,
            codeSentAt,
            expiresAt: new Date(codeSentAt.getTime() + 300000),
            emailVerifiedAt: null
        };
        await tx.pendingRegistration.upsert({ where: { email }, create: { email, ...data }, update: data });
        await sendVerificationEmail(email, code);
    });
}

export const findPendingRegistration = (email: string) => prisma.pendingRegistration.findUnique({ where: { email } });
export const findUserByEmail = (email: string) => prisma.user.findUnique({ where: { email } });
export const findUserById = (id: number) => prisma.user.findUnique({ where: { id } });

function profileData(profile: FortyTwoUser) {
    const primaryCampusId = profile.campus_users?.find(c => c.is_primary)?.campus_id;
    return {
        username: profile.login, intraId: profile.id, avatarUrl: null,
        campus: profile.campus?.find(c => c.id === primaryCampusId)?.name ?? profile.campus?.[0]?.name ?? "1337",
        displayname: profile.displayname, location: profile.location
    };
}

export async function verifyRegistrationEmail(email: string, code: string) {
    return withAccountLock(email, async tx => {
        const pending = await tx.pendingRegistration.findUnique({
            where: { email }
        });

        if (!pending)
            throw new HttpError(404, "Pending registration not found");

        if (pending.emailVerifiedAt)
            throw new HttpError(400, "Email already verified");

        const now = new Date();

        if (pending.expiresAt <= now)
            throw new HttpError(400, "Verification code expired");

        if (pending.code !== code)
            throw new HttpError(400, "Invalid verification code");

        return tx.pendingRegistration.update({
            where: { id: pending.id },
            data: {
                emailVerifiedAt: now,
                expiresAt: new Date(now.getTime() + 600000)
            }
        });
    });
}

export async function completeRegistration(
    registration: {
        id: number;
        email: string;
        verifiedAt: number;
    },
    profile: FortyTwoUser
) {
    return withAccountLock(registration.email, async tx => {
        const pending = await tx.pendingRegistration.findUnique({
            where: { id: registration.id }
        });

        if (
            !pending ||
            pending.email !== registration.email ||
            pending.emailVerifiedAt?.getTime() !== registration.verifiedAt ||
            pending.expiresAt <= new Date()
        )
            throw new HttpError(400, "Invalid or expired registration");

        const existingUser = await tx.user.findFirst({
            where: {
                OR: [
                    { email: pending.email },
                    { intraId: profile.id },
                    { username: profile.login }
                ]
            }
        });

        if (existingUser)
            throw new HttpError(409, "Account already exists");

        await tx.pendingRegistration.delete({
            where: { id: pending.id }
        });

        return tx.user.create({
            data: {
                email: pending.email,
                passwordHash: pending.passwordHash,
                ...profileData(profile)
            }
        });
    });
}

export async function findOrCreate42User(profile: FortyTwoUser) {
    const email = profile.email.toLowerCase();
    return withAccountLock(email, async tx => {
        let user = await tx.user.findUnique({ where: { intraId: profile.id } });
        if (!user) {
            if (await tx.user.findUnique({ where: { email } })) {
                throw new HttpError(409, "This email belongs to another 42 identity");
            }
            user = await tx.user.create({ data: { email, passwordHash: null, ...profileData(profile) } });
        }
        await tx.pendingRegistration.deleteMany({ where: { email } });
        return user;
    });
}

export async function updateProfile(
    user: User,
    data: {
        displayname?: string;
        avatarUrl?: string | null;
    }
) {
    return prisma.user.update({
        where: {
            id: user.id,
            authVersion: user.authVersion
        },
        data: {
            ...data,
            ...(data.avatarUrl !== undefined
                ? { avatarInitialized: true }
                : {})
        },
        select: publicUserSelect
    });
}

export async function changeUserPassword(user: User, passwordHash: string) {
    return withAccountLock(user.email, async tx => {
        const updated = await tx.user.updateMany({
            where: { id: user.id, authVersion: user.authVersion },
            data: { passwordHash, authVersion: { increment: 1 } }
        });
        if (updated.count !== 1) throw new HttpError(401, "Account changed. Please sign in again.");
        await tx.passwordReset.deleteMany({ where: { userId: user.id } });
    });
}

export async function initialize42Avatar(user: User, buffer: Buffer) {
    let avatarUrl: string | undefined;

    try {
        avatarUrl = await saveAvatar(buffer, user.id);

        const updated = await prisma.user.updateMany({
            where: {
                id: user.id,
                authVersion: user.authVersion,
                avatarInitialized: false,
                avatarUrl: null
            },
            data: {
                avatarUrl,
                avatarInitialized: true
            }
        });

        if (updated.count === 1) return;
    } catch (error) {
        console.error("42 avatar import failed:", error);
    }

    if (avatarUrl) {
        await removeLocalAvatar(avatarUrl, user.id)
            .catch(error => {
                console.error("Avatar cleanup failed:", error);
            });
    }
}

export async function refresh42Profile(user: User, profile: FortyTwoUser) {
    if (user.intraId !== profile.id)
        throw new HttpError(502, "42 profile ID mismatch");

    const primaryCampusId = profile.campus_users
        ?.find(c => c.is_primary)?.campus_id;

    const campus = profile.campus
        ?.find(c => c.id === primaryCampusId)?.name
        ?? profile.campus?.[0]?.name;

    return prisma.user.update({
        where: {
            id: user.id,
            authVersion: user.authVersion
        },
        data: {
            username: profile.login,
            campus: campus ?? user.campus,
            location: profile.location === undefined
                ? user.location
                : profile.location
        }
    });
}
