"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import {
  Briefcase,
  Globe2,
  GraduationCap,
  Heart,
  Languages,
  MapPin,
  RotateCcw,
  Sparkles,
  UserCheck,
  UserRound,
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

const SWIPE_THRESHOLD_PX = 90;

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

  const profileListKey = useMemo(
    () => profiles.map((p) => p.userId).join("|"),
    [profiles]
  );
  const [prevListKey, setPrevListKey] = useState(profileListKey);
  if (prevListKey !== profileListKey) {
    setPrevListKey(profileListKey);
    setCurrentIndex(0);
    setDragOffset({ x: 0, y: 0 });
    setAnimatingReaction(null);
  }

  const likedCount = useMemo(
    () =>
      Object.values(localReactions).filter((value) => value === "LIKE").length,
    [localReactions]
  );
  const passedCount = useMemo(
    () =>
      Object.values(localReactions).filter((value) => value === "DISLIKE").length,
    [localReactions]
  );

  const visibleStack = useMemo(
    () => profiles.slice(currentIndex, currentIndex + 3),
    [profiles, currentIndex]
  );
  const activeProfile = visibleStack[0] ?? null;

  const commitSwipeAnimation = useCallback(
    (reaction: ProfileReactionType) => {
      if (!activeProfile || animatingReaction) return;
      setAnimatingReaction(reaction);
      setLocalReactions((prev) => ({
        ...prev,
        [activeProfile.userId]: reaction,
      }));

      void Promise.resolve(onReact(activeProfile, reaction)).catch(() => {
        // Error notification is handled by caller
      });

      const cardEl = topCardRef.current;
      const burstEl = burstOverlayRef.current;
      const ringEl = burstRingRef.current;
      const reduced = prefersReducedMotion();

      const advanceDeck = () => {
        setCurrentIndex((prev) => prev + 1);
        setDragOffset({ x: 0, y: 0 });
        setIsDragging(false);
        setAnimatingReaction(null);
        if (cardEl) {
          gsap.set(cardEl, { clearProps: "transform,opacity" });
        }
      };

      if (reduced || !cardEl) {
        window.setTimeout(advanceDeck, 180);
        return;
      }

      const direction = reaction === "LIKE" ? 1 : -1;
      const tl = gsap.timeline({ onComplete: advanceDeck });

      if (burstEl) {
        tl.fromTo(
          burstEl,
          { scale: 0.35, opacity: 0 },
          {
            scale: 1.28,
            opacity: 1,
            duration: 0.24,
            ease: "back.out(2.4)",
          },
          0
        ).to(
          burstEl,
          {
            scale: 1.55,
            opacity: 0,
            duration: 0.22,
            ease: "power2.out",
          },
          0.22
        );
      }

      if (ringEl) {
        tl.fromTo(
          ringEl,
          { scale: 0.5, opacity: 0.9 },
          {
            scale: 2.35,
            opacity: 0,
            duration: 0.42,
            ease: "power2.out",
          },
          0
        );
      }

      tl.to(
        cardEl,
        {
          x: direction * 380,
          y: -26,
          rotation: direction * 18,
          opacity: 0,
          duration: 0.38,
          ease: "power3.in",
        },
        0.08
      );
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
    dragStartRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== event.pointerId || animatingReaction) return;
    setDragOffset({
      x: event.clientX - start.x,
      y: (event.clientY - start.y) * 0.35,
    });
  };

  const handlePointerUpOrCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    dragStartRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDragging(false);

    if (dragOffset.x >= SWIPE_THRESHOLD_PX) {
      commitSwipeAnimation("LIKE");
    } else if (dragOffset.x <= -SWIPE_THRESHOLD_PX) {
      commitSwipeAnimation("DISLIKE");
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  };

  if (profiles.length === 0) {
    return null;
  }

  if (!activeProfile) {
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
          {(likedCount > 0 || passedCount > 0) &&
            ` · ${likedCount} liked · ${passedCount} passed`}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCurrentIndex(0)}
          >
            <RotateCcw className="h-4 w-4" />
            Review stack again
          </Button>
          {!isGlobalScope && onExpandToAllOver && (
            <Button
              type="button"
              size="sm"
              onClick={onExpandToAllOver}
            >
              <Globe2 className="h-4 w-4" />
              Browse All over
            </Button>
          )}
        </div>
      </div>
    );
  }

  const dragProgress = Math.min(1, Math.abs(dragOffset.x) / SWIPE_THRESHOLD_PX);
  const swipeHint: ProfileReactionType | null =
    animatingReaction ??
    (dragOffset.x > 24 ? "LIKE" : dragOffset.x < -24 ? "DISLIKE" : null);

  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-3.5 select-none">
      {/* Stack counter & swipe tip */}
      <div className="flex w-full items-center justify-between px-1 text-xs font-medium text-[var(--muted-foreground)]">
        <span>
          Card <strong className="text-[var(--foreground)]">{currentIndex + 1}</strong> of{" "}
          {profiles.length}
        </span>
        <span className="inline-flex items-center gap-1.5">
          {isPreviewMode && (
            <Badge variant="neutral" className="text-[10px]">
              Demo preview
            </Badge>
          )}
          <span>Swipe left or right, or tap below</span>
        </span>
      </div>

      {/* Physical layered card stack */}
      <div className="relative mb-2 h-[355px] w-full sm:h-[370px]">
        {visibleStack
          .slice()
          .reverse()
          .map((person, reversedIdx) => {
            const depth = visibleStack.length - 1 - reversedIdx;
            const isTop = depth === 0;
            const recordedReaction =
              localReactions[person.userId] ?? person.viewerReaction ?? null;
            const locationText = [person.areaLabel, person.city]
              .filter(Boolean)
              .join(", ");
            const sharedSet = new Set(person.sharedInterests);
            const orderedInterests = [
              ...person.sharedInterests,
              ...person.interests.filter((item) => !sharedSet.has(item)),
            ];

            const stackStyle = isTop
              ? {
                  transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.04}deg)`,
                  transition: isDragging
                    ? "none"
                    : "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
                  zIndex: 30,
                }
              : {
                  transform: `translate3d(0, ${depth * 14}px, 0) scale(${1 - depth * 0.045})`,
                  opacity: depth === 1 ? 0.92 : 0.72,
                  transition: "transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease",
                  zIndex: 30 - depth,
                };

            return (
              <div
                key={person.userId}
                ref={isTop ? topCardRef : undefined}
                onPointerDown={isTop ? handlePointerDown : undefined}
                onPointerMove={isTop ? handlePointerMove : undefined}
                onPointerUp={isTop ? handlePointerUpOrCancel : undefined}
                onPointerCancel={isTop ? handlePointerUpOrCancel : undefined}
                data-testid={isTop ? "active-stack-card" : `stacked-card-${depth}`}
                style={stackStyle}
                className={cn(
                  "absolute inset-0 flex flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl",
                  isTop ? "cursor-grab active:cursor-grabbing touch-pan-y" : "pointer-events-none"
                )}
              >
                {/* Drag / Action stamp badges */}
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

                {/* Pop-out burst overlay on Like/Dislike */}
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

                {/* Top hero header */}
                <div className="relative flex flex-col justify-between bg-gradient-to-br from-[var(--primary)]/20 via-[var(--surface-muted)] to-[var(--surface)] px-4 pb-2.5 pt-3 border-b border-[var(--border)]/70">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={person.displayName}
                        src={person.avatarUrl}
                        className={cn(
                          "h-12 w-12 shrink-0 text-sm ring-2 ring-[var(--surface)] shadow-md",
                          person.avatarFallbackClass
                        )}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h2 className="truncate text-xl font-bold text-[var(--foreground)]">
                            {person.displayName}
                          </h2>
                          {person.age != null && (
                            <span className="text-base font-semibold text-[var(--muted-foreground)]">
                              {person.age}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                          <span className="truncate">
                            {locationText ? `${locationText} · ${person.distanceLabel}` : person.distanceLabel}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      {person.isFriend && (
                        <Badge variant="default" className="gap-1">
                          <UserCheck className="h-3 w-3" /> Friends
                        </Badge>
                      )}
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
                  </div>

                  {person.availabilityStatus && (
                    <div className="mt-3 inline-flex w-fit max-w-full items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-300 border border-emerald-500/25">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span className="truncate">{person.availabilityStatus}</span>
                    </div>
                  )}
                </div>

                {/* Rich scrollable profile details */}
                <div className="flex flex-1 flex-col justify-between overflow-y-auto px-4 py-2.5 space-y-2">
                  <div className="space-y-2">
                    {/* Structured details badges */}
                    {(person.profession ||
                      person.education ||
                      person.gender ||
                      (person.languages && person.languages.length > 0)) && (
                      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--border)]/70 bg-[var(--surface-muted)]/60 p-3 text-xs">
                        {person.profession && (
                          <div className="flex items-center gap-2 text-[var(--foreground)]">
                            <Briefcase className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                            <span className="truncate font-medium">{person.profession}</span>
                          </div>
                        )}
                        {person.education && (
                          <div className="flex items-center gap-2 text-[var(--foreground)]">
                            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                            <span className="truncate">{person.education}</span>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--muted-foreground)]">
                          {person.gender && (
                            <span className="inline-flex items-center gap-1.5">
                              <UserRound className="h-3.5 w-3.5 text-[var(--primary)]" />
                              <span className="capitalize">{person.gender}</span>
                            </span>
                          )}
                          {person.languages && person.languages.length > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                              <Languages className="h-3.5 w-3.5 text-[var(--primary)]" />
                              <span>{person.languages.slice(0, 3).join(", ")}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Bio */}
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                        About
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--foreground)]">
                        {person.bio || "No bio added yet — say hello to get to know them!"}
                      </p>
                    </div>

                    {/* Interests & shared interests */}
                    {orderedInterests.length > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                          Interests
                          {person.sharedInterests.length > 0 &&
                            ` · ${person.sharedInterests.length} in common`}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {orderedInterests.slice(0, 8).map((interest) => {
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
                      </div>
                    )}
                  </div>

                  {/* Card footer link */}
                  <div className="flex items-center justify-between border-t border-[var(--border)]/70 pt-3">
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {person.city ? person.city : "Discovery stack"}
                    </span>
                    <Link
                      href={person.profileHref}
                      className="text-xs font-semibold text-[var(--primary)] hover:underline"
                    >
                      View full profile →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      {/* Action buttons: Dislike, Undo, Like */}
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
          title="Previous card"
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
