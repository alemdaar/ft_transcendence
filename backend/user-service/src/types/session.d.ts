import "express-session";

declare module "express-session" {
    interface SessionData {
        userId?: number;
        authVersion?: number;

        oauthState?: string;

        oauthRegistration?: {
            id: number;
            email: string;
            verifiedAt: number;
        };
    }
}
