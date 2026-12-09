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

// Gradient backgrounds - Darker vibrant colors
const GRADIENT_VARIANTS = [
  "from-[#3B5FB8] to-[#2A4E9B]", // Darker Blue
  "from-[#6B5ED1] to-[#5549C9]", // Darker Purple
  "from-[#D9704D] to-[#C8583A]", // Darker Orange
  "from-[#3EAF8F] to-[#2E9F7F]", // Darker Teal
  "from-[#D6525E] to-[#C53E4B]", // Darker Pink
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
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (compatibilityScore.percentage / 100) * circumference;

  return (
    <div className="group relative w-full">
      <div
        className={cn(
          "relative overflow-hidden rounded-[32px] bg-gradient-to-br p-6 shadow-2xl",
          "will-change-transform",
          gradientClass
        )}
      >
        {/* Semi-transparent overlay for depth */}
        <div className="absolute inset-0 bg-black/5 backdrop-blur-[2px]" />

        {/* Content */}
        <div className="relative z-10 flex flex-col gap-5">
          {/* Header: Avatar + Name + Arrow */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              {/* Avatar with border */}
              <div className="relative shrink-0">
                <Avatar
                  src={person.avatarUrl}
                  name={person.displayName}
                  gender={person.gender}
                  className="h-16 w-16 text-base ring-2 ring-white/30"
                />
              </div>
              
              <div className="min-w-0 flex-1">
                {/* Name with age badge */}
                <div className="flex items-center gap-2.5">
                  <h3 className="text-xl font-bold text-white leading-tight">
                    {person.displayName}
                  </h3>
                  {person.age && (
                    <span className="inline-flex items-center justify-center px-2 py-0.5 text-sm font-bold text-white bg-white/25 rounded-md backdrop-blur-sm">
                      {person.age}
                    </span>
                  )}
                </div>
                {/* Location with icon */}
                <div className="flex items-center gap-1.5 mt-1">
                  <svg className="h-3.5 w-3.5 text-white/70" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                  </svg>
                  <p className="text-sm text-white/80">
                    {person.profession ? `${person.profession}${person.city ? ' • ' + person.city : ''}` : person.city || person.distanceLabel}
                  </p>
                </div>
              </div>
            </div>

            {/* Arrow icon */}
            <button
              type="button"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm transition-all hover:bg-white/30 hover:scale-110"
              aria-label={`View ${person.displayName}'s profile`}
            >
              <ArrowUpRight className="h-5 w-5 text-white" />
            </button>
          </div>

          {/* Bio text */}
          <p className="text-sm leading-relaxed text-white/95 line-clamp-2">
            {person.bio || compatibilityScore.reason}
          </p>

          {/* Compatibility box with transparent background */}
          <div className="rounded-2xl bg-white/15 backdrop-blur-md p-4 border border-white/20">
            <div className="flex items-center justify-between gap-4">
              {/* Circular compatibility percentage */}
              <div className="flex items-center gap-3">
                <div className="relative h-20 w-20 shrink-0">
                  {/* Background circle */}
                  <svg className="h-20 w-20 -rotate-90 transform">
                    <circle
                      cx="40"
                      cy="40"
                      r={radius}
                      stroke="currentColor"
                      strokeWidth="6"
                      fill="none"
                      className="text-white/20"
                    />
                    {/* Progress circle */}
                    <circle
                      cx="40"
                      cy="40"
                      r={radius}
                      stroke="currentColor"
                      strokeWidth="6"
                      fill="none"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      className="text-white transition-all duration-700"
                    />
                  </svg>
                  {/* Percentage text */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-black text-white leading-none">
                      {compatibilityScore.percentage}%
                    </span>
                  </div>
                </div>

                <div className="flex flex-col">
                  <span className="text-xs font-bold text-white uppercase tracking-wide">
                    Compatible
                  </span>
                  <p className="text-xs text-white/80 mt-0.5 leading-tight">
                    {compatibilityScore.reason.split('.')[0].slice(0, 40)}...
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Shared interests pills */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-white/90 uppercase tracking-wide">
              Shared interests
            </span>
            <div className="flex flex-wrap gap-2">
              {compatibilityScore.matchingInterests.slice(0, 3).map((interest, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/20 backdrop-blur-sm border border-white/30"
                >
                  <span className="text-base">{getInterestEmoji(interest)}</span>
                  <span className="text-sm font-medium text-white capitalize">
                    {interest}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex gap-3 mt-2">
            <button
              type="button"
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-white/20 backdrop-blur-sm border border-white/30 text-white font-semibold text-sm transition-all hover:bg-white/30 active:scale-95"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              Message
            </button>
            <Link
              href={person.profileHref}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-white text-[var(--primary)] font-bold text-sm transition-all hover:scale-105 active:scale-95 shadow-lg"
            >
              Connect
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
