"use client";

import { keepPreviousData, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { useUiStore, type AppTheme } from "@/store/ui-store";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:8080";

export function AppProviders({ children }: { children: ReactNode }) {
  const setTheme = useUiStore((state) => state.setTheme);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 5 * 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
            placeholderData: keepPreviousData,
          },
        },
      })
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Initialize saved or preferred color theme
    try {
      const saved = window.localStorage.getItem("doodle_theme");
      if (saved === "dark" || saved === "light") {
        setTheme(saved);
      } else {
        const prefersDark =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches;
        const initial: AppTheme = prefersDark ? "dark" : "light";
        setTheme(initial);
      }
    } catch {
      // Ignore storage errors
    }

    // Non-blocking early backend wake-up ping (helps Render free tier cold starts)
    fetch(`${API_BASE_URL}/api/v1/health`, { method: "GET" }).catch(
      () => undefined
    );

    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, [setTheme]);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
