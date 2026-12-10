"use client";

import { ExternalLink, Loader2, MapPin, ShieldCheck, Trees, Coffee, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { SafeSpotSuggestionDto, SafeSpotsResponseDto } from "@/services/chat";

function CategoryIcon({ category }: { category: string }) {
  if (category.includes("Park")) return <Trees className="h-4 w-4 text-emerald-500" />;
  if (category.includes("Library")) return <BookOpen className="h-4 w-4 text-sky-500" />;
  return <Coffee className="h-4 w-4 text-amber-500" />;
}

export function SafeSpotModal({
  open,
  loading,
  sharing = false,
  data,
  onClose,
  onShareSpot,
}: {
  open: boolean;
  loading: boolean;
  sharing?: boolean;
  data?: SafeSpotsResponseDto;
  onClose: () => void;
  onShareSpot: (spot: SafeSpotSuggestionDto) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Safe Midpoint Meetup Spots"
      description="Public cafes, parks & libraries roughly halfway between you — neither user's GPS location is revealed."
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Blind server-side midpoint calculated privately.</span>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-[var(--muted-foreground)]">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
            Finding busy public places near your midpoint...
          </div>
        ) : !data || data.suggestions.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--muted-foreground)]">
            No public meetup spots found right now. Try sharing a general area instead.
          </p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
            {data.suggestions.map((spot) => {
              const mapsHref = `https://www.google.com/maps/search/?api=1&query=${spot.latitude},${spot.longitude}`;
              return (
                <div
                  key={`${spot.name}-${spot.latitude}`}
                  className="flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                      <CategoryIcon category={spot.category} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--foreground)]">
                        {spot.name}
                      </p>
                      <p className="text-[11px] text-[var(--muted-foreground)]">
                        {spot.category} · {spot.distanceLabel}
                      </p>
                      <p className="truncate text-[10px] text-[var(--muted-foreground)]">
                        {spot.addressLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${spot.name} in Google Maps`}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <Button
                      type="button"
                      size="sm"
                      disabled={sharing}
                      onClick={() => onShareSpot(spot)}
                    >
                      <MapPin className="h-3 w-3" />
                      Suggest
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
