import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { HomeMotionWrapper } from "@/components/animations/home-motion";
import { PublicAuthGuard } from "@/components/auth/public-auth-guard";
import { PublicHeader } from "@/components/layout/public-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  return (
    <HomeMotionWrapper>
      <PublicAuthGuard />
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-[#f6f5ff] via-white to-[#eeebff] dark:from-black dark:via-[#050507] dark:to-[#09090b]">
        <PublicHeader />

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 py-10 sm:px-6 sm:py-14">
          <section className="flex flex-col items-start gap-10">
            <div data-gsap="reveal" className="max-w-2xl space-y-6">
            <Badge variant="default">
              <Sparkles className="h-3.5 w-3.5" />
              Discover · Connect · Chat
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight text-[var(--foreground)] sm:text-5xl">
              Discover People. Build Connections. Find Your Community.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[var(--muted-foreground)] sm:text-lg">
              Doodle helps people discover nearby friends who share real
              interests—through privacy-safe maps, profile cards, mutual
              friendships, social feeds, and real-time chat.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                Create Account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section data-gsap="stagger" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-6">
              <Compass className="h-5 w-5 text-[var(--primary)]" />
              <h2 className="mt-3 font-semibold text-[var(--foreground)]">
                Privacy-Safe Map
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]">
                PostGIS-powered nearby discovery with coarsened distances and
                grid-safe map pins.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <Users className="h-5 w-5 text-[var(--primary)]" />
              <h2 className="mt-3 font-semibold text-[var(--foreground)]">
                Interest Matching
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]">
                Filter nearby people by shared hobbies, languages, distance, and
                age preferences.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <MessageCircle className="h-5 w-5 text-[var(--primary)]" />
              <h2 className="mt-3 font-semibold text-[var(--foreground)]">
                Authorized Chat
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]">
                Private 1-to-1 messaging with WebSocket authorization enforced on
                every subscription.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <ShieldCheck className="h-5 w-5 text-[var(--primary)]" />
              <h2 className="mt-3 font-semibold text-[var(--foreground)]">
                Safety & Privacy Controls
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]">
                One-tap blocking, reporting, and location pause to keep your
                space safe.
              </p>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]/70">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[var(--muted-foreground)] sm:px-6">
          <p className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[var(--primary)]" />
            Doodle
          </p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-[var(--foreground)]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[var(--foreground)]">
              Terms of Service
            </Link>
            <Link href="/login" className="hover:text-[var(--foreground)]">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
    </HomeMotionWrapper>
  );
}
