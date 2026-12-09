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
    
    // Clear any existing triggers
    ScrollTrigger.getAll().forEach((trigger) => trigger.kill());

    // Wait for DOM to be ready
    const timeoutId = setTimeout(() => {
      const cards = gsap.utils.toArray<HTMLElement>(".compatibility-card-item");
      
      cards.forEach((card, i) => {
        if (i < cards.length - 1) {
          ScrollTrigger.create({
            trigger: card,
            start: "top 90px",
            endTrigger: ".cards-container",
            end: `bottom top+=${90 + (cards.length - i) * 10}px`,
            pin: true,
            pinSpacing: false,
            id: `card-${i}`,
          });
        }
      });
    }, 50);

    return () => {
      clearTimeout(timeoutId);
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    };
  }, [compatibilityProfiles]);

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
    <div className="h-full w-full overflow-y-auto overflow-x-hidden">
      {/* Cards container */}
      <div ref={wrapperRef} className="cards-container relative w-full" style={{ paddingTop: "90px", paddingBottom: "50vh" }}>
        {/* Stacked cards with GSAP ScrollTrigger */}
        <div className="mx-auto w-full max-w-md px-4">
          {compatibilityProfiles.map((profile, index) => (
            <div
              key={profile.userId}
              className="compatibility-card-item relative w-full mb-4"
            >
              <CompatibilityCard person={profile} index={index} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
