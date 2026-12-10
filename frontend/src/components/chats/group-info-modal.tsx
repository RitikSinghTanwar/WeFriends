"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import {
  Camera,
  Check,
  Loader2,
  LogOut,
  Pencil,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { GroupAvatar } from "@/components/chats/group-avatar";
import { ToonAvatarPicker } from "@/components/profile/toon-avatar-picker";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ApiError, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  addGroupMembers,
  deleteGroupPhoto,
  removeGroupMember,
  selectGroupAvatarPreset,
  updateGroupMemberRole,
  updateGroupSettings,
  uploadGroupPhoto,
  type ConversationSummaryDto,
  type GroupManageMode,
  type GroupMemberRole,
} from "@/services/chat";
import { useUiStore } from "@/store/ui-store";

export interface FriendOption {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  gender?: string | null;
  city?: string | null;
}

export function GroupInfoModal({
  open,
  onClose,
  conversation,
  currentUserId,
  friends,
  onUpdated,
  onLeftGroup,
}: {
  open: boolean;
  onClose: () => void;
  conversation: ConversationSummaryDto;
  currentUserId?: string;
  friends: FriendOption[];
  onUpdated: (updated: ConversationSummaryDto) => void;
  onLeftGroup: () => void;
}) {
  const pushToast = useUiStore((state) => state.pushToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initialTitle = conversation.title || conversation.peer.displayName || "Friends Group";
  const [titleDraft, setTitleDraft] = useState(initialTitle);
  const [showToonPicker, setShowToonPicker] = useState(false);
  const [showAddFriends, setShowAddFriends] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [selectedAddIds, setSelectedAddIds] = useState<string[]>([]);
  const [pendingPresetId, setPendingPresetId] = useState<string | null>(null);

  const members = conversation.groupMembers ?? [];
  const viewerMember = members.find((m) => m.userId === currentUserId);
  const viewerRole: GroupMemberRole =
    conversation.viewerRole ?? viewerMember?.role ?? "MEMBER";
  const manageMode: GroupManageMode = conversation.manageMode ?? "ADMIN_ONLY";
  const isAdmin = viewerRole === "ADMIN";
  const canManage = isAdmin || manageMode === "ANYONE";

  const existingMemberIds = new Set(members.map((m) => m.userId));
  const availableFriends = friends.filter((f) => !existingMemberIds.has(f.userId));
  const filteredAvailableFriends = availableFriends.filter((f) => {
    const q = addSearch.trim().toLowerCase();
    return !q || f.displayName.toLowerCase().includes(q);
  });

  const renameMutation = useMutation({
    mutationFn: (title: string) =>
      updateGroupSettings(conversation.id, { title }),
    onSuccess: (updated) => {
      onUpdated(updated);
      pushToast({ title: "Group renamed" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not rename group",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const manageModeMutation = useMutation({
    mutationFn: (mode: GroupManageMode) =>
      updateGroupSettings(conversation.id, { manageMode: mode }),
    onSuccess: (updated) => {
      onUpdated(updated);
      pushToast({
        title:
          updated.manageMode === "ANYONE"
            ? "Group set to Anyone can manage"
            : "Group set to Admin only",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not update permission",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const uploadPhotoMutation = useMutation({
    mutationFn: (file: File) => uploadGroupPhoto(conversation.id, file),
    onSuccess: (updated) => {
      onUpdated(updated);
      setShowToonPicker(false);
      pushToast({ title: "Group profile photo updated" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not upload group photo",
        description: err instanceof ApiError ? err.message : "Please upload a valid PNG or JPEG.",
        variant: "warning",
      });
    },
  });

  const presetMutation = useMutation({
    mutationFn: (presetId: string) => {
      setPendingPresetId(presetId);
      return selectGroupAvatarPreset(conversation.id, presetId);
    },
    onSuccess: (updated) => {
      setPendingPresetId(null);
      onUpdated(updated);
      pushToast({ title: "Group avatar updated" });
    },
    onError: (err) => {
      setPendingPresetId(null);
      pushToast({
        title: "Could not update group avatar",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const deletePhotoMutation = useMutation({
    mutationFn: () => deleteGroupPhoto(conversation.id),
    onSuccess: (updated) => {
      onUpdated(updated);
      pushToast({ title: "Group photo removed" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not remove photo",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const addMembersMutation = useMutation({
    mutationFn: () => addGroupMembers(conversation.id, selectedAddIds),
    onSuccess: (updated) => {
      onUpdated(updated);
      setSelectedAddIds([]);
      setAddSearch("");
      setShowAddFriends(false);
      pushToast({ title: "Friends added to group" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not add friends",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: string) =>
      removeGroupMember(conversation.id, memberId),
    onSuccess: (_void, memberId) => {
      if (memberId === currentUserId) {
        onLeftGroup();
        onClose();
        pushToast({ title: "You left the group" });
      } else {
        onUpdated({
          ...conversation,
          memberCount: Math.max(1, conversation.memberCount - 1),
          groupMembers: members.filter((m) => m.userId !== memberId),
          members: conversation.members.filter((m) => m.userId !== memberId),
        });
        pushToast({ title: "Member removed from group" });
      }
    },
    onError: (err) => {
      pushToast({
        title: "Could not remove member",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({
      memberId,
      role,
    }: {
      memberId: string;
      role: GroupMemberRole;
    }) => updateGroupMemberRole(conversation.id, memberId, role),
    onSuccess: (updated) => {
      onUpdated(updated);
      pushToast({ title: "Member role updated" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not change role",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const trimmedTitle = titleDraft.trim();
  const titleChanged =
    trimmedTitle.length >= 2 &&
    trimmedTitle !== (conversation.title || conversation.peer.displayName || "").trim();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Group Info"
      description={`${conversation.memberCount} ${
        conversation.memberCount === 1 ? "member" : "members"
      }`}
      className="max-w-lg"
    >
      <div className="space-y-5">
        {/* Group Profile Avatar */}
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-4 text-center">
          <GroupAvatar
            avatarUrl={conversation.avatarUrl}
            title={initialTitle}
            className="h-20 w-20 shadow-sm"
            iconClassName="h-8 w-8"
          />

          {canManage && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    uploadPhotoMutation.mutate(file);
                  }
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadPhotoMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 rounded-full text-xs"
              >
                {uploadPhotoMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                Upload Photo
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowToonPicker((prev) => !prev)}
                className="h-8 rounded-full text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {showToonPicker ? "Hide Avatars" : "Choose Avatar"}
              </Button>
              {conversation.avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deletePhotoMutation.isPending}
                  onClick={() => deletePhotoMutation.mutate()}
                  className="h-8 rounded-full text-xs text-rose-500 hover:bg-rose-500/10 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              )}
            </div>
          )}

          {canManage && showToonPicker && (
            <div className="w-full pt-2">
              <ToonAvatarPicker
                selectedAvatarUrl={conversation.avatarUrl}
                pendingPresetId={pendingPresetId}
                disabled={presetMutation.isPending}
                onSelectPreset={(presetId) => presetMutation.mutate(presetId)}
              />
            </div>
          )}
        </div>

        {/* Group Rename */}
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
            <Pencil className="h-3.5 w-3.5" />
            Group Name
          </label>
          {canManage ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!titleChanged || renameMutation.isPending) return;
                renameMutation.mutate(trimmedTitle);
              }}
              className="flex items-center gap-2"
            >
              <Input
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                minLength={2}
                maxLength={80}
                placeholder="Group name"
                className="h-10 text-sm"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!titleChanged || renameMutation.isPending}
                className="h-10 shrink-0 rounded-full px-4"
              >
                {renameMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "Save"
                )}
              </Button>
            </form>
          ) : (
            <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 px-3 py-2 text-sm font-medium text-[var(--foreground)]">
              {initialTitle}
            </p>
          )}
        </div>

        {/* Group Type / Permission Mode: Admin vs Anyone */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
              <Shield className="h-3.5 w-3.5" />
              Group Controls
            </span>
            {!isAdmin && (
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Only admins can change
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!isAdmin || manageModeMutation.isPending}
              onClick={() => {
                if (manageMode !== "ADMIN_ONLY") {
                  manageModeMutation.mutate("ADMIN_ONLY");
                }
              }}
              className={cn(
                "flex flex-col items-start rounded-2xl border p-3 text-left transition",
                manageMode === "ADMIN_ONLY"
                  ? "border-[var(--primary)] bg-[var(--primary)]/10"
                  : "border-[var(--border)] hover:bg-[var(--surface-muted)]/60",
                !isAdmin && "cursor-default opacity-80"
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                <ShieldAlert className="h-3.5 w-3.5 text-[var(--primary)]" />
                Admin only
              </span>
              <span className="mt-1 text-[11px] leading-snug text-[var(--muted-foreground)]">
                Only admins can rename, update photo, or manage members
              </span>
            </button>
            <button
              type="button"
              disabled={!isAdmin || manageModeMutation.isPending}
              onClick={() => {
                if (manageMode !== "ANYONE") {
                  manageModeMutation.mutate("ANYONE");
                }
              }}
              className={cn(
                "flex flex-col items-start rounded-2xl border p-3 text-left transition",
                manageMode === "ANYONE"
                  ? "border-[var(--primary)] bg-[var(--primary)]/10"
                  : "border-[var(--border)] hover:bg-[var(--surface-muted)]/60",
                !isAdmin && "cursor-default opacity-80"
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
                Anyone
              </span>
              <span className="mt-1 text-[11px] leading-snug text-[var(--muted-foreground)]">
                Any member can rename, update photo, and add or remove members
              </span>
            </button>
          </div>
        </div>

        {/* Members List + Add Friends */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--foreground)]">
              Members ({members.length})
            </span>
            {canManage && availableFriends.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowAddFriends((prev) => !prev)}
                className="h-7 rounded-full px-3 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {showAddFriends ? "Done Adding" : "Add Friends"}
              </Button>
            )}
          </div>

          {canManage && showAddFriends && (
            <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3">
              <Input
                value={addSearch}
                onChange={(e) => setAddSearch(e.target.value)}
                placeholder="Search friends to add..."
                className="h-8 text-xs"
              />
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {filteredAvailableFriends.map((friend) => {
                  const checked = selectedAddIds.includes(friend.userId);
                  return (
                    <button
                      key={friend.userId}
                      type="button"
                      onClick={() =>
                        setSelectedAddIds((prev) =>
                          prev.includes(friend.userId)
                            ? prev.filter((id) => id !== friend.userId)
                            : [...prev, friend.userId]
                        )
                      }
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition",
                        checked
                          ? "border-[var(--primary)] bg-[var(--surface)]"
                          : "border-transparent hover:bg-[var(--surface)]/70"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar
                          src={friend.avatarUrl}
                          name={friend.displayName}
                          gender={friend.gender}
                          className="h-7 w-7 shrink-0"
                        />
                        <span className="truncate text-xs font-medium text-[var(--foreground)]">
                          {friend.displayName}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                          checked
                            ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                            : "border-[var(--border)]"
                        )}
                      >
                        {checked && <Check className="h-2.5 w-2.5" />}
                      </span>
                    </button>
                  );
                })}
                {filteredAvailableFriends.length === 0 && (
                  <p className="py-2 text-center text-xs text-[var(--muted-foreground)]">
                    No matching friends available to add.
                  </p>
                )}
              </div>
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={selectedAddIds.length === 0 || addMembersMutation.isPending}
                  onClick={() => addMembersMutation.mutate()}
                  className="h-8 rounded-full px-3.5 text-xs"
                >
                  {addMembersMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  Add ({selectedAddIds.length})
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            {members.map((member) => {
              const isSelf = member.userId === currentUserId;
              const canRemoveTarget =
                !isSelf &&
                canManage &&
                (isAdmin || member.role !== "ADMIN");

              return (
                <div
                  key={member.userId}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)]/80 bg-[var(--surface)] px-3 py-2"
                >
                  <Link
                    href={userProfileHref(member.userId)}
                    onClick={onClose}
                    className="flex min-w-0 flex-1 items-center gap-2.5"
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        src={member.avatarUrl}
                        name={member.displayName}
                        gender={member.gender}
                        className="h-9 w-9 ring-0"
                      />
                      {member.online && (
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-[var(--foreground)]">
                          {member.displayName}
                          {isSelf ? " (You)" : ""}
                        </p>
                        {member.role === "ADMIN" && (
                          <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
                            Admin
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--muted-foreground)]">
                        {member.online ? "Active now" : "Member"}
                      </p>
                    </div>
                  </Link>

                  <div className="flex shrink-0 items-center gap-1">
                    {isAdmin && !isSelf && (
                      <button
                        type="button"
                        disabled={roleMutation.isPending}
                        onClick={() =>
                          roleMutation.mutate({
                            memberId: member.userId,
                            role: member.role === "ADMIN" ? "MEMBER" : "ADMIN",
                          })
                        }
                        title={
                          member.role === "ADMIN" ? "Dismiss as admin" : "Make admin"
                        }
                        aria-label={
                          member.role === "ADMIN"
                            ? `Dismiss ${member.displayName} as admin`
                            : `Make ${member.displayName} admin`
                        }
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-full border transition",
                          member.role === "ADMIN"
                            ? "border-[var(--primary)]/50 bg-[var(--primary)]/10 text-[var(--primary)]"
                            : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                        )}
                      >
                        <Shield className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {canRemoveTarget && (
                      <button
                        type="button"
                        disabled={removeMemberMutation.isPending}
                        onClick={() => removeMemberMutation.mutate(member.userId)}
                        title={`Remove ${member.displayName}`}
                        aria-label={`Remove ${member.displayName}`}
                        className="flex h-8 items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-medium text-rose-500 transition hover:bg-rose-500/20"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-3">
          {currentUserId ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={removeMemberMutation.isPending}
              onClick={() => removeMemberMutation.mutate(currentUserId)}
              className="rounded-full text-rose-500 hover:bg-rose-500/10 hover:text-rose-600"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave Group
            </Button>
          ) : (
            <span />
          )}

          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
}
