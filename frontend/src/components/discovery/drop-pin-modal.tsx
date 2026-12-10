"use client";

import { useState } from "react";
import {
  BookOpen,
  Clock,
  Coffee,
  Compass,
  Dumbbell,
  Film,
  Footprints,
  Gamepad2,
  Laptop,
  MapPin,
  Music,
  Sparkles,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import type { PinCategory } from "@/services/pins";

const CATEGORIES: ReadonlyArray<{
  value: PinCategory;
  label: string;
  example: string;
  icon: typeof Coffee;
}> = [
  { value: "CHAI_COFFEE", label: "Chai / Coffee", example: "Grabbing chai nearby", icon: Coffee },
  { value: "SPORTS", label: "Sports", example: "Need 1 player for badminton at 6 PM", icon: Dumbbell },
  { value: "COWORK", label: "Co-work", example: "Co-working at a cafe for 2 hours", icon: Laptop },
  { value: "FOOD", label: "Food", example: "Trying street food around here", icon: Utensils },
  { value: "WALK_RUN", label: "Walk / Run", example: "Evening walk at the park", icon: Footprints },
  { value: "MUSIC", label: "Music / Jam", example: "Acoustic jam session nearby", icon: Music },
  { value: "GAMING", label: "Gaming", example: "Looking for co-op / board game pals", icon: Gamepad2 },
  { value: "STUDY", label: "Study / Books", example: "Quiet reading meetup at cafe", icon: BookOpen },
  { value: "MOVIES", label: "Movies", example: "Catching an evening show nearby", icon: Film },
  { value: "HANGOUT", label: "Hangout", example: "Free to chill & explore", icon: Compass },
  { value: "CUSTOM", label: "Custom", example: "Write your own activity...", icon: Sparkles },
];

const DURATIONS = [
  { minutes: 120, label: "2 hours" },
  { minutes: 180, label: "3 hours" },
  { minutes: 240, label: "4 hours" },
];

export function DropPinModal({
  open,
  defaultAreaLabel,
  submitting = false,
  onClose,
  onSubmit,
}: {
  open: boolean;
  defaultAreaLabel?: string | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    category: PinCategory;
    areaLabel?: string;
    durationMinutes: number;
    maxParticipants: number;
  }) => void;
}) {
  const [category, setCategory] = useState<PinCategory>("CHAI_COFFEE");
  const [customCategory, setCustomCategory] = useState("");
  const [title, setTitle] = useState("");
  const [areaLabel, setAreaLabel] = useState(defaultAreaLabel ?? "");
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [maxParticipants, setMaxParticipants] = useState(5);

  const selectedMeta = CATEGORIES.find((c) => c.value === category) ?? CATEGORIES[0];
  const resolvedCategory =
    category === "CUSTOM"
      ? customCategory.trim() || "CUSTOM"
      : category;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Drop a Right Now Pin"
      description="Share a spontaneous 2–4 hour plan. People nearby can tap I'm in to join a mini chat thread."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = title.trim();
          if (trimmed.length < 3 || submitting) return;
          onSubmit({
            title: trimmed,
            category: resolvedCategory,
            areaLabel: areaLabel.trim() || undefined,
            durationMinutes,
            maxParticipants,
          });
        }}
        className="space-y-4"
      >
        <div>
          <label className="mb-2 block text-xs font-semibold text-[var(--foreground)]">
            Activity
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((item) => {
              const Icon = item.icon;
              const active = category === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setCategory(item.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition",
                    active
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "bg-[var(--surface-muted)] text-[var(--foreground)] hover:bg-[var(--border)]"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          {category === "CUSTOM" && (
            <Input
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              maxLength={32}
              placeholder="Enter custom activity (e.g. Cycling, Photography)"
              className="mt-2.5"
              required
            />
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--foreground)]">
            Micro-plan
          </label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={140}
            placeholder={selectedMeta.example}
            required
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
              <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
              Neighborhood / Spot
            </label>
            <Input
              value={areaLabel}
              onChange={(e) => setAreaLabel(e.target.value)}
              maxLength={120}
              placeholder="e.g. Jubilee Hills"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
              <Clock className="h-3.5 w-3.5 text-[var(--primary)]" />
              Auto-expires in
            </label>
            <div className="flex gap-1.5">
              {DURATIONS.map((opt) => (
                <button
                  key={opt.minutes}
                  type="button"
                  onClick={() => setDurationMinutes(opt.minutes)}
                  className={cn(
                    "flex-1 rounded-xl border py-2 text-xs font-medium transition",
                    durationMinutes === opt.minutes
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--foreground)]">Max people</span>
            <span className="font-bold text-[var(--primary)]">{maxParticipants}</span>
          </div>
          <input
            type="range"
            min={2}
            max={12}
            value={maxParticipants}
            onChange={(e) => setMaxParticipants(Number(e.target.value))}
            className="w-full accent-[var(--primary)]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={title.trim().length < 3 || submitting}
          >
            {submitting ? "Dropping Pin..." : "Drop Pin Now"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
