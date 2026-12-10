"use client";

import {
  getMotionStickerById,
  getMotionStickerUri,
  getOpenPeepsStickerById,
  getOpenPeepsStickerUri,
  type MotionStickerDef,
} from "@/lib/stickers";
import { cn } from "@/lib/utils";
import type { StickerPayloadDto } from "@/services/chat";

function AnimatedMotionStickerArt({
  def,
  size = "md",
}: {
  def: MotionStickerDef;
  size?: "sm" | "md";
}) {
  const uri = getMotionStickerUri(def.id);
  const boxClass = size === "sm" ? "h-14 w-14" : "h-28 w-28";

  return (
    <div className={cn("relative flex items-center justify-center", boxClass)}>
      {/* Animated die-cut sticker character */}
      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-3xl border-[3px] border-white shadow-md",
          def.effect === "bounce" && "animate-bounce",
          def.effect === "pulse" && "animate-pulse",
          def.effect === "float" && "animate-[pulse_2.2s_ease-in-out_infinite]",
          def.effect === "wave" && "animate-[bounce_1.8s_ease-in-out_infinite]",
          def.effect === "shake" && "animate-[bounce_0.9s_ease-in-out_infinite]",
          def.effect === "spin" && "animate-[pulse_1.6s_ease-in-out_infinite]"
        )}
        style={{ backgroundColor: `#${def.bg}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={uri}
          alt={def.label}
          className="h-full w-full object-cover"
        />
      </div>

      {/* Motion accent sparkles/hearts/confetti */}
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)]"
      >
        {def.accentType === "hearts" && (
          <>
            <text x="8" y="24" fontSize="14">
              ❤️
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 2; 0 -6; 0 2"
                dur="1.4s"
                repeatCount="indefinite"
              />
            </text>
            <text x="76" y="26" fontSize="13">
              💖
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 -4; 0 4; 0 -4"
                dur="1.7s"
                repeatCount="indefinite"
              />
            </text>
          </>
        )}
        {def.accentType === "stars" && (
          <>
            <text x="6" y="24" fontSize="14">
              ✨
              <animate
                attributeName="opacity"
                values="1;0.35;1"
                dur="1.2s"
                repeatCount="indefinite"
              />
            </text>
            <text x="76" y="26" fontSize="14">
              ⭐
              <animateTransform
                attributeName="transform"
                type="rotate"
                from="0 83 21"
                to="360 83 21"
                dur="3.5s"
                repeatCount="indefinite"
              />
            </text>
          </>
        )}
        {def.accentType === "confetti" && (
          <>
            <text x="6" y="24" fontSize="14">
              🎉
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0; -2 -4; 0 0"
                dur="1.1s"
                repeatCount="indefinite"
              />
            </text>
            <text x="76" y="24" fontSize="13">
              🎊
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 -3; 2 2; 0 -3"
                dur="1.3s"
                repeatCount="indefinite"
              />
            </text>
          </>
        )}
        {def.accentType === "sparks" && (
          <>
            <text x="7" y="22" fontSize="13">
              ⚡
              <animate
                attributeName="opacity"
                values="0.4;1;0.4"
                dur="0.9s"
                repeatCount="indefinite"
              />
            </text>
            <text x="76" y="25" fontSize="13">
              ✨
              <animate
                attributeName="opacity"
                values="1;0.4;1"
                dur="1.1s"
                repeatCount="indefinite"
              />
            </text>
          </>
        )}
        {def.accentType === "music" && (
          <>
            <text x="8" y="24" fontSize="14">
              🎵
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 3; 0 -5; 0 3"
                dur="1.5s"
                repeatCount="indefinite"
              />
            </text>
            <text x="76" y="24" fontSize="14">
              🎶
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 -4; 0 3; 0 -4"
                dur="1.8s"
                repeatCount="indefinite"
              />
            </text>
          </>
        )}
        {def.accentType === "zzz" && (
          <>
            <text x="74" y="24" fontSize="14" fontWeight="bold" fill="#6366f1">
              Zzz
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 4; 3 -5; 0 4"
                dur="2s"
                repeatCount="indefinite"
              />
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

export function MotionStickerThumb({ def }: { def: MotionStickerDef }) {
  return <AnimatedMotionStickerArt def={def} size="sm" />;
}

export function StickerMessage({ sticker }: { sticker: StickerPayloadDto }) {
  if (sticker.provider === "LOTTIE") {
    const def = getMotionStickerById(sticker.stickerId) ?? {
      id: sticker.stickerId,
      label: sticker.stickerId,
      seed: sticker.stickerId,
      bg: "ede9fe",
      badgeColor: "#7c3aed",
      effect: "bounce" as const,
      accentType: "sparks" as const,
    };
    return (
      <div className="flex flex-col items-center py-1">
        <AnimatedMotionStickerArt def={def} size="md" />
        <span
          style={{ backgroundColor: def.badgeColor }}
          className="-mt-2.5 z-10 rounded-full border-2 border-white px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm"
        >
          {def.label}
        </span>
      </div>
    );
  }

  if (sticker.provider === "OPEN_PEEPS") {
    const def = getOpenPeepsStickerById(sticker.stickerId);
    const src = getOpenPeepsStickerUri(sticker.stickerId);
    return (
      <div className="flex flex-col items-center py-1">
        <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-3xl border-[3px] border-white bg-white shadow-md">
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
