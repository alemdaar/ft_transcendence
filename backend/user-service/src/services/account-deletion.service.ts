import { prisma } from "../lib/prisma";
import { withAccountLock } from "../lib/account-transaction";
import { HttpError } from "../lib/http-error";
import { removeLocalAvatar } from "./avatar.service";
import type { User, AccountDeletionJob } from "../generated/prisma/client";

const RETRY_INTERVAL_MS = 60_000;
type Service = "groups" | "study";

function deletionTarget(service: Service) {
    const url = service === "groups"
        ? process.env.GROUP_SERVICE_URL
        : process.env.STUDY_SERVICE_URL;
    const secret = service === "groups"
        ? process.env.GROUP_DELETION_SECRET
        : process.env.STUDY_DELETION_SECRET;

    if (!url || !secret || secret.length < 32 || secret.startsWith("replace-with-"))
        throw new Error("Missing account deletion configuration");

    const base = new URL(url);
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password)
        throw new Error("Invalid account deletion service URL");

    return { base, secret };
}

export async function requestAccountDeletion(user: User) {
    // Do not lock a user's account indefinitely because local configuration is missing.
    try {
        const groups = deletionTarget("groups");
        const study = deletionTarget("study");
        if (groups.secret === study.secret)
            throw new Error("Deletion secrets must be different");
    } catch {
        throw new HttpError(503, "Account deletion is not configured");
    }

    return withAccountLock(user.email, async tx => {
        const updated = await tx.user.updateMany({
            where: {
                id: user.id,
                authVersion: user.authVersion,
                status: "ACTIVE"
            },
            data: {
                status: "DELETION_PENDING",
                authVersion: { increment: 1 }
            }
        });

        if (updated.count !== 1)
            throw new HttpError(401, "Account changed. Please sign in again.");

        await tx.accountDeletionJob.create({
            data: { userId: user.id }
        });
        await tx.passwordReset.deleteMany({ where: { userId: user.id } });
        await tx.pendingRegistration.deleteMany({ where: { email: user.email } });
        await tx.$executeRaw`DELETE FROM "user_sessions" WHERE "sess"->>'userId' = ${String(user.id)}`;
    });
}

// Return null only if the remote service confirms completed cleanup.
async function cleanupRemote(service: Service, userId: number): Promise<string | null> {
    try {
        const { base, secret } = deletionTarget(service);
        const response = await fetch(new URL(`/internal/users/${userId}`, base), {
            method: "DELETE",
            headers: { Authorization: `Bearer ${secret}` },
            signal: AbortSignal.timeout(5000),
            redirect: "error"
        });
        await response.body?.cancel();
        return response.status === 204 ? null : `HTTP ${response.status}`;
    } catch {
        // Avoid persisting request URLs, headers, secrets or response bodies.
        return "Cleanup request failed or service configuration is unavailable";
    }
}

async function finalizeDeletion(userId: number) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== "DELETION_PENDING")
        return;

    // If local file removal fails, keep the durable job and retry later.
    await removeLocalAvatar(user.avatarUrl, user.id);

    await withAccountLock(user.email, async tx => {
        const job = await tx.accountDeletionJob.findUnique({ where: { userId } });
        if (!job?.groupsDone || !job.studyDone)
            return;

        await tx.pendingRegistration.deleteMany({ where: { email: user.email } });
        await tx.$executeRaw`DELETE FROM "user_sessions" WHERE "sess"->>'userId' = ${String(userId)}`;
        // Cascades remove the deletion job, friendships, messages and password reset.
        await tx.user.delete({
            where: { id: userId, status: "DELETION_PENDING" }
        });
    });
}

async function processJob(job: AccountDeletionJob) {
    const userId = job.userId;
    // Persist the next attempt before any network call. A restart can safely retry.
    await prisma.accountDeletionJob.update({
        where: { userId },
        data: {
            attempts: { increment: 1 },
            nextAttemptAt: new Date(Date.now() + RETRY_INTERVAL_MS)
        }
    });

    let groupsDone = job.groupsDone;
    let studyDone = job.studyDone;

    if (!groupsDone) {
        const error = await cleanupRemote("groups", userId);
        groupsDone = error === null;
        await prisma.accountDeletionJob.update({
            where: { userId },
            data: { groupsDone, groupsLastError: error }
        });
    }

    if (!studyDone) {
        const error = await cleanupRemote("study", userId);
        studyDone = error === null;
        await prisma.accountDeletionJob.update({
            where: { userId },
            data: { studyDone, studyLastError: error }
        });
    }

    if (groupsDone && studyDone)
        await finalizeDeletion(userId);
}

let running = false;

// Single User Service instance; prevent overlapping worker runs in this process.
export async function processAccountDeletionJobs() {
    if (running)
        return;
    running = true;
    try {
        const jobs = await prisma.accountDeletionJob.findMany({
            where: { nextAttemptAt: { lte: new Date() } },
            orderBy: { nextAttemptAt: "asc" },
            take: 20
        });

        for (const job of jobs) {
            try {
                await processJob(job);
            } catch (error) {
                console.error("Account deletion job failed:", job.userId, error);
            }
        }
    } finally {
        running = false;
    }
}
