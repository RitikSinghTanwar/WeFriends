"use client";

import { useRef } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/features/auth/schemas";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { forgotPasswordAccount } from "@/services/auth";

export default function ForgotPasswordPage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapReveal(containerRef, []);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const forgotMutation = useMutation({
    mutationFn: (values: ForgotPasswordInput) =>
      forgotPasswordAccount(values.email),
  });

  const apiError =
    forgotMutation.error instanceof ApiError
      ? forgotMutation.error.message
      : forgotMutation.isError
        ? "Unable to process password reset request."
        : null;

  return (
    <div ref={containerRef} className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-start px-4 pb-10 pt-5 sm:items-center sm:py-8">
        <Card data-gsap="reveal" className="w-full p-2">
          <CardHeader>
            <CardTitle className="text-2xl">Reset password</CardTitle>
            <CardDescription>
              Enter your registered email to receive password reset instructions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {apiError && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            {forgotMutation.isSuccess && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{forgotMutation.data.message}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit((v) => forgotMutation.mutate(v))}
              className="space-y-4"
              noValidate
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium">Email address</label>
                <Input type="email" placeholder="you@example.com" {...register("email")} />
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
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send reset link"
                )}
              </Button>
            </form>
            <div className="mt-5 flex items-center justify-between text-xs">
              <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
                Back to login
              </Link>
              <Link href="/reset-password" className="text-[var(--muted-foreground)] hover:underline">
                Already have a token?
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
