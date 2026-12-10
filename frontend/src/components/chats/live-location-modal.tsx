"use client";

import { useState } from "react";
import { Loader2, MapPin, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

const DURATION_OPTIONS = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 480, label: "8 hours" },
] as const;

export function LiveLocationModal({
  open,
  sending,
  onClose,
  onShare,
}: {
  open: boolean;
  sending: boolean;
  onClose: () => void;
  onShare: (payload: {
    latitude: number;
    longitude: number;
    label: string;
    durationMinutes: number;
  }) => void;
}) {
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [label, setLabel] = useState("");
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    setError(null);
    setLabel("");
    onClose();
  };

  const handleShareLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onShare({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: label.trim() || "Live location",
          durationMinutes,
        });
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Allow location access in your browser settings."
            : "Could not read your current location. Please try again."
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 }
    );
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Share Live Location"
      description="Choose how long your live location updates in this chat."
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--foreground)]">
            Share live location for
          </span>
          <div className="grid grid-cols-3 gap-2">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.minutes}
                type="button"
                onClick={() => setDurationMinutes(opt.minutes)}
                className={cn(
                  "rounded-2xl border px-3 py-2.5 text-xs font-semibold transition",
                  durationMinutes === opt.minutes
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
            Note / Place Name (optional)
          </label>
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. On my way, Near Indiranagar Metro..."
            maxLength={140}
          />
        </div>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={locating || sending}
            onClick={handleShareLocation}
          >
            {locating || sending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Navigation className="h-3.5 w-3.5" />
            )}
            {locating ? "Getting location..." : "Share Live Location"}
          </Button>
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          Updates automatically while open and can be stopped anytime.
        </p>
      </div>
    </Modal>
  );
}
