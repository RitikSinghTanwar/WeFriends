import Link from "next/link";
import { BrandWordmark } from "@/components/ui/brand-wordmark";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function PublicHeader() {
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
