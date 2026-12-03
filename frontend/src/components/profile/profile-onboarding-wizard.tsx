"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Loader2,
  SkipForward,
  Sparkles,
  User,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CURRENT_USER_QUERY_KEY } from "@/hooks/use-auth";
import { ApiError } from "@/lib/api-client";
import { animateWizardStep } from "@/lib/gsap-animations";
import { cn } from "@/lib/utils";
import {
  replaceMyInterests,
  updateMyProfile,
  uploadMyProfilePhoto,
  type InterestDto,
  type MyProfileResponse,
} from "@/services/profile";
import { useUiStore } from "@/store/ui-store";

const GENDER_OPTIONS = [
  "Male",
  "Female",
  "Non-binary",
  "Prefer not to say",
] as const;

const TOTAL_STEPS = 4;

export function ProfileOnboardingWizard({
  profile,
  catalog,
  onClose,
}: {
  profile: MyProfileResponse;
  catalog: InterestDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);

  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const stepBodyRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(profile.displayName || profile.fullName);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [city, setCity] = useState(profile.city ?? "");
  const [gender, setGender] = useState(profile.gender ?? "");
  const [selectedInterestIds, setSelectedInterestIds] = useState<string[]>(
    profile.interests.map((i) => i.id)
  );

  useEffect(() => {
    animateWizardStep(stepBodyRef.current, direction);
  }, [step, direction]);

  const goToStep = (nextStep: number) => {
    setDirection(nextStep >= step ? 1 : -1);
    setStep(nextStep);
  };

  const saveProfileStepMutation = useMutation({
    mutationFn: (overrideGender?: string) => {
      const cleanedName = displayName.trim() || profile.displayName || profile.fullName;
      return updateMyProfile({
        displayName: cleanedName.length >= 2 ? cleanedName : profile.fullName,
        bio: bio.trim() || null,
        city: city.trim() || null,
        areaLabel: profile.areaLabel ?? null,
        profession: profile.profession ?? null,
        education: profile.education ?? null,
        languages: profile.languages ?? [],
        socialLinks: profile.socialLinks ?? {},
        showAge: profile.showAge,
        availabilityStatus: profile.availabilityStatus ?? null,
        gender: (overrideGender ?? gender).trim() || null,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["my-profile"], updated);
      void queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
      goToStep(step + 1);
    },
    onError: (err) => {
      pushToast({
        title: "Could not save step",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const saveInterestsMutation = useMutation({
    mutationFn: () => replaceMyInterests(selectedInterestIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      goToStep(4);
    },
    onError: (err) => {
      pushToast({
        title: "Could not save hobbies",
        description: err instanceof ApiError ? err.message : "Please try again.",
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
          err instanceof ApiError
            ? err.message
            : "Please upload a PNG or JPEG image under 5 MB.",
        variant: "warning",
      });
    },
  });

  const handlePhotoSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast({
        title: "Image too large",
        description: "Choose a PNG or JPEG image under 5 MB.",
        variant: "warning",
      });
      return;
    }
    uploadPhotoMutation.mutate(file);
  };

  const toggleInterest = (id: string) => {
    setSelectedInterestIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 20
          ? [...prev, id]
          : prev
    );
  };

  const finishWizard = (navigateDiscover = false) => {
    onClose();
    if (navigateDiscover) {
      router.push("/discover");
    } else {
      router.replace("/profile");
    }
  };

  const busy =
    saveProfileStepMutation.isPending ||
    saveInterestsMutation.isPending ||
    uploadPhotoMutation.isPending;

  return (
    <Card
      data-gsap="reveal"
      className="overflow-hidden border-[var(--primary)]/35 shadow-md"
    >
      <CardHeader className="flex flex-col gap-3 border-b border-[var(--border)]/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--primary)]">
            <Sparkles className="h-3.5 w-3.5" />
            Step {step} of {TOTAL_STEPS} · Quick Profile Setup
          </div>
          <CardTitle className="mt-1 text-lg sm:text-xl">
            {step === 1 && "Tell people what to call you"}
            {step === 2 && "What's your gender?"}
            {step === 3 && "Pick your hobbies & interests"}
            {step === 4 && "Add a profile photo"}
          </CardTitle>
          <CardDescription>
            {step === 1 &&
              "Set a display name or handle, a short bio, and your city."}
            {step === 2 &&
              "Choose an option below or skip — you can change this anytime."}
            {step === 3 &&
              "Select a few hobbies so friends with shared vibes can find you."}
            {step === 4 &&
              "Upload a photo to stand out in Discover and Chats."}
          </CardDescription>
        </div>

        <button
          type="button"
          onClick={() => finishWizard(false)}
          className="inline-flex shrink-0 items-center gap-1 self-start rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] transition hover:text-[var(--foreground)] sm:self-center"
        >
          <SkipForward className="h-3.5 w-3.5" />
          Skip for now
        </button>
      </CardHeader>

      <div className="h-1 w-full bg-[var(--surface-muted)]">
        <div
          className="h-full bg-[var(--primary)] transition-all duration-300"
          style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
        />
      </div>

      <CardContent className="p-5 sm:p-6">
        <div ref={stepBodyRef} className="space-y-4">
          {step === 1 && (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Display name / Username
                </label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How friends see you"
                  minLength={2}
                  maxLength={100}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">City</label>
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bengaluru, Chennai, Delhi"
                  maxLength={100}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Short bio (optional)
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Coffee runs, music gigs, weekend walks..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--foreground)] placeholder:text-slate-400 focus:border-[var(--primary)] focus:outline-none"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {GENDER_OPTIONS.map((option) => {
                  const selected = gender.trim().toLowerCase() === option.toLowerCase();
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setGender(option)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-medium transition active:scale-95",
                        selected
                          ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                      )}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                      {option}
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
                  Or type custom gender (optional)
                </label>
                <Input
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  placeholder="Custom..."
                  maxLength={40}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {catalog.map((interest) => {
                  const selected = selectedInterestIds.includes(interest.id);
                  return (
                    <button
                      key={interest.id}
                      type="button"
                      onClick={() => toggleInterest(interest.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition active:scale-95",
                        selected
                          ? "bg-[var(--primary)] text-white shadow-xs"
                          : "bg-[var(--surface-muted)] text-[var(--primary)] hover:bg-violet-200/70 dark:hover:bg-[var(--border)]"
                      )}
                    >
                      {selected && <Check className="h-3 w-3" />}
                      {interest.name}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                Selected {selectedInterestIds.length}/20 hobbies
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-col items-center gap-4 py-2 text-center sm:flex-row sm:text-left">
              <div className="relative">
                <Avatar
                  src={profile.avatarUrl}
                  name={displayName || profile.displayName}
                  className="h-24 w-24 text-2xl shadow-md"
                />
                {!profile.avatarUrl && (
                  <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--primary)] shadow-sm">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={handlePhotoSelect}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={uploadPhotoMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadPhotoMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  {profile.avatarUrl ? "Change Photo" : "Choose Profile Photo"}
                </Button>
                <p className="text-xs text-[var(--muted-foreground)]">
                  PNG or JPEG up to 5 MB. You can always skip and upload later.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)]/60 pt-4">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => goToStep(step - 1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => {
                if (step < TOTAL_STEPS) {
                  goToStep(step + 1);
                } else {
                  finishWizard(true);
                }
              }}
            >
              Skip step
            </Button>

            {step === 1 || step === 2 ? (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => saveProfileStepMutation.mutate(undefined)}
              >
                {saveProfileStepMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    Save & Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            ) : step === 3 ? (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => saveInterestsMutation.mutate()}
              >
                {saveInterestsMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    Save & Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => {
                  pushToast({ title: "Profile setup complete!" });
                  finishWizard(true);
                }}
              >
                <Check className="h-3.5 w-3.5" />
                Finish & Discover
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
