"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, Loader2 } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { resetPasswordSchema, type ResetPasswordInput } from "@/features/auth/schemas";
import { ApiError } from "@/lib/api-client";
import { resetPasswordAccount } from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

export default function ResetPasswordPage() {
  const router = useRouter();
  const pushToast = useUiStore((state) => state.pushToast);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
  });

  const resetMutation = useMutation({
    mutationFn: (values: ResetPasswordInput) =>
      resetPasswordAccount({
        token: values.token,
        newPassword: values.newPassword,
      }),
    onSuccess: (res) => {
      pushToast({
        title: "Password updated",
        description: res.message,
      });
      router.push("/login");
    },
  });

  const apiError =
    resetMutation.error instanceof ApiError
      ? resetMutation.error.message
      : resetMutation.isError
        ? "Unable to reset password."
        : null;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-10">
        <Card className="w-full p-2">
          <CardHeader>
            <CardTitle className="text-2xl">Set new password</CardTitle>
            <CardDescription>
              Enter your password reset token and choose a strong new password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {apiError && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit((v) => resetMutation.mutate(v))}
              className="space-y-4"
              noValidate
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium">Reset token</label>
                <Input placeholder="Paste reset token" {...register("token")} />
                {errors.token && (
                  <p className="mt-1 text-xs text-rose-600">{errors.token.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">New password</label>
                <Input
                  type="password"
                  placeholder="10+ chars, upper/lower/digit"
                  {...register("newPassword")}
                />
                {errors.newPassword && (
                  <p className="mt-1 text-xs text-rose-600">{errors.newPassword.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Confirm new password
                </label>
                <Input
                  type="password"
                  placeholder="Repeat new password"
                  {...register("confirmNewPassword")}
                />
                {errors.confirmNewPassword && (
                  <p className="mt-1 text-xs text-rose-600">
                    {errors.confirmNewPassword.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={resetMutation.isPending}
              >
                {resetMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Updating password...
                  </>
                ) : (
                  "Update password"
                )}
              </Button>
            </form>

            <div className="mt-5 text-center text-xs">
              <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
                Back to login
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

