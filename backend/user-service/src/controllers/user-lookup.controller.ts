import type { Request, Response } from "express";
import { batchUserLookupSchema } from "../schema/user-lookup.schema";
import { findUsersByIds, searchUsers, getPublicProfile } from "../services/user-lookup.service";
import { userSearchSchema, userIdSchema } from "../schema/user.schema";

export async function batchUsers(req: Request, res: Response) {
    const result = batchUserLookupSchema.safeParse(req.body);
    if (!result.success) {
        return res.status(400).json({
            error: "Invalid user IDs",
            details: result.error.issues
        });
    }

    const ids = [...new Set(result.data.ids)];
    if (ids.length === 0) return res.json([]);

    const users = await findUsersByIds(ids);
    const byId = new Map(users.map(user => [user.id, user]));

    const theResult = [];
    for (const id of ids) {
        const user = byId.get(id);
        if (user)
            theResult.push(user);
    }
    return res.json(theResult);
}

export async function search(req: Request, res: Response) {
    const result = userSearchSchema.safeParse(req.query.q);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid search query"
        });

    const userId = res.locals.user.id;

    const users = await searchUsers(result.data, userId);

    return res.status(200).json({ users });
}

export async function publicProfile(req: Request, res: Response) {
    const result = userIdSchema.safeParse(req.params.id);

    if (!result.success)
        return res.status(400).json({
            error: "Invalid user ID"
        });

    const user = await getPublicProfile(result.data);

    return res.status(200).json({ user });
}
