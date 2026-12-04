"use client";

import { useCallback, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

interface CropArea {
  x: number;
  y: number;
  size: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function AvatarCropModal({
  open,
  imageSrc,
  onCancel,
  onCrop,
}: {
  open: boolean;
  imageSrc: string | null;
  onCancel: () => void;
  onCrop: (blob: Blob) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStart = useRef<{ mx: number; my: number; cx: number; cy: number } | null>(null);

  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);

  const PREVIEW = 280; // px — square preview area

  const handleImgLoad = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setImgLoaded(true);
  }, []);

  // Pointer drag
  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStart.current = { mx: e.clientX, my: e.clientY, cx: offset.x, cy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragStart.current) return;
    const dx = e.clientX - dragStart.current.mx;
    const dy = e.clientY - dragStart.current.my;
    setOffset({ x: dragStart.current.cx + dx, y: dragStart.current.cy + dy });
  };
  const onPointerUp = () => { dragStart.current = null; };

  const changeZoom = (delta: number) => {
    setZoom((z) => clamp(z + delta, 0.5, 3));
  };

  const handleCrop = () => {
    const img = imgRef.current;
    if (!img) return;

    const OUTPUT = 400;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d")!;

    // Natural image dimensions
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;

    // Rendered size inside the PREVIEW square at zoom=1 (cover fit)
    const scale = Math.max(PREVIEW / nw, PREVIEW / nh) * zoom;
    const rw = nw * scale;
    const rh = nh * scale;

    // Center + offset
    const cx = (PREVIEW - rw) / 2 + offset.x;
    const cy = (PREVIEW - rh) / 2 + offset.y;

    // Map PREVIEW crop square back to natural image coords
    const srcX = (-cx / rw) * nw;
    const srcY = (-cy / rh) * nh;
    const srcSize = (PREVIEW / rw) * nw;

    ctx.drawImage(img, srcX, srcY, srcSize, srcSize, 0, 0, OUTPUT, OUTPUT);

    canvas.toBlob(
      (blob) => { if (blob) onCrop(blob); },
      "image/jpeg",
      0.88
    );
  };

  if (!open || !imageSrc) return null;

  return (
    <Modal open={open} onClose={onCancel} title="Crop your photo">
      <div className="flex flex-col items-center gap-4">
        {/* Preview area */}
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-full border-4 border-[var(--primary)] shadow-lg cursor-grab active:cursor-grabbing"
          style={{ width: PREVIEW, height: PREVIEW, touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop preview"
            onLoad={handleImgLoad}
            draggable={false}
            style={{
              position: "absolute",
              width: `${100 * zoom}%`,
              height: `${100 * zoom}%`,
              objectFit: "cover",
              left: `calc(${(1 - zoom) * 50}% + ${offset.x}px)`,
              top: `calc(${(1 - zoom) * 50}% + ${offset.y}px)`,
              userSelect: "none",
            }}
          />
          {/* Circle overlay guide */}
          <div className="pointer-events-none absolute inset-0 rounded-full ring-4 ring-[var(--primary)]/30" />
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => changeZoom(-0.1)}
            className="rounded-full border border-[var(--border)] p-2 hover:bg-[var(--surface-muted)]"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <input
            type="range"
            min={50}
            max={300}
            value={Math.round(zoom * 100)}
            onChange={(e) => setZoom(Number(e.target.value) / 100)}
            className="w-32 accent-[var(--primary)]"
          />
          <button
            type="button"
            onClick={() => changeZoom(0.1)}
            className="rounded-full border border-[var(--border)] p-2 hover:bg-[var(--surface-muted)]"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--muted-foreground)]">
          Drag to reposition · Scroll or use slider to zoom
        </p>

        <canvas ref={canvasRef} className="hidden" />

        <div className="flex w-full justify-end gap-2 border-t border-[var(--border)]/60 pt-3">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={!imgLoaded} onClick={handleCrop}>
            Use this photo
          </Button>
        </div>
      </div>
    </Modal>
  );
}
