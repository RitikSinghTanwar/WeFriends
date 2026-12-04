"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Loader2, LocateFixed, Minus, Plus } from "lucide-react";
import {
  createCartoBasemapStyle,
  getProtomapsStyleUrl,
} from "@/components/discovery/carto-map-style";
import { dicebearUrl } from "@/lib/dicebear";
import { resolveBackendMediaUrl } from "@/lib/api-client";
import type { NearbyMapMarkerDto } from "@/services/discovery";
import { type AppTheme, useUiStore } from "@/store/ui-store";

const OSM_FALLBACK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-fallback",
      type: "raster",
      source: "osm",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const PIN_RING_PALETTE = [
  "#8b5cf6",
  "#14b8a6",
  "#ec4899",
  "#6366f1",
  "#10b981",
  "#f59e0b",
];

function hashColorIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % PIN_RING_PALETTE.length;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function createGeoCircle(
  lat: number,
  lng: number,
  radiusKm: number,
  steps = 72
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const earthRadiusKm = 6371;
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  const d = Math.max(0.25, radiusKm) / earthRadiusKm;
  const ring: [number, number][] = [];

  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 2 * Math.PI;
    const pLat = Math.asin(
      Math.sin(latRad) * Math.cos(d) +
        Math.cos(latRad) * Math.sin(d) * Math.cos(bearing)
    );
    const pLng =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(d) * Math.cos(latRad),
        Math.cos(d) - Math.sin(latRad) * Math.sin(pLat)
      );
    ring.push([(pLng * 180) / Math.PI, (pLat * 180) / Math.PI]);
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [ring],
        },
        properties: {},
      },
    ],
  };
}

function createEmptyGeoCollection(): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: "FeatureCollection",
    features: [],
  };
}

function zoomForRadius(radiusKm: number): number {
  if (radiusKm <= 0) return 4.2;
  if (radiusKm <= 1) return 14.0;
  if (radiusKm <= 2) return 13.0;
  if (radiusKm <= 5) return 11.9;
  if (radiusKm <= 10) return 10.9;
  if (radiusKm <= 25) return 9.6;
  return 8.6;
}

function createCenterDotElement(): HTMLDivElement {
  const root = document.createElement("div");
  root.className = "relative flex h-12 w-12 items-center justify-center pointer-events-none";
  root.innerHTML = `
    <span class="wefriends-center-pulse absolute h-10 w-10 rounded-full bg-violet-500/30"></span>
    <span class="absolute h-7 w-7 rounded-full bg-violet-400/25 border border-violet-300/60"></span>
    <span class="relative h-3.5 w-3.5 rounded-full bg-[#7c5dfa] ring-[3px] ring-white shadow-md"></span>
  `;
  return root;
}

function createPersonPinElement(
  marker: NearbyMapMarkerDto,
  isSelected: boolean
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", `${marker.displayName}, ${marker.distanceLabel}`);
  btn.className = "group relative flex flex-col items-center cursor-pointer focus:outline-none";

  const accent = PIN_RING_PALETTE[hashColorIndex(marker.userId)];
  const resolvedAvatar = marker.avatarUrl
    ? resolveBackendMediaUrl(marker.avatarUrl)
    : dicebearUrl(marker.displayName, marker.gender);
  const labelName = escapeHtml(marker.displayName.split(" ")[0] ?? marker.displayName);

  const haloHtml = isSelected
    ? `<span class="absolute -inset-2 rounded-full border-2 border-[#7c5dfa]/65 bg-[#7c5dfa]/15 shadow-lg transition-transform duration-150"></span>`
    : `<span class="absolute -inset-1 rounded-full bg-white/40 opacity-0 transition group-hover:opacity-100"></span>`;

  // Always show image (real photo or DiceBear SVG); initials only if both fail
  const initials = escapeHtml(getInitials(marker.displayName));
  const fallbackHtml = `<span class="flex h-full w-full items-center justify-center rounded-full text-xs font-bold text-white" style="background: linear-gradient(135deg, ${accent}, #7c5dfa)">${initials}</span>`;
  const innerHtml = `<img src="${escapeHtml(resolvedAvatar ?? "")}" alt="${labelName}" class="h-full w-full rounded-full object-cover" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex'" /><span class="hidden h-full w-full items-center justify-center rounded-full text-xs font-bold text-white" style="background: linear-gradient(135deg, ${accent}, #7c5dfa)">${initials}</span>`;

  btn.innerHTML = `
    <div class="relative flex h-10 w-10 items-center justify-center transition-transform duration-150 ${
      isSelected ? "scale-110" : "group-hover:scale-105"
    }">
      ${haloHtml}
      <div class="relative h-10 w-10 rounded-full rounded-bl-[4px] -rotate-45 bg-white p-[2.5px] shadow-[0_6px_16px_rgba(37,31,71,0.2)]" style="border: 1.5px solid ${
        isSelected ? "#7c5dfa" : accent
      }">
        <div class="h-full w-full rotate-45 overflow-hidden rounded-full">
          ${innerHtml}
        </div>
      </div>
    </div>
  `;
  return btn;
}

function createClusterPinElement(count: number): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", `${count} nearby people cluster`);
  btn.className =
    "group relative flex h-10 w-10 items-center justify-center cursor-pointer transition-transform duration-150 hover:scale-105 focus:outline-none";

  const text = count >= 8 ? "8+" : String(count);
  btn.innerHTML = `
    <span class="flex h-9 w-9 -rotate-45 items-center justify-center rounded-full rounded-bl-[4px] bg-gradient-to-br from-[#8b6eff] to-[#6a48f5] shadow-[0_6px_16px_rgba(106,72,245,0.34)] ring-2 ring-white/85">
      <span class="rotate-45 text-xs font-bold text-white">${text}</span>
    </span>
  `;
  return btn;
}

interface ClusteredItem {
  kind: "single" | "cluster";
  longitude: number;
  latitude: number;
  marker?: NearbyMapMarkerDto;
  count: number;
}

function clusterMarkersInScreenSpace(
  map: maplibregl.Map,
  markers: NearbyMapMarkerDto[],
  pixelThreshold = 46
): ClusteredItem[] {
  if (markers.length === 0) return [];
  const zoom = map.getZoom();
  if (zoom >= 15.2 || markers.length <= 2) {
    return markers.map((m) => ({
      kind: "single",
      longitude: m.approximateLongitude,
      latitude: m.approximateLatitude,
      marker: m,
      count: 1,
    }));
  }

  const projected = markers.map((m) => ({
    marker: m,
    pt: map.project([m.approximateLongitude, m.approximateLatitude]),
    used: false,
  }));

  const items: ClusteredItem[] = [];
  for (let i = 0; i < projected.length; i++) {
    if (projected[i].used) continue;
    projected[i].used = true;
    const group = [projected[i]];

    for (let j = i + 1; j < projected.length; j++) {
      if (projected[j].used) continue;
      const dx = projected[i].pt.x - projected[j].pt.x;
      const dy = projected[i].pt.y - projected[j].pt.y;
      if (dx * dx + dy * dy <= pixelThreshold * pixelThreshold) {
        projected[j].used = true;
        group.push(projected[j]);
      }
    }

    if (group.length === 1) {
      const m = group[0].marker;
      items.push({
        kind: "single",
        longitude: m.approximateLongitude,
        latitude: m.approximateLatitude,
        marker: m,
        count: 1,
      });
    } else {
      const avgLng =
        group.reduce((sum, g) => sum + g.marker.approximateLongitude, 0) /
        group.length;
      const avgLat =
        group.reduce((sum, g) => sum + g.marker.approximateLatitude, 0) /
        group.length;
      items.push({
        kind: "cluster",
        longitude: avgLng,
        latitude: avgLat,
        count: group.length,
      });
    }
  }

  return items;
}

export function NearbyMap({
  centerLatitude,
  centerLongitude,
  radiusKm = 5,
  markers,
  selectedMarkerId,
  onSelectMarker,
  onLocateMe,
  isLocating = false,
  fullScreen = true,
}: {
  centerLatitude: number;
  centerLongitude: number;
  radiusKm?: number;
  markers: NearbyMapMarkerDto[];
  selectedMarkerId?: string | null;
  onSelectMarker: (marker: NearbyMapMarkerDto) => void;
  onLocateMe?: () => void;
  isLocating?: boolean;
  fullScreen?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const centerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const domMarkersRef = useRef<maplibregl.Marker[]>([]);
  const markersRef = useRef<NearbyMapMarkerDto[]>(markers);
  const selectedIdRef = useRef<string | null | undefined>(selectedMarkerId);
  const onSelectRef = useRef(onSelectMarker);
  const centerRef = useRef({ lat: centerLatitude, lng: centerLongitude, radiusKm });
  const storeTheme = useUiStore((state) => state.theme);
  const resolvedTheme: AppTheme =
    storeTheme === "dark" ||
    (typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark"))
      ? "dark"
      : "light";
  const themeRef = useRef<AppTheme>(resolvedTheme);
  const fallbackTierRef = useRef<"protomaps" | "carto" | "osm">(
    getProtomapsStyleUrl(resolvedTheme) ? "protomaps" : "carto"
  );

  const [usingRasterFallback, setUsingRasterFallback] = useState(false);

  const renderDomPins = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const old of domMarkersRef.current) {
      old.remove();
    }
    domMarkersRef.current = [];

    const clustered = clusterMarkersInScreenSpace(map, markersRef.current);
    for (const item of clustered) {
      if (item.kind === "single" && item.marker) {
        const markerData = item.marker;
        const isSelected = selectedIdRef.current === markerData.userId;
        const el = createPersonPinElement(markerData, isSelected);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          onSelectRef.current(markerData);
        });
        const glMarker = new maplibregl.Marker({
          element: el,
          anchor: "bottom",
        })
          .setLngLat([item.longitude, item.latitude])
          .addTo(map);
        domMarkersRef.current.push(glMarker);
      } else if (item.kind === "cluster") {
        const el = createClusterPinElement(item.count);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          map.easeTo({
            center: [item.longitude, item.latitude],
            zoom: Math.min(map.getZoom() + 2, 16),
            duration: 320,
          });
        });
        const glMarker = new maplibregl.Marker({
          element: el,
          anchor: "bottom",
        })
          .setLngLat([item.longitude, item.latitude])
          .addTo(map);
        domMarkersRef.current.push(glMarker);
      }
    }
  }, []);

  useEffect(() => {
    markersRef.current = markers;
    selectedIdRef.current = selectedMarkerId;
    onSelectRef.current = onSelectMarker;
    renderDomPins();
  }, [markers, selectedMarkerId, onSelectMarker, renderDomPins]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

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

    const containerEl = containerRef.current;
    const initialProtomapsUrl = getProtomapsStyleUrl(themeRef.current);
    const map = new maplibregl.Map({
      container: containerEl,
      style: initialProtomapsUrl ?? createCartoBasemapStyle(themeRef.current),
      center: [centerLongitude, centerLatitude],
      zoom: zoomForRadius(radiusKm),
      fadeDuration: 0,
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    });

    let protomapsLoaded = false;
    let protomapsErrors = 0;
    let cartoLoaded = false;
    let cartoErrors = 0;

    const addRadiusLayers = () => {
      const { lat, lng, radiusKm: r } = centerRef.current;
      const circleData =
        r <= 0 ? createEmptyGeoCollection() : createGeoCircle(lat, lng, r);
      const isDark = themeRef.current === "dark";

      if (!map.getSource("radius-ring")) {
        map.addSource("radius-ring", {
          type: "geojson",
          data: circleData,
        });
        map.addLayer({
          id: "radius-fill",
          type: "fill",
          source: "radius-ring",
          paint: {
            "fill-color": isDark ? "#9b82ff" : "#7c5dfa",
            "fill-opacity": isDark ? 0.1 : 0.06,
          },
        });
        map.addLayer({
          id: "radius-outline",
          type: "line",
          source: "radius-ring",
          paint: {
            "line-color": isDark ? "#a78bfa" : "#8b6eff",
            "line-width": 1.8,
            "line-dasharray": [3, 3],
            "line-opacity": isDark ? 0.8 : 0.72,
          },
        });
      }
    };

    map.on("sourcedata", (e) => {
      if (e.sourceId === "protomaps" && e.isSourceLoaded) {
        protomapsLoaded = true;
      } else if (e.sourceId === "carto-basemap" && e.isSourceLoaded) {
        cartoLoaded = true;
      }
    });

    map.on("error", (e) => {
      const errEvent = e as {
        sourceId?: string;
        error?: { status?: number };
      };
      const sourceId = errEvent.sourceId;
      const status = errEvent.error?.status;

      if (
        fallbackTierRef.current === "protomaps" &&
        !protomapsLoaded &&
        (!sourceId || sourceId === "protomaps")
      ) {
        protomapsErrors += 1;
        if (status === 401 || status === 403 || protomapsErrors >= 3) {
          fallbackTierRef.current = "carto";
          map.setStyle(createCartoBasemapStyle(themeRef.current));
        }
        return;
      }

      if (
        fallbackTierRef.current === "carto" &&
        sourceId === "carto-basemap" &&
        !cartoLoaded
      ) {
        cartoErrors += 1;
        if (cartoErrors >= 4) {
          fallbackTierRef.current = "osm";
          setUsingRasterFallback(true);
          map.setStyle(OSM_FALLBACK_STYLE);
        }
      }
    });

    map.on("style.load", () => {
      addRadiusLayers();
      renderDomPins();
    });

    map.on("load", () => {
      map.resize();
      addRadiusLayers();
      renderDomPins();
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerEl);

    map.on("zoomend", renderDomPins);
    map.on("moveend", renderDomPins);

    const centerMarker = new maplibregl.Marker({
      element: createCenterDotElement(),
      anchor: "center",
    })
      .setLngLat([centerLongitude, centerLatitude])
      .addTo(map);

    mapRef.current = map;
    centerMarkerRef.current = centerMarker;

    return () => {
      resizeObserver.disconnect();
      for (const m of domMarkersRef.current) {
        m.remove();
      }
      domMarkersRef.current = [];
      centerMarker.remove();
      centerMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Intentionally mounted once for smooth zero-flicker pan/zoom updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderDomPins]);

  useEffect(() => {
    if (themeRef.current === resolvedTheme) return;
    themeRef.current = resolvedTheme;
    const map = mapRef.current;
    if (!map || usingRasterFallback || fallbackTierRef.current === "osm") return;
    const protomapsUrl =
      fallbackTierRef.current === "protomaps"
        ? getProtomapsStyleUrl(resolvedTheme)
        : null;
    map.setStyle(protomapsUrl ?? createCartoBasemapStyle(resolvedTheme));
  }, [resolvedTheme, usingRasterFallback]);

  useEffect(() => {
    const prev = centerRef.current;
    centerRef.current = { lat: centerLatitude, lng: centerLongitude, radiusKm };

    const map = mapRef.current;
    if (!map) return;

    centerMarkerRef.current?.setLngLat([centerLongitude, centerLatitude]);

    const source = map.getSource("radius-ring") as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(
        radiusKm <= 0
          ? createEmptyGeoCollection()
          : createGeoCircle(centerLatitude, centerLongitude, radiusKm)
      );
    }

    const centerChanged =
      Math.abs(prev.lat - centerLatitude) > 0.0002 ||
      Math.abs(prev.lng - centerLongitude) > 0.0002;
    const radiusChanged = prev.radiusKm !== radiusKm;

    if (radiusKm <= 0 && markers.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      for (const m of markers) {
        bounds.extend([m.approximateLongitude, m.approximateLatitude]);
      }
      if (!bounds.isEmpty() && (radiusChanged || centerChanged)) {
        map.fitBounds(bounds, {
          padding: { top: 135, bottom: 135, left: 48, right: 48 },
          maxZoom: 5.5,
          duration: 420,
        });
        return;
      }
    }

    if (centerChanged || radiusChanged) {
      map.easeTo({
        center: [centerLongitude, centerLatitude],
        zoom: zoomForRadius(radiusKm),
        duration: 360,
      });
    }
  }, [centerLatitude, centerLongitude, radiusKm, markers]);

  const handleLocateClick = () => {
    mapRef.current?.easeTo({
      center: [centerLongitude, centerLatitude],
      zoom: zoomForRadius(radiusKm),
      duration: 340,
    });
    onLocateMe?.();
  };

  return (
    <div
      className={
        fullScreen
          ? `wefriends-map-canvas ${usingRasterFallback ? "wefriends-osm-pastel " : ""}absolute inset-0 h-full w-full overflow-hidden bg-[#fbf8f3] dark:bg-[#09090b]`
          : `wefriends-map-canvas ${usingRasterFallback ? "wefriends-osm-pastel " : ""}relative h-[520px] w-full overflow-hidden rounded-3xl border border-[var(--border)] bg-[#fbf8f3] dark:bg-[#09090b] shadow-sm`
      }
    >
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {/* Bottom-Right Floating Controls matching reference UI */}
      <div className="pointer-events-auto absolute bottom-24 right-3 z-20 flex flex-col gap-2 sm:bottom-6 sm:right-5">
        <button
          type="button"
          onClick={handleLocateClick}
          aria-label="Center map on my location"
          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 text-[var(--foreground)] shadow-lg shadow-violet-950/10 dark:shadow-black/60 backdrop-blur-md transition active:scale-95 hover:bg-[var(--surface-muted)]"
        >
          {isLocating ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
          ) : (
            <LocateFixed className="h-4 w-4 text-[var(--foreground)]" />
          )}
        </button>

        <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 shadow-lg shadow-violet-950/10 dark:shadow-black/60 backdrop-blur-md">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
            aria-label="Zoom in map"
            className="flex h-10 w-10 items-center justify-center text-[var(--foreground)] transition active:scale-95 hover:bg-[var(--surface-muted)]"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="mx-2 h-px bg-[var(--border)]/80" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
            aria-label="Zoom out map"
            className="flex h-10 w-10 items-center justify-center text-[var(--foreground)] transition active:scale-95 hover:bg-[var(--surface-muted)]"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
