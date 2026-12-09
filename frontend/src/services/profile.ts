import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const interestSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  category: z.string(),
  icon: z.string().nullable().optional(),
});

export const privacySettingsSchema = z.object({
  profileVisibility: z.enum(["PUBLIC_NEARBY", "FRIENDS_ONLY", "PRIVATE"]),
  discoverable: z.boolean(),
  friendRequestPolicy: z.enum(["EVERYONE", "FRIENDS_OF_FRIENDS", "NOBODY"]),
  messagePolicy: z.enum(["EVERYONE", "FRIENDS_ONLY", "NOBODY"]),
  showOnlineStatus: z.boolean(),
});

export const myProfileSchema = z.object({
  userId: z.string(),
  email: z.string().email(),
  username: z.string(),
  fullName: z.string(),
  displayName: z.string(),
  bio: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  coverUrl: z.string().nullable().optional(),
  age: z.number(),
  showAge: z.boolean(),
  city: z.string().nullable().optional(),
  areaLabel: z.string().nullable().optional(),
  languages: z.array(z.string()),
  profession: z.string().nullable().optional(),
  education: z.string().nullable().optional(),
  socialLinks: z.record(z.string(), z.string()),
  availabilityStatus: z.string().nullable().optional(),
  interests: z.array(interestSchema),
  privacySettings: privacySettingsSchema,
  memberSince: z.string(),
  gender: z.string().nullable().optional(),
});

export const publicProfileSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  bio: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  coverUrl: z.string().nullable().optional(),
  age: z.number().nullable().optional(),
  city: z.string().nullable().optional(),
  areaLabel: z.string().nullable().optional(),
  languages: z.array(z.string()),
  profession: z.string().nullable().optional(),
  education: z.string().nullable().optional(),
  socialLinks: z.record(z.string(), z.string()),
  availabilityStatus: z.string().nullable().optional(),
  interests: z.array(interestSchema),
  sharedInterests: z.array(interestSchema),
  mutualFriendsCount: z.number(),
  isFriend: z.boolean(),
  memberSince: z.string(),
  gender: z.string().nullable().optional(),
});

export type InterestDto = z.infer<typeof interestSchema>;
export type PrivacySettingsDto = z.infer<typeof privacySettingsSchema>;
export type MyProfileResponse = z.infer<typeof myProfileSchema>;
export type PublicProfileResponse = z.infer<typeof publicProfileSchema>;

export async function fetchInterestsCatalog(): Promise<InterestDto[]> {
  const data = await apiFetch<unknown>("/api/v1/interests");
  return z.array(interestSchema).parse(data);
}

export async function fetchMyProfile(): Promise<MyProfileResponse> {
  const data = await apiFetch<unknown>("/api/v1/users/me", {
    cache: "no-store",
  });
  return myProfileSchema.parse(data);
}

export async function updateMyProfile(payload: {
  displayName: string;
  bio?: string | null;
  city?: string | null;
  areaLabel?: string | null;
  languages: string[];
  profession?: string | null;
  education?: string | null;
  socialLinks: Record<string, string>;
  showAge: boolean;
  availabilityStatus?: string | null;
  gender?: string | null;
}): Promise<MyProfileResponse> {
  const data = await apiFetch<unknown>("/api/v1/users/me/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return myProfileSchema.parse(data);
}

export async function updateMyPrivacy(
  payload: PrivacySettingsDto
): Promise<PrivacySettingsDto> {
  const data = await apiFetch<unknown>("/api/v1/users/me/privacy", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return privacySettingsSchema.parse(data);
}

export async function uploadMyProfilePhoto(
  file: File
): Promise<{ avatarUrl: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const data = await apiFetch<unknown>("/api/v1/users/me/profile-photo", {
    method: "POST",
    body: formData,
  });
  return z.object({ avatarUrl: z.string() }).parse(data);
}

export async function selectMyAvatarPreset(
  presetId: string
): Promise<{ avatarUrl: string }> {
  const data = await apiFetch<unknown>("/api/v1/users/me/avatar-preset", {
    method: "PUT",
    body: JSON.stringify({ presetId }),
  });
  return z.object({ avatarUrl: z.string() }).parse(data);
}

export async function deleteMyProfilePhoto(): Promise<void> {
  await apiFetch<void>("/api/v1/users/me/profile-photo", { method: "DELETE" });
}

export async function replaceMyInterests(
  interestIds: string[]
): Promise<InterestDto[]> {
  const data = await apiFetch<unknown>("/api/v1/users/me/interests", {
    method: "PUT",
    body: JSON.stringify({ interestIds }),
  });
  return z.array(interestSchema).parse(data);
}

export async function fetchPublicProfile(
  userId: string
): Promise<PublicProfileResponse> {
  const data = await apiFetch<unknown>(`/api/v1/users/${userId}`, {
    cache: "no-store",
  });
  return publicProfileSchema.parse(data);
}

