"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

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
}

// Gradient backgrounds - Match reference (brighter blue tones)
const GRADIENT_VARIANTS = [
  "from-[#5B7FDB] to-[#4A6EC9]", // Blue (like reference)
  "from-[#7B6ED1] to-[#6A5DBF]", // Purple
  "from-[#E9805D] to-[#D86F4A]", // Orange
  "from-[#5ECFB1] to-[#4EBF9F]", // Teal
  "from-[#E6626E] to-[#D5515B]", // Pink
];

// Icon background colors matching the reference
const ICON_BG_COLORS = [
  "bg-[#FDB755]", // Yellow/Orange
  "bg-[#8B7EF8]", // Purple
  "bg-[#5B8DEF]", // Blue
];

// Interest emoji icons
const INTEREST_EMOJIS: Record<string, string> = {
  "movies": "🎬",
  "food": "🍕",
  "coffee": "☕",
  "books": "📚",
  "fitness": "💪",
  "music": "🎵",
  "travel": "✈️",
  "photography": "📷",
  "gaming": "🎮",
  "art": "🎨",
  "technology": "💻",
  "tech": "💻",
  "startups": "💼",
  "conversations": "💬",
  "chat": "💬",
  "evenings": "🌙",
  "reading": "📖",
};

function getInterestEmoji(interest: string): string {
  const normalized = interest.toLowerCase();
  for (const [key, emoji] of Object.entries(INTEREST_EMOJIS)) {
    if (normalized.includes(key)) {
      return emoji;
    }
  }
  return "⭐";
}

export function CompatibilityCard({
  person,
  index = 0,
}: {
  person: CompatibilityCardPerson;
  index?: number;
}) {
  const gradientClass = GRADIENT_VARIANTS[index % GRADIENT_VARIANTS.length];
  const { compatibilityScore } = person;
  
  // Calculate stroke dasharray for circular progress
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (compatibilityScore.percentage / 100) * circumference;

  return (
    <Link
      href={person.profileHref}
      className="group relative block w-full"
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-[32px] bg-gradient-to-br p-6 shadow-2xl",
          "will-change-transform",
          gradientClass
        )}
      >
        {/* Content */}
        <div className="relative z-10 flex flex-col gap-5">
          {/* Header: Avatar + Name/Info + Arrow */}
          <div className="flex items-start gap-4">
            {/* Large Avatar */}
            <div className="relative shrink-0">
              <Avatar
                src={person.avatarUrl}
                name={person.displayName}
                gender={person.gender}
                className="h-20 w-20 text-lg ring-4 ring-white/20"
              />
            </div>

            {/* Name, Age, Location */}
            <div className="flex-1 min-w-0 pt-1">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  {/* Name */}
                  <h3 className="text-2xl font-bold text-white leading-tight mb-1">
                    {person.displayName}
                  </h3>
                  
                  {/* Location with pin icon */}
                  <div className="flex items-center gap-1.5 text-white/90">
                    <svg className="h-4 w-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                    </svg>
                    <span className="text-base font-medium">
                      {person.city || person.distanceLabel}
                    </span>
                  </div>
                </div>

                {/* Age badge and Arrow in column */}
                <div className="flex flex-col items-end gap-2 shrink-0">
                  {person.age && (
                    <span className="inline-flex items-center justify-center min-w-[48px] px-3 py-1.5 text-lg font-bold text-white bg-white/25 rounded-xl backdrop-blur-sm">
                      {person.age}
                    </span>
                  )}
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white/25 backdrop-blur-sm transition-all hover:bg-white/35 hover:scale-110"
                    aria-label={`View ${person.displayName}'s profile`}
                  >
                    <ArrowUpRight className="h-5 w-5 text-white" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Bio/Description text */}
          <p className="text-base leading-relaxed text-white/95 -mt-1">
            {person.bio || compatibilityScore.reason}
          </p>

          {/* Compatibility box - circular progress on LEFT, text on RIGHT */}
          <div className="rounded-3xl bg-white/15 backdrop-blur-md p-5 border border-white/10">
            <div className="flex items-center gap-4">
              {/* Circular progress - LEFT side */}
              <div className="relative h-24 w-24 shrink-0">
                {/* Background circle */}
                <svg className="h-24 w-24 -rotate-90 transform">
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    stroke="currentColor"
                    strokeWidth="8"
                    fill="none"
                    className="text-white/15"
                  />
                  {/* Progress circle */}
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    stroke="currentColor"
                    strokeWidth="8"
                    fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    className="text-white transition-all duration-700"
                  />
                </svg>
                {/* Percentage text */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-3xl font-black text-white leading-none">
                    {compatibilityScore.percentage}%
                  </span>
                </div>
              </div>

              {/* Text on RIGHT side */}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-white uppercase tracking-wide mb-1">
                  Compatible
                </div>
                <p className="text-sm text-white/90 leading-snug">
                  {compatibilityScore.reason.split('.')[0]}...
                </p>
              </div>
            </div>
          </div>

          {/* Shared interests section */}
          <div className="flex flex-col gap-3 -mt-1">
            <div className="text-xs font-bold text-white/90 uppercase tracking-wider">
              Shared Interests
            </div>
            <div className="flex flex-wrap gap-2.5">
              {compatibilityScore.matchingInterests.slice(0, 3).map((interest, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/20 backdrop-blur-sm border border-white/10"
                >
                  <span className="text-lg leading-none">{getInterestEmoji(interest)}</span>
                  <span className="text-sm font-semibold text-white capitalize">
                    {interest}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
