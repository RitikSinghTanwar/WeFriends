"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Bell, Moon, ShieldAlert, ShieldCheck, Sun, Trash2, UserX } from "lucide-react";
import { DeadZonesCard } from "@/components/settings/dead-zones-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";
import { Modal } from "@/components/ui/modal";
import { CURRENT_USER_QUERY_KEY, useCurrentUser } from "@/hooks/use-auth";
import { ApiError } from "@/lib/api-client";
import { deactivateAccount, deleteAccount } from "@/services/auth";
import {
  fetchMyProfile,
  updateMyPrivacy,
  type PrivacySettingsDto,
} from "@/services/profile";
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
  type NotificationPreferencesDto,
} from "@/services/notifications";
import { fetchBlockedUsers, unblockUser } from "@/services/safety";
import { useUiStore } from "@/store/ui-store";

const DEFAULT_PRIVACY: PrivacySettingsDto = {
  profileVisibility: "PUBLIC_NEARBY",
  discoverable: true,
  friendRequestPolicy: "EVERYONE",
  messagePolicy: "FRIENDS_ONLY",
  showOnlineStatus: true,
};

const DEFAULT_NOTIF_PREFS: NotificationPreferencesDto = {
  friendRequests: true,
  messages: true,
  postActivity: true,
  pushEnabled: false,
};

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const { data: user } = useCurrentUser();

  const { data: profile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: fetchMyProfile,
    enabled: Boolean(user),
    retry: false,
  });

  const { data: notifPrefsData } = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: fetchNotificationPreferences,
    enabled: Boolean(user),
    retry: false,
  });

  const { data: blockedUsers = [] } = useQuery({
    queryKey: ["blocked-users"],
    queryFn: fetchBlockedUsers,
    enabled: Boolean(user),
    retry: false,
  });

  const unblockMutation = useMutation({
    mutationFn: unblockUser,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["blocked-users"] }),
        queryClient.invalidateQueries({ queryKey: ["nearby-cards"] }),
        queryClient.invalidateQueries({ queryKey: ["social-feed"] }),
      ]);
      pushToast({ title: "User unblocked", variant: "info" });
    },
  });

  const [draftNotifPrefs, setDraftNotifPrefs] =
    useState<NotificationPreferencesDto | null>(null);
  const notifPrefs = draftNotifPrefs ?? notifPrefsData ?? DEFAULT_NOTIF_PREFS;

  const updateNotifField = <K extends keyof NotificationPreferencesDto>(
    key: K,
    value: NotificationPreferencesDto[K]
  ) => {
    setDraftNotifPrefs((prev) => ({
      ...(prev ?? notifPrefsData ?? DEFAULT_NOTIF_PREFS),
      [key]: value,
    }));
  };

  const notifMutation = useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: (updated) => {
      setDraftNotifPrefs(updated);
      void queryClient.invalidateQueries({
        queryKey: ["notification-preferences"],
      });
      pushToast({ title: "Notification preferences saved" });
    },
    onError: (err) => {
      pushToast({
        title: "Failed to save notification preferences",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const [draftPrivacy, setDraftPrivacy] = useState<PrivacySettingsDto | null>(null);
  const privacy = draftPrivacy ?? profile?.privacySettings ?? DEFAULT_PRIVACY;

  const updatePrivacyField = <K extends keyof PrivacySettingsDto>(
    key: K,
    value: PrivacySettingsDto[K]
  ) => {
    setDraftPrivacy((prev) => ({
      ...(prev ?? profile?.privacySettings ?? DEFAULT_PRIVACY),
      [key]: value,
    }));
  };

  const privacyMutation = useMutation({
    mutationFn: updateMyPrivacy,
    onSuccess: (updated) => {
      setDraftPrivacy(updated);
      void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      pushToast({ title: "Privacy settings saved" });
    },
    onError: (err) => {
      pushToast({
        title: "Failed to save privacy settings",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const [actionMode, setActionMode] = useState<"deactivate" | "delete" | null>(null);
  const [password, setPassword] = useState("");

  const accountActionMutation = useMutation({
    mutationFn: async () => {
      if (actionMode === "deactivate") {
        return deactivateAccount(password);
      }
      return deleteAccount(password);
    },
    onSuccess: (res) => {
      queryClient.removeQueries({ queryKey: CURRENT_USER_QUERY_KEY });
      queryClient.removeQueries({ queryKey: ["my-profile"] });
      setActionMode(null);
      setPassword("");
      pushToast({
        title: "Account updated",
        description: res.message,
      });
      router.push("/login");
    },
  });

  const apiError =
    accountActionMutation.error instanceof ApiError
      ? accountActionMutation.error.message
      : accountActionMutation.isError
        ? "Action failed. Verify your password and try again."
        : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-[var(--foreground)]">
          Privacy & Settings
        </h1>
        <Badge variant="default">Privacy & Account Active</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {theme === "dark" ? (
              <Moon className="h-5 w-5 text-[var(--primary)]" />
            ) : (
              <Sun className="h-5 w-5 text-[var(--primary)]" />
            )}
            Appearance
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-xs text-[var(--muted-foreground)]">
            Choose light or dark mode across the app.
          </p>
          <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-muted)]/60 p-1">
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                theme === "light"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                theme === "dark"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </CardContent>
      </Card>

      {user ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-5 w-5 text-[var(--primary)]" />
                Privacy Preferences
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Profile Visibility
                  </label>
                  <select
                    value={privacy.profileVisibility}
                    onChange={(e) =>
                      updatePrivacyField(
                        "profileVisibility",
                        e.target.value as PrivacySettingsDto["profileVisibility"]
                      )
                    }
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
                  >
                    <option value="PUBLIC_NEARBY">Public Nearby</option>
                    <option value="FRIENDS_ONLY">Friends Only</option>
                    <option value="PRIVATE">Private</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Friend Requests
                  </label>
                  <select
                    value={privacy.friendRequestPolicy}
                    onChange={(e) =>
                      updatePrivacyField(
                        "friendRequestPolicy",
                        e.target.value as PrivacySettingsDto["friendRequestPolicy"]
                      )
                    }
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
                  >
                    <option value="EVERYONE">Everyone</option>
                    <option value="FRIENDS_OF_FRIENDS">Friends of Friends</option>
                    <option value="NOBODY">Nobody</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Direct Messages
                  </label>
                  <select
                    value={privacy.messagePolicy}
                    onChange={(e) =>
                      updatePrivacyField(
                        "messagePolicy",
                        e.target.value as PrivacySettingsDto["messagePolicy"]
                      )
                    }
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
                  >
                    <option value="FRIENDS_ONLY">Friends Only</option>
                    <option value="EVERYONE">Everyone</option>
                    <option value="NOBODY">Nobody</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={privacy.discoverable}
                    onChange={(e) =>
                      updatePrivacyField("discoverable", e.target.checked)
                    }
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  Appear in nearby discovery (when sharing is enabled)
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={privacy.showOnlineStatus}
                    onChange={(e) =>
                      updatePrivacyField("showOnlineStatus", e.target.checked)
                    }
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  Show active/online status
                </label>
              </div>

              <Button
                type="button"
                size="sm"
                disabled={privacyMutation.isPending}
                onClick={() => privacyMutation.mutate(privacy)}
              >
                {privacyMutation.isPending ? "Saving..." : "Save Privacy Settings"}
              </Button>
            </CardContent>
          </Card>

          <DeadZonesCard enabled={Boolean(user)} />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="h-5 w-5 text-[var(--primary)]" />
                Notification Preferences
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifPrefs.friendRequests}
                    onChange={(e) =>
                      updateNotifField("friendRequests", e.target.checked)
                    }
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  Friend requests & acceptances
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifPrefs.messages}
                    onChange={(e) =>
                      updateNotifField("messages", e.target.checked)
                    }
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  Direct messages
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notifPrefs.postActivity}
                    onChange={(e) =>
                      updateNotifField("postActivity", e.target.checked)
                    }
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  Post likes & comments
                </label>
              </div>

              <Button
                type="button"
                size="sm"
                disabled={notifMutation.isPending}
                onClick={() => notifMutation.mutate(notifPrefs)}
              >
                {notifMutation.isPending
                  ? "Saving..."
                  : "Save Notification Preferences"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="h-5 w-5 text-[var(--primary)]" />
                Blocked Users ({blockedUsers.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {blockedUsers.length === 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  You have not blocked any users.
                </p>
              ) : (
                <div className="space-y-2">
                  {blockedUsers.map((blocked) => (
                    <div
                      key={blocked.userId}
                      className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2"
                    >
                      <span className="text-xs font-medium text-[var(--foreground)]">
                        {blocked.displayName}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={unblockMutation.isPending}
                        onClick={() => unblockMutation.mutate(blocked.userId)}
                      >
                        Unblock
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-rose-200">
            <CardHeader>
              <CardTitle className="text-base text-rose-700">
                Account Management ({user.email})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActionMode("deactivate")}
              >
                <UserX className="h-4 w-4" />
                Deactivate Account
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setActionMode("delete")}
              >
                <Trash2 className="h-4 w-4" />
                Delete Account
              </Button>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="p-5 text-sm text-[var(--muted-foreground)]">
          Sign in to configure your privacy settings and account preferences.
        </Card>
      )}

      <Modal
        open={actionMode !== null}
        onClose={() => {
          setActionMode(null);
          setPassword("");
          accountActionMutation.reset();
        }}
        title={
          actionMode === "delete"
            ? "Permanently Delete Account"
            : "Deactivate Account"
        }
        description={
          actionMode === "delete"
            ? "This anonymizes your account, revokes active sessions, and cannot be undone."
            : "Your account will be hidden and active sessions revoked until you sign back in."
        }
      >
        <div className="space-y-4">
          {apiError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium">
              Confirm your password
            </label>
            <PasswordInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter current password"
              autoComplete="current-password"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setActionMode(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={actionMode === "delete" ? "destructive" : "primary"}
              size="sm"
              disabled={!password || accountActionMutation.isPending}
              onClick={() => accountActionMutation.mutate()}
            >
              {actionMode === "delete" ? "Confirm Delete" : "Confirm Deactivate"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
