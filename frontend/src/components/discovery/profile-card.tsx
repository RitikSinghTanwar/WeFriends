"use client";

import Link from "next/link";
import { MapPin, UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { userProfileHref } from "@/lib/api-client";

export interface ProfileCardPerson {
  userId: string;
  displayName: string;
  age?: number | null;
  gender?: string | null;
  distanceLabel: string;
  bio?: string | null;
  avatarUrl?: string | null;
  interests: string[];
  sharedInterests?: string[];
  avatarColor?: string;
}

export function ProfileCard({
  person,
  canLinkProfile = false,
  onConnect,
  connectDisabled = false,
  connectLabel = "Connect",
}: {
  person: ProfileCardPerson;
  canLinkProfile?: boolean;
  onConnect?: (person: ProfileCardPerson) => void;
  connectDisabled?: boolean;
  connectLabel?: string;
}) {
  return (
    <Card className="flex flex-col justify-between gap-4 p-4 transition hover:border-violet-300 dark:hover:border-[var(--primary)]/60 hover:shadow-md">
      <div className="flex items-start gap-3.5">
        <Avatar
          userId={person.userId}
          src={person.avatarUrl}
          name={person.displayName}
          gender={person.gender}
          className="h-14 w-14 text-base"
          colorClass={person.avatarColor}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="truncate text-base font-semibold text-[var(--foreground)]">
              {person.displayName}
              {person.age != null ? `, ${person.age}` : ""}
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--muted-foreground)]">
              <MapPin className="h-3 w-3 text-[var(--primary)]" />
              {person.distanceLabel}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            {person.bio || "Nearby on Doodle"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {person.interests.slice(0, 4).map((interest) => {
            const isShared = person.sharedInterests?.includes(interest);
            return (
              <Badge
                key={interest}
                variant={isShared ? "default" : "outline"}
                className="px-2.5 py-0.5 text-[11px]"
              >
                {interest}
              </Badge>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {canLinkProfile && (
            <Link
              href={userProfileHref(person.userId)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
            >
              View
            </Link>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={connectDisabled}
            onClick={() => onConnect?.(person)}
          >
            <UserPlus className="h-3.5 w-3.5" />
            {connectLabel}
          </Button>
        </div>
      </div>
    </Card>
  );
}
