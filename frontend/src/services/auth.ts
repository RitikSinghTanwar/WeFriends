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

export type AuthUser = z.infer<typeof authUserSchema>;
export type MessageResponse = z.infer<typeof messageResponseSchema>;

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

export async function registerAccount(
  payload: RegisterPayload
): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return messageResponseSchema.parse(data);
}

export async function verifyEmailAccount(
  token: string
): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
  return messageResponseSchema.parse(data);
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const data = await apiFetch<unknown>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return authUserSchema.parse(data);
}

export async function logoutAccount(): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/logout", {
    method: "POST",
  });
  return messageResponseSchema.parse(data);
}

export async function forgotPasswordAccount(
  email: string
): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  return messageResponseSchema.parse(data);
}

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

export async function fetchCurrentUser(): Promise<AuthUser> {
  const data = await apiFetch<unknown>("/api/v1/auth/me", {
    cache: "no-store",
  });
  return authUserSchema.parse(data);
}

export async function deactivateAccount(
  password: string
): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/deactivate", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
  return messageResponseSchema.parse(data);
}

export async function deleteAccount(
  password: string
): Promise<MessageResponse> {
  const data = await apiFetch<unknown>("/api/v1/auth/account", {
    method: "DELETE",
    body: JSON.stringify({ password }),
  });
  return messageResponseSchema.parse(data);
}

