"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brush, Check, Clock, Sparkles, Trash2, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/api-client";
import {
  activateAvatarMakeover,
  clearActiveAvatarMakeover,
  dismissAvatarMakeover,
  fetchActiveAvatarMakeoverMap,
  fetchMyAvatarMakeovers,
  type AvatarMakeoverViewDto,
} from "@/services/makeovers";
import { useAvatarMakeoverStore } from "@/store/makeover-store";
import { useUiStore } from "@/store/ui-store";

function formatRemainingHours(expiresAt?: string | null): string {
  if (!expiresAt) return "24h";
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "Expiring soon";
  const hours = Math.floor(ms / 3_600_000);
  const mins = Math.max(1, Math.floor((ms % 3_600_000) / 60_000));
  return hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
}

export function AvatarMakeoverTrayModal({
  open,
  onClose,
  myDisplayName,
  myAvatarUrl,
  myGender,
}: {
  open: boolean;
  onClose: () => void;
  myDisplayName: string;
  myAvatarUrl?: string | null;
  myGender?: string | null;
}) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);

  const { data } = useQuery({
    queryKey: ["my-avatar-makeovers"],
    queryFn: fetchMyAvatarMakeovers,
    enabled: open,
    retry: false,
  });

  const syncGlobalStore = async () => {
    await queryClient.invalidateQueries({ queryKey: ["my-avatar-makeovers"] });
    await queryClient.invalidateQueries({
      queryKey: ["active-avatar-makeovers"],
    });
    try {
      const freshMap = await fetchActiveAvatarMakeoverMap();
      useAvatarMakeoverStore.getState().setMakeovers(freshMap);
    } catch {
      // Ignore refresh fallback error
    }
  };

  const activateMutation = useMutation({
    mutationFn: (id: string) => activateAvatarMakeover(id),
    onSuccess: async () => {
      await syncGlobalStore();
      pushToast({
        title: "Avatar makeover active!",
        description: "Synced across Discover, Feed, Chats, and Profile for 24h.",
        variant: "info",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not apply makeover",
        description:
          err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) => dismissAvatarMakeover(id),
    onSuccess: async () => {
      await syncGlobalStore();
    },
  });

  const clearMutation = useMutation({
    mutationFn: () => clearActiveAvatarMakeover(),
    onSuccess: async () => {
      await syncGlobalStore();
      pushToast({
        title: "Avatar makeover removed",
        variant: "default",
      });
    },
  });

  const active: AvatarMakeoverViewDto | null = data?.active ?? null;
  const pending: AvatarMakeoverViewDto[] = data?.pending ?? [];
  const busy =
    activateMutation.isPending ||
    dismissMutation.isPending ||
    clearMutation.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Doodle Me Makeovers"
      description="Preview friend doodles on your avatar and choose which one to wear for 24 hours."
      className="max-w-lg"
    >
      <div className="space-y-4">
        {active ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/40 bg-[var(--primary)]/8 p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar
                src={myAvatarUrl}
                name={myDisplayName}
                gender={myGender}
                makeoverStrokesJson={active.strokesJson}
                className="h-14 w-14 text-base ring-2 ring-[var(--primary)]"
              />
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Currently Wearing
                </p>
                <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                  Doodled by @{active.artistUsername}
                </p>
                <p className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)]">
                  <Clock className="h-3 w-3" />
                  {formatRemainingHours(active.expiresAt)}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => clearMutation.mutate()}
              className="shrink-0 gap-1 rounded-full text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Take off
            </Button>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 px-4 py-3 text-xs text-[var(--muted-foreground)]">
            You are wearing your clean avatar right now.
          </div>
        )}

        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Pending Gifts ({pending.length})
          </p>

          {pending.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface-muted)]/60 p-5 text-center text-xs text-[var(--muted-foreground)]">
              <Brush className="mx-auto mb-2 h-5 w-5 text-[var(--primary)]" />
              No pending avatar makeovers yet. Friends can tap{" "}
              <span className="font-semibold text-[var(--foreground)]">
                Doodle Avatar
              </span>{" "}
              on your profile to gift you one!
            </div>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {pending.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={myAvatarUrl}
                      name={myDisplayName}
                      gender={myGender}
                      makeoverStrokesJson={item.strokesJson}
                      className="h-14 w-14 text-base"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                        {item.artistDisplayName}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        @{item.artistUsername}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => dismissMutation.mutate(item.id)}
                      aria-label="Dismiss makeover"
                      className="h-8 w-8 rounded-full p-0 text-[var(--muted-foreground)]"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busy}
                      onClick={() => activateMutation.mutate(item.id)}
                      className="gap-1 rounded-full text-xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Wear 24h
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
