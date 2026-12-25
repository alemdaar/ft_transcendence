-- Remove the self-service deletion mechanism without deleting any users.
-- Stop the old service before applying this migration.
BEGIN;

LOCK TABLE "User", "AccountDeletionJob" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "AccountDeletionJob")
        OR EXISTS (SELECT 1 FROM "User" WHERE "status" = 'DELETION_PENDING') THEN
        RAISE EXCEPTION 'Pending account deletion exists. Reconcile it before removing the deletion mechanism.';
    END IF;
END;
$$;

DROP TABLE "AccountDeletionJob";
ALTER TABLE "User" DROP COLUMN "status";
DROP TYPE "AccountStatus";

COMMIT;
