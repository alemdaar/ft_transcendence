import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { findUserById } from "../services/auth.service";
import { verifyAccessTokenClaims } from "../services/jwt.service";

function authenticate(allowBearer: boolean) {
    return async (req: Request, res: Response, next: NextFunction) => {
        let userId = req.session.userId;
        let authVersion = req.session.authVersion;

        const authorization = req.get("authorization");
        const usingBearer = allowBearer && authorization !== undefined;

        if (usingBearer) {
            const parts = authorization.split(" ");
            if (
                parts.length !== 2 ||
                parts[0]?.toLowerCase() !== "bearer" ||
                !parts[1] ||
                /\s/.test(parts[1])
            ) {
                return res.status(401).json({error: "Invalid access token", code: "TOKEN_INVALID"});
            }
            const token = parts[1];
            try {
                ({ userId, authVersion } = verifyAccessTokenClaims(token));
            } catch (error) {
                if (error instanceof jwt.TokenExpiredError) {
                    return res.status(401).json({error: "Access token expired", code: "TOKEN_EXPIRED"});
                }
                return res.status(401).json({error: "Invalid access token", code: "TOKEN_INVALID"});
            }
        }
        if (!userId || authVersion === undefined) {
            return res.status(401).json({ error: "Not authenticated", code: "NOT_AUTHENTICATED"});
        }
        try {
            const user = await findUserById(userId);

            if (!user || user.authVersion !== authVersion) {
                let code;
                if (usingBearer)
                    code = "TOKEN_REVOKED";
                else
                    code = "SESSION_REVOKED";
                return res.status(401).json({
                    error: "Session or access token revoked",
                    code: code
                });
            }

            res.locals.user = user;
            next();
        } catch (error) {
            next(error);
        }
    };
}

export const requireAuth = authenticate(true);
export const requireSession = authenticate(false);