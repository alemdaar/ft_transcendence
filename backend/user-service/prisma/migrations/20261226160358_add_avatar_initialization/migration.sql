-- AlterTable
ALTER TABLE "User" ADD COLUMN     "avatarInitialized" BOOLEAN NOT NULL DEFAULT false;
UPDATE "User"
SET "avatarInitialized" = true
WHERE "avatarUrl" IS NOT NULL;