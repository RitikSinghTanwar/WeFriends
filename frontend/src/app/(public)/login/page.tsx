"use client";

import { Suspense, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, Loader2 } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Skeleton } from "@/components/ui/skeleton";
import { loginSchema, type LoginInput } from "@/features/auth/schemas";
import { CURRENT_USER_QUERY_KEY } from "@/hooks/use-auth";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { loginAccount } from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

function safeRedirectTarget(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/discover";
  return raw;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextTarget = safeRedirectTarget(searchParams.get("next"));
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const loginMutation = useMutation({
    mutationFn: loginAccount,
    onSuccess: (user) => {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, user);
      pushToast({ title: `Welcome, ${user.fullName}` });
      router.push(nextTarget);
    },
  });

  const onSubmit = (values: LoginInput) => {
    loginMutation.mutate(values);
  };

  const apiError =
    loginMutation.error instanceof ApiError
      ? loginMutation.error.message
      : loginMutation.isError
        ? "Unable to reach the authentication service."
        : null;

  return (
    <Card data-gsap="reveal" className="w-full p-2">
      <CardHeader>
        <CardTitle className="text-2xl">Sign in</CardTitle>
      </CardHeader>
      <CardContent>
        {apiError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{apiError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
              Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">
                @
              </span>
              <Input
                type="text"
                placeholder="your_username"
                autoComplete="username"
                className="pl-7"
                {...register("identifier")}
              />
            </div>
            {errors.identifier && (
              <p className="mt-1 text-xs text-rose-600">{errors.identifier.message}</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--foreground)]">Password</label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-[var(--primary)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              placeholder="••••••••"
              autoComplete="current-password"
              {...register("password")}
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={loginMutation.isPending}>
            {loginMutation.isPending ? (
              <><Loader2 className="h-4 w-4 animate-spin" />Signing in...</>
            ) : (
              "Sign in"
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            size="md"
            disabled={loginMutation.isPending}
            onClick={() =>
              loginMutation.mutate({ identifier: "demo_user", password: "Demo@12345" })
            }
          >
            Try Demo Account
          </Button>
        </form>

        <div className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 text-center text-xs text-[var(--muted-foreground)]">
          <p>
            Forgot your username?{" "}
            <Link href="/forgot-username" className="font-semibold text-[var(--primary)] hover:underline">
              Recover username
            </Link>
          </p>
          <p>
            New to Doodle?{" "}
            <Link href="/register" className="font-semibold text-[var(--primary)] hover:underline">
              Create account
            </Link>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapReveal(containerRef, []);

  return (
    <div ref={containerRef} className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-start px-4 pb-10 pt-5 sm:items-center sm:py-8">
        <Suspense fallback={<Skeleton className="h-80 w-full" />}>
          <LoginContent />
        </Suspense>
      </main>
    </div>
  );
}
