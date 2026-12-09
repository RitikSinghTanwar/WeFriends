"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { sendFriendRequest } from "@/services/friendship";
import { toast } from "sonner";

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
}

// Gradient backgrounds - Darker colors
const GRADIENT_VARIANTS = [
  "from-[#4A6EC9] to-[#3B5FB8]", // Darker Blue
  "from-[#6A5DBF] to-[#5B4EAD]", // Darker Purple
  "from-[#D86F4A] to-[#C95E39]", // Darker Orange
  "from-[#4EBF9F] to-[#3EAF8F]", // Darker Teal
  "from-[#D5515B] to-[#C6404A]", // Darker Pink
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
  const [isSending, setIsSending] = useState(false);
  const [requestSent, setRequestSent] = useState(person.hasPendingRequest || false);
  
  // Calculate stroke dasharray for circular progress
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (compatibilityScore.percentage / 100) * circumference;

  const handleConnect = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (isSending || requestSent || person.isFriend) return;
    
    setIsSending(true);
    try {
      await sendFriendRequest(person.userId);
      setRequestSent(true);
      toast.success(`Friend request sent to ${person.displayName}!`);
    } catch (error) {
      toast.error("Failed to send friend request");
      console.error("Error sending friend request:", error);
    } finally {
      setIsSending(false);
    }
  };

  const getButtonText = () => {
    if (person.isFriend) return "Friends";
    if (requestSent) return "Request Sent";
    if (isSending) return "Sending...";
    return "Connect";
  };

  const isButtonDisabled = person.isFriend || requestSent || isSending;

  return (
    <div className="group relative w-full">
      <div
        className={cn(
          "relative overflow-hidden rounded-[28px] bg-gradient-to-br p-5 shadow-2xl",
          "will-change-transform",
          gradientClass
        )}
      >
        {/* Content */}
        <div className="relative z-10 flex flex-col gap-3.5">
          {/* Header: Avatar + Name/Info + Age/Arrow */}
          <div className="flex items-start gap-3">
            {/* Avatar */}
            <div className="relative shrink-0">
              <Avatar
                src={person.avatarUrl}
                name={person.displayName}
                gender={person.gender}
                className="h-16 w-16 text-base ring-2 ring-white/20"
              />
            </div>

            {/* Name and Location */}
            <div className="flex-1 min-w-0 pt-0.5">
              {/* Name */}
              <h3 className="text-lg font-bold text-white leading-tight mb-1">
                {person.displayName}
              </h3>
              
              {/* Location with pin icon */}
              <div className="flex items-center gap-1 text-white/85">
                <svg className="h-3.5 w-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                </svg>
                <span className="text-sm font-medium">
                  {person.city || person.distanceLabel}
                </span>
              </div>
            </div>

            {/* Age and Arrow - Right side */}
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              {person.age && (
                <span className="inline-flex items-center justify-center min-w-[42px] px-2.5 py-1 text-base font-bold text-white bg-white/25 rounded-lg backdrop-blur-sm">
                  {person.age}
                </span>
              )}
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25 backdrop-blur-sm transition-all hover:bg-white/35 hover:scale-110"
                aria-label={`View ${person.displayName}'s profile`}
              >
                <ArrowUpRight className="h-4 w-4 text-white" />
              </button>
            </div>
          </div>

          {/* Bio/Description text */}
          <p className="text-sm leading-snug text-white/95 line-clamp-1 -mt-0.5">
            {person.bio || compatibilityScore.reason}
          </p>

          {/* Compatibility box */}
          <div className="rounded-2xl bg-white/20 backdrop-blur-md px-4 py-3 border border-white/20">
            <div className="flex items-center gap-3.5">
              {/* Circular progress - BIGGER and MORE VISIBLE */}
              <div className="relative h-16 w-16 shrink-0">
                <svg className="h-16 w-16 -rotate-90 transform">
                  {/* Background circle - MORE VISIBLE */}
                  <circle
                    cx="32"
                    cy="32"
                    r={radius}
                    stroke="currentColor"
                    strokeWidth="6"
                    fill="none"
                    className="text-white/40"
                  />
                  {/* Progress circle - BRIGHT WHITE */}
                  <circle
                    cx="32"
                    cy="32"
                    r={radius}
                    stroke="white"
                    strokeWidth="6"
                    fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    style={{ 
                      filter: "drop-shadow(0 0 4px rgba(255,255,255,0.8))",
                    }}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-xl font-black text-white leading-none" style={{ textShadow: "0 2px 4px rgba(0,0,0,0.3)" }}>
                    {compatibilityScore.percentage}%
                  </span>
                </div>
              </div>

              {/* Text */}
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-bold text-white uppercase tracking-wide mb-1">
                  Compatible
                </div>
                <p className="text-xs text-white/95 leading-snug line-clamp-2">
                  {compatibilityScore.reason}
                </p>
              </div>
            </div>
          </div>

          {/* Shared interests section */}
          <div className="flex flex-col gap-2 -mt-0.5">
            <div className="text-[10px] font-bold text-white/85 uppercase tracking-wider">
              Shared Interests
            </div>
            <div className="flex flex-wrap gap-1.5">
              {compatibilityScore.matchingInterests.slice(0, 3).map((interest, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-sm border border-white/10"
                >
                  <span className="text-sm leading-none">{getInterestEmoji(interest)}</span>
                  <span className="text-xs font-semibold text-white capitalize">
                    {interest}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Connect Button */}
          <button
            onClick={handleConnect}
            disabled={isButtonDisabled}
            className={cn(
              "w-full flex items-center justify-center px-4 py-2.5 rounded-full font-bold text-sm transition-all shadow-lg mt-1",
              isButtonDisabled
                ? "bg-white/50 text-white/70 cursor-not-allowed"
                : "bg-white text-[#4A6EC9] hover:scale-105 active:scale-95"
            )}
          >
            {getButtonText()}
          </button>
        </div>
      </div>
    </div>
  );
}
