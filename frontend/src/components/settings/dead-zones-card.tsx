"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, LocateFixed, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  createDeadZone,
  deleteDeadZone,
  fetchDeadZones,
  toggleDeadZone,
} from "@/services/location";
import { useUiStore } from "@/store/ui-store";

export function DeadZonesCard({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);

  const [label, setLabel] = useState("Home");
  const [radiusMeters, setRadiusMeters] = useState(400);
  const [capturing, setCapturing] = useState(false);

  const zonesQuery = useQuery({
    queryKey: ["location-dead-zones"],
    queryFn: fetchDeadZones,
    enabled,
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: createDeadZone,
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["location-dead-zones"] });
      await queryClient.invalidateQueries({ queryKey: ["location-preferences"] });
      setLabel(created.label.toLowerCase() === "home" ? "Work" : "Home");
      pushToast({
        title: `Dead Zone "${created.label}" saved`,
        description: `Your profile auto-hides whenever you are within ${created.radiusMeters}m.`,
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not save dead zone",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleDeadZone,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["location-dead-zones"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDeadZone,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["location-dead-zones"] });
      pushToast({ title: "Dead zone removed", variant: "info" });
    },
  });

  const handleSaveCurrentZone = () => {
    const trimmed = label.trim() || "Home";
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      pushToast({
        title: "GPS unavailable",
        description: "Allow browser location access to set a dead zone around your current spot.",
        variant: "warning",
      });
      return;
    }
    setCapturing(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCapturing(false);
        createMutation.mutate({
          label: trimmed,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          radiusMeters,
        });
      },
      () => {
        setCapturing(false);
        pushToast({
          title: "Location permission needed",
          description: "Allow GPS access to anchor your Home or Work privacy dead zone.",
          variant: "warning",
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const zones = zonesQuery.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-5 w-5 text-[var(--primary)]" />
          Home / Work Privacy Dead Zones
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-xs text-[var(--muted-foreground)]">
          Set up to 2 private zones. Whenever you enter an enabled zone, your live map location is
          automatically cleared so nobody can spot you at home or work.
        </p>

        {zones.length > 0 && (
          <div className="space-y-2">
            {zones.map((zone) => (
              <div
                key={zone.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                    {zone.label} · {zone.radiusMeters}m radius
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    {zone.enabled ? "Auto-hiding active" : "Paused"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={toggleMutation.isPending}
                    onClick={() => toggleMutation.mutate(zone.id)}
                    className={cn(
                      "rounded-full px-3 py-1 text-[11px] font-semibold transition",
                      zone.enabled
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                        : "bg-[var(--surface)] text-[var(--muted-foreground)] border border-[var(--border)]"
                    )}
                  >
                    {zone.enabled ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(zone.id)}
                    aria-label={`Delete ${zone.label} zone`}
                    className="rounded-full p-1.5 text-[var(--muted-foreground)] hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {zones.length < 2 && (
          <div className="space-y-3 rounded-2xl border border-dashed border-[var(--border)] p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--foreground)]">
                  Zone Name
                </label>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={60}
                  placeholder="Home or Work"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-medium">
                  <span>Hide Radius</span>
                  <span className="font-semibold text-[var(--primary)]">{radiusMeters} m</span>
                </div>
                <input
                  type="range"
                  min={150}
                  max={1000}
                  step={50}
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(Number(e.target.value))}
                  className="mt-2 w-full accent-[var(--primary)]"
                />
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={capturing || createMutation.isPending}
              onClick={handleSaveCurrentZone}
            >
              {capturing || createMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" />
              )}
              Set Current Spot as Dead Zone
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
