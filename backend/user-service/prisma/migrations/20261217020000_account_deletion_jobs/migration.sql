CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'DELETION_PENDING');

ALTER TABLE "User" ADD COLUMN "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE';

CREATE TABLE "AccountDeletionJob" (
    "userId" INTEGER NOT NULL,
    "groupsDone" BOOLEAN NOT NULL DEFAULT false,
    "studyDone" BOOLEAN NOT NULL DEFAULT false,
    "groupsLastError" TEXT,
    "studyLastError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountDeletionJob_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "AccountDeletionJob_nextAttemptAt_idx" ON "AccountDeletionJob"("nextAttemptAt");

ALTER TABLE "AccountDeletionJob" ADD CONSTRAINT "AccountDeletionJob_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
