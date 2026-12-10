"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flame, Loader2, Search, Sparkles, Sticker, X } from "lucide-react";
import { MotionStickerThumb } from "@/components/chats/sticker-message";
import { Input } from "@/components/ui/input";
import {
  BONUS_REACTION_STICKERS,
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
  const [tab, setTab] = useState<"motion" | "static" | "more">("motion");
  const [searchTerm, setSearchTerm] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");

  const klipyQuery = useQuery({
    queryKey: ["klipy-stickers", submittedQuery],
    queryFn: () => fetchKlipyStickers(submittedQuery, 1, 24),
    enabled: open && tab === "more",
    staleTime: 60_000,
    retry: false,
  });

  if (!open) return null;

  const q = searchTerm.trim().toLowerCase();
  const filteredMotion = q
    ? MOTION_STICKERS.filter((s) => s.label.toLowerCase().includes(q))
    : MOTION_STICKERS;
  const filteredStatic = q
    ? OPEN_PEEPS_STICKERS.filter((s) => s.label.toLowerCase().includes(q))
    : OPEN_PEEPS_STICKERS;
  const filteredBonus = q
    ? BONUS_REACTION_STICKERS.filter((s) => s.label.toLowerCase().includes(q))
    : BONUS_REACTION_STICKERS;

  const klipyConfigured = Boolean(klipyQuery.data?.configured && !klipyQuery.isError);
  const klipyItems = klipyConfigured ? (klipyQuery.data?.items ?? []) : [];

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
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
            Motion ({MOTION_STICKERS.length})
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
            Characters ({OPEN_PEEPS_STICKERS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("more")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 transition",
              tab === "more"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-2xs"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Flame className="h-3 w-3" />
            {klipyConfigured ? "KLIPY" : `Vibes (${BONUS_REACTION_STICKERS.length})`}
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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (tab === "more") {
            setSubmittedQuery(searchTerm.trim());
          }
        }}
        className="mb-2.5 flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              tab === "more" && klipyConfigured
                ? "Search KLIPY stickers..."
                : "Filter stickers..."
            }
            className="h-8 rounded-full pl-8 text-xs"
          />
        </div>
        {tab === "more" && klipyConfigured && (
          <button
            type="submit"
            className="h-8 rounded-full bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-foreground)]"
          >
            Search
          </button>
        )}
      </form>

      {tab === "motion" && (
        <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
          {filteredMotion.map((st) => (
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
              <MotionStickerThumb def={st} />
              <span className="mt-1 truncate max-w-full text-[10px] font-semibold text-[var(--foreground)]">
                {st.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {tab === "static" && (
        <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
          {filteredStatic.map((st) => (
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

      {tab === "more" && (
        <>
          {klipyQuery.isLoading ? (
            <div className="flex h-44 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
            </div>
          ) : klipyConfigured && klipyItems.length > 0 ? (
            <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
              {klipyItems.map((item) => (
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
          ) : (
            <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
              {filteredBonus.map((st) => (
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
        </>
      )}
    </div>
  );
}
