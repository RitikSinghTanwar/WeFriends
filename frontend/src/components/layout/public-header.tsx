import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export function PublicHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
      <Link href="/" className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--primary)] text-white shadow-sm shadow-violet-600/20">
          <Compass className="h-5 w-5" />
        </div>
        <span className="block text-base font-bold tracking-tight text-[var(--foreground)] sm:text-lg">
          Near Me Friends
        </span>
      </Link>

      <nav className="flex items-center gap-2 sm:gap-3">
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
          Join 18+
        </Link>
      </nav>
    </header>
  );
}

