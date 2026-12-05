"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Loader2, MailCheck } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { verifyEmailAccount } from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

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
    const filled = next.join("");
    onChange(filled);
    if (digit && index < 5) {
      inputs.current[index + 1]?.focus();
    }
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
      const nextFocus = Math.min(pasted.length, 5);
      inputs.current[nextFocus]?.focus();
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

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextQuery =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? `?next=${encodeURIComponent(rawNext)}`
      : "";
  const pushToast = useUiStore((state) => state.pushToast);

  const [code, setCode] = useState("");

  const verifyMutation = useMutation({
    mutationFn: (otp: string) => verifyEmailAccount(otp),
    onSuccess: (res) => {
      pushToast({ title: "Email verified", description: res.message });
      router.push(`/login${nextQuery}`);
    },
  });

  // Auto-submit when all 6 digits are filled
  useEffect(() => {
    if (code.length === 6 && /^\d{6}$/.test(code) && !verifyMutation.isPending) {
      verifyMutation.mutate(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const apiError =
    verifyMutation.error instanceof ApiError
      ? verifyMutation.error.message
      : verifyMutation.isError
        ? "Unable to verify the code. Please try again."
        : null;

  const isComplete = code.length === 6 && /^\d{6}$/.test(code);

  return (
    <Card data-gsap="reveal" className="w-full p-2">
      <CardHeader className="items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--primary)]">
          <MailCheck className="h-6 w-6" />
        </div>
        <CardTitle className="mt-2 text-2xl">Check your email</CardTitle>
        <CardDescription>
          We sent a 6-digit code to your email address. Enter it below to activate your account.
          The code expires in 15 minutes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {apiError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{apiError}</span>
          </div>
        )}

        <OtpInput value={code} onChange={setCode} disabled={verifyMutation.isPending} />

        <Button
          type="button"
          className="w-full"
          size="lg"
          disabled={!isComplete || verifyMutation.isPending}
          onClick={() => verifyMutation.mutate(code)}
        >
          {verifyMutation.isPending ? (
            <><Loader2 className="h-4 w-4 animate-spin" />Verifying...</>
          ) : (
            "Verify Email"
          )}
        </Button>

        <p className="text-center text-xs text-[var(--muted-foreground)]">
          Didn&apos;t receive the code? Check your spam folder or{" "}
          <Link href="/register" className="font-semibold text-[var(--primary)] hover:underline">
            register again
          </Link>
          .
        </p>

        <div className="text-center text-xs">
          <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
            Back to sign in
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
