"use client";

import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertCircle, Loader2, MailCheck } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { verifyEmailSchema, type VerifyEmailInput } from "@/features/auth/schemas";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { verifyEmailAccount } from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";
  const rawNext = searchParams.get("next");
  const nextQuery =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? `?next=${encodeURIComponent(rawNext)}`
      : "";
  const pushToast = useUiStore((state) => state.pushToast);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<VerifyEmailInput>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: { token: initialToken },
  });

  useEffect(() => {
    if (initialToken) {
      setValue("token", initialToken);
    }
  }, [initialToken, setValue]);

  const verifyMutation = useMutation({
    mutationFn: (values: VerifyEmailInput) => verifyEmailAccount(values.token),
    onSuccess: (res) => {
      pushToast({
        title: "Email verified",
        description: res.message,
      });
      router.push(`/login${nextQuery}`);
    },
  });

  const apiError =
    verifyMutation.error instanceof ApiError
      ? verifyMutation.error.message
      : verifyMutation.isError
        ? "Unable to verify email token."
        : null;

  return (
    <Card data-gsap="reveal" className="w-full p-2">
      <CardHeader className="items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--primary)]">
          <MailCheck className="h-6 w-6" />
        </div>
        <CardTitle className="mt-2 text-2xl">Verify your email</CardTitle>
        <CardDescription>
          Paste the verification code sent to your email address to activate
          your account.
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
          onSubmit={handleSubmit((v) => verifyMutation.mutate(v))}
          className="space-y-4"
          noValidate
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium">
              Verification code
            </label>
            <Input placeholder="Paste verification code" {...register("token")} />
            {errors.token && (
              <p className="mt-1 text-xs text-rose-600">{errors.token.message}</p>
            )}
          </div>

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={verifyMutation.isPending}
          >
            {verifyMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Verifying...
              </>
            ) : (
              "Verify Email"
            )}
          </Button>
        </form>

        <div className="mt-5 text-center text-xs">
          <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
            Return to Login
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapReveal(containerRef, []);

  return (
    <div ref={containerRef} className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 items-start px-4 pb-10 pt-5 sm:items-center sm:py-8">
        <Suspense fallback={<Skeleton className="h-80 w-full" />}>
          <VerifyEmailContent />
        </Suspense>
      </main>
    </div>
  );
}
