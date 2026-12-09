import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppProviders } from "@/components/providers/app-providers";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "sonner";
import "./globals.css";

const dynaPuff = localFont({
  src: "./fonts/DynaPuff.ttf",
  weight: "700",
  variable: "--font-brand",
});

export const metadata: Metadata = {
  title: "Doodle — Discover People. Build Connections.",
  description:
    "A privacy-first, location-based social networking PWA to discover nearby people and build real communities.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#7c5dfa",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full antialiased ${dynaPuff.variable}`}>
      <head>
        <link
          rel="preconnect"
          href="https://api.protomaps.com"
          crossOrigin="anonymous"
        />
        <link
          rel="preconnect"
          href="https://protomaps.github.io"
          crossOrigin="anonymous"
        />
        <link rel="dns-prefetch" href="https://a.basemaps.cartocdn.com" />
        <link rel="dns-prefetch" href="https://b.basemaps.cartocdn.com" />
      </head>
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)] font-sans transition-colors">
        <AppProviders>
          {children}
          <Toaster />
          <SonnerToaster position="top-center" />
        </AppProviders>
      </body>
    </html>
  );
}
