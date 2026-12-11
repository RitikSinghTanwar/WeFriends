"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Compass, ExternalLink, Footprints, LocateFixed, X } from "lucide-react";
import {
  createCartoBasemapStyle,
  getProtomapsStyleUrl,
} from "@/components/discovery/carto-map-style";
import { dicebearUrl } from "@/lib/dicebear";
import { resolveBackendMediaUrl } from "@/lib/api-client";
import type { LocationShareViewDto } from "@/services/chat";
import {
  fetchWalkingRoute,
  formatDistanceLabel,
  formatWalkEtaLabel,
  haversineMeters,
} from "@/services/geo";
import { type AppTheme, useUiStore } from "@/store/ui-store";

interface TrackedCoords {
  latitude: number;
  longitude: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function createMeLiveDot(): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "relative flex h-10 w-10 items-center justify-center pointer-events-none";
  el.innerHTML = `
    <span class="wefriends-center-pulse absolute h-9 w-9 rounded-full bg-[#2563eb]/30"></span>
    <span class="relative flex h-4 w-4 items-center justify-center rounded-full bg-[#2563eb] ring-[3px] ring-white shadow-md"></span>
  `;
  return el;
}

function createFriendPin(
  name: string,
  avatarUrl?: string | null,
  gender?: string | null
): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "relative flex flex-col items-center pointer-events-none";
  const toonFallback = dicebearUrl(name || "Friend", gender);
  const uploaded = avatarUrl ? resolveBackendMediaUrl(avatarUrl) : null;
  const bgUrls = uploaded
    ? `url('${escapeHtml(uploaded)}'), url('${escapeHtml(toonFallback)}')`
    : `url('${escapeHtml(toonFallback)}')`;

  el.innerHTML = `
    <div class="relative flex h-11 w-11 items-center justify-center">
      <span class="absolute -inset-1 rounded-full bg-emerald-400/30 animate-ping"></span>
      <div class="relative h-10 w-10 rounded-full rounded-bl-[4px] -rotate-45 bg-white p-[2.5px] shadow-xl border-2 border-emerald-500">
        <div class="h-full w-full rotate-45 overflow-hidden rounded-full" style="background-image: ${bgUrls}; background-size: cover; background-position: center;"></div>
      </div>
    </div>
    <span class="mt-0.5 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white shadow backdrop-blur-sm max-w-[120px] truncate">${escapeHtml(name)}</span>
  `;
  return el;
}

export function LiveLocationMapModal({
  open,
  location,
  senderName,
  senderAvatarUrl,
  senderGender,
  isMine,
  onClose,
}: {
  open: boolean;
  location: LocationShareViewDto | null;
  senderName: string;
  senderAvatarUrl?: string | null;
  senderGender?: string | null;
  isMine: boolean;
  onClose: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const targetMarkerRef = useRef<maplibregl.Marker | null>(null);
  const meMarkerRef = useRef<maplibregl.Marker | null>(null);
  const mapLoadedRef = useRef(false);
  const lastRouteKeyRef = useRef<{
    fromLat: number;
    fromLng: number;
    toLat: number;
    toLng: number;
    at: number;
  } | null>(null);
  const autoFollowRef = useRef(true);

  const storeTheme = useUiStore((state) => state.theme);
  const resolvedTheme: AppTheme =
    storeTheme === "dark" ||
    (typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark"))
      ? "dark"
      : "light";
  const themeRef = useRef<AppTheme>(resolvedTheme);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [myCoords, setMyCoords] = useState<TrackedCoords | null>(null);
  const [routeState, setRouteState] = useState<{
    coordinates: [number, number][];
    distanceMeters: number;
    durationSeconds: number;
    routed: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open || location?.expired) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, [open, location?.expired]);

  const targetLat = location?.latitude ?? 0;
  const targetLng = location?.longitude ?? 0;
  const isStaticPlace = Boolean(location?.label?.startsWith("📍 "));
  const showViewerRoute = Boolean(location && (!isMine || isStaticPlace));

  // Watch the viewer's own live GPS so distance & colored walking route update in real time
  useEffect(() => {
    if (!open || typeof navigator === "undefined" || !("geolocation" in navigator)) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setMyCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3_000, timeout: 10_000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [open]);

  // Fetch open-source OSRM highlighted route whenever either person moves >= 18m
  useEffect(() => {
    if (!open || !location || !myCoords || !showViewerRoute) return;

    const prev = lastRouteKeyRef.current;
    const now = Date.now();
    const myMoved = prev
      ? haversineMeters(prev.fromLat, prev.fromLng, myCoords.latitude, myCoords.longitude)
      : Number.POSITIVE_INFINITY;
    const targetMoved = prev
      ? haversineMeters(prev.toLat, prev.toLng, targetLat, targetLng)
      : Number.POSITIVE_INFINITY;

    if (prev && myMoved < 18 && targetMoved < 18 && now - prev.at < 15_000) {
      return;
    }
    if (prev && now - prev.at < 4_500) {
      return;
    }

    lastRouteKeyRef.current = {
      fromLat: myCoords.latitude,
      fromLng: myCoords.longitude,
      toLat: targetLat,
      toLng: targetLng,
      at: now,
    };

    let cancelled = false;
    void fetchWalkingRoute(
      myCoords.latitude,
      myCoords.longitude,
      targetLat,
      targetLng
    )
      .then((res) => {
        if (cancelled) return;
        setRouteState({
          coordinates: res.coordinates,
          distanceMeters: res.distanceMeters,
          durationSeconds: res.durationSeconds,
          routed: res.routed,
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [open, location, myCoords, targetLat, targetLng, showViewerRoute]);

  const directDistanceMeters = useMemo(() => {
    if (!location || !myCoords || !showViewerRoute) return null;
    return haversineMeters(
      myCoords.latitude,
      myCoords.longitude,
      location.latitude,
      location.longitude
    );
  }, [location, myCoords, showViewerRoute]);

  const displayedDistanceMeters =
    directDistanceMeters != null
      ? directDistanceMeters
      : (routeState?.distanceMeters ?? null);

  const displayedEtaSeconds = useMemo(() => {
    if (routeState && routeState.durationSeconds > 0) {
      return routeState.durationSeconds;
    }
    if (displayedDistanceMeters != null) {
      return displayedDistanceMeters / 1.35;
    }
    return null;
  }, [routeState, displayedDistanceMeters]);

  const syncRouteLayerOnMap = useCallback(
    (map: maplibregl.Map) => {
      const coords: [number, number][] =
        routeState?.coordinates && routeState.coordinates.length >= 2
          ? routeState.coordinates
          : showViewerRoute && myCoords && location
            ? [
                [myCoords.longitude, myCoords.latitude],
                [location.longitude, location.latitude],
              ]
            : [];

      const featureData: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
        type: "FeatureCollection",
        features:
          coords.length >= 2
            ? [
                {
                  type: "Feature",
                  geometry: {
                    type: "LineString",
                    coordinates: coords,
                  },
                  properties: {},
                },
              ]
            : [],
      };

      const isDark = themeRef.current === "dark";
      const existing = map.getSource("live-walk-route") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (existing) {
        existing.setData(featureData);
      } else {
        map.addSource("live-walk-route", {
          type: "geojson",
          data: featureData,
        });
        map.addLayer({
          id: "live-walk-route-casing",
          type: "line",
          source: "live-walk-route",
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": isDark ? "#312e81" : "#1d4ed8",
            "line-width": 10,
            "line-opacity": 0.35,
          },
        });
        map.addLayer({
          id: "live-walk-route-core",
          type: "line",
          source: "live-walk-route",
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": "#3b82f6",
            "line-width": 5.5,
            "line-opacity": 0.96,
          },
        });
      }
    },
    [routeState, showViewerRoute, myCoords, location]
  );

  const fitBothMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map || !location) return;
    autoFollowRef.current = true;
    if (showViewerRoute && myCoords) {
      const bounds = new maplibregl.LngLatBounds();
      bounds.extend([location.longitude, location.latitude]);
      bounds.extend([myCoords.longitude, myCoords.latitude]);
      if (routeState?.coordinates) {
        for (const c of routeState.coordinates) {
          bounds.extend(c);
        }
      }
      map.fitBounds(bounds, {
        padding: { top: 88, bottom: 72, left: 48, right: 48 },
        maxZoom: 16.5,
        duration: 420,
      });
    } else {
      map.easeTo({
        center: [location.longitude, location.latitude],
        zoom: 15.5,
        duration: 420,
      });
    }
  }, [showViewerRoute, location, myCoords, routeState]);

  // Mount MapLibre GL instance while modal is open
  useEffect(() => {
    if (!open || !location || !containerRef.current || mapRef.current) return;

    const configuredBasePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(
      /\/$/,
      ""
    );
    const runtimeBasePath =
      configuredBasePath ||
      (typeof window !== "undefined" &&
      (window.location.pathname === "/WeFriends" ||
        window.location.pathname.startsWith("/WeFriends/"))
        ? "/WeFriends"
        : "");
    maplibregl.setWorkerUrl(`${runtimeBasePath}/maplibre-gl-worker.mjs`);

    const protomapsUrl = getProtomapsStyleUrl(themeRef.current);
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: protomapsUrl ?? createCartoBasemapStyle(themeRef.current),
      center: [location.longitude, location.latitude],
      zoom: 15,
      fadeDuration: 0,
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
    });

    map.on("dragstart", () => {
      autoFollowRef.current = false;
    });

    map.on("style.load", () => {
      mapLoadedRef.current = true;
      syncRouteLayerOnMap(map);
    });

    map.on("load", () => {
      map.resize();
      mapLoadedRef.current = true;
      syncRouteLayerOnMap(map);
    });

    const targetMarker = new maplibregl.Marker({
      element: createFriendPin(senderName, senderAvatarUrl, senderGender),
      anchor: "bottom",
    })
      .setLngLat([location.longitude, location.latitude])
      .addTo(map);

    mapRef.current = map;
    targetMarkerRef.current = targetMarker;

    return () => {
      mapLoadedRef.current = false;
      targetMarker.remove();
      targetMarkerRef.current = null;
      meMarkerRef.current?.remove();
      meMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Mounted once per open session; marker & route updates run via dedicated effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Update markers + highlighted route path + camera bounds on live movement
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !open || !location) return;

    targetMarkerRef.current?.setLngLat([location.longitude, location.latitude]);

    if (showViewerRoute && myCoords) {
      if (!meMarkerRef.current) {
        meMarkerRef.current = new maplibregl.Marker({
          element: createMeLiveDot(),
          anchor: "center",
        })
          .setLngLat([myCoords.longitude, myCoords.latitude])
          .addTo(map);
      } else {
        meMarkerRef.current.setLngLat([myCoords.longitude, myCoords.latitude]);
      }
    }

    if (mapLoadedRef.current) {
      syncRouteLayerOnMap(map);
    }

    if (autoFollowRef.current) {
      fitBothMarkers();
    }
  }, [open, location, showViewerRoute, myCoords, syncRouteLayerOnMap, fitBothMarkers]);

  if (!open || !location) return null;

  const isExpired =
    location.expired ||
    (location.expiresAt ? new Date(location.expiresAt).getTime() <= nowMs : true);
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live location tracking map"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 backdrop-blur-sm sm:p-5"
    >
      <div className="relative flex h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
        {/* Top Live Status HUD */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {!isExpired && (
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                </span>
              )}
              <p className="truncate text-sm font-bold text-[var(--foreground)]">
                {isStaticPlace
                  ? location.label!.replace(/^📍\s*/, "")
                  : isMine
                    ? "Your Live Location"
                    : `${senderName}'s Live Location`}
              </p>
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">
              {isStaticPlace
                ? `Pinned destination · Shared by ${isMine ? "you" : senderName}`
                : location.label || (isExpired ? "Live share ended" : "Sharing live path")}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close live map"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--foreground)] transition hover:opacity-80"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Highlighted Distance + ETA Strip */}
        {showViewerRoute && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)]/70 bg-blue-500/10 px-4 py-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-blue-700 dark:text-blue-300">
              <Footprints className="h-4 w-4 shrink-0" />
              {displayedDistanceMeters != null ? (
                <span>
                  {formatDistanceLabel(displayedDistanceMeters)} apart
                  {displayedEtaSeconds != null
                    ? ` · ${formatWalkEtaLabel(displayedEtaSeconds)}`
                    : ""}
                </span>
              ) : (
                <span>Detecting your GPS for live walking distance...</span>
              )}
            </div>
            {routeState?.routed && (
              <span className="rounded-full bg-blue-600/15 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                Walking route
              </span>
            )}
          </div>
        )}

        {/* Map Canvas */}
        <div className="relative min-h-0 flex-1 bg-[#fbf8f3] dark:bg-[#09090b]">
          <div ref={containerRef} className="absolute inset-0 h-full w-full" />

          {/* Floating Bottom Controls */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/92 px-3 py-1.5 text-[11px] font-medium text-[var(--foreground)] shadow-lg backdrop-blur-md">
              <Compass className="h-3.5 w-3.5 text-emerald-500" />
              <span className="tabular-nums">
                {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
              </span>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={fitBothMarkers}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] shadow-lg backdrop-blur-md transition hover:bg-[var(--surface-muted)]"
              >
                <LocateFixed className="h-3.5 w-3.5 text-[#3b82f6]" />
                Fit Both
              </button>
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] shadow-lg backdrop-blur-md transition hover:bg-[var(--surface-muted)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Google Maps
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
