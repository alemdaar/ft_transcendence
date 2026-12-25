UPDATE "User"
SET "avatarUrl" = NULL
WHERE "avatarUrl" LIKE 'https://cdn.intra.42.fr/%';
