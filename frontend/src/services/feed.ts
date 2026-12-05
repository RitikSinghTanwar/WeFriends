import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const postVisibilitySchema = z.enum(["FRIENDS", "PUBLIC"]);
export const reactionTypeSchema = z.enum(["LIKE", "LOVE", "CELEBRATE"]);

export const postMediaItemSchema = z.object({
  id: z.string(),
  objectKey: z.string(),
  mediaUrl: z.string(),
  mediaType: z.string(),
  sortOrder: z.number(),
});

export const postAuthorSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  areaLabel: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
});

export const postViewSchema = z.object({
  id: z.string(),
  author: postAuthorSummarySchema,
  content: z.string().nullable().optional(),
  visibility: postVisibilitySchema,
  media: z.array(postMediaItemSchema),
  likeCount: z.number(),
  commentCount: z.number(),
  likedByMe: z.boolean(),
  myReactionType: z.string().nullable().optional(),
  isAuthor: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const feedPageResponseSchema = z.object({
  items: z.array(postViewSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
});

export const uploadedPostMediaSchema = z.object({
  objectKey: z.string(),
  mediaUrl: z.string(),
});

export const commentViewSchema = z.object({
  id: z.string(),
  postId: z.string(),
  authorId: z.string(),
  authorDisplayName: z.string(),
  authorAvatarUrl: z.string().nullable().optional(),
  body: z.string(),
  isAuthor: z.boolean(),
  createdAt: z.string(),
});

export const commentPageResponseSchema = z.object({
  items: z.array(commentViewSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
});

export const reactionSummarySchema = z.object({
  postId: z.string(),
  likedByMe: z.boolean(),
  myReactionType: reactionTypeSchema.nullable().optional(),
  likeCount: z.number(),
});

export type PostVisibility = z.infer<typeof postVisibilitySchema>;
export type ReactionType = z.infer<typeof reactionTypeSchema>;
export type PostViewDto = z.infer<typeof postViewSchema>;
export type FeedPageResponseDto = z.infer<typeof feedPageResponseSchema>;
export type UploadedPostMediaDto = z.infer<typeof uploadedPostMediaSchema>;
export type CommentViewDto = z.infer<typeof commentViewSchema>;
export type CommentPageResponseDto = z.infer<typeof commentPageResponseSchema>;
export type ReactionSummaryDto = z.infer<typeof reactionSummarySchema>;

export async function fetchFeed(params: {
  scope?: "ALL" | "FRIENDS";
  page?: number;
  size?: number;
}): Promise<FeedPageResponseDto> {
  const sp = new URLSearchParams();
  if (params.scope) sp.set("scope", params.scope);
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.size !== undefined) sp.set("size", String(params.size));
  const data = await apiFetch<unknown>(`/api/v1/posts?${sp.toString()}`, {
    cache: "no-store",
  });
  return feedPageResponseSchema.parse(data);
}

export async function fetchUserPosts(
  userId: string,
  page = 0,
  size = 10
): Promise<FeedPageResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/users/${userId}/posts?page=${page}&size=${size}`,
    { cache: "no-store" }
  );
  return feedPageResponseSchema.parse(data);
}

export async function uploadPostMedia(
  file: File
): Promise<UploadedPostMediaDto> {
  const formData = new FormData();
  formData.append("file", file);
  const data = await apiFetch<unknown>("/api/v1/posts/media", {
    method: "POST",
    body: formData,
  });
  return uploadedPostMediaSchema.parse(data);
}

export async function createPost(payload: {
  content?: string | null;
  visibility: PostVisibility;
  mediaKeys?: string[];
}): Promise<PostViewDto> {
  const data = await apiFetch<unknown>("/api/v1/posts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return postViewSchema.parse(data);
}

export async function updatePost(
  postId: string,
  payload: { content?: string | null; visibility: PostVisibility }
): Promise<PostViewDto> {
  const data = await apiFetch<unknown>(`/api/v1/posts/${postId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return postViewSchema.parse(data);
}

export async function deletePost(postId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/posts/${postId}`, {
    method: "DELETE",
  });
}

export async function fetchComments(
  postId: string,
  page = 0,
  size = 20
): Promise<CommentPageResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/posts/${postId}/comments?page=${page}&size=${size}`,
    { cache: "no-store" }
  );
  return commentPageResponseSchema.parse(data);
}

export async function addComment(
  postId: string,
  body: string
): Promise<CommentViewDto> {
  const data = await apiFetch<unknown>(`/api/v1/posts/${postId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
  return commentViewSchema.parse(data);
}

export async function deleteComment(
  postId: string,
  commentId: string
): Promise<void> {
  await apiFetch<void>(`/api/v1/posts/${postId}/comments/${commentId}`, {
    method: "DELETE",
  });
}

export async function togglePostReaction(
  postId: string,
  reactionType: ReactionType = "LIKE"
): Promise<ReactionSummaryDto> {
  const data = await apiFetch<unknown>(`/api/v1/posts/${postId}/reactions`, {
    method: "POST",
    body: JSON.stringify({ reactionType }),
  });
  return reactionSummarySchema.parse(data);
}
