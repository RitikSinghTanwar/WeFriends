import type * as maplibregl from "maplibre-gl";
import type { AppTheme } from "@/store/ui-store";

const CARTO_SHARDS = ["a", "b", "c", "d"] as const;

export function getProtomapsStyleUrl(theme: AppTheme = "light"): string | null {
  const key = process.env.NEXT_PUBLIC_PROTOMAPS_API_KEY?.trim();
  if (!key) return null;
  const flavor = theme === "dark" ? "dark" : "light";
  return `https://api.protomaps.com/styles/v5/${flavor}/en.json?key=${encodeURIComponent(key)}`;
}

function cartoTileUrls(variant: "rastertiles/voyager" | "dark_all"): string[] {
  const apiKey = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();
  const suffix = apiKey ? `?api_key=${encodeURIComponent(apiKey)}` : "";
  return CARTO_SHARDS.map(
    (shard) =>
      `https://${shard}.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}{ratio}.png${suffix}`
  );
}

/**
 * Fast, zero-style-fetch CARTO Basemaps configuration using 4 parallel CDN shards
 * with automatic Retina (@2x via {ratio}) support for light (Voyager) and dark (Dark Matter).
 */
export function createCartoBasemapStyle(
  theme: AppTheme = "light"
): maplibregl.StyleSpecification {
  const isDark = theme === "dark";
  const variant = isDark ? "dark_all" : "rastertiles/voyager";

  return {
    version: 8,
    name: isDark ? "CARTO Dark Matter" : "CARTO Voyager",
    sources: {
      "carto-basemap": {
        type: "raster",
        tiles: cartoTileUrls(variant),
        tileSize: 256,
        maxzoom: 20,
        attribution: "© OpenStreetMap contributors · © CARTO",
      },
    },
    layers: [
      {
        id: "carto-background",
        type: "background",
        paint: {
          "background-color": isDark ? "#09090b" : "#fbf8f3",
        },
      },
      {
        id: "carto-tiles",
        type: "raster",
        source: "carto-basemap",
        minzoom: 0,
        maxzoom: 22,
        paint: {
          "raster-fade-duration": 0,
        },
      },
    ],
  };
}
