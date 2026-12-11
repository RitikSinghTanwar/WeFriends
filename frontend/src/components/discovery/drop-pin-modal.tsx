"use client";

import { useEffect, useState } from "react";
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
  Loader2,
  MapPin,
  Music,
  Navigation,
  Search,
  Sparkles,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import {
  fetchActivityPlaceSuggestions,
  formatDistanceLabel,
  haversineMeters,
  searchGeoPlaces,
  type PlacePoiDto,
} from "@/services/geo";
import type { ActivityPinDto, PinCategory } from "@/services/pins";

const CATEGORIES: ReadonlyArray<{
  value: PinCategory;
  label: string;
  example: string;
  icon: typeof Coffee;
}> = [
  { value: "CHAI_COFFEE", label: "Chai / Coffee", example: "Grabbing chai at Third Wave", icon: Coffee },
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

export interface DropPinTargetPlace {
  name: string;
  latitude: number;
  longitude: number;
}

export function DropPinModal({
  open,
  defaultAreaLabel,
  targetPlace,
  editingPin,
  mapCenterLat,
  mapCenterLng,
  submitting = false,
  onClose,
  onSubmit,
}: {
  open: boolean;
  defaultAreaLabel?: string | null;
  targetPlace?: DropPinTargetPlace | null;
  editingPin?: ActivityPinDto | null;
  mapCenterLat?: number;
  mapCenterLng?: number;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    category: PinCategory;
    areaLabel?: string;
    latitude?: number;
    longitude?: number;
    durationMinutes: number;
    maxParticipants: number;
  }) => void;
}) {
  const initialBuiltIn = editingPin
    ? CATEGORIES.find((c) => c.value === editingPin.category)?.value
    : undefined;
  const [category, setCategory] = useState<PinCategory>(
    editingPin ? (initialBuiltIn ?? "CUSTOM") : "CHAI_COFFEE"
  );
  const [customCategory, setCustomCategory] = useState(
    editingPin && !initialBuiltIn ? editingPin.category : ""
  );
  const [title, setTitle] = useState(editingPin?.title ?? "");
  const [areaLabel, setAreaLabel] = useState(
    editingPin?.areaLabel ?? targetPlace?.name ?? defaultAreaLabel ?? ""
  );
  const [pickedDestination, setPickedDestination] =
    useState<DropPinTargetPlace | null>(
      targetPlace ??
        (editingPin?.areaLabel
          ? {
              name: editingPin.areaLabel,
              latitude: editingPin.approximateLatitude,
              longitude: editingPin.approximateLongitude,
            }
          : null)
    );
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState<PlacePoiDto[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [suggestedPlaces, setSuggestedPlaces] = useState<PlacePoiDto[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(() => {
    if (!editingPin) return 180;
    const totalMin = Math.round(
      (new Date(editingPin.expiresAt).getTime() -
        new Date(editingPin.createdAt).getTime()) /
        60_000
    );
    if (totalMin >= 210) return 240;
    if (totalMin <= 150) return 120;
    return 180;
  });
  const [maxParticipants, setMaxParticipants] = useState(
    editingPin?.maxParticipants ?? 5
  );
  const minParticipantsAllowed = editingPin
    ? Math.max(2, editingPin.participantCount)
    : 2;

  const selectedMeta = CATEGORIES.find((c) => c.value === category) ?? CATEGORIES[0];
  const resolvedCategory =
    category === "CUSTOM"
      ? customCategory.trim() || "CUSTOM"
      : category;

  useEffect(() => {
    if (!open || mapCenterLat == null || mapCenterLng == null || pickedDestination) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setLoadingSuggestions(true);
      void fetchActivityPlaceSuggestions(resolvedCategory, mapCenterLat, mapCenterLng)
        .then((res) => {
          if (!cancelled) setSuggestedPlaces(res);
        })
        .catch(() => {
          if (!cancelled) setSuggestedPlaces([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingSuggestions(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, resolvedCategory, mapCenterLat, mapCenterLng, pickedDestination]);

  useEffect(() => {
    const trimmed = placeQuery.trim();
    if (!open || trimmed.length < 2) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setSearchingPlaces(true);
      void searchGeoPlaces(trimmed, mapCenterLat, mapCenterLng)
        .then((res) => {
          if (!cancelled) setPlaceResults(res);
        })
        .catch(() => {
          if (!cancelled) setPlaceResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingPlaces(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, placeQuery, mapCenterLat, mapCenterLng]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPin ? "Edit Activity Pin" : "Drop a Right Now Pin"}
      description={
        editingPin
          ? "Update your activity, spot, expiry time, or member limit."
          : "Share where you're going (or your plan nearby) so others can tap I'm in to join."
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = title.trim();
          if (trimmed.length < 3 || submitting) return;
          onSubmit({
            title: trimmed,
            category: resolvedCategory,
            areaLabel: (pickedDestination?.name || areaLabel).trim() || undefined,
            latitude: pickedDestination?.latitude,
            longitude: pickedDestination?.longitude,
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

        <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
              <Navigation className="h-3.5 w-3.5 text-[var(--primary)]" />
              Where are you going?
            </label>
            {pickedDestination && (
              <button
                type="button"
                onClick={() => {
                  setPickedDestination(null);
                  setAreaLabel(defaultAreaLabel ?? "");
                  setPlaceQuery("");
                }}
                className="text-[11px] font-medium text-[var(--primary)] hover:underline"
              >
                Use my GPS instead
              </button>
            )}
          </div>

          {pickedDestination ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-semibold">
                Pin at {pickedDestination.name}
              </span>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                <Input
                  value={placeQuery}
                  onChange={(e) => setPlaceQuery(e.target.value)}
                  placeholder="Search a cafe, park, mall, or spot..."
                  className="h-9 bg-[var(--surface)] pl-8 text-xs"
                />
                {searchingPlaces && (
                  <Loader2 className="absolute right-3 top-2.5 h-3.5 w-3.5 animate-spin text-[var(--primary)]" />
                )}
              </div>

              {placeQuery.trim().length >= 2 && placeResults.length > 0 && (
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-sm">
                  {placeResults.map((poi) => (
                    <button
                      key={poi.id}
                      type="button"
                      onClick={() => {
                        setPickedDestination({
                          name: poi.name,
                          latitude: poi.latitude,
                          longitude: poi.longitude,
                        });
                        setAreaLabel(poi.name);
                        setPlaceQuery("");
                        setPlaceResults([]);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-[var(--surface-muted)]"
                    >
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[var(--foreground)]">
                          {poi.name}
                        </p>
                        <p className="truncate text-[10px] text-[var(--muted-foreground)]">
                          {poi.tagLabel}
                          {poi.subtitle ? ` · ${poi.subtitle}` : ""}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {placeQuery.trim().length < 2 && (
                <div className="space-y-1.5">
                  {loadingSuggestions ? (
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                      <Loader2 className="h-3 w-3 animate-spin text-[var(--primary)]" />
                      Finding good nearby places for {selectedMeta.label}...
                    </div>
                  ) : suggestedPlaces.length > 0 ? (
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                        Good nearby spots for {selectedMeta.label}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedPlaces.map((poi) => (
                          <button
                            key={poi.id}
                            type="button"
                            onClick={() => {
                              setPickedDestination({
                                name: poi.name,
                                latitude: poi.latitude,
                                longitude: poi.longitude,
                              });
                              setAreaLabel(poi.name);
                              setPlaceQuery("");
                            }}
                            className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] transition hover:border-[var(--primary)] hover:bg-[var(--primary)]/10"
                          >
                            <MapPin className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                            <span className="truncate">{poi.name}</span>
                            {mapCenterLat != null && mapCenterLng != null && (
                              <span className="shrink-0 text-[10px] text-[var(--muted-foreground)]">
                                {formatDistanceLabel(
                                  haversineMeters(
                                    mapCenterLat,
                                    mapCenterLng,
                                    poi.latitude,
                                    poi.longitude
                                  )
                                )}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Leave empty to drop at your current location, or search any place above so friends know where to join.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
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
              placeholder="e.g. Cubbon Park, Jubilee Hills"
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
            min={minParticipantsAllowed}
            max={12}
            value={Math.max(minParticipantsAllowed, maxParticipants)}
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
            {submitting
              ? editingPin
                ? "Saving..."
                : "Dropping Pin..."
              : editingPin
                ? "Save Changes"
                : "Drop Pin Now"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
