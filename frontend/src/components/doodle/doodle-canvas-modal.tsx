"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Eraser,
  Highlighter,
  PenTool,
  Redo2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  DOODLE_BACKGROUNDS,
  DOODLE_BRUSH_SIZES,
  DOODLE_PALETTE,
  DOODLE_STAMPS,
  type DoodleStampId,
  type DoodleToolMode,
  buildStampStrokes,
  findHitStrokeIndex,
  renderVectorStrokes,
} from "@/lib/doodle-tools";
import { cn } from "@/lib/utils";

export interface DoodleStroke {
  color: string;
  size: number;
  opacity?: number;
  points: number[]; // flat [x0, y0, x1, y1, ...]
}

export interface DoodlePayload {
  width: number;
  height: number;
  bg?: string;
  strokes: DoodleStroke[];
}

const CANVAS_WIDTH = 480;
const CANVAS_HEIGHT = 340;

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
      width:
        typeof parsed.width === "number" && parsed.width > 0
          ? parsed.width
          : CANVAS_WIDTH,
      height:
        typeof parsed.height === "number" && parsed.height > 0
          ? parsed.height
          : CANVAS_HEIGHT,
      bg: typeof parsed.bg === "string" ? parsed.bg : undefined,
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

export function DoodleMessageCard({
  payloadRaw,
  isMine,
}: {
  payloadRaw: string;
  isMine: boolean;
}) {
  const parsed = useMemo(() => parseDoodlePayload(payloadRaw), [payloadRaw]);

  if (!parsed) {
    return <span className="text-xs italic opacity-75">Doodle sketch</span>;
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
        style={parsed.bg ? { backgroundColor: parsed.bg } : undefined}
        className="block h-[156px] w-[220px] rounded-xl bg-[var(--surface)] sm:h-[176px] sm:w-[248px]"
        role="img"
        aria-label="Doodle sketch"
      >
        {parsed.strokes.map((stroke, idx) => (
          <path
            key={idx}
            d={strokePointsToSvgPath(stroke.points)}
            fill="none"
            stroke={stroke.color}
            strokeOpacity={
              typeof stroke.opacity === "number" ? stroke.opacity : 1
            }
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
  const erasingRef = useRef(false);
  const activeStrokeRef = useRef<DoodleStroke | null>(null);
  const stampCountRef = useRef(0);

  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);
  const [redoStack, setRedoStack] = useState<DoodleStroke[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>(
    DOODLE_PALETTE[0].value
  );
  const [brushSize, setBrushSize] = useState<number>(
    DOODLE_BRUSH_SIZES[1].size
  );
  const [toolMode, setToolMode] = useState<DoodleToolMode>("pen");
  const [canvasBg, setCanvasBg] = useState<string>(DOODLE_BACKGROUNDS[0].value);

  const redraw = useCallback(
    (nextStrokes: DoodleStroke[], active?: DoodleStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const all = active ? [...nextStrokes, active] : nextStrokes;
      renderVectorStrokes(
        canvas,
        all,
        CANVAS_WIDTH,
        CANVAS_HEIGHT,
        canvasBg || null
      );
    },
    [canvasBg]
  );

  useEffect(() => {
    if (!open) return;
    redraw(strokes, activeStrokeRef.current);
  }, [open, strokes, redraw]);

  const toCanvasPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x =
      Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH * 10) /
      10;
    const y =
      Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT * 10) /
      10;
    return [
      Math.max(0, Math.min(CANVAS_WIDTH, x)),
      Math.max(0, Math.min(CANVAS_HEIGHT, y)),
    ];
  };

  const eraseAtPoint = (x: number, y: number) => {
    setStrokes((prev) => {
      const hitIdx = findHitStrokeIndex(prev, x, y, 16);
      if (hitIdx < 0) return prev;
      return prev.filter((_, idx) => idx !== hitIdx);
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = toCanvasPoint(e);
    if (toolMode === "eraser") {
      erasingRef.current = true;
      eraseAtPoint(x, y);
      return;
    }
    drawingRef.current = true;
    const stroke: DoodleStroke = {
      color: selectedColor,
      size: toolMode === "highlighter" ? Math.max(14, brushSize * 2) : brushSize,
      opacity: toolMode === "highlighter" ? 0.42 : 1,
      points: [x, y],
    };
    activeStrokeRef.current = stroke;
    redraw(strokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [x, y] = toCanvasPoint(e);
    if (toolMode === "eraser" && erasingRef.current) {
      eraseAtPoint(x, y);
      return;
    }
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pts = activeStrokeRef.current.points;
    const lastX = pts[pts.length - 2];
    const lastY = pts[pts.length - 1];
    if (Math.hypot(x - lastX, y - lastY) < 1.8) return;
    pts.push(x, y);
    redraw(strokes, activeStrokeRef.current);
  };

  const finishStroke = () => {
    erasingRef.current = false;
    if (!drawingRef.current || !activeStrokeRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setRedoStack([]);
    setStrokes((prev) => [...prev, finished]);
  };

  const handleAddStamp = (stampId: DoodleStampId) => {
    const step = stampCountRef.current++;
    const offsets: Array<[number, number]> = [
      [0, 0],
      [-105, -55],
      [105, -55],
      [-105, 60],
      [105, 60],
      [0, -70],
    ];
    const [ox, oy] = offsets[step % offsets.length];
    const newStrokes = buildStampStrokes(
      stampId,
      CANVAS_WIDTH / 2 + ox,
      CANVAS_HEIGHT / 2 + oy,
      1.15,
      selectedColor,
      Math.max(4, Math.min(8, brushSize))
    );
    setRedoStack([]);
    setStrokes((prev) => [...prev, ...newStrokes]);
    if (toolMode === "eraser") setToolMode("pen");
  };

  const handleUndo = () => {
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, last]);
      return prev.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setStrokes((s) => [...s, next]);
      return prev.slice(0, -1);
    });
  };

  const handleClear = () => {
    setRedoStack([]);
    setStrokes([]);
  };

  const handleSubmit = () => {
    if (strokes.length === 0 || sending) return;
    const payload: DoodlePayload = {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      bg: canvasBg || undefined,
      strokes,
    };
    const serialized = JSON.stringify(payload);
    setStrokes([]);
    setRedoStack([]);
    onSend(serialized);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        setStrokes([]);
        setRedoStack([]);
        onClose();
      }}
      title={recipientName ? `Doodle for ${recipientName}` : "Doodle Board"}
      description="Draw freehand, use highlighter glow, tap quick stamps, or pick a paper background!"
      className="max-w-2xl"
    >
      <div className="space-y-3">
        {/* Big Drawing Canvas */}
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-1.5 sm:p-2">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={cn(
              "block aspect-[48/34] min-h-[260px] w-full touch-none rounded-xl bg-[var(--surface)] shadow-inner sm:min-h-[340px]",
              toolMode === "eraser" ? "cursor-cell" : "cursor-crosshair"
            )}
          />
        </div>

        {/* Tools + Brush Sizes + Paper Backgrounds */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setToolMode("pen")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition",
                toolMode === "pen"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              )}
            >
              <PenTool className="h-3.5 w-3.5" />
              Pen
            </button>
            <button
              type="button"
              onClick={() => setToolMode("highlighter")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition",
                toolMode === "highlighter"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              )}
            >
              <Highlighter className="h-3.5 w-3.5" />
              Glow
            </button>
            <button
              type="button"
              onClick={() => setToolMode("eraser")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition",
                toolMode === "eraser"
                  ? "bg-rose-500 text-white"
                  : "bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              )}
            >
              <Eraser className="h-3.5 w-3.5" />
              Eraser
            </button>
          </div>

          {/* Brush sizes */}
          <div className="flex items-center gap-1">
            {DOODLE_BRUSH_SIZES.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-label={`${b.label} size`}
                title={b.label}
                onClick={() => {
                  setBrushSize(b.size);
                  if (toolMode === "eraser") setToolMode("pen");
                }}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border transition",
                  brushSize === b.size && toolMode !== "eraser"
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]"
                )}
              >
                <span
                  className="rounded-full bg-current"
                  style={{
                    width: Math.min(16, b.size + 2),
                    height: Math.min(16, b.size + 2),
                  }}
                />
              </button>
            ))}
          </div>

          {/* Paper background swatches */}
          <div className="flex items-center gap-1">
            <span className="mr-0.5 text-[10px] font-semibold uppercase text-[var(--muted-foreground)]">
              Bg
            </span>
            {DOODLE_BACKGROUNDS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                aria-label={`${bg.label} background`}
                title={`${bg.label} background`}
                onClick={() => setCanvasBg(bg.value)}
                style={{ backgroundColor: bg.swatch }}
                className={cn(
                  "h-5 w-5 rounded-full border border-black/20 transition",
                  canvasBg === bg.value
                    ? "scale-110 ring-2 ring-[var(--primary)]"
                    : "opacity-80 hover:opacity-100"
                )}
              />
            ))}
          </div>
        </div>

        {/* 10-Color Palette */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DOODLE_PALETTE.map((color) => (
              <button
                key={color.id}
                type="button"
                aria-label={color.label}
                title={color.label}
                onClick={() => {
                  setSelectedColor(color.value);
                  if (toolMode === "eraser") setToolMode("pen");
                }}
                style={{ backgroundColor: color.value }}
                className={cn(
                  "h-7 w-7 rounded-full border-2 transition",
                  selectedColor === color.value && toolMode !== "eraser"
                    ? "scale-110 border-[var(--foreground)] ring-2 ring-[var(--primary)]/35"
                    : "border-black/15 dark:border-zinc-700"
                )}
              />
            ))}
          </div>

          {/* Quick 1-Tap Stamps */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-semibold uppercase text-[var(--muted-foreground)]">
              Stamps
            </span>
            {DOODLE_STAMPS.map((stamp) => (
              <button
                key={stamp.id}
                type="button"
                onClick={() => handleAddStamp(stamp.id)}
                title={`Add ${stamp.label}`}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-sm transition hover:scale-110 hover:bg-[var(--surface-muted)]"
              >
                {stamp.emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
              variant="outline"
              size="sm"
              disabled={redoStack.length === 0 || sending}
              onClick={handleRedo}
            >
              <Redo2 className="h-3.5 w-3.5" />
              Redo
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={strokes.length === 0 || sending}
              onClick={handleClear}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>

          <Button
            type="button"
            size="md"
            disabled={strokes.length === 0 || sending}
            onClick={handleSubmit}
            className="rounded-full px-5"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? "Sending..." : "Send Doodle"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
