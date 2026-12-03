"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandWordmark } from "@/components/ui/brand-wordmark";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const CENTERED_AUTH_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
];

export function PublicHeader({ centered }: { centered?: boolean }) {
  const pathname = usePathname();
  const isCentered =
    centered ??
    CENTERED_AUTH_ROUTES.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`)
    );

  if (isCentered) {
    return (
      <header className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3.5 px-4 pb-2 pt-7 sm:px-6">
        <Link
          href="/"
          data-gsap="reveal"
          className="flex items-center text-[var(--foreground)] transition hover:opacity-90"
        >
          <BrandWordmark className="text-3xl sm:text-4xl" />
        </Link>

        <nav
          data-gsap="reveal"
          className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 px-3 py-1.5 shadow-sm backdrop-blur-md"
        >
          <ThemeToggle />
          <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />
          <Link
            href="/discover"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Discover
          </Link>
          <Link
            href="/login"
            className={buttonVariants({
              variant: pathname === "/login" ? "primary" : "outline",
              size: "sm",
            })}
          >
            Log in
          </Link>
          <Link
            href="/register"
            className={buttonVariants({
              variant: pathname === "/register" ? "primary" : "outline",
              size: "sm",
            })}
          >
            Sign up
          </Link>
        </nav>
      </header>
    );
  }

  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-5 sm:px-6">
      <Link href="/" className="flex items-center text-[var(--foreground)]">
        <BrandWordmark className="text-2xl sm:text-[26px]" />
      </Link>

      <nav className="flex items-center gap-1.5 sm:gap-3">
        <ThemeToggle />
        <Link
          href="/discover"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          Discover
        </Link>
        <Link
          href="/login"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Log in
        </Link>
        <Link
          href="/register"
          className={buttonVariants({ variant: "primary", size: "sm" })}
        >
          Sign up
        </Link>
      </nav>
    </header>
  );
}
