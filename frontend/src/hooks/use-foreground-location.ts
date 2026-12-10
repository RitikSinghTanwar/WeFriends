"use client";

import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  clearMyLocation,
  updateLocationPreferences,
  updateMyLocation,
} from "@/services/location";
import { useUiStore } from "@/store/ui-store";

const CITY_APPROX_COORDS: Record<string, { latitude: number; longitude: number }> = {
  chennai: { latitude: 13.0418, longitude: 80.2341 },
  bengaluru: { latitude: 12.9716, longitude: 77.5946 },
  bangalore: { latitude: 12.9716, longitude: 77.5946 },
  mumbai: { latitude: 19.076, longitude: 72.8777 },
  delhi: { latitude: 28.6139, longitude: 77.209 },
  "new delhi": { latitude: 28.6139, longitude: 77.209 },
  hyderabad: { latitude: 17.385, longitude: 78.4867 },
  pune: { latitude: 18.5204, longitude: 73.8567 },
  kolkata: { latitude: 22.5726, longitude: 88.3639 },
  ahmedabad: { latitude: 23.0365, longitude: 72.5611 },
  jaipur: { latitude: 26.9056, longitude: 75.8027 },
  kochi: { latitude: 9.9658, longitude: 76.2421 },
  chandigarh: { latitude: 30.7415, longitude: 76.783 },
  lucknow: { latitude: 26.85, longitude: 81.0 },
  indore: { latitude: 22.7533, longitude: 75.8937 },
  guwahati: { latitude: 26.1665, longitude: 91.7782 },
  bhubaneswar: { latitude: 20.2898, longitude: 85.8442 },
  srinagar: { latitude: 34.0837, longitude: 74.7973 },
};

export function resolveCityApproxCoords(city?: string | null) {
  const normalized = city?.trim().toLowerCase() ?? "";
  return CITY_APPROX_COORDS[normalized] ?? CITY_APPROX_COORDS.chennai;
}

export function useForegroundLocation(fallbackCity?: string | null) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const locationMutation = useMutation({
    mutationFn: async (coords: {
      latitude: number;
      longitude: number;
      accuracyMeters?: number;
    }) => {
      await updateLocationPreferences({
        sharingEnabled: true,
        defaultRadiusKm: 10,
        precisionMode: "APPROXIMATE",
        ttlMinutes: 60,
      });
      return updateMyLocation(coords);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["location-preferences"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-map"] });
    },
  });

  const applyFallbackCityLocation = useCallback(() => {
    const approx = resolveCityApproxCoords(fallbackCity);
    locationMutation.mutate(
      {
        latitude: approx.latitude,
        longitude: approx.longitude,
        accuracyMeters: 800,
      },
      {
        onSuccess: (res) => {
          setGeoError(null);
          if (res.inDeadZone) {
            pushToast({
              title: `Hidden in Dead Zone${res.deadZoneLabel ? ` (${res.deadZoneLabel})` : ""}`,
              description: "Your profile stays invisible while inside this saved private zone.",
              variant: "info",
            });
          } else {
            pushToast({
              title: "Approximate Location: On",
            });
          }
        },
        onError: () => {
          setGeoError("Sign in to enable live location.");
        },
      }
    );
  }, [fallbackCity, locationMutation, pushToast]);

  const shareCurrentForegroundLocation = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      !window.isSecureContext
    ) {
      applyFallbackCityLocation();
      return;
    }

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      applyFallbackCityLocation();
      return;
    }
    setGeoError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        locationMutation.mutate(
          {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: Math.round(position.coords.accuracy),
          },
          {
            onSuccess: (res) => {
              if (res.inDeadZone) {
                pushToast({
                  title: `Hidden in Dead Zone${res.deadZoneLabel ? ` (${res.deadZoneLabel})` : ""}`,
                  description: "Your profile stays invisible while inside this saved private zone.",
                  variant: "info",
                });
              } else {
                pushToast({
                  title: "Approximate Location: On",
                });
              }
            },
            onError: () => {
              setGeoError("Sign in to enable live location.");
            },
          }
        );
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError("Location permission denied.");
        } else {
          applyFallbackCityLocation();
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 8_000,
        maximumAge: 60_000,
      }
    );
  }, [applyFallbackCityLocation, locationMutation, pushToast]);

  const stopSharingMutation = useMutation({
    mutationFn: async () => {
      await updateLocationPreferences({
        sharingEnabled: false,
        defaultRadiusKm: 10,
        precisionMode: "APPROXIMATE",
        ttlMinutes: 60,
      });
      await clearMyLocation();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["location-preferences"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-map"] });
      pushToast({
        title: "Approximate Location: Off",
      });
    },
  });

  return {
    shareCurrentForegroundLocation,
    stopSharing: stopSharingMutation.mutate,
    isUpdating: locating || locationMutation.isPending || stopSharingMutation.isPending,
    geoError,
  };
}

