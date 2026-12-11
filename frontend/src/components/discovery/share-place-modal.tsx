"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Search, Send, Users } from "lucide-react";
import { GroupAvatar } from "@/components/chats/group-avatar";
import { Avatar } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/api-client";
import { fetchConversations, shareLiveLocation } from "@/services/chat";
import { useUiStore } from "@/store/ui-store";

export interface ShareableLocationTarget {
  name: string;
  subtitle?: string | null;
  latitude: number;
  longitude: number;
}

export function SharePlaceModal({
  open,
  place,
  onClose,
}: {
  open: boolean;
  place: ShareableLocationTarget | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const [search, setSearch] = useState("");
  const [sendingConvId, setSendingConvId] = useState<string | null>(null);

  const conversationsQuery = useQuery({
    queryKey: ["conversations"],
    queryFn: fetchConversations,
    enabled: open,
    retry: false,
  });

  const shareMutation = useMutation({
    mutationFn: async (convId: string) => {
      if (!place) throw new Error("No location selected");
      setSendingConvId(convId);
      const cleanName = place.name.replace(/^📍\s*/, "").trim();
      const label = `📍 ${cleanName}`.slice(0, 155);
      return shareLiveLocation(convId, {
        latitude: place.latitude,
        longitude: place.longitude,
        label,
        durationMinutes: 5,
      });
    },
    onSuccess: (_msg, convId) => {
      setSendingConvId(null);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({
        queryKey: ["conversation-messages", convId],
      });
      pushToast({
        title: "Location shared",
        description: `${place?.name ?? "Place"} sent — tap to open chat.`,
        href: `/chats?conversationId=${convId}`,
      });
      onClose();
    },
    onError: (err) => {
      setSendingConvId(null);
      pushToast({
        title: "Could not share location",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const filteredConversations = useMemo(() => {
    const items = (conversationsQuery.data ?? []).filter(
      (c) => c.requestStatus === "ACCEPTED"
    );
    const q = search.trim().toLowerCase();
    const sorted = [...items].sort((a, b) => {
      if (a.type === "GROUP" && b.type !== "GROUP") return -1;
      if (a.type !== "GROUP" && b.type === "GROUP") return 1;
      return 0;
    });
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        (c.title?.toLowerCase().includes(q) ?? false) ||
        c.peer.displayName.toLowerCase().includes(q)
    );
  }, [conversationsQuery.data, search]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share Location to Chat or Group"
      description="Friends in the chat can open this spot directly on the route map."
    >
      <div className="space-y-3">
        {place && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/15 text-[var(--primary)]">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[var(--foreground)]">
                {place.name}
              </p>
              {place.subtitle && (
                <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                  {place.subtitle}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--muted-foreground)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search groups or friends..."
            className="pl-9 text-xs"
          />
        </div>

        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {conversationsQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--muted-foreground)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading chats & groups...
            </div>
          ) : filteredConversations.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--muted-foreground)]">
              No chats or groups found.
            </p>
          ) : (
            filteredConversations.map((conv) => {
              const title =
                conv.type === "GROUP"
                  ? conv.title || conv.peer.displayName
                  : conv.peer.displayName;
              const busy = sendingConvId === conv.id && shareMutation.isPending;
              return (
                <button
                  key={conv.id}
                  type="button"
                  disabled={shareMutation.isPending}
                  onClick={() => shareMutation.mutate(conv.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-transparent px-2.5 py-2 text-left transition hover:border-[var(--border)] hover:bg-[var(--surface-muted)] disabled:opacity-60"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {conv.type === "GROUP" ? (
                      <GroupAvatar
                        avatarUrl={conv.avatarUrl ?? conv.peer.avatarUrl}
                        title={title}
                        className="h-9 w-9 shrink-0"
                      />
                    ) : (
                      <Avatar
                        src={conv.peer.avatarUrl}
                        name={title}
                        gender={conv.peer.gender}
                        className="h-9 w-9 shrink-0 text-xs"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                        {title}
                      </p>
                      <p className="flex items-center gap-1 truncate text-[10px] text-[var(--muted-foreground)]">
                        {conv.type === "GROUP" ? (
                          <>
                            <Users className="h-2.5 w-2.5" />
                            Group · {conv.memberCount} members
                          </>
                        ) : (
                          "Direct chat"
                        )}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[var(--primary)] px-2.5 text-[11px] font-semibold text-[var(--primary-foreground)]">
                    {busy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <>
                        <Send className="h-3 w-3" />
                        Send
                      </>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
