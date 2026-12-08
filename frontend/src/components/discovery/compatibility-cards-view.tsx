"use client";

import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import {
  CompatibilityCard,
  type CompatibilityCardPerson,
} from "./compatibility-card";
import { EmptyState } from "@/components/ui/empty-state";
import { calculateCompatibilityScore } from "@/lib/compatibility";
import type { NearbyCardDto } from "@/services/discovery";
import { userProfileHref } from "@/lib/api-client";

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
            distanceKm: 0, // Distance from current user perspective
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
      <div className="mx-auto max-w-md space-y-4 px-4 py-4">
        {/* Header */}
        <div className="mb-2">
          <h2 className="text-lg font-bold text-[var(--foreground)]">
            {compatibilityProfiles.length} potential connections
          </h2>
          <p className="text-sm text-[var(--muted-foreground)]">
            Sorted by compatibility score
          </p>
        </div>

        {/* Scrollable cards */}
        <div className="space-y-4 pb-20">
          {compatibilityProfiles.map((profile, index) => (
            <CompatibilityCard
              key={profile.userId}
              person={profile}
              index={index}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
