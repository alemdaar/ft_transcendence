import { z } from "zod";

export const userSearchSchema = z.string()
    .trim()
    .min(2)
    .max(80);

export const userIdSchema = z.string()
    .transform(Number)
    .pipe(z.number().int().positive().max(2147483647));
