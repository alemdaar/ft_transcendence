import { z } from "zod";

export const friendRequestSchema = z.strictObject({
    receiverId: z.number().int().positive().max(2147483647)
});

export const friendshipIdSchema = z.string()
    .transform(Number)
    .pipe(z.number().int().positive().max(2147483647));