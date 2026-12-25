import type { DoodleStroke } from "@/components/doodle/doodle-canvas-modal";

export const DOODLE_PALETTE = [
  { id: "violet", value: "#7c5dfa", label: "Violet" },
  { id: "rose", value: "#f43f5e", label: "Coral Rose" },
  { id: "pink", value: "#ec4899", label: "Hot Pink" },
  { id: "orange", value: "#f97316", label: "Sunset" },
  { id: "amber", value: "#f59e0b", label: "Warm Gold" },
  { id: "emerald", value: "#10b981", label: "Emerald" },
  { id: "cyan", value: "#06b6d4", label: "Aqua" },
  { id: "blue", value: "#3b82f6", label: "Cobalt" },
  { id: "ink", value: "#111827", label: "Ink Black" },
  { id: "white", value: "#ffffff", label: "Chalk White" },
] as const;

export const DOODLE_BACKGROUNDS = [
  { id: "default", value: "", label: "Paper", swatch: "#ffffff" },
  { id: "cream", value: "#fffbeb", label: "Cream", swatch: "#fef3c7" },
  { id: "lavender", value: "#f5f3ff", label: "Lavender", swatch: "#ede9fe" },
  { id: "mint", value: "#ecfdf5", label: "Mint", swatch: "#d1fae5" },
  { id: "night", value: "#0f172a", label: "Midnight", swatch: "#0f172a" },
] as const;

export const DOODLE_BRUSH_SIZES = [
  { id: "fine", size: 3, label: "Fine" },
  { id: "medium", size: 6, label: "Medium" },
  { id: "bold", size: 11, label: "Bold" },
  { id: "marker", size: 18, label: "Marker" },
] as const;

export type DoodleToolMode = "pen" | "highlighter" | "eraser";

export type DoodleStampId =
  | "heart"
  | "star"
  | "crown"
  | "glasses"
  | "smiley"
  | "sparkles";

export const DOODLE_STAMPS: ReadonlyArray<{ id: DoodleStampId; label: string; emoji: string }> = [
  { id: "heart", label: "Heart", emoji: "❤️" },
  { id: "star", label: "Star", emoji: "⭐" },
  { id: "crown", label: "Crown", emoji: "👑" },
  { id: "glasses", label: "Glasses", emoji: "🕶️" },
  { id: "smiley", label: "Smiley", emoji: "😊" },
  { id: "sparkles", label: "Sparkle", emoji: "✨" },
];

export function buildStampStrokes(
  stamp: DoodleStampId,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  size: number
): DoodleStroke[] {
  const pt = (dx: number, dy: number) => [
    Math.round((cx + dx * scale) * 10) / 10,
    Math.round((cy + dy * scale) * 10) / 10,
  ];
  const poly = (coords: Array<[number, number]>, c = color, s = size): DoodleStroke => ({
    color: c,
    size: s,
    points: coords.flatMap(([dx, dy]) => pt(dx, dy)),
  });

  switch (stamp) {
    case "heart":
      return [
        poly([
          [0, 26],
          [-26, 6],
          [-30, -14],
          [-16, -26],
          [0, -12],
          [16, -26],
          [30, -14],
          [26, 6],
          [0, 26],
        ]),
      ];
    case "star": {
      const outer = 28;
      const inner = 12;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 10; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([Math.cos(angle) * r, Math.sin(angle) * r]);
      }
      return [poly(pts)];
    }
    case "crown":
      return [
        poly([
          [-28, 16],
          [-30, -14],
          [-14, 2],
          [0, -22],
          [14, 2],
          [30, -14],
          [28, 16],
          [-28, 16],
        ]),
      ];
    case "glasses":
      return [
        poly([[-32, -6], [-10, -6], [-10, 10], [-30, 10], [-32, -6]]),
        poly([[10, -6], [32, -6], [30, 10], [10, 10], [10, -6]]),
        poly([[-10, -2], [10, -2]]),
      ];
    case "smiley": {
      const ring: Array<[number, number]> = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ring.push([Math.cos(a) * 26, Math.sin(a) * 26]);
      }
      return [
        poly(ring),
        poly([[-10, -8], [-10, -6]]),
        poly([[10, -8], [10, -6]]),
        poly([[-12, 6], [-5, 14], [5, 14], [12, 6]]),
      ];
    }
    case "sparkles":
      return [
        poly([[0, -28], [4, -4], [28, 0], [4, 4], [0, 28], [-4, 4], [-28, 0], [-4, -4], [0, -28]]),
      ];
  }
}

export function findHitStrokeIndex(
  strokes: DoodleStroke[],
  x: number,
  y: number,
  hitRadius = 14
): number {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const pts = strokes[i].points;
    const threshold = Math.max(hitRadius, strokes[i].size * 1.4);
    for (let j = 0; j < pts.length - 1; j += 2) {
      if (Math.hypot(pts[j] - x, pts[j + 1] - y) <= threshold) {
        return i;
      }
    }
  }
  return -1;
}

export function renderVectorStrokes(
  canvas: HTMLCanvasElement,
  strokes: DoodleStroke[],
  width: number,
  height: number,
  background?: string | null
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr =
    typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
    canvas.width = width * dpr;
    canvas.height = height * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (background && background.trim().length > 0) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const stroke of strokes) {
    const pts = stroke.points;
    if (pts.length < 2) continue;
    ctx.save();
    ctx.globalAlpha = typeof stroke.opacity === "number" ? stroke.opacity : 1;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    if (pts.length < 4) {
      ctx.beginPath();
      ctx.arc(pts[0], pts[1], stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length - 2; i += 2) {
      const midX = (pts[i] + pts[i + 2]) / 2;
      const midY = (pts[i + 1] + pts[i + 3]) / 2;
      ctx.quadraticCurveTo(pts[i], pts[i + 1], midX, midY);
    }
    ctx.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
    ctx.stroke();
    ctx.restore();
  }
}
