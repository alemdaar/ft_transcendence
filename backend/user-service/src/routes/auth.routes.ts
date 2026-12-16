import express from "express";
import { avatarDir } from "../services/avatar.service";
import { Router } from "express";
import { register, verifyEmail, resendVerificationCode, authorize42, callback42, login, me, logout, issueAccessToken } from "../controllers/auth.controller";
import { editProfile, changePassword, forgotPassword, resetPassword, deleteAccount, uploadAvatar} from "../controllers/account.controller";
import {
    registerRateLimit, verifyEmailRateLimit, resendCodeRateLimit, loginRateLimit,
    passwordResetRateLimit, sensitiveRateLimit, oauthRateLimit, accountRateLimit
} from "../middleware/auth-rate-limit";
import { requireAuth, requireSession } from "../middleware/require-auth";
import { avatarUpload } from "../middleware/avatar-upload";

const authRouter = Router();
authRouter.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); }); // Disable caching for all auth routes
authRouter.post("/register", registerRateLimit, accountRateLimit("register", 5, 15), register); // Register a new user
authRouter.post("/verify-email", verifyEmailRateLimit, accountRateLimit("verify", 10, 5), verifyEmail); // Verify email with code
authRouter.post("/resend-code", resendCodeRateLimit, accountRateLimit("resend", 3, 15), resendVerificationCode); // Resend verification code
authRouter.post("/login", loginRateLimit, accountRateLimit("login", 10, 15), login); // Login with email and password
authRouter.get("/me", requireAuth, me); // Get the authenticated user's profile
authRouter.patch("/me", requireSession, editProfile); // Edit the authenticated user's profile
authRouter.post("/me/avatar", requireSession, accountRateLimit("avatar", 5, 15), avatarUpload, uploadAvatar); // Upload a new avatar
authRouter.post("/logout", requireSession, logout); // Logout the authenticated user
authRouter.post("/token", requireSession, issueAccessToken); // Issue a new access token
//inside
authRouter.post("/change-password", sensitiveRateLimit, requireSession, changePassword); // Change the authenticated user's password
//outside
authRouter.post("/forgot-password", passwordResetRateLimit, accountRateLimit("forgot", 3, 15), forgotPassword); // Initiate password reset process
authRouter.post("/reset-password", passwordResetRateLimit, resetPassword); // Reset the user's password

authRouter.delete("/me", sensitiveRateLimit, requireSession, deleteAccount); // Delete the authenticated user's account
authRouter.get("/42", oauthRateLimit, authorize42); // Authorize with 42
authRouter.get("/42/callback", oauthRateLimit, callback42); // Callback from 42
authRouter.use("/avatars", express.static(avatarDir, {index: false, dotfiles: "deny"})); // Serve avatar images
export default authRouter;
