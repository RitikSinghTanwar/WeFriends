"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Globe2,
  Heart,
  MapPin,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { prefersReducedMotion } from "@/lib/gsap-animations";
import { cn } from "@/lib/utils";
import type { ProfileReactionType } from "@/services/discovery";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export interface StackProfileCardItem {
  userId: string;
  displayName: string;
  age?: number | null;
  gender?: string | null;
  distanceLabel: string;
  areaLabel?: string | null;
  city?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  avatarFallbackClass?: string;
  interests: string[];
  sharedInterests: string[];
  availabilityStatus?: string | null;
  profession?: string | null;
  education?: string | null;
  languages?: string[] | null;
  isFriend?: boolean;
  viewerReaction?: ProfileReactionType | null;
  profileHref: string;
}

interface ProfileCardStackProps {
  profiles: StackProfileCardItem[];
  onReact: (profile: StackProfileCardItem, reaction: ProfileReactionType) => Promise<void> | void;
  isPreviewMode?: boolean;
  isGlobalScope?: boolean;
  onExpandToAllOver?: () => void;
}

const SWIPE_THRESHOLD_PX = 90;

// Card accent colors cycling through the stack
const CARD_COLORS = [
  { bg: "from-violet-500/20 via-purple-500/10 to-transparent", ring: "ring-violet-400/40" },
  { bg: "from-rose-500/20 via-pink-500/10 to-transparent", ring: "ring-rose-400/40" },
  { bg: "from-sky-500/20 via-blue-500/10 to-transparent", ring: "ring-sky-400/40" },
  { bg: "from-emerald-500/20 via-teal-500/10 to-transparent", ring: "ring-emerald-400/40" },
  { bg: "from-amber-500/20 via-orange-500/10 to-transparent", ring: "ring-amber-400/40" },
];

function StackCard({
  person,
  index,
  total,
  isTop,
  dragOffset,
  isDragging,
  animatingReaction,
  swipeHint,
  dragProgress,
  localReaction,
  cardRef,
  burstOverlayRef,
  burstRingRef,
  onPointerDown,
  onPointerMove,
  onPointerUpOrCancel,
}: {
  person: StackProfileCardItem;
  index: number;
  total: number;
  isTop: boolean;
  dragOffset: { x: number; y: number };
  isDragging: boolean;
  animatingReaction: ProfileReactionType | null;
  swipeHint: ProfileReactionType | null;
  dragProgress: number;
  localReaction: ProfileReactionType | null | undefined;
  cardRef?: React.RefObject<HTMLDivElement | null>;
  burstOverlayRef?: React.RefObject<HTMLDivElement | null>;
  burstRingRef?: React.RefObject<HTMLDivElement | null>;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUpOrCancel?: (e: React.PointerEvent<HTMLDivElement>) => void;
}) {
  const depth = index; // 0 = top
  const accent = CARD_COLORS[index % CARD_COLORS.length];
  const locationText = [person.areaLabel, person.city].filter(Boolean).join(", ");
  const sharedSet = new Set(person.sharedInterests);
  const orderedInterests = [
    ...person.sharedInterests,
    ...person.interests.filter((i) => !sharedSet.has(i)),
  ].slice(0, 5);

  const stackStyle: React.CSSProperties = isTop
    ? {
        transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.04}deg)`,
        transition: isDragging ? "none" : "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
        zIndex: 30,
      }
    : {
        transform: `translate3d(0, ${depth * 12}px, 0) scale(${1 - depth * 0.04})`,
        opacity: depth === 1 ? 0.88 : 0.65,
        transition: "transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease",
        zIndex: 30 - depth,
      };

  return (
    <div
      ref={isTop ? cardRef : undefined}
      onPointerDown={isTop ? onPointerDown : undefined}
      onPointerMove={isTop ? onPointerMove : undefined}
      onPointerUp={isTop ? onPointerUpOrCancel : undefined}
      onPointerCancel={isTop ? onPointerUpOrCancel : undefined}
      data-testid={isTop ? "active-stack-card" : `stacked-card-${depth}`}
      style={stackStyle}
      className={cn(
        "absolute inset-0 flex flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl",
        isTop ? "cursor-grab active:cursor-grabbing touch-pan-y" : "pointer-events-none"
      )}
    >
      {/* Swipe stamps */}
      {isTop && swipeHint === "LIKE" && (
        <div
          style={{ opacity: animatingReaction ? 1 : Math.max(0.35, dragProgress) }}
          className="pointer-events-none absolute left-5 top-5 z-20 -rotate-12 rounded-xl border-[3px] border-emerald-400 bg-emerald-500/20 px-3.5 py-1 text-lg font-extrabold tracking-widest text-emerald-300 shadow-lg backdrop-blur-sm"
        >
          LIKE
        </div>
      )}
      {isTop && swipeHint === "DISLIKE" && (
        <div
          style={{ opacity: animatingReaction ? 1 : Math.max(0.35, dragProgress) }}
          className="pointer-events-none absolute right-5 top-5 z-20 rotate-12 rounded-xl border-[3px] border-rose-400 bg-rose-500/20 px-3.5 py-1 text-lg font-extrabold tracking-widest text-rose-300 shadow-lg backdrop-blur-sm"
        >
          PASS
        </div>
      )}

      {/* Burst animation overlay */}
      {isTop && animatingReaction && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <div
            ref={burstRingRef}
            className={cn(
              "absolute h-28 w-28 rounded-full border-4",
              animatingReaction === "LIKE"
                ? "border-emerald-400/80 bg-emerald-400/15"
                : "border-rose-400/80 bg-rose-400/15"
            )}
          />
          <div
            ref={burstOverlayRef}
            className={cn(
              "flex h-24 w-24 items-center justify-center rounded-full shadow-2xl",
              animatingReaction === "LIKE"
                ? "bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 text-white shadow-rose-500/50"
                : "bg-gradient-to-br from-slate-700 to-slate-900 text-rose-400 ring-2 ring-rose-400/70"
            )}
          >
            {animatingReaction === "LIKE" ? (
              <Heart className="h-12 w-12 fill-current" />
            ) : (
              <X className="h-12 w-12 stroke-[3]" />
            )}
          </div>
        </div>
      )}

      {/* Gradient hero background */}
      <div className={cn("absolute inset-0 bg-gradient-to-b opacity-60", accent.bg)} />

      {/* Card body */}
      <div className="relative flex flex-1 flex-col items-center justify-between px-5 py-6 text-center">

        {/* Top row: reaction badge */}
        <div className="flex w-full justify-end">
          {localReaction === "LIKE" && (
            <Badge className="gap-1 border border-rose-500/30 bg-rose-500/15 text-rose-400">
              <Heart className="h-3 w-3 fill-current" /> Liked
            </Badge>
          )}
          {localReaction === "DISLIKE" && (
            <Badge variant="neutral" className="gap-1">
              <X className="h-3 w-3" /> Passed
            </Badge>
          )}
        </div>

        {/* Centered circular avatar */}
        <div className="flex flex-col items-center gap-3 mt-2">
          <div className={cn("rounded-full p-1 ring-4", accent.ring)}>
            <Avatar
              name={person.displayName}
              src={person.avatarUrl}
              className={cn(
                "h-28 w-28 text-3xl shadow-xl",
                person.avatarFallbackClass
              )}
            />
          </div>

          {/* Name + age */}
          <div>
            <h2 className="text-2xl font-bold text-[var(--foreground)] tracking-tight">
              {person.displayName}
              {person.age != null && (
                <span className="ml-2 text-xl font-semibold text-[var(--muted-foreground)]">
                  {person.age}
                </span>
              )}
            </h2>

            {/* Location */}
            <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-[var(--muted-foreground)]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
              <span className="truncate max-w-[200px]">
                {locationText ? `${locationText} · ${person.distanceLabel}` : person.distanceLabel}
              </span>
            </p>
          </div>

          {/* Availability status */}
          {person.availabilityStatus && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-300 border border-emerald-500/25">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span className="truncate max-w-[180px]">{person.availabilityStatus}</span>
            </div>
          )}

          {/* Bio — single line */}
          {person.bio && (
            <p className="line-clamp-2 max-w-[260px] text-sm leading-relaxed text-[var(--muted-foreground)]">
              {person.bio}
            </p>
          )}

          {/* Shared interest chips */}
          {orderedInterests.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {orderedInterests.map((interest) => {
                const isShared = sharedSet.has(interest);
                return (
                  <span
                    key={interest}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                      isShared
                        ? "border-[var(--primary)]/35 bg-[var(--primary)]/12 text-[var(--primary)]"
                        : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--foreground)]"
                    )}
                  >
                    {isShared ? `★ ${interest}` : interest}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer link */}
        <Link
          href={person.profileHref}
          className="mt-4 text-xs font-semibold text-[var(--primary)] hover:underline"
        >
          View full profile →
        </Link>
      </div>
    </div>
  );
}

export function ProfileCardStack({
  profiles,
  onReact,
  isPreviewMode = false,
  isGlobalScope = false,
  onExpandToAllOver,
}: ProfileCardStackProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [animatingReaction, setAnimatingReaction] = useState<ProfileReactionType | null>(null);
  const [localReactions, setLocalReactions] = useState<Record<string, ProfileReactionType>>({});

  const topCardRef = useRef<HTMLDivElement | null>(null);
  const burstOverlayRef = useRef<HTMLDivElement | null>(null);
  const burstRingRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  // Reset index when profile list changes
  const profileListKey = useMemo(() => profiles.map((p) => p.userId).join("|"), [profiles]);
  const [prevListKey, setPrevListKey] = useState(profileListKey);
  if (prevListKey !== profileListKey) {
    setPrevListKey(profileListKey);
    setCurrentIndex(0);
    setDragOffset({ x: 0, y: 0 });
    setAnimatingReaction(null);
  }

  const visibleStack = useMemo(
    () => profiles.slice(currentIndex, currentIndex + 3),
    [profiles, currentIndex]
  );
  const activeProfile = visibleStack[0] ?? null;

  // Scroll-driven stacking scale animation via GSAP ScrollTrigger
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (prefersReducedMotion() || !scrollContainerRef.current) return;
    const cards = scrollContainerRef.current.querySelectorAll<HTMLElement>("[data-stack-card]");
    const triggers: ScrollTrigger[] = [];
    cards.forEach((card, i) => {
      const targetScale = 1 - (cards.length - i) * 0.04;
      const st = ScrollTrigger.create({
        trigger: card,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          const s = 1 - (1 - targetScale) * self.progress;
          gsap.set(card, { scale: s, transformOrigin: "top center" });
        },
      });
      triggers.push(st);
    });
    return () => triggers.forEach((t) => t.kill());
  }, [currentIndex, profiles.length]);

  const commitSwipeAnimation = useCallback(
    (reaction: ProfileReactionType) => {
      if (!activeProfile || animatingReaction) return;
      setAnimatingReaction(reaction);
      setLocalReactions((prev) => ({ ...prev, [activeProfile.userId]: reaction }));
      void Promise.resolve(onReact(activeProfile, reaction)).catch(() => {});

      const cardEl = topCardRef.current;
      const burstEl = burstOverlayRef.current;
      const ringEl = burstRingRef.current;
      const reduced = prefersReducedMotion();

      const advanceDeck = () => {
        setCurrentIndex((prev) => prev + 1);
        setDragOffset({ x: 0, y: 0 });
        setIsDragging(false);
        setAnimatingReaction(null);
        if (cardEl) gsap.set(cardEl, { clearProps: "transform,opacity" });
      };

      if (reduced || !cardEl) { window.setTimeout(advanceDeck, 180); return; }

      const direction = reaction === "LIKE" ? 1 : -1;
      const tl = gsap.timeline({ onComplete: advanceDeck });

      if (burstEl) {
        tl.fromTo(burstEl, { scale: 0.35, opacity: 0 }, { scale: 1.28, opacity: 1, duration: 0.24, ease: "back.out(2.4)" }, 0)
          .to(burstEl, { scale: 1.55, opacity: 0, duration: 0.22, ease: "power2.out" }, 0.22);
      }
      if (ringEl) {
        tl.fromTo(ringEl, { scale: 0.5, opacity: 0.9 }, { scale: 2.35, opacity: 0, duration: 0.42, ease: "power2.out" }, 0);
      }
      tl.to(cardEl, { x: direction * 380, y: -26, rotation: direction * 18, opacity: 0, duration: 0.38, ease: "power3.in" }, 0.08);
    },
    [activeProfile, animatingReaction, onReact]
  );

  const handleRewind = useCallback(() => {
    if (currentIndex === 0 || animatingReaction) return;
    setCurrentIndex((prev) => Math.max(0, prev - 1));
    setDragOffset({ x: 0, y: 0 });
  }, [currentIndex, animatingReaction]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!activeProfile || animatingReaction) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("a, button")) return;
    dragStartRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== event.pointerId || animatingReaction) return;
    setDragOffset({ x: event.clientX - start.x, y: (event.clientY - start.y) * 0.35 });
  };

  const handlePointerUpOrCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    dragStartRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDragging(false);
    if (dragOffset.x >= SWIPE_THRESHOLD_PX) commitSwipeAnimation("LIKE");
    else if (dragOffset.x <= -SWIPE_THRESHOLD_PX) commitSwipeAnimation("DISLIKE");
    else setDragOffset({ x: 0, y: 0 });
  };

  if (profiles.length === 0) return null;

  if (!activeProfile) {
    const likedCount = Object.values(localReactions).filter((v) => v === "LIKE").length;
    const passedCount = Object.values(localReactions).filter((v) => v === "DISLIKE").length;
    return (
      <div className="mx-auto flex w-full max-w-[440px] flex-col items-center rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center shadow-lg">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary)]/12 text-[var(--primary)]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[var(--foreground)]">
          You&apos;ve reached the end of this stack
        </h2>
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          Reviewed {profiles.length} {profiles.length === 1 ? "profile" : "profiles"}
          {(likedCount > 0 || passedCount > 0) && ` · ${likedCount} liked · ${passedCount} passed`}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button type="button" variant="secondary" size="sm" onClick={() => setCurrentIndex(0)}>
            <RotateCcw className="h-4 w-4" /> Review stack again
          </Button>
          {!isGlobalScope && onExpandToAllOver && (
            <Button type="button" size="sm" onClick={onExpandToAllOver}>
              <Globe2 className="h-4 w-4" /> Browse All over
            </Button>
          )}
        </div>
      </div>
    );
  }

  const dragProgress = Math.min(1, Math.abs(dragOffset.x) / SWIPE_THRESHOLD_PX);
  const swipeHint: ProfileReactionType | null =
    animatingReaction ?? (dragOffset.x > 24 ? "LIKE" : dragOffset.x < -24 ? "DISLIKE" : null);

  return (
    <div ref={scrollContainerRef} className="mx-auto flex w-full max-w-[400px] flex-col items-center gap-3.5 select-none">
      {/* Counter & tip */}
      <div className="flex w-full items-center justify-between px-1 text-xs font-medium text-[var(--muted-foreground)]">
        <span>
          Card <strong className="text-[var(--foreground)]">{currentIndex + 1}</strong> of {profiles.length}
        </span>
        <span className="inline-flex items-center gap-1.5">
          {isPreviewMode && <Badge variant="neutral" className="text-[10px]">Demo preview</Badge>}
          <span>Swipe left or right, or tap below</span>
        </span>
      </div>

      {/* Card stack */}
      <div className="relative mb-2 h-[420px] w-full">
        {visibleStack
          .slice()
          .reverse()
          .map((person, reversedIdx) => {
            const depth = visibleStack.length - 1 - reversedIdx;
            const isTop = depth === 0;
            const recordedReaction = localReactions[person.userId] ?? person.viewerReaction ?? null;
            return (
              <StackCard
                key={person.userId}
                person={person}
                index={depth}
                total={visibleStack.length}
                isTop={isTop}
                dragOffset={dragOffset}
                isDragging={isDragging}
                animatingReaction={isTop ? animatingReaction : null}
                swipeHint={isTop ? swipeHint : null}
                dragProgress={dragProgress}
                localReaction={recordedReaction}
                cardRef={isTop ? topCardRef : undefined}
                burstOverlayRef={isTop ? burstOverlayRef : undefined}
                burstRingRef={isTop ? burstRingRef : undefined}
                onPointerDown={isTop ? handlePointerDown : undefined}
                onPointerMove={isTop ? handlePointerMove : undefined}
                onPointerUpOrCancel={isTop ? handlePointerUpOrCancel : undefined}
              />
            );
          })}
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-center gap-5 pt-0.5">
        <button
          type="button"
          onClick={() => commitSwipeAnimation("DISLIKE")}
          disabled={Boolean(animatingReaction)}
          aria-label="Dislike profile"
          data-testid="stack-dislike-btn"
          className="group flex h-12 w-12 items-center justify-center rounded-full border border-rose-500/35 bg-[var(--surface)] text-rose-500 shadow-lg transition-all duration-200 hover:scale-110 hover:border-rose-500 hover:bg-rose-500/12 active:scale-95 disabled:opacity-50"
        >
          <X className="h-6 w-6 stroke-[2.5] transition-transform group-hover:rotate-6" />
        </button>

        <button
          type="button"
          onClick={handleRewind}
          disabled={currentIndex === 0 || Boolean(animatingReaction)}
          aria-label="Previous card"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] shadow transition-all hover:scale-105 hover:text-[var(--foreground)] active:scale-95 disabled:opacity-35"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => commitSwipeAnimation("LIKE")}
          disabled={Boolean(animatingReaction)}
          aria-label="Like profile"
          data-testid="stack-like-btn"
          className="group flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 via-pink-500 to-violet-600 text-white shadow-xl shadow-rose-500/30 transition-all duration-200 hover:scale-110 hover:shadow-rose-500/50 active:scale-95 disabled:opacity-50"
        >
          <Heart className="h-7 w-7 fill-current transition-transform group-hover:scale-110" />
        </button>
      </div>
    </div>
  );
}
