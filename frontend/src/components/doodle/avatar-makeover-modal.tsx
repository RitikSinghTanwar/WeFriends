"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Brush, Eraser, RotateCcw, Send, Sparkles } from "lucide-react";
import {
  type DoodleStroke,
  parseDoodlePayload,
} from "@/components/doodle/doodle-canvas-modal";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

const MAKEOVER_CANVAS_SIZE = 240;

const MAKEOVER_COLORS = [
  { id: "violet", value: "#7c5dfa", label: "Violet" },
  { id: "rose", value: "#f43f5e", label: "Rose" },
  { id: "emerald", value: "#10b981", label: "Emerald" },
  { id: "amber", value: "#f59e0b", label: "Gold" },
  { id: "cyan", value: "#06b6d4", label: "Sky" },
  { id: "white", value: "#ffffff", label: "Chalk" },
] as const;

const BRUSH_SIZES = [4, 7, 11] as const;

function drawStrokesOnTransparentCanvas(
  canvas: HTMLCanvasElement,
  strokes: DoodleStroke[],
  size = MAKEOVER_CANVAS_SIZE
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr =
    typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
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

export function AvatarMakeoverModal(props: {
  open: boolean;
  onClose: () => void;
  targetName: string;
  targetAvatarUrl?: string | null;
  targetGender?: string | null;
  initialStrokesJson?: string | null;
  sending?: boolean;
  onSend: (strokesJson: string) => void;
}) {
  if (!props.open) {
    return null;
  }
  return (
    <AvatarMakeoverModalInner
      key={props.initialStrokesJson ?? "fresh"}
      {...props}
    />
  );
}

function AvatarMakeoverModalInner({
  open,
  onClose,
  targetName,
  targetAvatarUrl,
  targetGender,
  initialStrokesJson,
  sending,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  targetName: string;
  targetAvatarUrl?: string | null;
  targetGender?: string | null;
  initialStrokesJson?: string | null;
  sending?: boolean;
  onSend: (strokesJson: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<DoodleStroke | null>(null);
  const drawingRef = useRef(false);

  const [strokes, setStrokes] = useState<DoodleStroke[]>(() => {
    const parsed = parseDoodlePayload(initialStrokesJson);
    return parsed ? parsed.strokes : [];
  });
  const [selectedColor, setSelectedColor] = useState<string>(
    MAKEOVER_COLORS[0].value
  );
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1]);

  const redraw = useCallback(
    (nextStrokes: DoodleStroke[], active?: DoodleStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const list = active ? [...nextStrokes, active] : nextStrokes;
      drawStrokesOnTransparentCanvas(canvas, list);
    },
    []
  );

  useEffect(() => {
    redraw(strokes);
  }, [strokes, redraw]);

  const pointerToCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * MAKEOVER_CANVAS_SIZE;
    const y = ((e.clientY - rect.top) / rect.height) * MAKEOVER_CANVAS_SIZE;
    return [
      Math.round(Math.max(0, Math.min(MAKEOVER_CANVAS_SIZE, x)) * 10) / 10,
      Math.round(Math.max(0, Math.min(MAKEOVER_CANVAS_SIZE, y)) * 10) / 10,
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (sending) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = pointerToCanvasPoint(e);
    if (!pt) return;
    drawingRef.current = true;
    const stroke: DoodleStroke = {
      color: selectedColor,
      size: brushSize,
      points: pt,
    };
    activeStrokeRef.current = stroke;
    redraw(strokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pt = pointerToCanvasPoint(e);
    if (!pt) return;
    const pts = activeStrokeRef.current.points;
    const lx = pts[pts.length - 2];
    const ly = pts[pts.length - 1];
    if (Math.hypot(pt[0] - lx, pt[1] - ly) < 2) return;
    pts.push(pt[0], pt[1]);
    redraw(strokes, activeStrokeRef.current);
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length >= 2) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleSend = () => {
    if (strokes.length === 0 || sending) return;
    const payload = JSON.stringify({
      width: MAKEOVER_CANVAS_SIZE,
      height: MAKEOVER_CANVAS_SIZE,
      strokes,
    });
    onSend(payload);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Doodle ${targetName}'s avatar`}
      description="Draw funny glasses, crowns, sparkles, or horns over their avatar. They can preview & wear it for 24h!"
      className="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-center">
          <div className="relative h-60 w-60 overflow-hidden rounded-full border-4 border-[var(--primary)]/40 bg-[var(--surface-muted)] shadow-lg">
            <Avatar
              src={targetAvatarUrl}
              name={targetName}
              gender={targetGender}
              makeoverStrokesJson={null}
              className="h-full w-full text-4xl ring-0"
            />
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none rounded-full"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2.5">
          <div className="flex items-center gap-1.5">
            {MAKEOVER_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={c.label}
                onClick={() => setSelectedColor(c.value)}
                style={{ backgroundColor: c.value }}
                className={cn(
                  "h-6 w-6 rounded-full border border-black/15 transition",
                  selectedColor === c.value
                    ? "scale-110 ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--surface)]"
                    : "opacity-85 hover:opacity-100"
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            {BRUSH_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                aria-label={`Brush size ${sz}`}
                onClick={() => setBrushSize(sz)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border transition",
                  brushSize === sz
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                    : "border-transparent text-[var(--muted-foreground)] hover:bg-[var(--surface)]"
                )}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: Math.min(12, sz + 2), height: Math.min(12, sz + 2) }}
                />
              </button>
            ))}

            <button
              type="button"
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              disabled={strokes.length === 0 || sending}
              aria-label="Undo last stroke"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted-foreground)] transition hover:bg-[var(--surface)] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setStrokes([])}
              disabled={strokes.length === 0 || sending}
              aria-label="Clear drawing"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted-foreground)] transition hover:bg-[var(--surface)] disabled:opacity-40"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <Brush className="h-3.5 w-3.5 text-[var(--primary)]" />
            {strokes.length === 0
              ? "Draw right on top of the circle"
              : `${strokes.length} stroke${strokes.length === 1 ? "" : "s"}`}
          </span>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={strokes.length === 0 || Boolean(sending)}
              onClick={handleSend}
              className="gap-1.5 rounded-full"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {sending ? "Sending..." : "Send Makeover"}
              <Send className="h-3 w-3" />
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
