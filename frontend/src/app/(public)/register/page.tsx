"use client";

import { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, Loader2 } from "lucide-react";
import { PublicAuthGuard } from "@/components/auth/public-auth-guard";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { registerSchema, type RegisterInput } from "@/features/auth/schemas";
import { CURRENT_USER_QUERY_KEY } from "@/hooks/use-auth";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { logoutAccount, loginAccount, registerAccount } from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapReveal(containerRef, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      acceptPolicies: false,
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (values: RegisterInput) => {
      const res = await registerAccount({
        fullName: values.fullName,
        username: values.username,
        email: values.email,
        password: values.password,
        dateOfBirth: values.dateOfBirth,
        city: values.city,
        confirmAdult18Plus: true,
        acceptTerms: values.acceptPolicies,
        acceptPrivacy: values.acceptPolicies,
      });
      if (res.requiresVerification === false) {
        try {
          await logoutAccount().catch(() => {});
          const user = await loginAccount({
            identifier: values.username,
            password: values.password,
          });
          return { res, user };
        } catch {
          return { res, user: null };
        }
      }
      return { res, user: null };
    },
    onSuccess: ({ res, user }) => {
      if (user) {
        queryClient.clear();
        queryClient.setQueryData(CURRENT_USER_QUERY_KEY, user);
        pushToast({
          title: `Welcome, ${user.fullName}!`,
          description: "Let's quickly set up your profile.",
        });
        router.replace("/profile?onboarding=1");
        return;
      }
      pushToast({
        title: "Account created",
        description: res.message,
      });
      if (res.requiresVerification === false) {
        router.push("/login?next=/profile?onboarding=1");
      } else {
        router.push("/verify-email?next=/profile?onboarding=1");
      }
    },
  });

  const onSubmit = (values: RegisterInput) => {
    registerMutation.mutate(values);
  };

  const apiError =
    registerMutation.error instanceof ApiError
      ? registerMutation.error.message
      : registerMutation.isError
        ? "Unable to reach the registration service."
        : null;

  return (
    <div ref={containerRef} className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicAuthGuard />
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-lg flex-1 items-start px-4 pb-10 pt-4 sm:items-center sm:py-8">
        <Card data-gsap="reveal" className="w-full p-2">
          <CardHeader>
            <CardTitle className="text-2xl">Create your account</CardTitle>
            <CardDescription>
              Join Doodle. Your exact location is never shared publicly.
            </CardDescription>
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
                <label className="mb-1.5 block text-xs font-medium">Full name</label>
                <Input placeholder="Aarav Sharma" {...register("fullName")} />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-rose-600">{errors.fullName.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">Username</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">@</span>
                  <Input placeholder="aarav_sharma" className="pl-7" {...register("username")} />
                </div>
                <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">3–30 chars, letters/numbers/underscores only. Must be unique.</p>
                {errors.username && (
                  <p className="mt-1 text-xs text-rose-600">{errors.username.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">Email address</label>
                <Input type="email" placeholder="you@example.com" {...register("email")} />
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">Date of birth</label>
                <Input type="date" {...register("dateOfBirth")} />
                <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">You must be 18 or older. Your real age will be shown on your profile.</p>
                {errors.dateOfBirth && (
                  <p className="mt-1 text-xs text-rose-600">{errors.dateOfBirth.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  City / General area
                </label>
                <Input placeholder="Bengaluru" {...register("city")} />
                {errors.city && (
                  <p className="mt-1 text-xs text-rose-600">{errors.city.message}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Password</label>
                  <PasswordInput
                    placeholder="10+ chars, upper/lower/digit"
                    autoComplete="new-password"
                    {...register("password")}
                  />
                  {errors.password && (
                    <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Confirm password
                  </label>
                  <PasswordInput
                    placeholder="Repeat password"
                    autoComplete="new-password"
                    {...register("confirmPassword")}
                  />
                  {errors.confirmPassword && (
                    <p className="mt-1 text-xs text-rose-600">
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl bg-[var(--background)] p-3 text-xs text-[var(--muted-foreground)]">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
                  {...register("acceptPolicies")}
                />
                <span>
                  I agree to the{" "}
                  <Link href="/terms" className="font-medium text-[var(--primary)] underline">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" className="font-medium text-[var(--primary)] underline">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {errors.acceptPolicies && (
                <p className="text-xs text-rose-600">{errors.acceptPolicies.message}</p>
              )}

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={registerMutation.isPending}
              >
                {registerMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating account...
                  </>
                ) : (
                  "Create account"
                )}
              </Button>
            </form>

            <div className="mt-5 text-center text-xs text-[var(--muted-foreground)]">
              Already registered?{" "}
              <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
                Sign in
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
