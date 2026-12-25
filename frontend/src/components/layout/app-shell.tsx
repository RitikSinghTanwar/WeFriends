"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Compass,
  LogOut,
  Menu,
  MessageCircle,
  Newspaper,
  Settings,
  Shield,
  User,
  Users,
  X,
} from "lucide-react";
import { CallOverlay } from "@/components/calls/call-overlay";
import { Avatar } from "@/components/ui/avatar";
import { BrandWordmark } from "@/components/ui/brand-wordmark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useCurrentUser, useLogoutMutation } from "@/hooks/use-auth";
import { useNotificationStream } from "@/hooks/use-notification-stream";
import { cn } from "@/lib/utils";
import { fetchTotalUnreadCount } from "@/services/chat";
import { fetchLocationPreferences } from "@/services/location";
import { fetchActiveAvatarMakeoverMap } from "@/services/makeovers";
import { fetchNotificationUnreadCount } from "@/services/notifications";
import { fetchMyProfile } from "@/services/profile";
import { useAvatarMakeoverStore } from "@/store/makeover-store";
import { useUiStore } from "@/store/ui-store";

const PRIMARY_TABS = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/feed", label: "Feed", icon: Newspaper },
  { href: "/chats", label: "Chats", icon: MessageCircle },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/profile", label: "Profile", icon: User },
];

const DRAWER_LINKS = [
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const discoveryView = useUiStore((state) => state.discoveryView);
  const drawerOpen = useUiStore((state) => state.isNavDrawerOpen);
  const setDrawerOpen = useUiStore((state) => state.setNavDrawerOpen);
  const isChatThreadOpen = useUiStore((state) => state.isChatThreadOpen);
  const { data: currentUser } = useCurrentUser();
  const logoutMutation = useLogoutMutation();
  const isAuthenticated = Boolean(currentUser);
  useNotificationStream(isAuthenticated, currentUser?.id);

  // Auto-close drawer cleanly whenever route changes
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname, setDrawerOpen]);

  // Close drawer on Escape key; avoid manipulating browser history so drawer links navigate reliably
  useEffect(() => {
    if (!drawerOpen || typeof window === "undefined") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, setDrawerOpen]);

  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const isDiscoverMap = normalizedPath === "/discover" && discoveryView === "map";
  const isChatsRoute =
    normalizedPath === "/chats" || normalizedPath.startsWith("/chats/");
  const isHeroProfileRoute =
    normalizedPath === "/users" || normalizedPath.startsWith("/users/");
  const isProfileRoute = normalizedPath === "/profile";
  const isLockedViewport = isDiscoverMap || isChatsRoute;
  const hideTopHeader =
    isDiscoverMap || isHeroProfileRoute || (isChatsRoute && isChatThreadOpen);
  const hideBottomNav =
    (isChatsRoute && isChatThreadOpen) ||
    normalizedPath === "/users" ||
    normalizedPath.startsWith("/users/");

  const { data: myProfile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: fetchMyProfile,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: locationPrefs } = useQuery({
    queryKey: ["location-preferences"],
    queryFn: fetchLocationPreferences,
    enabled: isAuthenticated && !isDiscoverMap,
    retry: false,
  });

  const { data: unreadMessages = 0 } = useQuery({
    queryKey: ["chat-unread-count"],
    queryFn: fetchTotalUnreadCount,
    enabled: isAuthenticated,
    refetchInterval: () => (useUiStore.getState().stompConnected ? false : 4000),
    retry: false,
  });

  const { data: unreadNotifications = 0 } = useQuery({
    queryKey: ["notifications-unread-count"],
    queryFn: fetchNotificationUnreadCount,
    enabled: isAuthenticated,
    refetchInterval: () => (useUiStore.getState().stompConnected ? false : 4000),
    retry: false,
  });

  const { data: activeMakeovers } = useQuery({
    queryKey: ["active-avatar-makeovers"],
    queryFn: fetchActiveAvatarMakeoverMap,
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (activeMakeovers) {
      useAvatarMakeoverStore.getState().setMakeovers(activeMakeovers);
    } else if (!isAuthenticated) {
      useAvatarMakeoverStore.getState().clear();
    }
  }, [activeMakeovers, isAuthenticated]);

  const locationActive = isAuthenticated
    ? Boolean(locationPrefs?.sharingEnabled && locationPrefs?.hasActiveLocation)
    : false;

  return (
    <div
      className={cn(
        "relative flex flex-col bg-[var(--background)] text-[var(--foreground)]",
        isLockedViewport
          ? cn(
              "h-[100dvh] overflow-hidden",
              isChatsRoute && !hideBottomNav && "pb-20 sm:pb-24"
            )
          : "min-h-screen overflow-x-clip pb-24"
      )}
    >
      {!hideTopHeader && (
        <header className="sticky top-0 z-30 shrink-0 border-b border-[var(--border)]/60 bg-[var(--surface)]/92 backdrop-blur-md">
          <div className="relative mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xs transition active:scale-95 hover:bg-[var(--surface-muted)]"
              >
                <Menu className="h-4 w-4" />
              </button>

              <Link
                href="/discover"
                className={cn(
                  "hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition",
                  locationActive
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted-foreground)]"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    locationActive ? "bg-emerald-500" : "bg-slate-400"
                  )}
                />
                Location: {locationActive ? "On" : "Off"}
              </Link>
            </div>

            <Link
              href="/discover"
              className="absolute left-1/2 -translate-x-1/2 text-[var(--foreground)]"
            >
              <BrandWordmark className="text-2xl" />
            </Link>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle className="hidden sm:inline-flex" />

              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xs transition hover:bg-[var(--surface-muted)]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[9px] font-bold text-[var(--primary-foreground)]">
                    {unreadNotifications > 99 ? "99+" : unreadNotifications}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>
      )}

      <main
        className={
          isDiscoverMap
            ? "relative flex-1 overflow-hidden"
            : isHeroProfileRoute || isProfileRoute
              ? "mx-auto flex w-full max-w-4xl flex-1 flex-col"
              : cn(
                  "mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-4 sm:px-6 sm:py-5",
                  isChatsRoute && "min-h-0 overflow-hidden py-3 sm:py-5"
                )
        }
      >
        {children}
      </main>

      {/* Bottom Floating Dock matching mockup UI */}
      {!hideBottomNav && (
        <nav
          aria-label="Primary app navigation"
          className={cn(
            "fixed bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-2.5 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.08)] dark:shadow-black/70 backdrop-blur-md sm:bottom-5",
            isDiscoverMap
              ? "w-[calc(100%-1.5rem)] max-w-xs sm:max-w-sm"
              : "w-[calc(100%-1.5rem)] max-w-sm"
          )}
        >
          <ul className="grid grid-cols-5 items-center justify-items-center gap-1">
            {PRIMARY_TABS.map((tab) => {
              const Icon = tab.icon;
              const active =
                pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              const isProfileTab = tab.href === "/profile";
              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    aria-label={tab.label}
                    className="group relative flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
                  >
                    {isProfileTab ? (
                      <div
                        className={cn(
                          "flex h-11 w-11 items-center justify-center rounded-full p-0.5 transition",
                          active
                            ? "ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--surface)]"
                            : "opacity-90 group-hover:opacity-100"
                        )}
                      >
                        <Avatar
                          userId={myProfile?.userId}
                          src={myProfile?.avatarUrl}
                          name={myProfile?.displayName ?? currentUser?.fullName ?? "Me"}
                          gender={myProfile?.gender}
                          initials={currentUser ? undefined : "ME"}
                          className="h-10 w-10 text-xs ring-0"
                        />
                      </div>
                    ) : (
                      <span
                        className={cn(
                          "flex h-11 w-11 items-center justify-center rounded-full border transition",
                          active
                            ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                            : "border-[var(--border)]/70 bg-[var(--surface)] text-[var(--muted-foreground)] group-hover:bg-[var(--surface-muted)] group-hover:text-[var(--foreground)]"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                    )}
                    {tab.href === "/chats" && unreadMessages > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[9px] font-bold text-[var(--primary-foreground)] ring-2 ring-[var(--surface)]">
                        {unreadMessages > 99 ? "99+" : unreadMessages}
                      </span>
                    )}
                    <span
                      className={cn(
                        "text-[9px] font-medium leading-none",
                        active ? "text-[var(--foreground)]" : "text-[var(--muted-foreground)]"
                      )}
                    >
                      {tab.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {/* Side Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#1b1636]/45 dark:bg-black/75 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="flex h-full w-72 flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-h-0 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
                <p className="text-[var(--foreground)]">
                  <BrandWordmark className="text-xl" />
                </p>
                <div className="flex items-center gap-1.5">
                  <ThemeToggle />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="rounded-full p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-1">
                {PRIMARY_TABS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setTimeout(() => setDrawerOpen(false), 0)}
                      className={cn(
                        "flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-medium transition",
                        active
                          ? "bg-[var(--surface-muted)] text-[var(--primary)]"
                          : "text-[var(--foreground)]/85 hover:bg-[var(--surface-muted)]/60"
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      {item.href === "/chats" && unreadMessages > 0 && (
                        <span className="rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary-foreground)]">
                          {unreadMessages > 99 ? "99+" : unreadMessages}
                        </span>
                      )}
                    </Link>
                  );
                })}

                <div className="my-2 border-t border-[var(--border)]/70" />

                {DRAWER_LINKS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setTimeout(() => setDrawerOpen(false), 0)}
                      className={cn(
                        "flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-medium transition",
                        active
                          ? "bg-[var(--surface-muted)] text-[var(--primary)]"
                          : "text-[var(--foreground)]/85 hover:bg-[var(--surface-muted)]/60"
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      {item.href === "/notifications" && unreadNotifications > 0 && (
                        <span className="rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary-foreground)]">
                          {unreadNotifications > 99 ? "99+" : unreadNotifications}
                        </span>
                      )}
                    </Link>
                  );
                })}
                {currentUser?.roles?.some(
                  (r) => r === "ROLE_ADMIN" || r === "ROLE_MODERATOR"
                ) && (
                  <Link
                    href="/admin"
                    onClick={() => setTimeout(() => setDrawerOpen(false), 0)}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition",
                      pathname === "/admin"
                        ? "bg-[var(--surface-muted)] text-[var(--primary)]"
                        : "text-[var(--foreground)]/85 hover:bg-[var(--surface-muted)]/60"
                    )}
                  >
                    <Shield className="h-4 w-4" />
                    Admin
                  </Link>
                )}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-[var(--border)] pt-4 text-xs">
              {!currentUser && (
                <Link
                  href="/"
                  onClick={() => setDrawerOpen(false)}
                  className="block rounded-xl px-3 py-2 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)]"
                >
                  Home
                </Link>
              )}
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    logoutMutation.mutate();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setDrawerOpen(false)}
                  className="block rounded-xl px-3 py-2 font-medium text-[var(--primary)] hover:bg-[var(--surface-muted)]"
                >
                  Sign in / Register
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
      <CallOverlay />
    </div>
  );
}
