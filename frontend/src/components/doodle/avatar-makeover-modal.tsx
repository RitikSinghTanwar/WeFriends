"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Brush,
  Eraser,
  Highlighter,
  PenTool,
  Redo2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  type DoodleStroke,
  parseDoodlePayload,
} from "@/components/doodle/doodle-canvas-modal";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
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

const MAKEOVER_CANVAS_SIZE = 280;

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
  const erasingRef = useRef(false);

  const [strokes, setStrokes] = useState<DoodleStroke[]>(() => {
    const parsed = parseDoodlePayload(initialStrokesJson);
    return parsed ? parsed.strokes : [];
  });
  const [redoStack, setRedoStack] = useState<DoodleStroke[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>(
    DOODLE_PALETTE[0].value
  );
  const [brushSize, setBrushSize] = useState<number>(
    DOODLE_BRUSH_SIZES[1].size
  );
  const [toolMode, setToolMode] = useState<DoodleToolMode>("pen");

  const redraw = useCallback(
    (nextStrokes: DoodleStroke[], active?: DoodleStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const list = active ? [...nextStrokes, active] : nextStrokes;
      renderVectorStrokes(
        canvas,
        list,
        MAKEOVER_CANVAS_SIZE,
        MAKEOVER_CANVAS_SIZE
      );
    },
    []
  );

  useEffect(() => {
    redraw(strokes);
  }, [strokes, redraw]);

  const pointerToCanvasPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): [number, number] | null => {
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

  const eraseAtPoint = (x: number, y: number) => {
    setStrokes((prev) => {
      const hitIdx = findHitStrokeIndex(prev, x, y, 14);
      if (hitIdx < 0) return prev;
      return prev.filter((_, idx) => idx !== hitIdx);
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (sending) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = pointerToCanvasPoint(e);
    if (!pt) return;
    if (toolMode === "eraser") {
      erasingRef.current = true;
      eraseAtPoint(pt[0], pt[1]);
      return;
    }
    drawingRef.current = true;
    const stroke: DoodleStroke = {
      color: selectedColor,
      size:
        toolMode === "highlighter" ? Math.max(12, brushSize * 2) : brushSize,
      opacity: toolMode === "highlighter" ? 0.45 : 1,
      points: pt,
    };
    activeStrokeRef.current = stroke;
    redraw(strokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = pointerToCanvasPoint(e);
    if (!pt) return;
    if (toolMode === "eraser" && erasingRef.current) {
      eraseAtPoint(pt[0], pt[1]);
      return;
    }
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pts = activeStrokeRef.current.points;
    const lx = pts[pts.length - 2];
    const ly = pts[pts.length - 1];
    if (Math.hypot(pt[0] - lx, pt[1] - ly) < 2) return;
    pts.push(pt[0], pt[1]);
    redraw(strokes, activeStrokeRef.current);
  };

  const finishStroke = () => {
    erasingRef.current = false;
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length >= 2) {
      setRedoStack([]);
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleAddAvatarStamp = (stampId: DoodleStampId) => {
    const cx = MAKEOVER_CANVAS_SIZE / 2;
    let cy = MAKEOVER_CANVAS_SIZE / 2;
    let scale = 0.95;
    if (stampId === "crown") {
      cy = 58;
      scale = 1.05;
    } else if (stampId === "glasses") {
      cy = 126;
      scale = 1.3;
    } else if (stampId === "sparkles") {
      cy = 68;
    }
    const added = buildStampStrokes(
      stampId,
      cx,
      cy,
      scale,
      selectedColor,
      Math.max(4, Math.min(8, brushSize))
    );
    setRedoStack([]);
    setStrokes((prev) => [...prev, ...added]);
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
      description="Draw freely or tap quick accessories like glasses & crowns. They can preview & wear it for 24h!"
      className="max-w-xl"
    >
      <div className="space-y-3.5">
        <div className="flex items-center justify-center">
          <div className="relative h-72 w-72 overflow-hidden rounded-full border-4 border-[var(--primary)]/40 bg-[var(--surface-muted)] shadow-xl sm:h-80 sm:w-80">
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
              className={cn(
                "absolute inset-0 h-full w-full touch-none rounded-full",
                toolMode === "eraser" ? "cursor-cell" : "cursor-crosshair"
              )}
            />
          </div>
        </div>

        {/* Tools + Brush Sizes */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setToolMode("pen")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition",
                toolMode === "pen"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "bg-[var(--surface)] text-[var(--foreground)]"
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
                  : "bg-[var(--surface)] text-[var(--foreground)]"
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
                  : "bg-[var(--surface)] text-[var(--foreground)]"
              )}
            >
              <Eraser className="h-3.5 w-3.5" />
              Eraser
            </button>
          </div>

          <div className="flex items-center gap-1">
            {DOODLE_BRUSH_SIZES.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-label={`${b.label} size`}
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
        </div>

        {/* 10 Colors + Avatar Stamps */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DOODLE_PALETTE.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={c.label}
                onClick={() => {
                  setSelectedColor(c.value);
                  if (toolMode === "eraser") setToolMode("pen");
                }}
                style={{ backgroundColor: c.value }}
                className={cn(
                  "h-6 w-6 rounded-full border border-black/15 transition",
                  selectedColor === c.value && toolMode !== "eraser"
                    ? "scale-110 ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--surface)]"
                    : "opacity-85 hover:opacity-100"
                )}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {DOODLE_STAMPS.map((stamp) => (
              <button
                key={stamp.id}
                type="button"
                onClick={() => handleAddAvatarStamp(stamp.id)}
                title={`Add ${stamp.label}`}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-sm transition hover:scale-110 hover:bg-[var(--surface-muted)]"
              >
                {stamp.emoji}
              </button>
            ))}
          </div>
        </div>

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
              onClick={() => {
                setRedoStack([]);
                setStrokes([]);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>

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
              className="gap-1.5 rounded-full px-4"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {sending ? "Sending..." : "Send Makeover"}
              <Send className="h-3 w-3" />
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
          <Brush className="h-3 w-3 text-[var(--primary)]" />
          <span>
            {strokes.length === 0
              ? "Draw or tap stamps right on top of the avatar"
              : `${strokes.length} stroke${strokes.length === 1 ? "" : "s"}`}
          </span>
        </div>
      </div>
    </Modal>
  );
}
