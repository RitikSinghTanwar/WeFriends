"use client";

import { useMemo, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Sparkles } from "lucide-react";
import {
  CompatibilityCard,
  type CompatibilityCardPerson,
} from "./compatibility-card";
import { EmptyState } from "@/components/ui/empty-state";
import { calculateCompatibilityScore } from "@/lib/compatibility";
import type { NearbyCardDto } from "@/services/discovery";
import { userProfileHref } from "@/lib/api-client";

// Register GSAP plugins
if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export interface CompatibilityCardsViewProps {
  profiles: NearbyCardDto[];
  currentUserProfile?: {
    interests: string[];
    bio?: string | null;
    availabilityStatus?: string | null;
    profession?: string | null;
  };
  isLoading?: boolean;
}

export function CompatibilityCardsView({
  profiles,
  currentUserProfile,
  isLoading = false,
}: CompatibilityCardsViewProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cardsInitialized = useRef(false);

  // Calculate compatibility scores and sort by highest compatibility
  const compatibilityProfiles: CompatibilityCardPerson[] = useMemo(() => {
    if (!currentUserProfile) return [];

    return profiles
      .map((profile) => {
        const compatibilityScore = calculateCompatibilityScore(
          {
            interests: currentUserProfile.interests,
            bio: currentUserProfile.bio,
            availabilityStatus: currentUserProfile.availabilityStatus,
            profession: currentUserProfile.profession,
            distanceKm: 0,
          },
          {
            interests: profile.interests,
            bio: profile.bio,
            availabilityStatus: profile.availabilityStatus,
            profession: profile.profession,
            distanceKm: profile.approximateDistanceMeters / 1000,
          }
        );

        return {
          userId: profile.userId,
          displayName: profile.displayName,
          age: profile.age,
          gender: profile.gender,
          distanceLabel: profile.distanceLabel,
          city: profile.city,
          avatarUrl: profile.avatarUrl,
          interests: profile.interests,
          sharedInterests: profile.sharedInterests,
          bio: profile.bio,
          profession: profile.profession,
          compatibilityScore,
          profileHref: userProfileHref(profile.userId),
        };
      })
      .sort((a, b) => b.compatibilityScore.percentage - a.compatibilityScore.percentage);
  }, [profiles, currentUserProfile]);

  // Initialize GSAP ScrollTrigger animations
  useEffect(() => {
    if (typeof window === "undefined" || !wrapperRef.current || compatibilityProfiles.length === 0) return;
    if (cardsInitialized.current) return;

    cardsInitialized.current = true;

    // Small delay to ensure DOM is ready
    setTimeout(() => {
      const cards = gsap.utils.toArray<HTMLElement>(".compatibility-card");

      cards.forEach((card, i) => {
        // All cards except the last one get pinned
        if (i < cards.length - 1) {
          // Pin the card when it reaches the top
          ScrollTrigger.create({
            trigger: card,
            start: "top 80px",
            end: () => {
              const nextCard = cards[i + 1];
              if (!nextCard) return "+=100";
              const distance = nextCard.offsetTop - card.offsetTop;
              return `+=${distance}`;
            },
            pin: true,
            pinSpacing: false,
            invalidateOnRefresh: true,
            scrub: 0.5,
          });

          // Scale and rotate animation as card gets pushed
          gsap.to(card, {
            scale: 0.92,
            rotateX: -5,
            opacity: 0.85,
            transformOrigin: "top center",
            ease: "none",
            scrollTrigger: {
              trigger: card,
              start: "top 80px",
              end: () => {
                const nextCard = cards[i + 1];
                if (!nextCard) return "+=100";
                return `+=${nextCard.offsetTop - card.offsetTop}`;
              },
              scrub: 0.5,
              invalidateOnRefresh: true,
            },
          });
        }
      });
    }, 100);

    return () => {
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
      cardsInitialized.current = false;
    };
  }, [compatibilityProfiles.length]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--border)] border-t-[var(--primary)]" />
          <p className="text-sm text-[var(--muted-foreground)]">
            Calculating compatibility...
          </p>
        </div>
      </div>
    );
  }

  if (compatibilityProfiles.length === 0) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No matches found"
        description="Try adjusting your filters or expanding your search radius."
      />
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto">
      {/* Minimal top spacer */}
      <div className="h-4" />

      {/* Cards wrapper */}
      <div ref={wrapperRef} className="cards-wrapper relative mx-auto w-full max-w-md px-4" style={{ perspective: "1000px" }}>
        {/* Header */}
        <div className="mb-6 text-center">
          <h2 className="text-lg font-bold text-[var(--foreground)]">
            {compatibilityProfiles.length} potential connections
          </h2>
          <p className="text-sm text-[var(--muted-foreground)]">
            Sorted by compatibility score
          </p>
        </div>

        {/* Stacked cards with GSAP ScrollTrigger - NO margin between cards */}
        {compatibilityProfiles.map((profile, index) => (
          <div
            key={profile.userId}
            className="compatibility-card w-full"
            style={{ 
              transformStyle: "preserve-3d",
              willChange: "transform",
              marginBottom: index < compatibilityProfiles.length - 1 ? "0px" : "16px"
            }}
          >
            <CompatibilityCard person={profile} index={index} />
          </div>
        ))}
      </div>

      {/* Minimal bottom spacer */}
      <div className="h-20" />
    </div>
  );
}
