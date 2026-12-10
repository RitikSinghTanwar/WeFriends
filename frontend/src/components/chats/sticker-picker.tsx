"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Search, Sparkles, Sticker, X } from "lucide-react";
import { LottiePlayer } from "@/components/chats/lottie-player";
import { Input } from "@/components/ui/input";
import {
  getOpenPeepsStickerUri,
  MOTION_STICKERS,
  OPEN_PEEPS_STICKERS,
} from "@/lib/stickers";
import { cn } from "@/lib/utils";
import { fetchKlipyStickers, type StickerProvider } from "@/services/chat";

export function StickerPickerPanel({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (payload: {
    provider: StickerProvider;
    stickerId: string;
    stickerUrl?: string | null;
    animated: boolean;
  }) => void;
}) {
  const [tab, setTab] = useState<"motion" | "static" | "klipy">("motion");
  const [klipySearch, setKlipySearch] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");

  const klipyQuery = useQuery({
    queryKey: ["klipy-stickers", submittedQuery],
    queryFn: () => fetchKlipyStickers(submittedQuery, 1, 24),
    enabled: open && tab === "klipy",
    staleTime: 60_000,
    retry: false,
  });

  if (!open) return null;

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="inline-flex rounded-full bg-[var(--surface-muted)] p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("motion")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 transition",
              tab === "motion"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-2xs"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Sparkles className="h-3 w-3" />
            Motion
          </button>
          <button
            type="button"
            onClick={() => setTab("static")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 transition",
              tab === "static"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-2xs"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Sticker className="h-3 w-3" />
            Characters
          </button>
          <button
            type="button"
            onClick={() => setTab("klipy")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 transition",
              tab === "klipy"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-2xs"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            KLIPY
          </button>
        </div>

        <button
          type="button"
          aria-label="Close sticker picker"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {tab === "motion" && (
        <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
          {MOTION_STICKERS.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() =>
                onSelect({
                  provider: "LOTTIE",
                  stickerId: st.id,
                  stickerUrl: null,
                  animated: true,
                })
              }
              className="flex flex-col items-center rounded-2xl border border-[var(--border)]/70 bg-[var(--surface-muted)]/40 p-2 transition hover:border-[var(--primary)] hover:bg-[var(--surface-muted)] active:scale-95"
            >
              <div className="h-14 w-14">
                <LottiePlayer animationData={st.animationData} className="h-full w-full" />
              </div>
              <span className="mt-0.5 text-[10px] font-semibold text-[var(--foreground)]">
                {st.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {tab === "static" && (
        <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
          {OPEN_PEEPS_STICKERS.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() =>
                onSelect({
                  provider: "OPEN_PEEPS",
                  stickerId: st.id,
                  stickerUrl: null,
                  animated: false,
                })
              }
              className="flex flex-col items-center rounded-2xl border border-[var(--border)]/70 bg-[var(--surface-muted)]/40 p-2 transition hover:border-[var(--primary)] hover:bg-[var(--surface-muted)] active:scale-95"
            >
              <div className="h-14 w-14 overflow-hidden rounded-2xl border-2 border-white bg-white shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getOpenPeepsStickerUri(st.id)}
                  alt={st.label}
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="mt-1 truncate max-w-full text-[10px] font-semibold text-[var(--foreground)]">
                {st.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {tab === "klipy" && (
        <div className="space-y-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittedQuery(klipySearch.trim());
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
              <Input
                value={klipySearch}
                onChange={(e) => setKlipySearch(e.target.value)}
                placeholder="Search KLIPY stickers..."
                className="h-8 rounded-full pl-8 text-xs"
              />
            </div>
            <button
              type="submit"
              className="h-8 rounded-full bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-foreground)]"
            >
              Search
            </button>
          </form>

          {klipyQuery.isLoading ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
            </div>
          ) : klipyQuery.data && !klipyQuery.data.configured ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] px-4 text-center text-xs text-[var(--muted-foreground)]">
              <p className="font-semibold text-[var(--foreground)]">
                KLIPY API key not configured
              </p>
              <p className="mt-1">
                Set <code className="rounded bg-[var(--surface-muted)] px-1">KLIPY_API_KEY</code> on the backend to browse live animated &amp; static KLIPY stickers. Motion (Lottie) and Open Peeps stickers above work offline right now!
              </p>
            </div>
          ) : (klipyQuery.data?.items ?? []).length === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-[var(--muted-foreground)]">
              No stickers found. Try another keyword!
            </div>
          ) : (
            <div className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
              {(klipyQuery.data?.items ?? []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onSelect({
                      provider: "KLIPY",
                      stickerId: item.id,
                      stickerUrl: item.url,
                      animated: item.animated,
                    })
                  }
                  className="flex h-20 items-center justify-center rounded-2xl border border-[var(--border)]/70 bg-[var(--surface-muted)]/40 p-1.5 transition hover:border-[var(--primary)] hover:bg-[var(--surface-muted)] active:scale-95"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl || item.url}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
