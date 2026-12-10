"use client";

import { BarChart3, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PollViewDto } from "@/services/chat";

export function PollMessageCard({
  poll,
  isMine,
  currentUserId,
  disabled,
  onVote,
}: {
  poll: PollViewDto;
  isMine: boolean;
  currentUserId?: string;
  disabled?: boolean;
  onVote: (pollId: string, optionId: string) => void;
}) {
  const uniqueVoters = new Set<string>();
  for (const opt of poll.options) {
    for (const vid of opt.voterIds ?? []) {
      uniqueVoters.add(vid);
    }
  }
  const totalVotes = poll.options.reduce((sum, opt) => sum + opt.voteCount, 0);
  const participantCount = uniqueVoters.size > 0 ? uniqueVoters.size : poll.totalVotes;

  return (
    <div className="min-w-[230px] sm:min-w-[270px] space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide opacity-80">
        <span className="inline-flex items-center gap-1">
          <BarChart3 className="h-3 w-3" />
          Poll
        </span>
        <span>
          {poll.closed
            ? "Closed"
            : poll.allowMultiple
              ? "Multiple choice"
              : "Single choice"}
        </span>
      </div>

      <p className="text-sm font-semibold leading-snug break-words">
        {poll.question}
      </p>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const votedByMe = currentUserId
            ? (opt.voterIds ?? []).includes(currentUserId)
            : opt.votedByViewer;
          const percent =
            totalVotes > 0 ? Math.round((opt.voteCount / totalVotes) * 100) : 0;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled || poll.closed}
              onClick={() => onVote(poll.id, opt.id)}
              className={cn(
                "relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition active:scale-[0.99]",
                isMine
                  ? votedByMe
                    ? "border-[var(--primary-foreground)]/60 bg-[var(--primary-foreground)]/15 text-[var(--primary-foreground)]"
                    : "border-[var(--primary-foreground)]/25 bg-[var(--primary-foreground)]/8 text-[var(--primary-foreground)] hover:bg-[var(--primary-foreground)]/12"
                  : votedByMe
                    ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--foreground)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
                (disabled || poll.closed) && "cursor-not-allowed opacity-75"
              )}
            >
              <span
                aria-hidden="true"
                style={{ width: `${percent}%` }}
                className={cn(
                  "pointer-events-none absolute inset-y-0 left-0 transition-all duration-300",
                  isMine ? "bg-[var(--primary-foreground)]/12" : "bg-[var(--primary)]/12"
                )}
              />
              <span className="relative z-10 flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition",
                    isMine
                      ? votedByMe
                        ? "border-[var(--primary-foreground)] bg-[var(--primary-foreground)] text-[var(--primary)]"
                        : "border-[var(--primary-foreground)]/60"
                      : votedByMe
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)]"
                  )}
                >
                  {votedByMe && <Check className="h-2.5 w-2.5" />}
                </span>
                <span className="truncate font-medium">{opt.optionText}</span>
              </span>

              <span className="relative z-10 shrink-0 text-[11px] font-semibold tabular-nums opacity-85">
                {opt.voteCount}
                {totalVotes > 0 ? ` (${percent}%)` : ""}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] opacity-75">
        {participantCount} {participantCount === 1 ? "vote" : "votes"}
      </p>
    </div>
  );
}
