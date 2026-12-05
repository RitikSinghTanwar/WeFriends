"use client";

import { useRef } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, CheckCircle2, Loader2, User } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { forgotUsernameSchema, type ForgotUsernameInput } from "@/features/auth/schemas";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { forgotUsernameAccount } from "@/services/auth";

export default function ForgotUsernamePage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapReveal(containerRef, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotUsernameInput>({
    resolver: zodResolver(forgotUsernameSchema),
  });

  const forgotMutation = useMutation({
    mutationFn: (values: ForgotUsernameInput) => forgotUsernameAccount(values.email),
  });

  const apiError =
    forgotMutation.error instanceof ApiError
      ? forgotMutation.error.message
      : forgotMutation.isError
        ? "Unable to process your request. Please try again."
        : null;

  return (
    <div ref={containerRef} className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-start px-4 pb-10 pt-5 sm:items-center sm:py-8">
        <Card data-gsap="reveal" className="w-full p-2">
          <CardHeader className="items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--primary)]">
              <User className="h-6 w-6" />
            </div>
            <CardTitle className="mt-2 text-2xl">Forgot your username?</CardTitle>
            <CardDescription>
              Enter the email address you registered with and we&apos;ll send all usernames
              associated with it.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {apiError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            {forgotMutation.isSuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{forgotMutation.data.message}</span>
              </div>
            )}

            {!forgotMutation.isSuccess && (
              <form
                onSubmit={handleSubmit((v) => forgotMutation.mutate(v))}
                className="space-y-4"
                noValidate
              >
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Email address</label>
                  <Input
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    {...register("email")}
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={forgotMutation.isPending}
                >
                  {forgotMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 animate-spin" />Sending...</>
                  ) : (
                    "Send my username(s)"
                  )}
                </Button>
              </form>
            )}

            <div className="flex items-center justify-between pt-1 text-xs">
              <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
                Back to sign in
              </Link>
              <Link
                href="/forgot-password"
                className="text-[var(--muted-foreground)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
