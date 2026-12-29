import { z } from "zod";

export const sendMessageSchema = z.strictObject({
    content: z.string().trim().min(1).max(2000)
});

export const beforeSchema = z.string()
    .transform(Number)
    .pipe(z.number().int().positive().max(2147483647))
    .optional();
