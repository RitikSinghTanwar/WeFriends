"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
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

const SWIPE_THRESHOLD_PX = 80;

const CARD_ACCENTS = [
  "from-violet-500/25 via-purple-400/10",
  "from-rose-500/25 via-pink-400/10",
  "from-sky-500/25 via-blue-400/10",
  "from-emerald-500/25 via-teal-400/10",
  "from-amber-500/25 via-orange-400/10",
];

const RING_ACCENTS = [
  "ring-violet-400/50",
  "ring-rose-400/50",
  "ring-sky-400/50",
  "ring-emerald-400/50",
  "ring-amber-400/50",
];

export function ProfileCardStack({
  profiles,
  onReact,
  isPreviewMode = false,
  isGlobalScope = false,
  onExpandToAllOver,
}: ProfileCardStackProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const [dragOffset, setDragOffsetState] = useState({ x: 0, y: 0 });

  const setDragOffset = (v: { x: number; y: number }) => {
    dragOffsetRef.current = v;
    setDragOffsetState(v);
  };
  const [isDragging, setIsDragging] = useState(false);
  const [animatingReaction, setAnimatingReaction] = useState<ProfileReactionType | null>(null);
  const [localReactions, setLocalReactions] = useState<Record<string, ProfileReactionType>>({});

  const topCardRef = useRef<HTMLDivElement | null>(null);
  const burstOverlayRef = useRef<HTMLDivElement | null>(null);
  const burstRingRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  // Reset when profile list changes
  const profileListKey = useMemo(() => profiles.map((p) => p.userId).join("|"), [profiles]);
  const [prevListKey, setPrevListKey] = useState(profileListKey);
  if (prevListKey !== profileListKey) {
    setPrevListKey(profileListKey);
    setCurrentIndex(0);
    setDragOffsetState({ x: 0, y: 0 });
    setAnimatingReaction(null);
  }

  // Sync ref after state reset — cannot write ref during render
  useEffect(() => {
    dragOffsetRef.current = { x: 0, y: 0 };
  }, [profileListKey]);

  const visibleStack = useMemo(
    () => profiles.slice(currentIndex, currentIndex + 3),
    [profiles, currentIndex]
  );
  const activeProfile = visibleStack[0] ?? null;

  const commitSwipe = useCallback(
    (reaction: ProfileReactionType) => {
      if (!activeProfile || animatingReaction) return;
      setAnimatingReaction(reaction);
      setLocalReactions((prev) => ({ ...prev, [activeProfile.userId]: reaction }));
      void Promise.resolve(onReact(activeProfile, reaction)).catch(() => {});

      const cardEl = topCardRef.current;
      const burstEl = burstOverlayRef.current;
      const ringEl = burstRingRef.current;

      const advance = () => {
        setCurrentIndex((prev) => prev + 1);
        setDragOffset({ x: 0, y: 0 });
        setIsDragging(false);
        setAnimatingReaction(null);
        if (cardEl) gsap.set(cardEl, { clearProps: "transform,opacity" });
      };

      if (prefersReducedMotion() || !cardEl) { window.setTimeout(advance, 160); return; }

      const dir = reaction === "LIKE" ? 1 : -1;
      const tl = gsap.timeline({ onComplete: advance });

      if (burstEl) {
        tl.fromTo(burstEl, { scale: 0.3, opacity: 0 }, { scale: 1.2, opacity: 1, duration: 0.2, ease: "back.out(2)" }, 0)
          .to(burstEl, { scale: 1.5, opacity: 0, duration: 0.18, ease: "power2.out" }, 0.2);
      }
      if (ringEl) {
        tl.fromTo(ringEl, { scale: 0.4, opacity: 0.8 }, { scale: 2.2, opacity: 0, duration: 0.36, ease: "power2.out" }, 0);
      }
      tl.to(cardEl, { x: dir * 400, rotation: dir * 20, opacity: 0, duration: 0.32, ease: "power3.in" }, 0.06);
    },
    [activeProfile, animatingReaction, onReact]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeProfile || animatingReaction) return;
    if ((e.target as HTMLElement).closest("a, button")) return;
    dragStartRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = dragStartRef.current;
    if (!s || s.pointerId !== e.pointerId || animatingReaction) return;
    // Only horizontal drag — clamp vertical to near-zero
    setDragOffset({ x: e.clientX - s.x, y: (e.clientY - s.y) * 0.1 });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = dragStartRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    dragStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDragging(false);
    // Read from ref — never stale
    const offset = dragOffsetRef.current;
    if (offset.x >= SWIPE_THRESHOLD_PX) commitSwipe("LIKE");
    else if (offset.x <= -SWIPE_THRESHOLD_PX) commitSwipe("DISLIKE");
    else setDragOffset({ x: 0, y: 0 });
  };

  if (profiles.length === 0) return null;

  if (!activeProfile) {
    const liked = Object.values(localReactions).filter((v) => v === "LIKE").length;
    const passed = Object.values(localReactions).filter((v) => v === "DISLIKE").length;
    return (
      <div className="mx-auto flex w-full max-w-[400px] flex-col items-center rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center shadow-lg">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary)]/12 text-[var(--primary)]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[var(--foreground)]">You&apos;ve seen everyone!</h2>
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          {profiles.length} profiles · {liked} liked · {passed} passed
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button type="button" variant="secondary" size="sm" onClick={() => setCurrentIndex(0)}>
            <RotateCcw className="h-4 w-4" /> Start over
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
    animatingReaction ?? (dragOffset.x > 20 ? "LIKE" : dragOffset.x < -20 ? "DISLIKE" : null);

  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col items-center gap-3 select-none">
      {/* Counter */}
      <div className="flex w-full items-center justify-between px-1 text-xs font-medium text-[var(--muted-foreground)]">
        <span>
          Card <strong className="text-[var(--foreground)]">{currentIndex + 1}</strong> of {profiles.length}
        </span>
        <span className="inline-flex items-center gap-1.5">
          {isPreviewMode && <Badge variant="neutral" className="text-[10px]">Demo</Badge>}
          <span>Swipe left or right</span>
        </span>
      </div>

      {/* Card stack — fixed height, no overflow scroll */}
      <div className="relative h-[340px] w-full overflow-visible">
        {visibleStack
          .slice()
          .reverse()
          .map((person, reversedIdx) => {
            const depth = visibleStack.length - 1 - reversedIdx;
            const isTop = depth === 0;
            const accentIdx = (currentIndex + depth) % CARD_ACCENTS.length;
            const recordedReaction = localReactions[person.userId] ?? person.viewerReaction ?? null;
            const locationText = [person.areaLabel, person.city].filter(Boolean).join(", ");
            const sharedSet = new Set(person.sharedInterests);
            const orderedInterests = [
              ...person.sharedInterests,
              ...person.interests.filter((i) => !sharedSet.has(i)),
            ].slice(0, 5);

            const topStyle: React.CSSProperties = {
              transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.035}deg)`,
              transition: isDragging ? "none" : "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
              zIndex: 30,
              willChange: "transform",
              touchAction: "none",
            };
            const backStyle: React.CSSProperties = {
              transform: `translate3d(0, ${depth * 10}px, 0) scale(${1 - depth * 0.035})`,
              opacity: depth === 1 ? 0.85 : 0.6,
              transition: "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease",
              zIndex: 30 - depth,
              willChange: "transform",
            };

            return (
              <div
                key={person.userId}
                ref={isTop ? topCardRef : undefined}
                onPointerDown={isTop ? handlePointerDown : undefined}
                onPointerMove={isTop ? handlePointerMove : undefined}
                onPointerUp={isTop ? handlePointerUp : undefined}
                onPointerCancel={isTop ? handlePointerUp : undefined}
                data-testid={isTop ? "active-stack-card" : `stacked-card-${depth}`}
                style={isTop ? topStyle : backStyle}
                className={cn(
                  "absolute inset-0 flex flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl",
                  isTop ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"
                )}
              >
                {/* Swipe stamps */}
                {isTop && swipeHint === "LIKE" && (
                  <div
                    style={{ opacity: animatingReaction ? 1 : Math.max(0.4, dragProgress) }}
                    className="pointer-events-none absolute left-5 top-5 z-20 -rotate-12 rounded-xl border-[3px] border-emerald-400 bg-emerald-500/20 px-3 py-1 text-base font-extrabold tracking-widest text-emerald-300 backdrop-blur-sm"
                  >
                    LIKE
                  </div>
                )}
                {isTop && swipeHint === "DISLIKE" && (
                  <div
                    style={{ opacity: animatingReaction ? 1 : Math.max(0.4, dragProgress) }}
                    className="pointer-events-none absolute right-5 top-5 z-20 rotate-12 rounded-xl border-[3px] border-rose-400 bg-rose-500/20 px-3 py-1 text-base font-extrabold tracking-widest text-rose-300 backdrop-blur-sm"
                  >
                    PASS
                  </div>
                )}

                {/* Burst overlay */}
                {isTop && animatingReaction && (
                  <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                    <div
                      ref={burstRingRef}
                      className={cn(
                        "absolute h-28 w-28 rounded-full border-4",
                        animatingReaction === "LIKE" ? "border-emerald-400/80" : "border-rose-400/80"
                      )}
                    />
                    <div
                      ref={burstOverlayRef}
                      className={cn(
                        "flex h-24 w-24 items-center justify-center rounded-full shadow-2xl",
                        animatingReaction === "LIKE"
                          ? "bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 text-white"
                          : "bg-gradient-to-br from-slate-700 to-slate-900 text-rose-400 ring-2 ring-rose-400/70"
                      )}
                    >
                      {animatingReaction === "LIKE"
                        ? <Heart className="h-12 w-12 fill-current" />
                        : <X className="h-12 w-12 stroke-[3]" />}
                    </div>
                  </div>
                )}

                {/* Gradient background */}
                <div className={cn("absolute inset-0 bg-gradient-to-b to-transparent opacity-70", CARD_ACCENTS[accentIdx])} />

                {/* Card content */}
                <div className="relative flex flex-1 flex-col items-center justify-between px-4 py-3 text-center">
                  {/* Reaction badge top-right */}
                  <div className="flex w-full justify-end min-h-[24px]">
                    {recordedReaction === "LIKE" && (
                      <Badge className="gap-1 border border-rose-500/30 bg-rose-500/15 text-rose-400">
                        <Heart className="h-3 w-3 fill-current" /> Liked
                      </Badge>
                    )}
                    {recordedReaction === "DISLIKE" && (
                      <Badge variant="neutral" className="gap-1">
                        <X className="h-3 w-3" /> Passed
                      </Badge>
                    )}
                  </div>

                  {/* Center: avatar + info */}
                  <div className="flex flex-col items-center gap-2">
                    {/* Circular avatar with accent ring */}
                    <div className={cn("rounded-full p-1 ring-4", RING_ACCENTS[accentIdx])}>
                      <Avatar
                        userId={person.userId}
                        name={person.displayName}
                        src={person.avatarUrl}
                        gender={person.gender}
                        className={cn("h-20 w-20 text-2xl shadow-lg", person.avatarFallbackClass)}
                      />
                    </div>

                    {/* Name + age */}
                    <div>
                      <h2 className="text-lg font-bold tracking-tight text-[var(--foreground)]">
                        {person.displayName}
                        {person.age != null && (
                          <span className="ml-2 text-base font-semibold text-[var(--muted-foreground)]">{person.age}</span>
                        )}
                      </h2>
                      <p className="mt-0.5 flex items-center justify-center gap-1 text-xs text-[var(--muted-foreground)]">
                        <MapPin className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                        <span className="truncate max-w-[200px]">
                          {locationText ? `${locationText} · ${person.distanceLabel}` : person.distanceLabel}
                        </span>
                      </p>
                    </div>

                    {/* Availability */}
                    {person.availabilityStatus && (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/12 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span className="truncate max-w-[180px]">{person.availabilityStatus}</span>
                      </div>
                    )}

                    {/* Bio */}
                    {person.bio && (
                      <p className="line-clamp-1 max-w-[260px] text-xs leading-relaxed text-[var(--muted-foreground)]">
                        {person.bio}
                      </p>
                    )}

                    {/* Interest chips */}
                    {orderedInterests.length > 0 && (
                      <div className="flex flex-wrap justify-center gap-1">
                        {orderedInterests.slice(0, 4).map((interest) => {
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

                  {/* Footer */}
                  <Link
                    href={person.profileHref}
                    className="text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    View full profile →
                  </Link>
                </div>
              </div>
            );
          })}
      </div>

      {/* Undo button only */}
      <div className="flex items-center justify-center pt-1">
        <button
          type="button"
          onClick={() => {
            if (currentIndex === 0 || animatingReaction) return;
            setCurrentIndex((prev) => Math.max(0, prev - 1));
            setDragOffset({ x: 0, y: 0 });
          }}
          disabled={currentIndex === 0 || Boolean(animatingReaction)}
          aria-label="Undo last swipe"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] shadow transition-all hover:scale-105 hover:text-[var(--foreground)] active:scale-95 disabled:opacity-30"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
