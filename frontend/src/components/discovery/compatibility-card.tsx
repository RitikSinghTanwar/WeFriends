"use client";

import Link from "next/link";
import { ArrowRight, Heart, MessageCircle, MoreHorizontal, PenTool } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { resolveBackendMediaUrl } from "@/lib/api-client";
import { dicebearUrl } from "@/lib/dicebear";
import { cn } from "@/lib/utils";
import type { ProfileReactionType } from "@/services/discovery";

export interface CompatibilityScore {
  percentage: number;
  reason: string;
  matchingInterests: string[];
}

export interface CompatibilityCardPerson {
  userId: string;
  displayName: string;
  age?: number | null;
  gender?: string | null;
  distanceLabel: string;
  city?: string | null;
  avatarUrl?: string | null;
  interests: string[];
  sharedInterests: string[];
  bio?: string | null;
  profession?: string | null;
  compatibilityScore: CompatibilityScore;
  profileHref: string;
  isFriend?: boolean;
  hasPendingRequest?: boolean;
  hasIncomingRequest?: boolean;
  viewerReaction?: ProfileReactionType | null;
}

const BANNER_BACKGROUNDS = [
  "from-[#f5f3ef] via-[#ebe7df] to-[#dfd9cd] dark:from-[#1f1f23] dark:to-[#141418]",
  "from-[#eef2ff] via-[#e2e8f0] to-[#cbd5e1] dark:from-[#1b1f2a] dark:to-[#11131a]",
  "from-[#fef3c7] via-[#fde68a]/40 to-[#e5e7eb] dark:from-[#262018] dark:to-[#151311]",
  "from-[#ecfdf5] via-[#d1fae5]/60 to-[#e2e8f0] dark:from-[#14231e] dark:to-[#0f1614]",
];

const INTEREST_EMOJIS: Record<string, string> = {
  movies: "🎬",
  food: "🍕",
  coffee: "☕",
  books: "📚",
  fitness: "💪",
  music: "🎵",
  travel: "✈️",
  photography: "📷",
  gaming: "🎮",
  art: "🎨",
  technology: "💻",
  tech: "💻",
  programming: "💻",
  coding: "💻",
  startups: "💼",
  business: "💼",
  reading: "📖",
  trekking: "🥾",
  sports: "⚽",
};

function getInterestEmoji(interest: string): string {
  const normalized = interest.toLowerCase();
  for (const [key, emoji] of Object.entries(INTEREST_EMOJIS)) {
    if (normalized.includes(key)) {
      return emoji;
    }
  }
  return "✨";
}

export function CompatibilityCard({
  person,
  index = 0,
  connectBusy,
  messageBusy,
  onConnect,
  onMessage,
  onSendDoodle,
  onReact,
}: {
  person: CompatibilityCardPerson;
  index?: number;
  connectBusy?: boolean;
  messageBusy?: boolean;
  onConnect?: (person: CompatibilityCardPerson) => void;
  onMessage?: (person: CompatibilityCardPerson) => void;
  onSendDoodle?: (person: CompatibilityCardPerson) => void;
  onReact?: (person: CompatibilityCardPerson, reaction: ProfileReactionType) => void;
}) {
  const { compatibilityScore } = person;
  const resolvedAvatar = person.avatarUrl
    ? resolveBackendMediaUrl(person.avatarUrl)
    : null;
  const fallbackArt = dicebearUrl(person.displayName, person.gender);
  const bannerImageSrc = resolvedAvatar || fallbackArt;
  const isPhotoBanner = Boolean(
    resolvedAvatar && !resolvedAvatar.startsWith("data:image/svg+xml")
  );
  const bannerBg = BANNER_BACKGROUNDS[index % BANNER_BACKGROUNDS.length];

  const isLiked = person.viewerReaction === "LIKE";
  const connectLabel = person.isFriend
    ? "Friends"
    : person.hasIncomingRequest
      ? "Accept Request"
      : person.hasPendingRequest
        ? "Request Sent"
        : "Connect";
  const connectDisabled =
    Boolean(person.isFriend) ||
    Boolean(person.hasPendingRequest) ||
    Boolean(connectBusy);

  const visibleInterests =
    person.sharedInterests.length > 0
      ? person.sharedInterests.slice(0, 3)
      : person.interests.slice(0, 3);

  return (
    <article
      className="w-full overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_2px_14px_rgba(0,0,0,0.04)] transition hover:shadow-[0_6px_22px_rgba(0,0,0,0.07)]"
      data-testid={`compatibility-card-${person.userId}`}
    >
      {/* Top author row */}
      <div className="flex items-center justify-between gap-2.5">
        <Link
          href={person.profileHref}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <Avatar
            userId={person.userId}
            src={person.avatarUrl}
            name={person.displayName}
            gender={person.gender}
            className="h-10 w-10 shrink-0 text-xs ring-1 ring-[var(--border)]"
          />
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-bold leading-tight text-[var(--foreground)]">
              {person.displayName}
              {person.age != null ? `, ${person.age}` : ""}
            </h3>
            <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">
              {[person.city || person.distanceLabel, `${compatibilityScore.percentage}% compatible`]
                .filter(Boolean)
                .join(" • ")}
            </p>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1">
          {onReact && (
            <button
              type="button"
              aria-label={isLiked ? `Unlike ${person.displayName}` : `Like ${person.displayName}`}
              onClick={() => onReact(person, "LIKE")}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full transition active:scale-90",
                isLiked
                  ? "bg-rose-50 text-rose-500 dark:bg-rose-950/60"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-rose-500"
              )}
            >
              <Heart className={cn("h-4 w-4", isLiked && "fill-current")} />
            </button>
          )}
          <Link
            href={person.profileHref}
            aria-label={`View ${person.displayName}'s profile`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted-foreground)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Showcase Banner */}
      <Link
        href={person.profileHref}
        className={cn(
          "relative mt-3 block h-44 w-full overflow-hidden rounded-2xl border border-[var(--border)]/60 bg-gradient-to-br",
          bannerBg
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={bannerImageSrc}
          alt={person.displayName}
          className={cn(
            "h-full w-full transition duration-300 hover:scale-[1.02]",
            isPhotoBanner ? "object-cover" : "object-contain p-3"
          )}
        />
        <span className="absolute left-3 top-3 inline-flex items-center rounded-full bg-black/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
          {compatibilityScore.percentage}% Match
        </span>
      </Link>

      {/* Summary text */}
      <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-[var(--muted-foreground)]">
        {person.bio || compatibilityScore.reason}
      </p>

      {/* Interest chips */}
      {visibleInterests.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {visibleInterests.map((interest) => (
            <span
              key={interest}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)]"
            >
              <span>{getInterestEmoji(interest)}</span>
              <span>{interest}</span>
            </span>
          ))}
        </div>
      )}

      {/* Dual Action Buttons */}
      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          disabled={connectDisabled}
          onClick={() => onConnect?.(person)}
          className={cn(
            "inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold transition active:scale-[0.98]",
            connectDisabled
              ? "bg-[var(--surface-muted)] text-[var(--muted-foreground)] cursor-default"
              : "bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
          )}
        >
          <span>{connectLabel}</span>
          {!connectDisabled && <ArrowRight className="h-3.5 w-3.5" />}
        </button>

        {onMessage && (
          <button
            type="button"
            disabled={messageBusy}
            onClick={() => onMessage(person)}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-muted)] px-4 text-xs font-semibold text-[var(--foreground)] transition hover:bg-[#e8eaef] dark:hover:bg-[var(--border)] active:scale-[0.98] disabled:opacity-50"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Message</span>
          </button>
        )}

        {onSendDoodle && (
          <button
            type="button"
            onClick={() => onSendDoodle(person)}
            aria-label={`Send a Doodle to ${person.displayName}`}
            title="Send a Doodle icebreaker"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--primary)] transition hover:bg-[var(--surface-muted)] active:scale-95"
          >
            <PenTool className="h-4 w-4" />
          </button>
        )}
      </div>
    </article>
  );
}
