import { z } from "zod";

const strongPasswordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/[0-9]/, "Include at least one number");

const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username cannot exceed 30 characters")
  .regex(/^[a-zA-Z0-9_]+$/, "Only letters, numbers, and underscores allowed");

/** Login uses username, not email. */
export const loginSchema = z.object({
  identifier: usernameSchema,
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name is too long"),
    username: usernameSchema,
    email: z.string().email("Enter a valid email address"),
    dateOfBirth: z
      .string()
      .min(1, "Date of birth is required")
      .refine((val) => {
        const dob = new Date(val);
        if (isNaN(dob.getTime())) return false;
        const age = Math.floor(
          (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
        );
        return age >= 18;
      }, "You must be at least 18 years old to register"),
    city: z.string().trim().max(100, "City name is too long").optional(),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
    acceptPolicies: z
      .boolean()
      .refine((val) => val === true, "You must accept the Privacy Policy and Terms"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

/** 6-digit numeric OTP for email verification. */
export const verifyEmailSchema = z.object({
  code: z
    .string()
    .trim()
    .length(6, "Enter the 6-digit code from your email")
    .regex(/^\d{6}$/, "Code must be 6 digits"),
});

/** Step 1 of forgot-password: supply username. */
export const forgotPasswordSchema = z.object({
  username: usernameSchema,
});

/** Step 2 of forgot-password: supply username + 6-digit OTP. */
export const verifyResetOtpSchema = z.object({
  username: usernameSchema,
  code: z
    .string()
    .trim()
    .length(6, "Enter the 6-digit code from your email")
    .regex(/^\d{6}$/, "Code must be 6 digits"),
});

/** Step 3 of forgot-password: supply reset token + new password. */
export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "Reset token is required"),
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  });

/** Forgot username: supply registered email. */
export const forgotUsernameSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetOtpInput = z.infer<typeof verifyResetOtpSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ForgotUsernameInput = z.infer<typeof forgotUsernameSchema>;
