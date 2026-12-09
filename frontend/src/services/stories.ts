import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const STORY_REACTION_EMOJIS = ["❤️", "🔥", "😂", "😮", "👏"] as const;

export const reactionBadgeSchema = z.object({
  emoji: z.string(),
  count: z.number(),
  reactedByViewer: z.boolean(),
  reactorIds: z.array(z.string()).default([]),
});

export const storyItemSchema = z.object({
  id: z.string().uuid(),
  mediaUrl: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
  backgroundColor: z.string().nullable().optional(),
  createdAt: z.string(),
  expiresAt: z.string(),
  isOwner: z.boolean(),
  reactions: z.array(reactionBadgeSchema).default([]),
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

export type ReactionBadgeDto = z.infer<typeof reactionBadgeSchema>;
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

export async function toggleStoryReaction(
  storyId: string,
  emoji: string
): Promise<StoryItemDto> {
  const data = await apiFetch<unknown>(`/api/v1/stories/${storyId}/reactions`, {
    method: "POST",
    body: JSON.stringify({ emoji }),
  });
  return storyItemSchema.parse(data);
}

export async function deleteStory(storyId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/stories/${storyId}`, { method: "DELETE" });
}

export const STORY_REPLY_PREFIX = "📖 Story reply";

export function formatStoryReplyMessage(
  caption: string | null | undefined,
  replyText: string
): string {
  const snippet = caption?.trim()
    ? `"${caption.trim().slice(0, 60)}${caption.trim().length > 60 ? "…" : ""}"`
    : "Photo story";
  return `${STORY_REPLY_PREFIX} (${snippet}): ${replyText.trim()}`;
}
