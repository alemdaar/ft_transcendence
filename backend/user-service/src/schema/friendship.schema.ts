import { z } from "zod";

export const friendRequestSchema = z.strictObject({
    receiverId: z.number().int().positive().max(2147483647)
});
