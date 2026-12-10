"use client";

import { LottiePlayer } from "@/components/chats/lottie-player";
import {
  getMotionStickerById,
  getOpenPeepsStickerById,
  getOpenPeepsStickerUri,
} from "@/lib/stickers";
import type { StickerPayloadDto } from "@/services/chat";

export function StickerMessage({ sticker }: { sticker: StickerPayloadDto }) {
  if (sticker.provider === "LOTTIE") {
    const def = getMotionStickerById(sticker.stickerId);
    if (def) {
      return (
        <div className="flex flex-col items-center">
          <div className="h-28 w-28 drop-shadow-md">
            <LottiePlayer animationData={def.animationData} className="h-full w-full" />
          </div>
          <span className="-mt-2 rounded-full border border-white/80 bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--foreground)] shadow-sm">
            {def.label}
          </span>
        </div>
      );
    }
  }

  if (sticker.provider === "OPEN_PEEPS") {
    const def = getOpenPeepsStickerById(sticker.stickerId);
    const src = getOpenPeepsStickerUri(sticker.stickerId);
    return (
      <div className="flex flex-col items-center">
        <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-3xl border-4 border-white bg-white shadow-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={def?.label || "Character sticker"}
            className="h-full w-full object-cover"
          />
        </div>
        {def?.label && (
          <span className="-mt-2.5 z-10 rounded-full border-2 border-white bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
            {def.label}
          </span>
        )}
      </div>
    );
  }

  if (sticker.stickerUrl) {
    return (
      <div className="h-32 w-32 overflow-hidden rounded-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sticker.stickerUrl}
          alt={sticker.stickerId}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain drop-shadow-md"
        />
      </div>
    );
  }

  return null;
}
