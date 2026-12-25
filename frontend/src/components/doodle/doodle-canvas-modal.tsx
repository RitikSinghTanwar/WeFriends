"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eraser, Palette, RotateCcw, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

export interface DoodleStroke {
  color: string;
  size: number;
  points: number[]; // flat [x0, y0, x1, y1, ...]
}

export interface DoodlePayload {
  width: number;
  height: number;
  strokes: DoodleStroke[];
}

const CANVAS_WIDTH = 300;
const CANVAS_HEIGHT = 200;

const DOODLE_COLORS = [
  { id: "violet", value: "#7c5dfa", label: "Doodle Violet" },
  { id: "rose", value: "#f43f5e", label: "Coral Rose" },
  { id: "emerald", value: "#10b981", label: "Emerald" },
  { id: "amber", value: "#f59e0b", label: "Warm Gold" },
] as const;

export function parseDoodlePayload(raw?: string | null): DoodlePayload | null {
  if (!raw || !raw.trim().startsWith("{")) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DoodlePayload>;
    if (!Array.isArray(parsed.strokes) || parsed.strokes.length === 0) {
      return null;
    }
    const validStrokes = parsed.strokes.filter(
      (s): s is DoodleStroke =>
        Boolean(s) &&
        typeof s.color === "string" &&
        typeof s.size === "number" &&
        Array.isArray(s.points) &&
        s.points.length >= 2
    );
    if (validStrokes.length === 0) return null;
    return {
      width: typeof parsed.width === "number" && parsed.width > 0 ? parsed.width : CANVAS_WIDTH,
      height: typeof parsed.height === "number" && parsed.height > 0 ? parsed.height : CANVAS_HEIGHT,
      strokes: validStrokes,
    };
  } catch {
    return null;
  }
}

export function strokePointsToSvgPath(points: number[]): string {
  if (points.length < 2) return "";
  if (points.length < 4) {
    return `M ${points[0]} ${points[1]} L ${points[0] + 0.01} ${points[1]}`;
  }
  const cmds: string[] = [`M ${points[0]} ${points[1]}`];
  for (let i = 2; i < points.length - 2; i += 2) {
    const midX = (points[i] + points[i + 2]) / 2;
    const midY = (points[i + 1] + points[i + 3]) / 2;
    cmds.push(`Q ${points[i]} ${points[i + 1]} ${midX} ${midY}`);
  }
  cmds.push(`L ${points[points.length - 2]} ${points[points.length - 1]}`);
  return cmds.join(" ");
}

function renderStrokesToCanvas(
  canvas: HTMLCanvasElement,
  strokes: DoodleStroke[],
  width = CANVAS_WIDTH,
  height = CANVAS_HEIGHT
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
    canvas.width = width * dpr;
    canvas.height = height * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const stroke of strokes) {
    const pts = stroke.points;
    if (pts.length < 2) continue;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    if (pts.length < 4) {
      ctx.beginPath();
      ctx.arc(pts[0], pts[1], stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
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
  }
}

export function DoodleMessageCard({
  payloadRaw,
  isMine,
}: {
  payloadRaw: string;
  isMine: boolean;
}) {
  const parsed = useMemo(() => parseDoodlePayload(payloadRaw), [payloadRaw]);

  if (!parsed) {
    return (
      <span className="text-xs italic opacity-75">Doodle sketch</span>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border p-1.5",
        isMine
          ? "border-[var(--primary-foreground)]/20 bg-[var(--primary-foreground)]/8"
          : "border-[var(--border)] bg-[var(--surface)]"
      )}
    >
      <svg
        viewBox={`0 0 ${parsed.width} ${parsed.height}`}
        className="block h-[132px] w-[200px] rounded-xl bg-[var(--surface)] sm:h-[146px] sm:w-[220px]"
        role="img"
        aria-label="Doodle sketch"
      >
        {parsed.strokes.map((stroke, idx) => (
          <path
            key={idx}
            d={strokePointsToSvgPath(stroke.points)}
            fill="none"
            stroke={stroke.color}
            strokeWidth={stroke.size}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
      <div className="mt-1 flex items-center gap-1 px-1 text-[10px] font-medium opacity-70">
        <Sparkles className="h-2.5 w-2.5" />
        <span>Doodle sketch</span>
      </div>
    </div>
  );
}

export function DoodleCanvasModal({
  open,
  recipientName,
  sending = false,
  onClose,
  onSend,
}: {
  open: boolean;
  recipientName?: string | null;
  sending?: boolean;
  onClose: () => void;
  onSend: (serializedPayload: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activeStrokeRef = useRef<DoodleStroke | null>(null);

  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>(DOODLE_COLORS[0].value);
  const [brushSize, setBrushSize] = useState<number>(4);

  const redraw = useCallback((nextStrokes: DoodleStroke[], active?: DoodleStroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const all = active ? [...nextStrokes, active] : nextStrokes;
    renderStrokesToCanvas(canvas, all, CANVAS_WIDTH, CANVAS_HEIGHT);
  }, []);

  useEffect(() => {
    if (!open) return;
    redraw(strokes, activeStrokeRef.current);
  }, [open, strokes, redraw]);

  const toCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH * 10) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT * 10) / 10;
    return [
      Math.max(0, Math.min(CANVAS_WIDTH, x)),
      Math.max(0, Math.min(CANVAS_HEIGHT, y)),
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const [x, y] = toCanvasPoint(e);
    const stroke: DoodleStroke = {
      color: selectedColor,
      size: brushSize,
      points: [x, y],
    };
    activeStrokeRef.current = stroke;
    redraw(strokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const [x, y] = toCanvasPoint(e);
    const pts = activeStrokeRef.current.points;
    const lastX = pts[pts.length - 2];
    const lastY = pts[pts.length - 1];
    if (Math.hypot(x - lastX, y - lastY) < 1.8) return;
    pts.push(x, y);
    redraw(strokes, activeStrokeRef.current);
  };

  const finishStroke = () => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, finished]);
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
  };

  const handleSubmit = () => {
    if (strokes.length === 0 || sending) return;
    const payload: DoodlePayload = {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      strokes,
    };
    const serialized = JSON.stringify(payload);
    setStrokes([]);
    onSend(serialized);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        setStrokes([]);
        onClose();
      }}
      title={recipientName ? `Send a Doodle to ${recipientName}` : "Draw a Doodle"}
      description="Sketch a quick 5-second wave or icebreaker — better than just saying Hey!"
    >
      <div className="space-y-3.5">
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="block aspect-[3/2] w-full touch-none cursor-crosshair rounded-xl bg-[var(--surface)] shadow-inner"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Palette className="mr-0.5 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
            {DOODLE_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                aria-label={color.label}
                onClick={() => setSelectedColor(color.value)}
                style={{ backgroundColor: color.value }}
                className={cn(
                  "h-7 w-7 rounded-full border-2 transition",
                  selectedColor === color.value
                    ? "scale-110 border-[var(--foreground)] ring-2 ring-[var(--primary)]/30"
                    : "border-white/70 dark:border-zinc-700"
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            {[3, 5, 8].map((sz) => (
              <button
                key={sz}
                type="button"
                aria-label={`Pen size ${sz}`}
                onClick={() => setBrushSize(sz)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border transition",
                  brushSize === sz
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]"
                )}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: sz + 2, height: sz + 2 }}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={strokes.length === 0 || sending}
              onClick={handleUndo}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={strokes.length === 0 || sending}
              onClick={handleClear}
            >
              <Eraser className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={strokes.length === 0 || sending}
            onClick={handleSubmit}
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? "Sending..." : "Send Doodle"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
