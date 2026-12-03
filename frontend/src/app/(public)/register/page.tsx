"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, Loader2 } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { registerSchema, type RegisterInput } from "@/features/auth/schemas";
import { ApiError } from "@/lib/api-client";
import { registerAccount } from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

export default function RegisterPage() {
  const router = useRouter();
  const pushToast = useUiStore((state) => state.pushToast);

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
    mutationFn: (values: RegisterInput) =>
      registerAccount({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        dateOfBirth: values.dateOfBirth,
        city: values.city,
        confirmAdult18Plus: values.acceptPolicies,
        acceptTerms: values.acceptPolicies,
        acceptPrivacy: values.acceptPolicies,
      }),
    onSuccess: (res) => {
      pushToast({
        title: "Account created",
        description: res.message,
      });
      if (res.requiresVerification === false) {
        router.push("/login");
      } else {
        router.push("/verify-email");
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
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-8">
        <Card className="w-full p-2">
          <CardHeader>
            <Badge variant="default" className="w-fit">
              Adults 18+ Only
            </Badge>
            <CardTitle className="mt-2 text-2xl">Create your account</CardTitle>
            <CardDescription>
              Join Near Me Friends. Your exact location is never shared publicly.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {apiError && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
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
                <label className="mb-1.5 block text-xs font-medium">Email address</label>
                <Input type="email" placeholder="you@example.com" {...register("email")} />
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Date of birth (18+)
                  </label>
                  <Input type="date" {...register("dateOfBirth")} />
                  {errors.dateOfBirth && (
                    <p className="mt-1 text-xs text-rose-600">
                      {errors.dateOfBirth.message}
                    </p>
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
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Password</label>
                  <Input type="password" placeholder="10+ chars, upper/lower/digit" {...register("password")} />
                  {errors.password && (
                    <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Confirm password
                  </label>
                  <Input type="password" placeholder="Repeat password" {...register("confirmPassword")} />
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
                  I confirm I am at least 18 years old and agree to the{" "}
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
