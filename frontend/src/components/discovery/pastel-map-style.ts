import type * as maplibregl from "maplibre-gl";

/**
 * Free, API-key-free OpenFreeMap vector style tuned to match
 * periwinkle water (#aab6ff), cool lavender urban land (#e8e5f5),
 * mint parks (#ccecd9), and crisp white streets (#ffffff).
 */
export function createPastelVectorStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    name: "WeFriends Pastel",
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      openmaptiles: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
        attribution: "© OpenFreeMap · OpenStreetMap",
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: {
          "background-color": "#eeecf8",
        },
      },
      {
        id: "landuse-urban",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        filter: [
          "match",
          ["get", "class"],
          ["residential", "commercial", "industrial", "retail", "suburb", "neighbourhood"],
          true,
          false,
        ],
        paint: {
          "fill-color": "#e6e3f5",
          "fill-opacity": 0.9,
        },
      },
      {
        id: "landcover-green",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["match", ["get", "class"], ["grass", "wood", "wetland"], true, false],
        paint: {
          "fill-color": "#d5efe1",
          "fill-opacity": 0.95,
        },
      },
      {
        id: "park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: {
          "fill-color": "#c9ecd8",
          "fill-opacity": 0.95,
        },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        filter: ["!=", ["get", "brunnel"], "tunnel"],
        paint: {
          "fill-antialias": true,
          "fill-color": "#aab6ff",
        },
      },
      {
        id: "waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        paint: {
          "line-color": "#aab6ff",
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1, 15, 4],
        },
      },
      {
        id: "building",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 11.5,
        paint: {
          "fill-antialias": true,
          "fill-color": "#ddd8f2",
          "fill-outline-color": "#d0c9eb",
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 11.5, 0.2, 13, 0.85],
        },
      },
      {
        id: "aeroway-area",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "aeroway",
        paint: {
          "fill-color": "#e5e1f5",
        },
      },
      {
        id: "aeroway-runway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "aeroway",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 10, 3, 16, 22],
        },
      },
      {
        id: "tunnel-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["==", ["get", "brunnel"], "tunnel"],
        layout: { "line-cap": "butt", "line-join": "round" },
        paint: {
          "line-color": "#cec7ec",
          "line-dasharray": [2, 2],
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 9, 2, 16, 10],
        },
      },
      {
        id: "highway-path",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 11.5,
        filter: ["==", ["get", "class"], "path"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#f4f2fc",
          "line-width": ["interpolate", ["exponential", 1.2], ["zoom"], 11.5, 0.8, 16, 3],
        },
      },
      {
        id: "highway-minor-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9.5,
        filter: ["match", ["get", "class"], ["minor", "service", "track"], true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#d5cff0",
          "line-width": ["interpolate", ["exponential", 1.45], ["zoom"], 9.5, 1, 13, 3.8, 17, 11],
        },
      },
      {
        id: "highway-minor-inner",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 10.5,
        filter: ["match", ["get", "class"], ["minor", "service", "track"], true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["exponential", 1.45], ["zoom"], 10.5, 0.8, 13, 2.4, 17, 8.5],
        },
      },
      {
        id: "highway-secondary-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 8,
        filter: ["match", ["get", "class"], ["secondary", "tertiary"], true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#cec7ec",
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 8, 1.5, 13, 5.5, 17, 15],
        },
      },
      {
        id: "highway-secondary-inner",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 8,
        filter: ["match", ["get", "class"], ["secondary", "tertiary"], true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 8, 0.9, 13, 3.8, 17, 12],
        },
      },
      {
        id: "highway-major-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 5,
        filter: ["match", ["get", "class"], ["primary", "trunk", "motorway"], true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#c6bee9",
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 5, 1.8, 13, 7.5, 17, 19],
        },
      },
      {
        id: "highway-major-inner",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 5,
        filter: ["match", ["get", "class"], ["primary", "trunk", "motorway"], true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 5, 1.1, 13, 5.2, 17, 15],
        },
      },
      {
        id: "railway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["==", ["get", "class"], "rail"],
        paint: {
          "line-color": "#cfc8ed",
          "line-dasharray": [4, 4],
          "line-width": 1.3,
        },
      },
      {
        id: "label-suburb",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 11,
        filter: ["match", ["get", "class"], ["suburb", "neighbourhood", "quarter"], true, false],
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 15, 13],
          "text-max-width": 8,
        },
        paint: {
          "text-color": "#6e6796",
          "text-halo-color": "rgba(255,255,255,0.92)",
          "text-halo-width": 1.5,
        },
      },
      {
        id: "label-city",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 4,
        filter: ["match", ["get", "class"], ["city", "town"], true, false],
        layout: {
          "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 11, 12, 15],
          "text-max-width": 8,
        },
        paint: {
          "text-color": "#554e82",
          "text-halo-color": "rgba(255,255,255,0.95)",
          "text-halo-width": 1.7,
        },
      },
    ],
  };
}
