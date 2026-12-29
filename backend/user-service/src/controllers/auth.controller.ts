import type { Request, Response } from "express";
import argon2 from "argon2";
import crypto from "node:crypto";
import { generateAccessToken } from "../services/jwt.service";
import { registerSchema, verifyEmailSchema, loginSchema, emailSchema } from "../schema/auth.schema";
import { deliverRegistrationCode, findUserByEmail, findOrCreate42User, publicUser,
    verifyRegistrationEmail, completeRegistration, initialize42Avatar, refresh42Profile } from "../services/auth.service";
import { fetch42, parse42Profile, read42Json, download42Avatar, get42UserById } from "../services/fortytwo.service";
import { HttpError } from "../lib/http-error";
import { saveSession, signIn, destroySession } from "../lib/session";
import { frontendUrl } from "../config/runtime";
import type { User } from "../generated/prisma/client";

export async function register(req: Request, res: Response) {
    const result = registerSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Invalid registration data", details: result.error.issues });
    const { email, password } = result.data;
    await deliverRegistrationCode(email, await argon2.hash(password));
    return res.status(201).json({ message: "Verification required" });
}

export async function resendVerificationCode(req: Request, res: Response) {
    const result = emailSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: "Invalid email address" });
    await deliverRegistrationCode(result.data.email);
    return res.status(200).json({ message: "If a pending registration exists, a new code will be sent." });
}

export async function verifyEmail(req: Request, res: Response) {
    const result = verifyEmailSchema.safeParse(req.body);

    if (!result.success)
        return res.status(400).json({ error: "Invalid verification data" });

    const { email, code } = result.data;

    const clientId = process.env.FORTYTWO_CLIENT_ID;
    const redirectUri = process.env.FORTYTWO_REDIRECT_URI;

    if (!clientId || !redirectUri)
        throw new HttpError(503, "42 OAuth is not configured");

    const pending = await verifyRegistrationEmail(email, code);

    const state = crypto.randomBytes(32).toString("hex");

    req.session.oauthRegistration = {
        id: pending.id,
        email: pending.email,
        verifiedAt: pending.emailVerifiedAt!.getTime()
    };

    req.session.oauthState = state;

    await saveSession(req);

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        state
    });

    return res.status(200).json({
        message: "Email verified successfully",
        authorizationUrl: `https://api.intra.42.fr/oauth/authorize?${params.toString()}`
    });
}

export async function authorize42(req: Request, res: Response) {
    const clientId = process.env.FORTYTWO_CLIENT_ID;
    const redirectUri = process.env.FORTYTWO_REDIRECT_URI;
    if (!clientId || !redirectUri) throw new HttpError(503, "42 OAuth is not configured");
    const state = crypto.randomBytes(32).toString("hex");
    delete req.session.oauthRegistration;
    req.session.oauthState = state;
    await saveSession(req);
    const params = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", state });
    return res.redirect(`https://api.intra.42.fr/oauth/authorize?${params.toString()}`);
}

export async function callback42(req: Request, res: Response) {
    const { code, state } = req.query;
    const expectedState = req.session.oauthState;
    if (typeof state !== "string" || !expectedState || state !== expectedState) {
        throw new HttpError(400, "Invalid OAuth state");
    }
    const registration = req.session.oauthRegistration; // This will be undefined if the user is logging in with 42 instead of registering

    delete req.session.oauthRegistration;
    delete req.session.oauthState;

    await saveSession(req);
    if (typeof code !== "string" || !code) throw new HttpError(400, "Missing authorization code");
    const clientId = process.env.FORTYTWO_CLIENT_ID;
    const clientSecret = process.env.FORTYTWO_CLIENT_SECRET;
    const redirectUri = process.env.FORTYTWO_REDIRECT_URI;
    if (!clientId || !clientSecret || !redirectUri) throw new HttpError(503, "42 OAuth is not configured");
    const tokenResponse = await fetch42("/oauth/token", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri })
    });
    if (!tokenResponse.ok) throw new HttpError(401, "Failed to authenticate with 42");
    const tokenData = await read42Json(tokenResponse) as { access_token?: unknown } | null;
    if (typeof tokenData?.access_token !== "string" || !tokenData.access_token) throw new HttpError(502, "Invalid 42 access token");
    const profileResponse = await fetch42("/v2/me", { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
    if (!profileResponse.ok) throw new HttpError(502, "Failed to retrieve 42 profile");
    const profile = parse42Profile(await read42Json(profileResponse));
    if (!profile.email.toLowerCase().endsWith("@student.1337.ma")) throw new HttpError(403, "Only 1337 student accounts are allowed");
    let user = registration
        ? await completeRegistration(registration, profile)
        : await findOrCreate42User(profile);
    
    if (!registration)
        user = await refresh42Profile(user, profile);
    if (!user.avatarInitialized && user.avatarUrl === null) {
        const buffer = await download42Avatar(
            profile.image?.link,
            tokenData.access_token
        );

        if (buffer)
            await initialize42Avatar(user, buffer);
    }
    await signIn(req, user);
    return res.redirect(302, frontendUrl.href);
}

export async function login(req: Request, res: Response) {
    const result = loginSchema.safeParse(req.body);

    if (!result.success)
        return res.status(400).json({ error: "Invalid login data" });

    let user = await findUserByEmail(result.data.email);

    if (!user?.passwordHash ||
        !await argon2.verify(user.passwordHash, result.data.password)) {
        throw new HttpError(401, "Invalid email or password");
    }

    const profile = await get42UserById(user.intraId).catch(error => {
        console.error("42 profile refresh failed:", error);
        return null;
    });

    if (profile)
        user = await refresh42Profile(user, profile);

    await signIn(req, user);

    return res.status(200).json({
        message: "Login successful",
        user: publicUser(user)
    });
}

export function me(_req: Request, res: Response) {
    return res.status(200).json({ user: publicUser(res.locals.user as User) });
}

export async function logout(req: Request, res: Response) {
    await destroySession(req, res);
    return res.status(200).json({ message: "Logged out successfully" });
}

export function issueAccessToken(_req: Request, res: Response) {
    const user = res.locals.user as User;
    return res.status(200).json({ accessToken: generateAccessToken(user.id, user.authVersion, user.campus), tokenType: "Bearer", expiresIn: 120 });
}
