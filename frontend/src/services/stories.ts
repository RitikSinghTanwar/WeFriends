import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const storyItemSchema = z.object({
  id: z.string().uuid(),
  mediaUrl: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
  backgroundColor: z.string().nullable().optional(),
  createdAt: z.string(),
  expiresAt: z.string(),
  isOwner: z.boolean(),
});

export const storyTraySchema = z.object({
  userId: z.string().uuid(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  isMine: z.boolean(),
  latestCreatedAt: z.string(),
  stories: z.array(storyItemSchema),
});

export type StoryItemDto = z.infer<typeof storyItemSchema>;
export type StoryTrayDto = z.infer<typeof storyTraySchema>;

export async function fetchStoryTrays(): Promise<StoryTrayDto[]> {
  const data = await apiFetch<unknown>("/api/v1/stories", { cache: "no-store" });
  return z.array(storyTraySchema).parse(data);
}

export async function uploadStoryMedia(
  file: File
): Promise<{ objectKey: string; mediaUrl: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const data = await apiFetch<unknown>("/api/v1/stories/media", {
    method: "POST",
    body: formData,
  });
  return z
    .object({
      objectKey: z.string(),
      mediaUrl: z.string(),
    })
    .parse(data);
}

export async function createStory(payload: {
  mediaKey?: string | null;
  caption?: string | null;
  backgroundColor?: string | null;
}): Promise<StoryItemDto> {
  const data = await apiFetch<unknown>("/api/v1/stories", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return storyItemSchema.parse(data);
}

export async function deleteStory(storyId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/stories/${storyId}`, { method: "DELETE" });
}
