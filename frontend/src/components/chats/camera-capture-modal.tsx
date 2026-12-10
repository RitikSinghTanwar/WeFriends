"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, EyeOff, Loader2, RefreshCw, RotateCcw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { MAX_CHAT_ATTACHMENT_BYTES } from "@/services/chat";

export function CameraCaptureModal({
  open,
  sending,
  onClose,
  onSend,
}: {
  open: boolean;
  sending: boolean;
  onClose: () => void;
  onSend: (payload: { file: File; viewOnce: boolean; caption: string }) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [viewOnce, setViewOnce] = useState(false);
  const [caption, setCaption] = useState("");

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open || capturedFile) {
      stopStream();
      return;
    }
    let cancelled = false;

    const startCamera = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("Live camera preview is unavailable here. Use the phone camera button below.");
        return;
      }
      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        if (!cancelled) {
          setCameraError("Camera permission denied or unavailable. Use your device camera picker below.");
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, capturedFile, stopStream]);

  const handleClose = () => {
    stopStream();
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedFile(null);
    setCapturedUrl(null);
    setCameraError(null);
    setViewOnce(false);
    setCaption("");
    onClose();
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (blob.size >= MAX_CHAT_ATTACHMENT_BYTES) {
          setCameraError("Captured photo exceeded 5 MB. Please retake.");
          return;
        }
        const file = new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" });
        if (capturedUrl) URL.revokeObjectURL(capturedUrl);
        setCapturedFile(file);
        setCapturedUrl(URL.createObjectURL(file));
      },
      "image/jpeg",
      0.86
    );
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Camera"
      description="Take a photo (< 5 MB) and choose regular or View Once."
    >
      <div className="space-y-4">
        <input
          ref={fallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              if (file.size >= MAX_CHAT_ATTACHMENT_BYTES) {
                setCameraError("Photo must be smaller than 5 MB.");
              } else {
                setCameraError(null);
                if (capturedUrl) URL.revokeObjectURL(capturedUrl);
                setCapturedFile(file);
                setCapturedUrl(URL.createObjectURL(file));
              }
            }
            e.target.value = "";
          }}
        />

        {capturedFile && capturedUrl ? (
          <>
            <div className="flex max-h-72 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-black/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={capturedUrl}
                alt="Captured camera photo"
                className="max-h-72 w-auto object-contain"
              />
            </div>

            <Input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption (optional)..."
              maxLength={500}
            />

            <button
              type="button"
              onClick={() => setViewOnce((prev) => !prev)}
              className={cn(
                "flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs transition",
                viewOnce
                  ? "border-[var(--primary)] bg-[var(--primary)]/10"
                  : "border-[var(--border)] hover:bg-[var(--surface-muted)]/60"
              )}
            >
              <span className="flex items-center gap-2 font-semibold text-[var(--foreground)]">
                <span
                  className={cn(
                    "inline-flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold",
                    viewOnce
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border-[var(--border)]"
                  )}
                >
                  1
                </span>
                <span>View once photo</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)]">
                <EyeOff className="h-3.5 w-3.5" />
                {viewOnce ? "Enabled" : "Off"}
              </span>
            </button>

            <div className="flex justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (capturedUrl) URL.revokeObjectURL(capturedUrl);
                  setCapturedFile(null);
                  setCapturedUrl(null);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retake
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={sending}
                onClick={() => onSend({ file: capturedFile, viewOnce, caption })}
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Send Photo
              </Button>
            </div>
          </>
        ) : (
          <>
            {cameraError ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted-foreground)]">
                <Camera className="h-7 w-7 text-[var(--primary)]" />
                <p>{cameraError}</p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => fallbackInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Open Phone Camera
                </Button>
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-64 w-full object-cover"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setFacingMode((prev) =>
                    prev === "environment" ? "user" : "environment"
                  )
                }
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Flip Camera
              </Button>
              {!cameraError && (
                <Button type="button" size="sm" onClick={handleSnap}>
                  <Camera className="h-3.5 w-3.5" />
                  Take Photo
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
