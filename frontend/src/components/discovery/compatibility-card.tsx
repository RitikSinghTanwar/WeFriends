"use client";

import Link from "next/link";
import { ArrowUpRight, Briefcase, Coffee, MessageCircle, Moon } from "lucide-react";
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

// Gradient backgrounds matching the image
const GRADIENT_VARIANTS = [
  "from-[#5B8DEF] to-[#4A7EDB]", // Blue
  "from-[#8B7EF8] to-[#7569E6]", // Purple
  "from-[#EC8C69] to-[#E67856]", // Orange
  "from-[#5ECFB1] to-[#4EBF9F]", // Teal
  "from-[#F67280] to-[#E85E6B]", // Pink
];

// Interest icons mapping
const INTEREST_ICONS: Record<string, React.ReactNode> = {
  "movies": <span className="text-base">🎬</span>,
  "food": <span className="text-base">🍕</span>,
  "coffee": <Coffee className="h-4 w-4" />,
  "books": <span className="text-base">📚</span>,
  "fitness": <span className="text-base">💪</span>,
  "music": <span className="text-base">🎵</span>,
  "travel": <span className="text-base">✈️</span>,
  "photography": <span className="text-base">📷</span>,
  "gaming": <span className="text-base">🎮</span>,
  "art": <span className="text-base">🎨</span>,
  "technology": <span className="text-base">💻</span>,
  "startups": <Briefcase className="h-4 w-4" />,
  "conversations": <MessageCircle className="h-4 w-4" />,
  "evenings": <Moon className="h-4 w-4" />,
};

function getInterestIcon(interest: string): React.ReactNode {
  const normalized = interest.toLowerCase();
  for (const [key, icon] of Object.entries(INTEREST_ICONS)) {
    if (normalized.includes(key)) {
      return icon;
    }
  }
  return <span className="text-base">⭐</span>;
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
          "relative overflow-hidden rounded-3xl bg-gradient-to-br p-5 shadow-lg transition-all duration-300",
          "hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]",
          gradientClass
        )}
      >
        {/* Background pattern overlay */}
        <div className="absolute inset-0 bg-white/5 backdrop-blur-[1px]" />
        
        {/* Content */}
        <div className="relative z-10 flex flex-col gap-4">
          {/* Header: Avatar + Name + Arrow */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Avatar
                src={person.avatarUrl}
                name={person.displayName}
                gender={person.gender}
                className="h-14 w-14 shrink-0 text-base ring-2 ring-white/40"
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-white truncate">
                  {person.displayName}
                  {person.age && (
                    <span className="ml-1 font-semibold text-white/90">
                      {person.age}
                    </span>
                  )}
                </h3>
                <p className="text-xs text-white/80 truncate">
                  {person.profession || person.city || person.distanceLabel}
                </p>
              </div>
            </div>

            {/* Arrow icon */}
            <button
              type="button"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm transition-all group-hover:bg-white/30 group-hover:scale-110"
              aria-label={`View ${person.displayName}'s profile`}
            >
              <ArrowUpRight className="h-4 w-4 text-white" />
            </button>
          </div>

          {/* Compatibility reason text */}
          <p className="text-sm leading-relaxed text-white/95 line-clamp-2">
            {compatibilityScore.reason}
          </p>

          {/* Bottom section: Compatibility score + Interest icons */}
          <div className="flex items-center justify-between gap-4">
            {/* Circular compatibility percentage */}
            <div className="relative flex items-center gap-3">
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
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-black text-white">
                    {compatibilityScore.percentage}%
                  </span>
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-xs font-semibold text-white/90 uppercase tracking-wide">
                  Compatible
                </span>
              </div>
            </div>

            {/* Interest icons */}
            <div className="flex items-center gap-2">
              {compatibilityScore.matchingInterests.slice(0, 3).map((interest, idx) => (
                <div
                  key={idx}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/25 backdrop-blur-sm"
                >
                  <span className="text-white">
                    {getInterestIcon(interest)}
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
