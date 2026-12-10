"use client";

import { useEffect, useRef, useState } from "react";
import { EyeOff, ShieldAlert, X } from "lucide-react";

export function ViewOncePhotoModal({
  open,
  dataUrl,
  senderName,
  onClose,
}: {
  open: boolean;
  dataUrl: string | null;
  senderName?: string | null;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [obscured, setObscured] = useState(false);

  useEffect(() => {
    if (!open || !dataUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      canvas.width = img.naturalWidth || 800;
      canvas.height = img.naturalHeight || 800;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = dataUrl;

    return () => {
      cancelled = true;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [open, dataUrl]);

  useEffect(() => {
    if (!open) return;

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") {
        setObscured(true);
      }
    };
    const handleBlur = () => setObscured(true);
    const handleKeyDown = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      if (
        e.key === "PrintScreen" ||
        ((e.ctrlKey || e.metaKey) && (lower === "s" || lower === "p" || lower === "u")) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (lower === "s" || lower === "i"))
      ) {
        e.preventDefault();
        setObscured(true);
      } else if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, onClose]);

  if (!open || !dataUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white select-none"
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-xs font-bold">
            1
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {senderName ? `View-once photo from ${senderName}` : "View-once photo"}
            </p>
            <p className="flex items-center gap-1 text-[11px] text-white/65">
              <ShieldAlert className="h-3 w-3 shrink-0" />
              Protected view • Saving &amp; screenshot shortcuts blocked
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close view-once photo"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="relative flex flex-1 items-center justify-center p-4 overflow-hidden">
        {obscured ? (
          <div className="flex max-w-sm flex-col items-center gap-3 rounded-3xl border border-white/15 bg-white/5 p-6 text-center">
            <EyeOff className="h-8 w-8 text-amber-400" />
            <p className="text-sm font-semibold">
              Photo hidden for privacy
            </p>
            <p className="text-xs text-white/70">
              Screenshots, saving, or switching windows automatically hides view-once photos.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-1 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black"
            >
              Close
            </button>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onContextMenu={(e) => e.preventDefault()}
            className="max-h-[80dvh] max-w-full rounded-2xl object-contain pointer-events-none"
          />
        )}
      </div>
    </div>
  );
}
