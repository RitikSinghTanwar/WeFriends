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

// Gradient backgrounds - DARKER versions
const GRADIENT_VARIANTS = [
  "from-[#4A6FCD] to-[#3A5FA5]", // Darker Blue
  "from-[#7260D4] to-[#5F4FBA]", // Darker Purple
  "from-[#D97550] to-[#C25D3D]", // Darker Orange
  "from-[#48B595] to-[#3A9478]", // Darker Teal
  "from-[#E0576A] to-[#C74456]", // Darker Pink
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
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (compatibilityScore.percentage / 100) * circumference;

  return (
    <Link
      href={person.profileHref}
      className="group relative block w-full"
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-[24px] bg-gradient-to-br p-3.5 shadow-lg transition-all duration-300",
          "hover:shadow-xl hover:scale-[1.01] active:scale-[0.99]",
          gradientClass
        )}
      >
        {/* Content */}
        <div className="relative z-10 flex flex-col gap-2">
          {/* Header: Avatar + Name + Arrow */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {/* Avatar with white border */}
              <div className="relative shrink-0">
                <div className="p-1 bg-white rounded-full">
                  <Avatar
                    src={person.avatarUrl}
                    name={person.displayName}
                    gender={person.gender}
                    className="h-12 w-12 text-sm"
                  />
                </div>
              </div>
              
              <div className="min-w-0 flex-1">
                {/* Name with age badge */}
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white leading-tight">
                    {person.displayName}
                  </h3>
                  {person.age && (
                    <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-bold text-white bg-white/20 rounded backdrop-blur-sm">
                      {person.age}
                    </span>
                  )}
                </div>
                {/* Subtitle */}
                <p className="text-[11px] text-white/85 truncate mt-0.5">
                  {person.profession ? `${person.profession}${person.city ? ' • ' + person.city : ''}` : person.city || person.distanceLabel}
                </p>
              </div>
            </div>

            {/* Arrow icon */}
            <button
              type="button"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/25 backdrop-blur-sm transition-all group-hover:bg-white/35 group-hover:scale-110"
              aria-label={`View ${person.displayName}'s profile`}
            >
              <ArrowUpRight className="h-3.5 w-3.5 text-white" />
            </button>
          </div>

          {/* Compatibility reason text */}
          <p className="text-xs leading-snug text-white/95 line-clamp-1 pr-2 -mt-0.5">
            {compatibilityScore.reason}
          </p>

          {/* Bottom section: Compatibility score + Interest icons */}
          <div className="flex items-center justify-between gap-3 mt-0">
            {/* Circular compatibility percentage */}
            <div className="flex items-center gap-2">
              <div className="relative h-[60px] w-[60px] shrink-0">
                {/* Background circle */}
                <svg className="h-[60px] w-[60px] -rotate-90 transform">
                  <circle
                    cx="30"
                    cy="30"
                    r={radius}
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                    className="text-white/25"
                  />
                  {/* Progress circle */}
                  <circle
                    cx="30"
                    cy="30"
                    r={radius}
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    className="text-white transition-all duration-700"
                  />
                </svg>
                {/* Percentage text */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-lg font-black text-white">
                    {compatibilityScore.percentage}%
                  </span>
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-[8px] font-bold text-white/90 uppercase tracking-wider">
                  Compatible
                </span>
              </div>
            </div>

            {/* Interest icons */}
            <div className="flex items-center gap-1.5">
              {compatibilityScore.matchingInterests.slice(0, 3).map((interest, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg",
                    ICON_BG_COLORS[idx % ICON_BG_COLORS.length]
                  )}
                >
                  <span className="text-base">
                    {getInterestEmoji(interest)}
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
