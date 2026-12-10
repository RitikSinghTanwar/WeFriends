"use client";

import { useEffect, useState } from "react";
import { EyeOff, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

export function PhotoSendModal({
  file,
  sending,
  onClose,
  onSend,
}: {
  file: File | null;
  sending: boolean;
  onClose: () => void;
  onSend: (payload: { file: File; viewOnce: boolean; caption: string }) => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [viewOnce, setViewOnce] = useState(false);
  const [caption, setCaption] = useState("");

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (!cancelled && typeof reader.result === "string") {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    return () => {
      cancelled = true;
    };
  }, [file]);

  const handleClose = () => {
    setPreviewUrl(null);
    setViewOnce(false);
    setCaption("");
    onClose();
  };

  if (!file) return null;

  return (
    <Modal
      open={Boolean(file)}
      onClose={handleClose}
      title="Send Photo"
      description={`${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (sending) return;
          onSend({ file, viewOnce, caption });
        }}
        className="space-y-4"
      >
        {previewUrl && (
          <div className="flex max-h-72 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-black/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected photo preview"
              className="max-h-72 w-auto object-contain"
            />
          </div>
        )}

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

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={sending}>
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send Photo
          </Button>
        </div>
      </form>
    </Modal>
  );
}
