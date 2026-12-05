import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  username: z.string(),
  fullName: z.string(),
  city: z.string().nullable().optional(),
  status: z.enum([
    "PENDING_VERIFICATION",
    "ACTIVE",
    "DEACTIVATED",
    "SUSPENDED",
    "BANNED",
    "DELETED",
  ]),
  roles: z.array(z.string()),
  emailVerifiedAt: z.string().nullable().optional(),
});

export const messageResponseSchema = z.object({
  message: z.string(),
  requiresVerification: z.boolean().nullable().optional(),
});

export const verifyResetOtpResponseSchema = z.object({
  resetToken: z.string(),
  message: z.string(),
});

export type AuthUser = z.infer<typeof authUserSchema>;
export type MessageResponse = z.infer<typeof messageResponseSchema>;
export type VerifyResetOtpResponse = z.infer<typeof verifyResetOtpResponseSchema>;

export interface RegisterPayload {
  fullName: string;
  username: string;
  email: string;
  password: string;
  dateOfBirth?: string | null;
  city?: string;
  confirmAdult18Plus?: boolean;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
}

export async function registerAccount(payload: RegisterPayload): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return messageResponseSchema.parse(data);
}

/** Verify email with the 6-digit OTP code sent on registration. */
export async function verifyEmailAccount(code: string): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
  return messageResponseSchema.parse(data);
}

/** Login by username + password. */
export async function loginAccount(payload: {
  identifier: string;
  password: string;
}): Promise<AuthUser> {
  const data = await apiFetch<unknown>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return authUserSchema.parse(data);
}

export async function logoutAccount(): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/logout", { method: "POST" });
  return messageResponseSchema.parse(data);
}

/** Step 1: submit username → OTP sent by email. */
export async function forgotPasswordAccount(username: string): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ username }),
  });
  return messageResponseSchema.parse(data);
}

/** Step 2: submit username + OTP → returns a strong reset token. */
export async function verifyResetOtpAccount(payload: {
  username: string;
  code: string;
}): Promise<VerifyResetOtpResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/verify-reset-otp", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return verifyResetOtpResponseSchema.parse(data);
}

/** Step 3: submit reset token + new password. */
export async function resetPasswordAccount(payload: {
  token: string;
  newPassword: string;
}): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return messageResponseSchema.parse(data);
}

/** Forgot username: submit email → all registered usernames emailed. */
export async function forgotUsernameAccount(email: string): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/forgot-username", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  return messageResponseSchema.parse(data);
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const data = await apiFetch<unknown>("/api/v1/auth/me", { cache: "no-store" });
  return authUserSchema.parse(data);
}

export async function deactivateAccount(password: string): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/deactivate", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
  return messageResponseSchema.parse(data);
}

export async function deleteAccount(password: string): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/account", {
    method: "DELETE",
    body: JSON.stringify({ password }),
  });
  return messageResponseSchema.parse(data);
}
