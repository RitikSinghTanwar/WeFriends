"use client";

import { Check, Loader2, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  extractToonPresetId,
  generateRandomToonPresetId,
  TOON_AVATAR_PRESETS,
  toonPresetUri,
} from "@/lib/dicebear";
import { cn } from "@/lib/utils";

export function ToonAvatarPicker({
  selectedAvatarUrl,
  pendingPresetId,
  disabled,
  onSelectPreset,
}: {
  selectedAvatarUrl?: string | null;
  pendingPresetId?: string | null;
  disabled?: boolean;
  onSelectPreset: (presetId: string) => void;
}) {
  const activePresetId = extractToonPresetId(selectedAvatarUrl);
  const isCustomPreset =
    Boolean(activePresetId) &&
    !TOON_AVATAR_PRESETS.some((preset) => preset.id === activePresetId);

  return (
    <div className="w-full space-y-2.5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--foreground)]">
          Pick an avatar style
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => onSelectPreset(generateRandomToonPresetId())}
          className="h-7 px-2 text-xs text-[var(--primary)]"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Surprise me
        </Button>
      </div>

      {isCustomPreset && activePresetId && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/5 px-2.5 py-1.5 text-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={toonPresetUri(activePresetId)}
            alt="Custom avatar"
            className="h-8 w-8 rounded-full object-cover ring-1 ring-[var(--primary)]"
          />
          <span className="font-medium text-[var(--foreground)]">
            Custom look selected
          </span>
        </div>
      )}

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {TOON_AVATAR_PRESETS.map((preset) => {
          const isSelected = activePresetId === preset.id;
          const isPending = pendingPresetId === preset.id;

          return (
            <button
              key={preset.id}
              type="button"
              title={preset.label}
              aria-label={`Choose ${preset.label} avatar`}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onSelectPreset(preset.id)}
              className={cn(
                "group relative flex flex-col items-center gap-1 rounded-xl p-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
                isSelected
                  ? "bg-[var(--primary)]/12 ring-2 ring-[var(--primary)]"
                  : "hover:bg-[var(--surface-muted)]",
                disabled && "cursor-not-allowed opacity-60"
              )}
            >
              <div className="relative h-11 w-11 overflow-hidden rounded-full ring-1 ring-[var(--border)] transition group-hover:scale-105">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={toonPresetUri(preset.id)}
                  alt={preset.label}
                  className="h-full w-full object-cover"
                />
                {isPending && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                  </span>
                )}
              </div>
              {isSelected && !isPending && (
                <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs">
                  <Check className="h-2.5 w-2.5" />
                </span>
              )}
              <span className="max-w-full truncate text-[10px] font-medium text-[var(--muted-foreground)]">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
