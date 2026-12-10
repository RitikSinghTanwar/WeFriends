"use client";

import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import {
  CompatibilityCard,
  type CompatibilityCardPerson,
} from "./compatibility-card";
import { EmptyState } from "@/components/ui/empty-state";
import { calculateCompatibilityScore } from "@/lib/compatibility";
import type { NearbyCardDto, ProfileReactionType } from "@/services/discovery";
import { userProfileHref } from "@/lib/api-client";

export interface CompatibilityCardsViewProps {
  profiles: NearbyCardDto[];
  currentUserProfile?: {
    interests: string[];
    bio?: string | null;
    availabilityStatus?: string | null;
    profession?: string | null;
  };
  friendIds?: Set<string>;
  sentTargetIds?: Set<string>;
  receivedRequestByUserId?: Map<string, string>;
  connectPendingUserId?: string | null;
  messagePendingUserId?: string | null;
  onConnect?: (person: CompatibilityCardPerson) => void;
  onMessage?: (person: CompatibilityCardPerson) => void;
  onSendDoodle?: (person: CompatibilityCardPerson) => void;
  onReact?: (
    person: CompatibilityCardPerson,
    reaction: ProfileReactionType
  ) => void;
  isLoading?: boolean;
}

export function CompatibilityCardsView({
  profiles,
  currentUserProfile,
  friendIds,
  sentTargetIds,
  receivedRequestByUserId,
  connectPendingUserId,
  messagePendingUserId,
  onConnect,
  onMessage,
  onSendDoodle,
  onReact,
  isLoading = false,
}: CompatibilityCardsViewProps) {
  const compatibilityProfiles: CompatibilityCardPerson[] = useMemo(() => {
    const baseSelf = currentUserProfile ?? {
      interests: [],
      bio: null,
      availabilityStatus: null,
      profession: null,
    };

    return profiles
      .map((profile) => {
        const compatibilityScore = calculateCompatibilityScore(
          {
            interests: baseSelf.interests,
            bio: baseSelf.bio,
            availabilityStatus: baseSelf.availabilityStatus,
            profession: baseSelf.profession,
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
          isFriend: profile.isFriend || Boolean(friendIds?.has(profile.userId)),
          hasPendingRequest: Boolean(sentTargetIds?.has(profile.userId)),
          hasIncomingRequest: Boolean(receivedRequestByUserId?.has(profile.userId)),
          viewerReaction: profile.viewerReaction ?? null,
        };
      })
      .sort(
        (a, b) =>
          b.compatibilityScore.percentage - a.compatibilityScore.percentage
      );
  }, [
    profiles,
    currentUserProfile,
    friendIds,
    sentTargetIds,
    receivedRequestByUserId,
  ]);

  if (isLoading) {
    return (
      <div className="flex py-16 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-[var(--border)] border-t-[var(--primary)]" />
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
    <div className="w-full space-y-3 pb-4">
      <p className="px-1 text-xs font-medium text-[var(--muted-foreground)]">
        {compatibilityProfiles.length}{" "}
        {compatibilityProfiles.length === 1
          ? "potential connection"
          : "potential connections"}{" "}
        • Sorted by compatibility
      </p>

      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-4 md:grid-cols-2">
        {compatibilityProfiles.map((profile, index) => (
          <CompatibilityCard
            key={profile.userId}
            person={profile}
            index={index}
            connectBusy={connectPendingUserId === profile.userId}
            messageBusy={messagePendingUserId === profile.userId}
            onConnect={onConnect}
            onMessage={onMessage}
            onSendDoodle={onSendDoodle}
            onReact={onReact}
          />
        ))}
      </div>
    </div>
  );
}
