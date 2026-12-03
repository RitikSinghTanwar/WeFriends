import Link from "next/link";
import {
  ArrowRight,
  Lock,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { HomeMotionWrapper } from "@/components/animations/home-motion";
import { BackendStatusBadge } from "@/components/foundation/backend-status-badge";
import { PublicHeader } from "@/components/layout/public-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  return (
    <HomeMotionWrapper>
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-[#f6f5ff] via-white to-[#eeebff] dark:from-black dark:via-[#050507] dark:to-[#09090b]">
        <PublicHeader />

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 py-10 sm:px-6 sm:py-14">
          <section className="grid items-center gap-10 lg:grid-cols-12">
            <div data-gsap="reveal" className="space-y-6 lg:col-span-7">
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
              <Link
                href="/discover"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                <MapPin className="h-4 w-4 text-[var(--primary)]" />
                Open Map
              </Link>
            </div>
          </div>

          <div data-gsap="reveal" className="space-y-4 lg:col-span-5">
            <Card data-gsap="float" className="overflow-hidden border-[var(--border)] bg-[var(--surface)]/95 p-6 shadow-md shadow-violet-950/5 dark:shadow-black/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                  Nearby Preview
                </span>
                <Badge variant="success">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Nearby: On
                </Badge>
              </div>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between rounded-2xl bg-[var(--background)] p-4">
                  <div>
                    <p className="font-semibold text-[var(--foreground)]">
                      Aarav, 24
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      ~1.2 km away · Tech, Coffee
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-medium text-white">
                    Connect
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-[var(--background)] p-4">
                  <div>
                    <p className="font-semibold text-[var(--foreground)]">
                      Shared Interests Nearby
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      ~1.4 km away · Photography, Travel
                    </p>
                  </div>
                  <Link
                    href="/discover"
                    className="rounded-full bg-[var(--surface-muted)] px-3.5 py-1.5 text-xs font-medium text-[var(--primary)] hover:bg-violet-200/70 dark:hover:bg-[var(--border)]"
                  >
                    Open
                  </Link>
                </div>
              </div>
            </Card>

            <BackendStatusBadge />
          </div>
        </section>

        <section data-gsap="stagger" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-6">
              <MapPin className="h-5 w-5 text-[var(--primary)]" />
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
