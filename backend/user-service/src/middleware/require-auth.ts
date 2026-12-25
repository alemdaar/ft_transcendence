import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { readBearerToken } from "../lib/validation";
import { findUserById } from "../services/auth.service";
import { verifyAccessTokenClaims } from "../services/jwt.service";

function authenticate(allowBearer: boolean) {
    return async (req: Request, res: Response, next: NextFunction) => {
        let userId = req.session.userId;
        let authVersion = req.session.authVersion;

        const authorization = req.get("authorization");
        const usingBearer = allowBearer && authorization !== undefined;

        if (usingBearer) {
            const token = readBearerToken(authorization);
            if (token === undefined) {
                res.set("WWW-Authenticate", "Bearer");
                return res.status(401).json({error: "Invalid access token", code: "TOKEN_INVALID"});
            }
            try {
                ({ userId, authVersion } = verifyAccessTokenClaims(token));
            } catch (error) {
                if (error instanceof jwt.TokenExpiredError) {
                    res.set("WWW-Authenticate", 'Bearer error="invalid_token"');
                    return res.status(401).json({error: "Access token expired", code: "TOKEN_EXPIRED"});
                }
                res.set("WWW-Authenticate", 'Bearer error="invalid_token"');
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
                if (usingBearer) {
                    res.set("WWW-Authenticate", 'Bearer error="invalid_token"');
                    code = "TOKEN_REVOKED";
                } else {
                    if (allowBearer)
                        res.set("WWW-Authenticate", "Bearer");
                
                    code = "SESSION_REVOKED";
                }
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
