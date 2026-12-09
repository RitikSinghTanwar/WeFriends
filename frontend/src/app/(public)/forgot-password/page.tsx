"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import {
  forgotPasswordSchema,
  verifyResetOtpSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type VerifyResetOtpInput,
  type ResetPasswordInput,
} from "@/features/auth/schemas";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import {
  forgotPasswordAccount,
  verifyResetOtpAccount,
  resetPasswordAccount,
} from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

// ── 6-digit OTP input ────────────────────────────────────────────────────────

function OtpInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const handleChange = (index: number, char: string) => {
    const digit = char.replace(/\D/g, "").slice(-1);
    const next = value.split("");
    next[index] = digit;
    onChange(next.join(""));
    if (digit && index < 5) inputs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (value[index]) {
        const next = value.split("");
        next[index] = "";
        onChange(next.join(""));
      } else if (index > 0) {
        inputs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted) {
      onChange(pasted.padEnd(6, "").slice(0, 6));
      inputs.current[Math.min(pasted.length, 5)]?.focus();
    }
  };

  return (
    <div className="flex justify-center gap-2 sm:gap-3" onPaste={handlePaste}>
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => { inputs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          disabled={disabled}
          value={value[i] ?? ""}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onFocus={(e) => e.target.select()}
          className="h-12 w-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-center text-lg font-bold text-[var(--foreground)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/30 disabled:opacity-50 sm:h-14 sm:w-12 sm:text-xl"
          aria-label={`Digit ${i + 1}`}
        />
      ))}
    </div>
  );
}

// ── Main page component ───────────────────────────────────────────────────────

type Step = "username" | "otp" | "password" | "done";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const pushToast = useUiStore((state) => state.pushToast);
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapReveal(containerRef, []);

  const [step, setStep] = useState<Step>("username");
  const [submittedUsername, setSubmittedUsername] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [resetToken, setResetToken] = useState("");

  // ── Step 1 form ─────────────────────────────────────────────────────────────
  const step1Form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const step1Mutation = useMutation({
    mutationFn: (values: ForgotPasswordInput) => forgotPasswordAccount(values.username),
    onSuccess: (_, variables) => {
      setSubmittedUsername(variables.username);
      setStep("otp");
    },
  });

  // ── Step 2 (OTP) ─────────────────────────────────────────────────────────────
  const step2Mutation = useMutation({
    mutationFn: (code: string) =>
      verifyResetOtpAccount({ username: submittedUsername, code }),
    onSuccess: (res) => {
      setResetToken(res.resetToken);
      step3Form.setValue("token", res.resetToken);
      setStep("password");
    },
  });

  // Auto-submit OTP when 6 digits filled
  useEffect(() => {
    if (
      step === "otp" &&
      otpCode.length === 6 &&
      /^\d{6}$/.test(otpCode) &&
      !step2Mutation.isPending
    ) {
      step2Mutation.mutate(otpCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otpCode, step]);

  // ── Step 3 form ─────────────────────────────────────────────────────────────
  const step3Form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: "", newPassword: "", confirmNewPassword: "" },
  });

  const step3Mutation = useMutation({
    mutationFn: (values: ResetPasswordInput) =>
      resetPasswordAccount({ token: values.token, newPassword: values.newPassword }),
    onSuccess: (res) => {
      pushToast({ title: "Password updated", description: res.message });
      setStep("done");
    },
  });

  // ── Render helpers ───────────────────────────────────────────────────────────

  function ApiErrorBanner({ error }: { error: unknown }) {
    if (!error) return null;
    const msg =
      error instanceof ApiError
        ? error.message
        : "Something went wrong. Please try again.";
    return (
      <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-3 text-xs text-rose-700 dark:text-rose-300">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{msg}</span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-start px-4 pb-10 pt-5 sm:items-center sm:py-8">

        {/* Step indicator */}
        <div className="w-full space-y-6">
          <div className="flex items-center gap-2">
            {(["username", "otp", "password"] as const).map((s, i) => (
              <div key={s} className="flex flex-1 items-center gap-2">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                    step === s
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : (step === "otp" && i === 0) ||
                        (step === "password" && i <= 1) ||
                        step === "done"
                        ? "bg-emerald-500 text-white"
                        : "bg-[var(--surface-muted)] text-[var(--muted-foreground)]"
                  }`}
                >
                  {((step === "otp" && i === 0) ||
                    (step === "password" && i <= 1) ||
                    step === "done") ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    i + 1
                  )}
                </div>
                {i < 2 && (
                  <div className="h-0.5 flex-1 bg-[var(--border)]">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{
                        width:
                          (step === "otp" && i === 0) ||
                          (step === "password" && i <= 1) ||
                          step === "done"
                            ? "100%"
                            : "0%",
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* ── Step 1: Enter username ────────────────────────────────────── */}
          {step === "username" && (
            <Card data-gsap="reveal" className="w-full p-2">
              <CardHeader>
                <CardTitle className="text-2xl">Reset password</CardTitle>
                <CardDescription>
                  Enter your username and we&apos;ll send a 6-digit code to your registered email.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={step1Form.handleSubmit((v) => step1Mutation.mutate(v))}
                  className="space-y-4"
                  noValidate
                >
                  <ApiErrorBanner error={step1Mutation.error} />

                  <div>
                    <label className="mb-1.5 block text-xs font-medium">Username</label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">
                        @
                      </span>
                      <Input
                        type="text"
                        placeholder="your_username"
                        autoComplete="username"
                        className="pl-7"
                        {...step1Form.register("username")}
                      />
                    </div>
                    {step1Form.formState.errors.username && (
                      <p className="mt-1 text-xs text-rose-600">
                        {step1Form.formState.errors.username.message}
                      </p>
                    )}
                  </div>

                  <Button type="submit" className="w-full" size="lg" disabled={step1Mutation.isPending}>
                    {step1Mutation.isPending ? (
                      <><Loader2 className="h-4 w-4 animate-spin" />Sending code...</>
                    ) : (
                      "Send reset code"
                    )}
                  </Button>
                </form>

                <div className="mt-5 flex items-center justify-between text-xs">
                  <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
                    Back to sign in
                  </Link>
                  <Link href="/forgot-username" className="text-[var(--muted-foreground)] hover:underline">
                    Forgot username?
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ── Step 2: Enter OTP ────────────────────────────────────────── */}
          {step === "otp" && (
            <Card data-gsap="reveal" className="w-full p-2">
              <CardHeader className="items-center text-center">
                <CardTitle className="text-2xl">Enter your code</CardTitle>
                <CardDescription>
                  We sent a 6-digit code to the email registered to{" "}
                  <span className="font-semibold text-[var(--foreground)]">
                    @{submittedUsername}
                  </span>
                  . Enter it below — it expires in 15 minutes.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <ApiErrorBanner error={step2Mutation.error} />

                <OtpInput value={otpCode} onChange={setOtpCode} disabled={step2Mutation.isPending} />

                <Button
                  type="button"
                  className="w-full"
                  size="lg"
                  disabled={otpCode.length !== 6 || step2Mutation.isPending}
                  onClick={() => step2Mutation.mutate(otpCode)}
                >
                  {step2Mutation.isPending ? (
                    <><Loader2 className="h-4 w-4 animate-spin" />Verifying...</>
                  ) : (
                    "Verify code"
                  )}
                </Button>

                <button
                  type="button"
                  className="flex w-full items-center justify-center gap-1.5 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  onClick={() => {
                    setOtpCode("");
                    setStep("username");
                  }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Try a different username
                </button>
              </CardContent>
            </Card>
          )}

          {/* ── Step 3: Set new password ──────────────────────────────────── */}
          {step === "password" && (
            <Card data-gsap="reveal" className="w-full p-2">
              <CardHeader>
                <CardTitle className="text-2xl">Set new password</CardTitle>
                <CardDescription>
                  Choose a strong password for your account.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={step3Form.handleSubmit((v) => step3Mutation.mutate(v))}
                  className="space-y-4"
                  noValidate
                >
                  {/* hidden token field — populated from step 2 OTP verification */}
                  <input type="hidden" {...step3Form.register("token")} />

                  <ApiErrorBanner error={step3Mutation.error} />

                  <div>
                    <label className="mb-1.5 block text-xs font-medium">New password</label>
                    <PasswordInput
                      placeholder="10+ chars, upper/lower/digit"
                      autoComplete="new-password"
                      {...step3Form.register("newPassword")}
                    />
                    {step3Form.formState.errors.newPassword && (
                      <p className="mt-1 text-xs text-rose-600">
                        {step3Form.formState.errors.newPassword.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium">Confirm new password</label>
                    <PasswordInput
                      placeholder="Repeat password"
                      autoComplete="new-password"
                      {...step3Form.register("confirmNewPassword")}
                    />
                    {step3Form.formState.errors.confirmNewPassword && (
                      <p className="mt-1 text-xs text-rose-600">
                        {step3Form.formState.errors.confirmNewPassword.message}
                      </p>
                    )}
                  </div>

                  <Button type="submit" className="w-full" size="lg" disabled={step3Mutation.isPending}>
                    {step3Mutation.isPending ? (
                      <><Loader2 className="h-4 w-4 animate-spin" />Updating password...</>
                    ) : (
                      "Update password"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* ── Done ─────────────────────────────────────────────────────── */}
          {step === "done" && (
            <Card data-gsap="reveal" className="w-full p-2">
              <CardHeader className="items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <CardTitle className="mt-3 text-2xl">Password updated</CardTitle>
                <CardDescription>
                  Your password has been reset. You can now sign in with your new password.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  type="button"
                  className="w-full"
                  size="lg"
                  onClick={() => router.push("/login")}
                >
                  Sign in
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
