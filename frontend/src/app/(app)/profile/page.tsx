"use client";

import { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  Brush,
  Camera,
  Check,
  Globe,
  GraduationCap,
  Loader2,
  MessageSquare,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { AvatarCropModal } from "@/components/profile/avatar-crop-modal";
import { AvatarMakeoverTrayModal } from "@/components/profile/avatar-makeover-tray";
import { ProfileOnboardingWizard } from "@/components/profile/profile-onboarding-wizard";
import { ToonAvatarPicker } from "@/components/profile/toon-avatar-picker";
import { StoryViewerModal } from "@/components/stories/story-viewer-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DoodleLoader } from "@/components/ui/doodle-loader";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { CURRENT_USER_QUERY_KEY } from "@/hooks/use-auth";
import { useStoryTrays } from "@/hooks/use-stories";
import { ApiError } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { cn } from "@/lib/utils";
import {
  deleteMyProfilePhoto,
  fetchInterestsCatalog,
  fetchMyProfile,
  replaceMyInterests,
  selectMyAvatarPreset,
  updateMyProfile,
  uploadMyProfilePhoto,
} from "@/services/profile";
import { fetchMyAvatarMakeovers } from "@/services/makeovers";
import { useUiStore } from "@/store/ui-store";

const GENDER_SUGGESTIONS = [
  "Male",
  "Female",
  "Non-binary",
  "Prefer not to say",
];

function ProfileContent() {
  const searchParams = useSearchParams();
  const onboardingParam = searchParams.get("onboarding") === "1";
  const makeoversParam = searchParams.get("makeovers") === "1";
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);
  const [makeoversOverride, setMakeoversOverride] = useState<boolean | null>(null);
  const makeoversOpen = makeoversOverride ?? makeoversParam;
  const setMakeoversOpen = (open: boolean) => setMakeoversOverride(open);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Crop modal state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  // Edit-modal pending photo (blob URL before upload)
  const [editCropSrc, setEditCropSrc] = useState<string | null>(null);
  const [editCropOpen, setEditCropOpen] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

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

  const makeoversQuery = useQuery({
    queryKey: ["my-avatar-makeovers"],
    queryFn: fetchMyAvatarMakeovers,
    enabled: Boolean(profile),
    retry: false,
  });
  const activeMakeover = makeoversQuery.data?.active ?? null;
  const pendingMakeovers = makeoversQuery.data?.pending ?? [];

  const { trays: storyTrays, trayIndexByUserId } = useStoryTrays(Boolean(profile));
  const myStoryTrayIdx = profile ? (trayIndexByUserId.get(profile.userId) ?? -1) : -1;
  const hasActiveStory = myStoryTrayIdx >= 0;

  const [onboardingOverride, setOnboardingOverride] = useState<boolean | null>(
    null
  );
  const showOnboarding = onboardingOverride ?? onboardingParam;
  const setShowOnboarding = (open: boolean) => setOnboardingOverride(open);
  const [editOpen, setEditOpen] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [gender, setGender] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [areaLabel, setAreaLabel] = useState("");
  const [profession, setProfession] = useState("");
  const [education, setEducation] = useState("");
  const [languagesText, setLanguagesText] = useState("");
  const [showAge, setShowAge] = useState(true);
  const [selectedInterestIds, setSelectedInterestIds] = useState<string[]>([]);

  useGsapReveal(containerRef, [profile?.userId, showOnboarding]);

  const openEditModal = () => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setGender(profile.gender ?? "");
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

  const invalidateAvatarQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    void queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
    void queryClient.invalidateQueries({ queryKey: ["nearby-map"] });
    void queryClient.invalidateQueries({ queryKey: ["friends"] });
    void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const updateProfileMutation = useMutation({
    mutationFn: () => {
      const cleanedDisplayName = displayName.trim();
      if (cleanedDisplayName.length < 2) {
        throw new ApiError(400, "Display name must be at least 2 characters.");
      }
      const parsedLanguages = languagesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parsedLanguages.length > 10) {
        throw new ApiError(400, "Please list at most 10 languages.");
      }
      return updateMyProfile({
        displayName: cleanedDisplayName,
        bio: bio.trim() || null,
        city: city.trim() || null,
        areaLabel: areaLabel.trim() || null,
        profession: profession.trim() || null,
        education: education.trim() || null,
        languages: parsedLanguages,
        socialLinks: profile?.socialLinks ?? {},
        showAge,
        availabilityStatus: profile?.availabilityStatus ?? null,
        gender: gender.trim() || null,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["my-profile"], updated);
      invalidateAvatarQueries();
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
      invalidateAvatarQueries();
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

  const selectAvatarPresetMutation = useMutation({
    mutationFn: selectMyAvatarPreset,
    onSuccess: () => {
      invalidateAvatarQueries();
      pushToast({ title: "Avatar updated" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not update avatar",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const deletePhotoMutation = useMutation({
    mutationFn: deleteMyProfilePhoto,
    onSuccess: () => {
      invalidateAvatarQueries();
      pushToast({ title: "Custom avatar removed" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not remove photo",
        description: err instanceof ApiError ? err.message : "Please try again.",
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
    event.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast({
        title: "Image too large",
        description: "Please choose a PNG or JPEG image under 5 MB.",
        variant: "warning",
      });
      return;
    }
    setCropSrc(URL.createObjectURL(file));
    setCropOpen(true);
  };

  const handleCropDone = (blob: Blob) => {
    setCropOpen(false);
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
    uploadPhotoMutation.mutate(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
  };

  const handleCropCancel = () => {
    setCropOpen(false);
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  };

  // Edit modal photo handlers
  const handleEditFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast({ title: "Image too large", description: "Please choose a PNG or JPEG under 5 MB.", variant: "warning" });
      return;
    }
    setEditCropSrc(URL.createObjectURL(file));
    setEditCropOpen(true);
  };

  const handleEditCropDone = (blob: Blob) => {
    setEditCropOpen(false);
    if (editCropSrc) URL.revokeObjectURL(editCropSrc);
    setEditCropSrc(null);
    uploadPhotoMutation.mutate(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
  };

  const handleEditCropCancel = () => {
    setEditCropOpen(false);
    if (editCropSrc) URL.revokeObjectURL(editCropSrc);
    setEditCropSrc(null);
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

  const avatarBusy =
    uploadPhotoMutation.isPending ||
    deletePhotoMutation.isPending ||
    selectAvatarPresetMutation.isPending;

  const renderAvatarControls = (
    inputRef: React.RefObject<HTMLInputElement | null>,
    onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void,
    onDone?: () => void
  ) => (
    <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
      <div className="flex items-center gap-4">
        <Avatar
          src={profile?.avatarUrl}
          name={profile?.displayName ?? ""}
          gender={profile?.gender}
          className="h-14 w-14 shrink-0 text-lg shadow-sm"
        />
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={onFileChange}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={avatarBusy}
            onClick={() => inputRef.current?.click()}
          >
            {uploadPhotoMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            Upload Photo
          </Button>
          {profile?.avatarUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={avatarBusy}
              onClick={() => deletePhotoMutation.mutate()}
              className="text-red-500 hover:text-red-600"
            >
              {deletePhotoMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Reset
            </Button>
          )}
        </div>
      </div>
      <ToonAvatarPicker
        selectedAvatarUrl={profile?.avatarUrl}
        pendingPresetId={
          selectAvatarPresetMutation.isPending
            ? selectAvatarPresetMutation.variables
            : null
        }
        disabled={avatarBusy}
        onSelectPreset={(presetId) => {
          selectAvatarPresetMutation.mutate(presetId);
        }}
      />
      {onDone && (
        <div className="flex justify-end pt-1">
          <Button type="button" size="sm" onClick={onDone}>
            Done
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div ref={containerRef} className="space-y-5">
      <AvatarCropModal
        open={cropOpen}
        imageSrc={cropSrc}
        onCancel={handleCropCancel}
        onCrop={handleCropDone}
      />
      <AvatarCropModal
        open={editCropOpen}
        imageSrc={editCropSrc}
        onCancel={handleEditCropCancel}
        onCrop={handleEditCropDone}
      />
      {/* Clean curved dark hero banner (single header remains at top AppShell bar) */}
      <div className="relative h-24 sm:h-28 w-full bg-gradient-to-br from-[#0d1117] via-[#111827] to-[#1e293b]" />

      <div className="relative z-10 -mt-7 flex-1 rounded-t-[28px] bg-[var(--surface)] px-5 pb-28 pt-2">
        <div className="mx-auto max-w-xl space-y-5">
          {isLoading ? (
            <DoodleLoader compact label="Loading profile..." />
          ) : isError || !profile ? (
            <div className="pt-6">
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
                    Create account
                  </Link>
                </CardContent>
              </Card>
            </div>
          ) : (
            <>
              {/* Centered Overlapping Avatar (tap opens story if active) */}
              <div className="-mt-14 flex flex-col items-center text-center">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (hasActiveStory) {
                        setStoryViewerOpen(true);
                      } else {
                        setAvatarPickerOpen(true);
                      }
                    }}
                    aria-label={hasActiveStory ? "View your story" : "Change avatar"}
                    className={cn(
                      "rounded-full p-[3px] transition active:scale-95",
                      hasActiveStory && "ring-2 ring-[var(--primary)] bg-[var(--surface)]"
                    )}
                  >
                    <Avatar
                      userId={profile.userId}
                      src={profile.avatarUrl}
                      name={profile.displayName}
                      gender={profile.gender}
                      className="h-24 w-24 text-2xl ring-4 ring-[var(--surface)] shadow-md"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAvatarPickerOpen(true);
                    }}
                    disabled={avatarBusy}
                    aria-label="Choose avatar or upload photo"
                    className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm transition hover:scale-105"
                  >
                    {avatarBusy ? (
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

                {hasActiveStory && (
                  <button
                    type="button"
                    onClick={() => setStoryViewerOpen(true)}
                    className="mt-1.5 text-[11px] font-semibold text-[var(--foreground)] underline underline-offset-2"
                  >
                    View active story
                  </button>
                )}

                <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[var(--foreground)]">
                  {profile.displayName}
                  {profile.showAge ? `, ${profile.age}` : ""}
                </h1>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  @{profile.username}
                  {(profile.areaLabel || profile.city) &&
                    ` • ${[profile.areaLabel, profile.city].filter(Boolean).join(", ")}`}
                </p>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-1 text-[11px] font-medium text-[var(--foreground)]">
                  <Globe className="h-3 w-3 text-[var(--muted-foreground)]" />
                  {profile.privacySettings.profileVisibility.replace("_", " • ")}
                </span>

                <div className="mt-4 grid w-full max-w-sm grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={openEditModal}
                    className="h-10 rounded-full text-xs font-semibold"
                  >
                    Edit Profile
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setShowOnboarding(true)}
                    className="h-10 rounded-full text-xs font-semibold"
                  >
                    Setup Guide
                  </Button>
                </div>

                <button
                  type="button"
                  onClick={() => setMakeoversOpen(true)}
                  className={cn(
                    "mt-3 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition active:scale-95",
                    pendingMakeovers.length > 0
                      ? "border-[var(--primary)]/50 bg-[var(--primary)]/12 text-[var(--primary)]"
                      : activeMakeover
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-[var(--border)] bg-[var(--surface-muted)]/70 text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                  )}
                >
                  {activeMakeover ? (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Doodled by @{activeMakeover.artistUsername}
                      {pendingMakeovers.length > 0 ? ` • ${pendingMakeovers.length} new` : ""}
                    </>
                  ) : pendingMakeovers.length > 0 ? (
                    <>
                      <Brush className="h-3.5 w-3.5" />
                      {pendingMakeovers.length} Avatar Makeover
                      {pendingMakeovers.length === 1 ? "" : "s"} waiting
                    </>
                  ) : (
                    <>
                      <Brush className="h-3.5 w-3.5" />
                      Doodle Me Makeovers
                    </>
                  )}
                </button>
              </div>

              {showOnboarding && (
                <ProfileOnboardingWizard
                  profile={profile}
                  catalog={catalog}
                  onClose={() => setShowOnboarding(false)}
                />
              )}

              {/* Bio box */}
              <div className="rounded-2xl bg-[var(--surface-muted)] p-4 text-sm leading-relaxed text-[var(--foreground)]">
                {profile.bio || "Add a short bio so nearby people know what you enjoy."}
              </div>

              {/* 2-col metadata grid matching Image 2 */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-1 text-xs text-[var(--muted-foreground)]">
                <div className="flex items-center gap-2 truncate">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{profile.gender || "Not set"}</span>
                </div>
                <div className="flex items-center gap-2 truncate">
                  <Briefcase className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{profile.profession || "Not set"}</span>
                </div>
                <div className="flex items-center gap-2 truncate">
                  <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {profile.education ? profile.education : "Education: Not set"}
                  </span>
                </div>
                <div className="flex items-center gap-2 truncate">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {profile.languages.length > 0 ? profile.languages.join(", ") : "Not set"}
                  </span>
                </div>
              </div>

              {/* Interests section matching Image 2 */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--foreground)]">
                    My Interests ({profile.interests.length})
                  </h2>
                  <button
                    type="button"
                    onClick={openInterestsModal}
                    className="text-xs font-medium text-[var(--muted-foreground)] underline underline-offset-4 hover:text-[var(--foreground)]"
                  >
                    Manage
                  </button>
                </div>
                {profile.interests.length === 0 ? (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    No interests selected yet. Tap Manage to pick interests.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {profile.interests.map((interest) => (
                      <span
                        key={interest.id}
                        className="rounded-full bg-[var(--surface-muted)] px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)]"
                      >
                        {interest.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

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
          {/* Photo & Avatar section */}
          {renderAvatarControls(editFileInputRef, handleEditFileChange)}
          <div>
            <label className="mb-1 block text-xs font-medium">Display Name</label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              minLength={2}
              maxLength={100}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Gender</label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {GENDER_SUGGESTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setGender(opt)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition",
                    gender.trim().toLowerCase() === opt.toLowerCase()
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "bg-[var(--surface-muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
            <Input
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              placeholder="Optional"
              maxLength={40}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">City</label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} maxLength={100} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">General Area</label>
              <Input value={areaLabel} onChange={(e) => setAreaLabel(e.target.value)} maxLength={120} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Profession</label>
              <Input value={profession} onChange={(e) => setProfession(e.target.value)} maxLength={120} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Education</label>
              <Input value={education} onChange={(e) => setEducation(e.target.value)} maxLength={120} />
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
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "bg-[var(--surface-muted)] text-[var(--primary)] hover:bg-violet-200/70 dark:hover:bg-[var(--border)]"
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

      {/* Choose Avatar Modal */}
      <Modal
        open={avatarPickerOpen}
        onClose={() => setAvatarPickerOpen(false)}
        title="Choose Your Avatar"
        description="Pick an illustrated avatar style or upload your own profile photo."
      >
        {renderAvatarControls(
          fileInputRef,
          handleFileChange,
          () => setAvatarPickerOpen(false)
        )}
      </Modal>

      {storyViewerOpen && myStoryTrayIdx >= 0 && (
        <StoryViewerModal
          trays={storyTrays}
          initialTrayIndex={myStoryTrayIdx}
          currentUserId={profile?.userId}
          onClose={() => setStoryViewerOpen(false)}
        />
      )}

      {profile && (
        <AvatarMakeoverTrayModal
          open={makeoversOpen}
          onClose={() => setMakeoversOpen(false)}
          myDisplayName={profile.displayName}
          myAvatarUrl={profile.avatarUrl}
          myGender={profile.gender}
        />
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<DoodleLoader fullScreen label="Loading profile..." />}>
      <ProfileContent />
    </Suspense>
  );
}
