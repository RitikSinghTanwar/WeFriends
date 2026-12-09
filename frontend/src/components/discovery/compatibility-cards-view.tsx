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

    const cardWrappers = gsap.utils.toArray<HTMLElement>(".card-wrapper");
    const cards = gsap.utils.toArray<HTMLElement>(".compatibility-card");

    cardWrappers.forEach((wrapper, i) => {
      const card = cards[i];
      if (!card) return;

      let scale = 1;
      let rotation = 0;

      // All cards except the last one get scaled and rotated
      if (i !== cards.length - 1) {
        scale = 0.9 + 0.025 * i;
        rotation = -10;
      }

      gsap.to(card, {
        scale: scale,
        rotationX: rotation,
        transformOrigin: "top center",
        ease: "none",
        force3D: true,
        scrollTrigger: {
          trigger: wrapper,
          start: `top ${70 + 15 * i}`,
          end: "bottom 650",
          endTrigger: ".cards-wrapper",
          pin: wrapper,
          pinSpacing: false,
          scrub: 0.5,
          invalidateOnRefresh: true,
          anticipatePin: 1,
        },
      });
    });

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
      {/* Spacer top */}
      <div className="h-20" />

      {/* Cards wrapper */}
      <div ref={wrapperRef} className="cards-wrapper relative mx-auto w-full max-w-md px-4">
        {/* Header */}
        <div className="mb-8 text-center">
          <h2 className="text-lg font-bold text-[var(--foreground)]">
            {compatibilityProfiles.length} potential connections
          </h2>
          <p className="text-sm text-[var(--muted-foreground)]">
            Sorted by compatibility score
          </p>
        </div>

        {/* Stacked cards with GSAP ScrollTrigger */}
        {compatibilityProfiles.map((profile, index) => (
          <div
            key={profile.userId}
            className="card-wrapper mb-12 w-full"
            style={{ 
              perspective: "500px",
              willChange: "transform",
              transform: "translateZ(0)"
            }}
          >
            <div className="compatibility-card" style={{ willChange: "transform" }}>
              <CompatibilityCard person={profile} index={index} />
            </div>
          </div>
        ))}
      </div>

      {/* Spacer bottom */}
      <div className="h-screen" />
    </div>
  );
}
