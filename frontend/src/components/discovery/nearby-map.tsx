"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapPinPlus } from "lucide-react";
import {
  createCartoBasemapStyle,
  getProtomapsStyleUrl,
} from "@/components/discovery/carto-map-style";
import { dicebearUrl } from "@/lib/dicebear";
import { resolveBackendMediaUrl } from "@/lib/api-client";
import type { NearbyMapMarkerDto } from "@/services/discovery";
import { fetchNearbyPlaces, haversineMeters, type PlacePoiDto } from "@/services/geo";
import type { ActivityPinDto } from "@/services/pins";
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

function createEmptyPlacesGeoCollection(): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: [],
  };
}

function placePoiEmoji(category: string): string {
  switch (category) {
    case "park":
      return "🌳";
    case "cafe":
      return "☕";
    case "food":
      return "🍽️";
    case "shop":
      return "🛍️";
    case "building":
      return "🏢";
    case "medical":
      return "🏥";
    case "finance":
      return "🏧";
    case "transit":
      return "🚇";
    case "fitness":
      return "🏋️";
    case "entertainment":
      return "🎬";
    case "study":
      return "📚";
    default:
      return "📍";
  }
}

function createFocusedPlaceElement(place: PlacePoiDto): HTMLDivElement {
  const root = document.createElement("div");
  root.className = "pointer-events-none flex flex-col items-center";
  root.innerHTML = `
    <div class="relative flex flex-col items-center">
      <span class="rounded-full bg-[#10b981] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-lg ring-2 ring-white/90 max-w-[170px] truncate mb-1">
        ${escapeHtml(place.name)}
      </span>
      <div class="relative flex h-9 w-9 items-center justify-center">
        <span class="absolute -inset-1.5 rounded-full bg-emerald-400/35 animate-ping"></span>
        <span class="relative flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-xs text-white shadow-xl ring-[2.5px] ring-white">
          ${placePoiEmoji(place.category)}
        </span>
      </div>
    </div>
  `;
  return root;
}

function placeSortPriority(place: PlacePoiDto): number {
  if (
    place.category === "park" ||
    place.category === "transit" ||
    place.category === "entertainment" ||
    place.category === "study" ||
    place.category === "medical" ||
    place.tagLabel === "Mall / Market" ||
    place.tagLabel === "Landmark"
  ) {
    return 1;
  }
  if (
    place.category === "cafe" ||
    place.category === "food" ||
    place.category === "shop" ||
    place.category === "fitness"
  ) {
    return 2;
  }
  return 3;
}

function placesToGeoJson(places: PlacePoiDto[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: places.map((place) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [place.longitude, place.latitude],
      },
      properties: {
        id: place.id,
        name: place.name,
        category: place.category,
        tagLabel: place.tagLabel,
        subtitle: place.subtitle ?? "",
        priority: placeSortPriority(place),
        label: `${placePoiEmoji(place.category)} ${place.name}`,
      },
    })),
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
  const toonFallback = dicebearUrl(marker.displayName, marker.gender);
  const uploadedAvatar = marker.avatarUrl
    ? resolveBackendMediaUrl(marker.avatarUrl)
    : null;

  const haloHtml = isSelected
    ? `<span class="absolute -inset-2 rounded-full border-2 border-[#7c5dfa]/65 bg-[#7c5dfa]/15 shadow-lg transition-transform duration-150"></span>`
    : `<span class="absolute -inset-1 rounded-full bg-white/40 opacity-0 transition group-hover:opacity-100"></span>`;

  // Layer uploaded photo over local Toon Head SVG so missing remote images fall back seamlessly
  const bgUrls = uploadedAvatar
    ? `url('${escapeHtml(uploadedAvatar)}'), url('${escapeHtml(toonFallback)}')`
    : `url('${escapeHtml(toonFallback)}')`;
  const avatarCss = `background-image: ${bgUrls}; background-size: cover; background-position: center;`;
  const innerHtml = `<div class="h-full w-full rounded-full" style="${avatarCss}"></div>`;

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

function createActivityPinElement(
  pin: ActivityPinDto,
  isSelected: boolean,
  theme: AppTheme
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", `${pin.title} by ${pin.creatorDisplayName}`);
  btn.className =
    "group relative flex items-center cursor-pointer transition-transform duration-150 hover:scale-105 focus:outline-none";

  const iconEmoji =
    pin.category === "CHAI_COFFEE"
      ? "☕"
      : pin.category === "SPORTS"
        ? "🏸"
        : pin.category === "COWORK"
          ? "💻"
          : pin.category === "FOOD"
            ? "🍽️"
            : pin.category === "WALK_RUN"
              ? "🚶"
              : pin.category === "MUSIC"
                ? "🎵"
                : pin.category === "GAMING"
                  ? "🎮"
                  : pin.category === "STUDY"
                    ? "📚"
                    : pin.category === "MOVIES"
                      ? "🎬"
                      : "📌";

  const badgeTone = isSelected
    ? "bg-[#7c5dfa] text-white border-[#a78bfa] ring-2 ring-[#7c5dfa]/45"
    : theme === "dark"
      ? "bg-[#18181f]/95 text-[#fafafa] border-[#383846] ring-1 ring-amber-400/50"
      : "bg-white/95 text-[#111111] border-[#e2e4ea] ring-1 ring-amber-500/45";

  const remainingMin = Math.max(
    1,
    Math.round((new Date(pin.expiresAt).getTime() - Date.now()) / 60000)
  );
  const timeChip =
    remainingMin >= 60
      ? `${Math.floor(remainingMin / 60)}h`
      : `${remainingMin}m`;

  btn.innerHTML = `
    <div class="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-lg backdrop-blur-md ${badgeTone}">
      <span class="relative flex h-2 w-2">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
        <span class="relative inline-flex h-2 w-2 rounded-full bg-amber-500"></span>
      </span>
      <span>${iconEmoji}</span>
      <span class="max-w-[110px] truncate">${escapeHtml(pin.title)}</span>
      <span class="opacity-70 tabular-nums">${timeChip}</span>
    </div>
  `;
  return btn;
}

function createClusterPinElement(count: number, theme: AppTheme): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", `${count} people in this area`);
  btn.className =
    "group relative flex items-center justify-center cursor-pointer transition-transform duration-150 hover:scale-110 focus:outline-none";

  const text = count >= 99 ? "99+" : String(count);
  const sizeClass = count >= 10 ? "h-10 w-10 text-xs" : "h-9 w-9 text-xs";
  const surfaceClass =
    theme === "dark"
      ? "bg-[#18181f]/95 text-[#fafafa] border border-[#32323e] ring-2 ring-[#7c5dfa]/45 shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
      : "bg-white/95 text-[#111111] border border-[#e2e4ea] ring-2 ring-[#7c5dfa]/30 shadow-[0_6px_16px_rgba(17,17,17,0.16)]";

  btn.innerHTML = `
    <span class="flex ${sizeClass} items-center justify-center rounded-full font-bold tabular-nums tracking-tight backdrop-blur-md ${surfaceClass}">
      ${text}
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
  focusMarker,
  focusedPlace,
  activityPins = [],
  selectedPinId,
  onSelectPin,
  onSelectMarker,
  onDropPin,
  placesEnabled = false,
  onSelectPlace,
  onViewportChange,
  fullScreen = true,
}: {
  centerLatitude: number;
  centerLongitude: number;
  radiusKm?: number;
  markers: NearbyMapMarkerDto[];
  selectedMarkerId?: string | null;
  focusMarker?: NearbyMapMarkerDto | null;
  focusedPlace?: PlacePoiDto | null;
  activityPins?: ActivityPinDto[];
  selectedPinId?: string | null;
  onSelectPin?: (pin: ActivityPinDto) => void;
  onSelectMarker: (marker: NearbyMapMarkerDto) => void;
  onDropPin?: () => void;
  placesEnabled?: boolean;
  onSelectPlace?: (place: PlacePoiDto) => void;
  onViewportChange?: (lat: number, lng: number) => void;
  fullScreen?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const centerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const focusedPlaceMarkerRef = useRef<maplibregl.Marker | null>(null);
  const domMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pinMarkersRef = useRef<maplibregl.Marker[]>([]);
  const markersRef = useRef<NearbyMapMarkerDto[]>(markers);
  const activityPinsRef = useRef<ActivityPinDto[]>(activityPins);
  const selectedIdRef = useRef<string | null | undefined>(selectedMarkerId);
  const selectedPinIdRef = useRef<string | null | undefined>(selectedPinId);
  const onSelectRef = useRef(onSelectMarker);
  const onSelectPinRef = useRef(onSelectPin);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const onViewportChangeRef = useRef(onViewportChange);
  const placesEnabledRef = useRef(placesEnabled);
  const placesCacheDataRef = useRef<PlacePoiDto[]>([]);
  const lastPlacesQueryRef = useRef<{ lat: number; lng: number } | null>(null);
  const placesDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
        const el = createClusterPinElement(item.count, themeRef.current);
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
          anchor: "center",
        })
          .setLngLat([item.longitude, item.latitude])
          .addTo(map);
        domMarkersRef.current.push(glMarker);
      }
    }

    for (const oldPin of pinMarkersRef.current) {
      oldPin.remove();
    }
    pinMarkersRef.current = [];
    for (const pin of activityPinsRef.current) {
      const isSelected = selectedPinIdRef.current === pin.id;
      const el = createActivityPinElement(pin, isSelected, themeRef.current);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectPinRef.current?.(pin);
      });
      const glPin = new maplibregl.Marker({
        element: el,
        anchor: "center",
      })
        .setLngLat([pin.approximateLongitude, pin.approximateLatitude])
        .addTo(map);
      pinMarkersRef.current.push(glPin);
    }
  }, []);

  useEffect(() => {
    markersRef.current = markers;
    activityPinsRef.current = activityPins;
    selectedIdRef.current = selectedMarkerId;
    selectedPinIdRef.current = selectedPinId;
    onSelectRef.current = onSelectMarker;
    onSelectPinRef.current = onSelectPin;
    onSelectPlaceRef.current = onSelectPlace;
    onViewportChangeRef.current = onViewportChange;
    placesEnabledRef.current = placesEnabled;
    renderDomPins();
  }, [
    markers,
    activityPins,
    selectedMarkerId,
    selectedPinId,
    onSelectMarker,
    onSelectPin,
    onSelectPlace,
    onViewportChange,
    placesEnabled,
    renderDomPins,
  ]);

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
      attributionControl: false,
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

      if (!map.getSource("fuzzy-zone-ring")) {
        map.addSource("fuzzy-zone-ring", {
          type: "geojson",
          data: createEmptyGeoCollection(),
        });
        map.addLayer({
          id: "fuzzy-zone-fill",
          type: "fill",
          source: "fuzzy-zone-ring",
          paint: {
            "fill-color": "#10b981",
            "fill-opacity": isDark ? 0.14 : 0.1,
          },
        });
        map.addLayer({
          id: "fuzzy-zone-outline",
          type: "line",
          source: "fuzzy-zone-ring",
          paint: {
            "line-color": "#10b981",
            "line-width": 1.5,
            "line-dasharray": [2, 2],
            "line-opacity": 0.75,
          },
        });
      }

      if (!map.getSource("osm-places")) {
        map.addSource("osm-places", {
          type: "geojson",
          data:
            placesCacheDataRef.current.length > 0
              ? placesToGeoJson(placesCacheDataRef.current)
              : createEmptyPlacesGeoCollection(),
        });
        // Render labeled places across two zoom tiers without unlabeled dot clutter
        map.addLayer({
          id: "osm-places-major",
          type: "symbol",
          source: "osm-places",
          minzoom: 11.8,
          filter: ["==", ["get", "priority"], 1],
          layout: {
            "text-field": ["get", "label"],
            "text-size": 11.5,
            "text-padding": 1,
            "symbol-sort-key": 1,
            "text-offset": [0, 0],
            "text-anchor": "center",
            "text-max-width": 12,
            "text-allow-overlap": false,
            "text-optional": true,
          },
          paint: {
            "text-color": isDark ? "#fafafa" : "#111827",
            "text-halo-color": isDark ? "#09090b" : "#fbf8f3",
            "text-halo-width": 1.8,
          },
        });
        map.addLayer({
          id: "osm-places-detail",
          type: "symbol",
          source: "osm-places",
          minzoom: 12.9,
          filter: [">", ["get", "priority"], 1],
          layout: {
            "text-field": ["get", "label"],
            "text-size": 10.5,
            "text-padding": 1,
            "symbol-sort-key": ["get", "priority"],
            "text-offset": [0, 0],
            "text-anchor": "center",
            "text-max-width": 11,
            "text-allow-overlap": false,
            "text-optional": true,
          },
          paint: {
            "text-color": isDark ? "#e4e4e7" : "#27272a",
            "text-halo-color": isDark ? "#09090b" : "#fbf8f3",
            "text-halo-width": 1.7,
          },
        });
      }

      // Enhance native vector buildings/POIs/places visibility when Protomaps v5 is active
      // without changing the basemap theme or adding unlabeled dot clutter.
      const styleLayers = map.getStyle()?.layers ?? [];
      for (const layer of styleLayers) {
        try {
          if (layer.id === "buildings" && layer.type === "fill") {
            map.setLayerZoomRange(layer.id, 12.0, 24);
            map.setPaintProperty(
              layer.id,
              "fill-outline-color",
              isDark ? "rgba(148,163,184,0.24)" : "rgba(100,116,139,0.24)"
            );
          } else if (layer.id === "pois" && layer.type === "symbol") {
            map.setLayerZoomRange(layer.id, 11.8, 24);
          }
        } catch {
          // Ignore non-vector or read-only style layers
        }
      }
    };

    const refreshPlacesForViewport = () => {
      if (!placesEnabledRef.current) return;
      const zoom = map.getZoom();
      if (zoom < 11.6) return;
      const c = map.getCenter();
      const prevQuery = lastPlacesQueryRef.current;
      if (
        prevQuery &&
        haversineMeters(prevQuery.lat, prevQuery.lng, c.lat, c.lng) < 250
      ) {
        return;
      }
      if (placesDebounceRef.current) {
        clearTimeout(placesDebounceRef.current);
      }
      placesDebounceRef.current = setTimeout(() => {
        lastPlacesQueryRef.current = { lat: c.lat, lng: c.lng };
        const radiusMeters = zoom >= 14.5 ? 1000 : zoom >= 13.0 ? 1700 : 2500;
        void fetchNearbyPlaces(c.lat, c.lng, radiusMeters)
          .then((res) => {
            placesCacheDataRef.current = res.places;
            const src = map.getSource("osm-places") as
              | maplibregl.GeoJSONSource
              | undefined;
            src?.setData(placesToGeoJson(res.places));
          })
          .catch(() => {});
      }, 420);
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
      refreshPlacesForViewport();
    });

    const handlePlaceLayerClick = (
      e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }
    ) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const props = feature.properties ?? {};
      const coords = feature.geometry.coordinates;
      onSelectPlaceRef.current?.({
        id: String(props.id ?? ""),
        name: String(props.name ?? "Place"),
        category: String(props.category ?? "shop"),
        tagLabel: String(props.tagLabel ?? "Place"),
        subtitle: String(props.subtitle ?? ""),
        longitude: Number(coords[0]),
        latitude: Number(coords[1]),
      });
    };

    map.on("click", "osm-places-major", handlePlaceLayerClick);
    map.on("click", "osm-places-detail", handlePlaceLayerClick);
    map.on("mouseenter", "osm-places-major", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "osm-places-major", () => {
      map.getCanvas().style.cursor = "";
    });
    map.on("mouseenter", "osm-places-detail", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "osm-places-detail", () => {
      map.getCanvas().style.cursor = "";
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerEl);

    map.on("zoomend", () => {
      renderDomPins();
      refreshPlacesForViewport();
    });
    map.on("moveend", () => {
      renderDomPins();
      refreshPlacesForViewport();
      const c = map.getCenter();
      onViewportChangeRef.current?.(c.lat, c.lng);
    });

    const centerMarker = new maplibregl.Marker({
      element: createCenterDotElement(),
      anchor: "center",
    })
      .setLngLat([centerLongitude, centerLatitude])
      .addTo(map);

    mapRef.current = map;
    centerMarkerRef.current = centerMarker;

    return () => {
      if (placesDebounceRef.current) {
        clearTimeout(placesDebounceRef.current);
      }
      resizeObserver.disconnect();
      for (const m of domMarkersRef.current) {
        m.remove();
      }
      domMarkersRef.current = [];
      for (const p of pinMarkersRef.current) {
        p.remove();
      }
      pinMarkersRef.current = [];
      focusedPlaceMarkerRef.current?.remove();
      focusedPlaceMarkerRef.current = null;
      centerMarker.remove();
      centerMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Intentionally mounted once for smooth zero-flicker pan/zoom updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderDomPins]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource("fuzzy-zone-ring") as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!source) return;
    const selectedPerson = markers.find((m) => m.userId === selectedMarkerId);
    const selectedPin = activityPins.find((p) => p.id === selectedPinId);
    const targetLat =
      selectedPin?.approximateLatitude ?? selectedPerson?.approximateLatitude;
    const targetLng =
      selectedPin?.approximateLongitude ?? selectedPerson?.approximateLongitude;
    source.setData(
      targetLat != null && targetLng != null
        ? createGeoCircle(targetLat, targetLng, 0.5)
        : createEmptyGeoCollection()
    );
  }, [markers, activityPins, selectedMarkerId, selectedPinId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusMarker) return;
    map.easeTo({
      center: [focusMarker.approximateLongitude, focusMarker.approximateLatitude],
      zoom: Math.max(map.getZoom(), 11),
      duration: 400,
    });
  }, [focusMarker]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    focusedPlaceMarkerRef.current?.remove();
    focusedPlaceMarkerRef.current = null;

    if (!focusedPlace) return;

    const pinMarker = new maplibregl.Marker({
      element: createFocusedPlaceElement(focusedPlace),
      anchor: "bottom",
    })
      .setLngLat([focusedPlace.longitude, focusedPlace.latitude])
      .addTo(map);
    focusedPlaceMarkerRef.current = pinMarker;

    map.flyTo({
      center: [focusedPlace.longitude, focusedPlace.latitude],
      zoom: Math.max(map.getZoom(), 15.2),
      duration: 460,
    });
  }, [focusedPlace]);

  useEffect(() => {
    if (themeRef.current === resolvedTheme) return;
    themeRef.current = resolvedTheme;
    renderDomPins();
    const map = mapRef.current;
    if (!map || usingRasterFallback || fallbackTierRef.current === "osm") return;
    const protomapsUrl =
      fallbackTierRef.current === "protomaps"
        ? getProtomapsStyleUrl(resolvedTheme)
        : null;
    map.setStyle(protomapsUrl ?? createCartoBasemapStyle(resolvedTheme));
  }, [resolvedTheme, usingRasterFallback, renderDomPins]);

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

  return (
    <div
      className={
        fullScreen
          ? `wefriends-map-canvas ${usingRasterFallback ? "wefriends-osm-pastel " : ""}absolute inset-0 h-full w-full overflow-hidden bg-[#fbf8f3] dark:bg-[#09090b]`
          : `wefriends-map-canvas ${usingRasterFallback ? "wefriends-osm-pastel " : ""}relative h-[520px] w-full overflow-hidden rounded-3xl border border-[var(--border)] bg-[#fbf8f3] dark:bg-[#09090b] shadow-sm`
      }
    >
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {/* Bottom-Right Drop Pin Button matching map style */}
      {onDropPin && (
        <div className="pointer-events-auto absolute bottom-24 right-3 z-20 sm:bottom-24 sm:right-5">
          <button
            type="button"
            onClick={onDropPin}
            aria-label="Drop activity pin"
            title="Drop a Right Now Pin"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 text-[var(--primary)] shadow-lg shadow-violet-950/15 dark:shadow-black/60 backdrop-blur-md transition active:scale-95 hover:bg-[var(--surface-muted)]"
          >
            <MapPinPlus className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
