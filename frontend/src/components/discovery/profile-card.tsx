"use client";

import Link from "next/link";
import { MapPin, UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { resolveBackendMediaUrl } from "@/lib/api-client";

export interface ProfileCardPerson {
  userId: string;
  displayName: string;
  age?: number | null;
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
  const avatarSrc = resolveBackendMediaUrl(person.avatarUrl);

  return (
    <Card className="flex flex-col justify-between gap-4 p-4 transition hover:border-violet-300 hover:shadow-md">
      <div className="flex items-start gap-3.5">
        {avatarSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarSrc}
            alt={person.displayName}
            className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white"
          />
        ) : (
          <Avatar
            name={person.displayName}
            className="h-14 w-14 text-base"
            colorClass={person.avatarColor}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="truncate text-base font-semibold text-[var(--foreground)]">
              {person.displayName}
              {person.age != null ? `, ${person.age}` : ""}
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              <MapPin className="h-3 w-3 text-[var(--primary)]" />
              {person.distanceLabel}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
            {person.bio || "Nearby on Near Me Friends"}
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
              href={`/users/${person.userId}`}
              className="rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-violet-50"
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
