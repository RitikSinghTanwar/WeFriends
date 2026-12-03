"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Check,
  Edit3,
  Loader2,
  LogOut,
  MapPin,
  Settings,
  Sparkles,
  User,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { CURRENT_USER_QUERY_KEY, useLogoutMutation } from "@/hooks/use-auth";
import { ApiError, resolveBackendMediaUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  fetchInterestsCatalog,
  fetchMyProfile,
  replaceMyInterests,
  updateMyProfile,
  uploadMyProfilePhoto,
} from "@/services/profile";
import { useUiStore } from "@/store/ui-store";

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const logoutMutation = useLogoutMutation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    data: profile,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["my-profile"],
    queryFn: fetchMyProfile,
    retry: false,
  });

  const { data: catalog = [] } = useQuery({
    queryKey: ["interests-catalog"],
    queryFn: fetchInterestsCatalog,
    retry: false,
  });

  const [editOpen, setEditOpen] = useState(false);
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [areaLabel, setAreaLabel] = useState("");
  const [profession, setProfession] = useState("");
  const [education, setEducation] = useState("");
  const [languagesText, setLanguagesText] = useState("");
  const [showAge, setShowAge] = useState(true);
  const [selectedInterestIds, setSelectedInterestIds] = useState<string[]>([]);

  const openEditModal = () => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio ?? "");
    setCity(profile.city ?? "");
    setAreaLabel(profile.areaLabel ?? "");
    setProfession(profile.profession ?? "");
    setEducation(profile.education ?? "");
    setLanguagesText(profile.languages.join(", "));
    setShowAge(profile.showAge);
    setEditOpen(true);
  };

  const openInterestsModal = () => {
    if (!profile) return;
    setSelectedInterestIds(profile.interests.map((i) => i.id));
    setInterestsOpen(true);
  };

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      updateMyProfile({
        displayName,
        bio: bio || null,
        city: city || null,
        areaLabel: areaLabel || null,
        profession: profession || null,
        education: education || null,
        languages: languagesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        socialLinks: profile?.socialLinks ?? {},
        showAge,
        availabilityStatus: profile?.availabilityStatus ?? null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["my-profile"], updated);
      setEditOpen(false);
      pushToast({ title: "Profile updated" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not update profile",
        description: err instanceof ApiError ? err.message : "Validation failed",
        variant: "warning",
      });
    },
  });

  const uploadPhotoMutation = useMutation({
    mutationFn: uploadMyProfilePhoto,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      void queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
      pushToast({ title: "Profile photo uploaded" });
    },
    onError: (err) => {
      pushToast({
        title: "Photo upload failed",
        description:
          err instanceof ApiError ? err.message : "Upload a valid PNG or JPEG under 5 MB.",
        variant: "warning",
      });
    },
  });

  const updateInterestsMutation = useMutation({
    mutationFn: () => replaceMyInterests(selectedInterestIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setInterestsOpen(false);
      pushToast({ title: "Interests updated" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not save interests",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast({
        title: "Image too large",
        description: "Please choose a PNG or JPEG image under 5 MB.",
        variant: "warning",
      });
      return;
    }
    uploadPhotoMutation.mutate(file);
  };

  const toggleInterestId = (id: string) => {
    setSelectedInterestIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 20
          ? [...prev, id]
          : prev
    );
  };

  const avatarSrc = resolveBackendMediaUrl(profile?.avatarUrl);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-[var(--foreground)]">
          My Profile
        </h1>
        <Link
          href="/settings"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Settings className="h-4 w-4" />
          Settings
        </Link>
      </div>

      {isLoading ? (
        <Skeleton className="h-56" />
      ) : isError || !profile ? (
        <Card>
          <CardHeader className="flex flex-row items-center gap-4">
            <Avatar name="Me" initials="ME" className="h-16 w-16 text-lg" />
            <div>
              <Badge variant="warning">
                {error instanceof ApiError && error.status === 401
                  ? "Not signed in"
                  : "Sign in required"}
              </Badge>
              <CardTitle className="mt-1.5">Sign in to manage your profile</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link
              href="/login"
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              <User className="h-3.5 w-3.5" />
              Sign in
            </Link>
            <Link
              href="/register"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Create 18+ account
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative">
                  {avatarSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarSrc}
                      alt={profile.displayName}
                      className="h-20 w-20 rounded-full object-cover ring-2 ring-white shadow-sm"
                    />
                  ) : (
                    <Avatar
                      name={profile.displayName}
                      className="h-20 w-20 text-xl"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadPhotoMutation.isPending}
                    aria-label="Upload profile photo"
                    className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-white text-[var(--primary)] shadow-sm hover:bg-violet-50"
                  >
                    {uploadPhotoMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-xl">
                      {profile.displayName}
                      {profile.showAge ? `, ${profile.age}` : ""}
                    </CardTitle>
                    <Badge variant="outline">
                      {profile.privacySettings.profileVisibility}
                    </Badge>
                  </div>
                  {(profile.city || profile.areaLabel) && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
                      <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                      {[profile.areaLabel, profile.city].filter(Boolean).join(", ")}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                    {profile.email}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="primary" size="sm" onClick={openEditModal}>
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Profile
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => logoutMutation.mutate()}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
                {profile.bio || "Add a short bio so nearby people know what you enjoy."}
              </p>

              <div className="grid gap-3 text-xs text-[var(--muted-foreground)] sm:grid-cols-3">
                <div>
                  <span className="font-semibold text-[var(--foreground)]">Profession: </span>
                  {profile.profession || "Not set"}
                </div>
                <div>
                  <span className="font-semibold text-[var(--foreground)]">Education: </span>
                  {profile.education || "Not set"}
                </div>
                <div>
                  <span className="font-semibold text-[var(--foreground)]">Languages: </span>
                  {profile.languages.length > 0 ? profile.languages.join(", ") : "Not set"}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                My Interests ({profile.interests.length})
              </CardTitle>
              <Button type="button" variant="secondary" size="sm" onClick={openInterestsModal}>
                Manage Interests
              </Button>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {profile.interests.length === 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  No interests selected yet. Pick interests to improve nearby matching.
                </p>
              ) : (
                profile.interests.map((interest) => (
                  <Badge key={interest.id}>{interest.name}</Badge>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Edit Profile Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Profile"
        description="Update what people see based on your privacy settings."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProfileMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium">Display Name</label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-sm focus:border-[var(--primary)] focus:outline-none"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">City</label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">General Area</label>
              <Input value={areaLabel} onChange={(e) => setAreaLabel(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Profession</label>
              <Input value={profession} onChange={(e) => setProfession(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Education</label>
              <Input value={education} onChange={(e) => setEducation(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Languages (comma-separated)
            </label>
            <Input
              value={languagesText}
              onChange={(e) => setLanguagesText(e.target.value)}
              placeholder="English, Hindi"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <input
              type="checkbox"
              checked={showAge}
              onChange={(e) => setShowAge(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            Show my age on my public profile
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={updateProfileMutation.isPending}>
              {updateProfileMutation.isPending ? "Saving..." : "Save Profile"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manage Interests Modal */}
      <Modal
        open={interestsOpen}
        onClose={() => setInterestsOpen(false)}
        title="Select Your Interests"
        description="Choose up to 20 interests to connect with like-minded people nearby."
      >
        <div className="space-y-4">
          <div className="flex max-h-64 flex-wrap gap-2 overflow-y-auto p-1">
            {catalog.map((interest) => {
              const selected = selectedInterestIds.includes(interest.id);
              return (
                <button
                  key={interest.id}
                  type="button"
                  onClick={() => toggleInterestId(interest.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition",
                    selected
                      ? "bg-[var(--primary)] text-white"
                      : "bg-[var(--surface-muted)] text-[var(--primary)] hover:bg-violet-200/70"
                  )}
                >
                  {selected && <Check className="h-3 w-3" />}
                  {interest.name}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setInterestsOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={updateInterestsMutation.isPending}
              onClick={() => updateInterestsMutation.mutate()}
            >
              {updateInterestsMutation.isPending ? "Saving..." : "Save Interests"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
