import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:8080";

export const messageStatusSchema = z.enum(["SENT", "DELIVERED", "READ"]);

export const chatPeerSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  online: z.boolean(),
});

export const replyPreviewSchema = z.object({
  messageId: z.string(),
  senderId: z.string(),
  body: z.string(),
});

export const MESSAGE_REACTION_EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "🙏"] as const;

export const messageReactionBadgeSchema = z.object({
  emoji: z.string(),
  count: z.number(),
  reactedByViewer: z.boolean(),
  reactorIds: z.array(z.string()).default([]),
});

export const groupManageModeSchema = z.enum(["ADMIN_ONLY", "ANYONE"]);
export const groupMemberRoleSchema = z.enum(["ADMIN", "MEMBER"]);
export const messageTypeSchema = z.enum([
  "TEXT",
  "POLL",
  "STICKER",
  "IMAGE",
  "DOCUMENT",
  "LOCATION",
  "DOODLE",
  "DELETED",
]);

export const stickerProviderSchema = z.enum(["LOTTIE", "OPEN_PEEPS", "KLIPY"]);

export const stickerPayloadSchema = z.object({
  provider: stickerProviderSchema,
  stickerId: z.string(),
  stickerUrl: z.string().nullable().optional(),
  animated: z.boolean().default(false),
});

export const attachmentViewSchema = z.object({
  mediaUrl: z.string().nullable().optional(),
  fileName: z.string().nullable().optional(),
  mimeType: z.string().nullable().optional(),
  sizeBytes: z.number().nullable().optional(),
  viewOnce: z.boolean().default(false),
  viewedAt: z.string().nullable().optional(),
  viewedByUserId: z.string().nullable().optional(),
});

export const locationShareViewSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  label: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
  expired: z.boolean().default(false),
});

export const klipyStickerItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  previewUrl: z.string().nullable().optional(),
  animated: z.boolean().default(true),
});

export const klipyStickerSearchResponseSchema = z.object({
  configured: z.boolean(),
  items: z.array(klipyStickerItemSchema),
  hasNext: z.boolean().default(false),
});

export const pollOptionViewSchema = z.object({
  id: z.string(),
  optionText: z.string(),
  voteCount: z.number(),
  votedByViewer: z.boolean(),
  voterIds: z.array(z.string()).default([]),
});

export const pollViewSchema = z.object({
  id: z.string(),
  question: z.string(),
  allowMultiple: z.boolean(),
  closed: z.boolean(),
  totalVotes: z.number(),
  createdByUserId: z.string(),
  options: z.array(pollOptionViewSchema),
});

export const groupMemberSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  online: z.boolean(),
  role: groupMemberRoleSchema,
  creator: z.boolean().default(false),
});

export const messageViewSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  senderId: z.string(),
  body: z.string(),
  status: messageStatusSchema,
  deliveredAt: z.string().nullable().optional(),
  readAt: z.string().nullable().optional(),
  createdAt: z.string(),
  replyTo: replyPreviewSchema.nullable().optional(),
  reactions: z.array(messageReactionBadgeSchema).default([]),
  senderDisplayName: z.string().nullable().optional(),
  senderAvatarUrl: z.string().nullable().optional(),
  messageType: messageTypeSchema.default("TEXT"),
  poll: pollViewSchema.nullable().optional(),
  sticker: stickerPayloadSchema.nullable().optional(),
  attachment: attachmentViewSchema.nullable().optional(),
  location: locationShareViewSchema.nullable().optional(),
  deleted: z.boolean().default(false),
});

export const viewOncePhotoResponseSchema = z.object({
  message: messageViewSchema,
  dataUrl: z.string(),
  mimeType: z.string(),
});

export const conversationRequestStatusSchema = z.enum([
  "ACCEPTED",
  "PENDING",
  "REJECTED",
]);

export const conversationTypeSchema = z.enum(["DIRECT", "GROUP"]);

export const conversationSummarySchema = z.object({
  id: z.string(),
  peer: chatPeerSummarySchema,
  lastMessagePreview: z.string().nullable().optional(),
  lastMessageAt: z.string().nullable().optional(),
  unreadCount: z.number(),
  requestStatus: conversationRequestStatusSchema.default("ACCEPTED"),
  requestedByUserId: z.string().nullable().optional(),
  type: conversationTypeSchema.default("DIRECT"),
  title: z.string().nullable().optional(),
  memberCount: z.number().default(2),
  members: z.array(chatPeerSummarySchema).default([]),
  avatarUrl: z.string().nullable().optional(),
  manageMode: groupManageModeSchema.nullable().optional(),
  viewerRole: groupMemberRoleSchema.nullable().optional(),
  groupMembers: z.array(groupMemberSummarySchema).default([]),
});

export const messagePageResponseSchema = z.object({
  items: z.array(messageViewSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
});

export const chatStreamEventSchema = z.object({
  eventType: z.enum([
    "MESSAGE",
    "REACTION",
    "POLL_UPDATED",
    "MESSAGE_UPDATED",
    "MESSAGE_DELETED",
    "GROUP_UPDATED",
    "TYPING",
    "DELIVERED",
    "READ",
    "REQUEST_ACCEPTED",
    "REQUEST_REJECTED",
  ]),
  conversationId: z.string(),
  actorId: z.string(),
  message: messageViewSchema.nullable().optional(),
  typing: z.boolean().nullable().optional(),
  timestamp: z.string(),
});

export const chatErrorEventSchema = z.object({
  conversationId: z.string().nullable().optional(),
  code: z.string(),
  message: z.string(),
  timestamp: z.string(),
});

export const callMediaTypeSchema = z.enum(["AUDIO", "VIDEO"]);
export const callSignalTypeSchema = z.enum([
  "OFFER",
  "RINGING",
  "ANSWER",
  "ICE_CANDIDATE",
  "DECLINE",
  "BUSY",
  "HANGUP",
  "CAMERA_OFF",
  "CAMERA_ON",
]);

export const callSignalEventSchema = z.object({
  callId: z.string(),
  conversationId: z.string(),
  actorId: z.string(),
  actorDisplayName: z.string(),
  actorAvatarUrl: z.string().nullable().optional(),
  signalType: callSignalTypeSchema,
  mediaType: callMediaTypeSchema.nullable().optional(),
  sdp: z.string().nullable().optional(),
  candidate: z.string().nullable().optional(),
  timestamp: z.string(),
});

export const iceServersResponseSchema = z.object({
  iceServers: z.array(
    z.object({
      urls: z.array(z.string()),
      username: z.string().nullable().optional(),
      credential: z.string().nullable().optional(),
    })
  ),
});

export type MessageStatus = z.infer<typeof messageStatusSchema>;
export type GroupManageMode = z.infer<typeof groupManageModeSchema>;
export type GroupMemberRole = z.infer<typeof groupMemberRoleSchema>;
export type MessageType = z.infer<typeof messageTypeSchema>;
export type PollOptionViewDto = z.infer<typeof pollOptionViewSchema>;
export type PollViewDto = z.infer<typeof pollViewSchema>;
export type StickerProvider = z.infer<typeof stickerProviderSchema>;
export type StickerPayloadDto = z.infer<typeof stickerPayloadSchema>;
export type AttachmentViewDto = z.infer<typeof attachmentViewSchema>;
export type LocationShareViewDto = z.infer<typeof locationShareViewSchema>;
export type KlipyStickerItemDto = z.infer<typeof klipyStickerItemSchema>;
export type KlipyStickerSearchResponseDto = z.infer<
  typeof klipyStickerSearchResponseSchema
>;
export type ViewOncePhotoResponseDto = z.infer<typeof viewOncePhotoResponseSchema>;
export type GroupMemberSummaryDto = z.infer<typeof groupMemberSummarySchema>;
export type ChatPeerSummaryDto = z.infer<typeof chatPeerSummarySchema>;
export type ReplyPreviewDto = z.infer<typeof replyPreviewSchema>;
export type MessageViewDto = z.infer<typeof messageViewSchema>;
export type ConversationRequestStatus = z.infer<
  typeof conversationRequestStatusSchema
>;
export type ConversationSummaryDto = z.infer<typeof conversationSummarySchema>;
export type MessagePageResponseDto = z.infer<typeof messagePageResponseSchema>;
export type ChatStreamEventDto = z.infer<typeof chatStreamEventSchema>;
export type ChatErrorEventDto = z.infer<typeof chatErrorEventSchema>;
export type CallMediaType = z.infer<typeof callMediaTypeSchema>;
export type CallSignalType = z.infer<typeof callSignalTypeSchema>;
export type CallSignalEventDto = z.infer<typeof callSignalEventSchema>;

export function getChatWebSocketUrl(): string {
  const url = new URL(API_BASE_URL);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws";
  return url.toString();
}

export async function fetchConversations(): Promise<ConversationSummaryDto[]> {
  const data = await apiFetch<unknown>("/api/v1/conversations", {
    cache: "no-store",
  });
  return z.array(conversationSummarySchema).parse(data);
}

export async function fetchTotalUnreadCount(): Promise<number> {
  const data = await apiFetch<unknown>("/api/v1/conversations/unread-count", {
    cache: "no-store",
  });
  return z.object({ unreadCount: z.number() }).parse(data).unreadCount;
}

export async function startOrGetConversation(
  targetUserId: string
): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>("/api/v1/conversations", {
    method: "POST",
    body: JSON.stringify({ targetUserId }),
  });
  return conversationSummarySchema.parse(data);
}

export function upsertConversationInCache(
  queryClient: QueryClient,
  conversation: ConversationSummaryDto
): void {
  queryClient.setQueryData<ConversationSummaryDto[]>(
    ["conversations"],
    (prev) => {
      if (!prev) return [conversation];
      const exists = prev.some((item) => item.id === conversation.id);
      if (exists) {
        return prev.map((item) =>
          item.id === conversation.id ? conversation : item
        );
      }
      return [conversation, ...prev];
    }
  );
  void queryClient.invalidateQueries({ queryKey: ["conversations"] });
}

export async function createGroupConversation(payload: {
  title: string;
  memberIds: string[];
  manageMode?: GroupManageMode;
  avatarPresetId?: string | null;
}): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>("/api/v1/conversations/groups", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return conversationSummarySchema.parse(data);
}

export async function updateGroupSettings(
  conversationId: string,
  payload: {
    title?: string;
    manageMode?: GroupManageMode;
  }
): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/group`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  return conversationSummarySchema.parse(data);
}

export async function uploadGroupPhoto(
  conversationId: string,
  file: File
): Promise<ConversationSummaryDto> {
  const formData = new FormData();
  formData.append("file", file);
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/group/photo`,
    {
      method: "POST",
      body: formData,
    }
  );
  return conversationSummarySchema.parse(data);
}

export async function selectGroupAvatarPreset(
  conversationId: string,
  presetId: string
): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/group/avatar-preset`,
    {
      method: "PUT",
      body: JSON.stringify({ presetId }),
    }
  );
  return conversationSummarySchema.parse(data);
}

export async function deleteGroupPhoto(
  conversationId: string
): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/group/photo`,
    {
      method: "DELETE",
    }
  );
  return conversationSummarySchema.parse(data);
}

export async function addGroupMembers(
  conversationId: string,
  memberIds: string[]
): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/group/members`,
    {
      method: "POST",
      body: JSON.stringify({ memberIds }),
    }
  );
  return conversationSummarySchema.parse(data);
}

export async function removeGroupMember(
  conversationId: string,
  memberId: string
): Promise<void> {
  await apiFetch<void>(
    `/api/v1/conversations/${conversationId}/group/members/${memberId}`,
    {
      method: "DELETE",
    }
  );
}

export async function updateGroupMemberRole(
  conversationId: string,
  memberId: string,
  role: GroupMemberRole
): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/group/members/${memberId}/role`,
    {
      method: "PUT",
      body: JSON.stringify({ role }),
    }
  );
  return conversationSummarySchema.parse(data);
}

export async function createChatPoll(
  conversationId: string,
  payload: {
    question: string;
    options: string[];
    allowMultiple: boolean;
  }
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/polls`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return messageViewSchema.parse(data);
}

export async function voteChatPoll(
  conversationId: string,
  pollId: string,
  optionId: string
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/polls/${pollId}/vote`,
    {
      method: "POST",
      body: JSON.stringify({ optionId }),
    }
  );
  return messageViewSchema.parse(data);
}

export async function fetchConversationMessages(
  conversationId: string,
  page = 0,
  size = 30
): Promise<MessagePageResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/messages?page=${page}&size=${size}`,
    { cache: "no-store" }
  );
  return messagePageResponseSchema.parse(data);
}

export async function sendRestMessage(
  conversationId: string,
  body: string,
  replyToMessageId?: string | null
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify(
        replyToMessageId ? { body, replyToMessageId } : { body }
      ),
    }
  );
  return messageViewSchema.parse(data);
}

export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: string
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/reactions`,
    {
      method: "POST",
      body: JSON.stringify({ emoji }),
    }
  );
  return messageViewSchema.parse(data);
}

export async function markConversationDelivered(
  conversationId: string
): Promise<void> {
  await apiFetch<void>(`/api/v1/conversations/${conversationId}/delivered`, {
    method: "POST",
  });
}

export async function markConversationRead(
  conversationId: string
): Promise<void> {
  await apiFetch<void>(`/api/v1/conversations/${conversationId}/read`, {
    method: "POST",
  });
}

export async function acceptMessageRequest(
  conversationId: string
): Promise<ConversationSummaryDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/accept`,
    {
      method: "POST",
    }
  );
  return conversationSummarySchema.parse(data);
}

export async function rejectMessageRequest(
  conversationId: string
): Promise<void> {
  await apiFetch<void>(`/api/v1/conversations/${conversationId}/reject`, {
    method: "POST",
  });
}

export async function sendTypingSignal(
  conversationId: string,
  typing: boolean
): Promise<void> {
  await apiFetch<void>(`/api/v1/conversations/${conversationId}/typing`, {
    method: "POST",
    body: JSON.stringify({ typing }),
  });
}

export interface CallSignalPayload {
  callId: string;
  signalType: CallSignalType;
  mediaType?: CallMediaType;
  sdp?: string | null;
  candidate?: string | null;
}

export async function sendCallSignalRest(
  conversationId: string,
  payload: CallSignalPayload
): Promise<void> {
  await apiFetch<void>(`/api/v1/conversations/${conversationId}/call`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export const MAX_CHAT_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export async function deleteChatMessage(
  conversationId: string,
  messageId: string
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/messages/${messageId}`,
    {
      method: "DELETE",
    }
  );
  return messageViewSchema.parse(data);
}

export async function sendChatSticker(
  conversationId: string,
  payload: {
    provider: StickerProvider;
    stickerId: string;
    stickerUrl?: string | null;
    animated: boolean;
  }
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/stickers`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return messageViewSchema.parse(data);
}

export async function sendChatAttachment(
  conversationId: string,
  file: File,
  options: {
    imageOnly: boolean;
    viewOnce?: boolean;
    caption?: string;
  }
): Promise<MessageViewDto> {
  const formData = new FormData();
  formData.append("file", file);
  const params = new URLSearchParams({
    imageOnly: String(options.imageOnly),
    viewOnce: String(Boolean(options.viewOnce)),
  });
  if (options.caption?.trim()) {
    params.set("caption", options.caption.trim());
  }
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/attachments?${params.toString()}`,
    {
      method: "POST",
      body: formData,
    }
  );
  return messageViewSchema.parse(data);
}

export async function openViewOncePhoto(
  conversationId: string,
  messageId: string
): Promise<ViewOncePhotoResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/view-once`,
    {
      method: "POST",
    }
  );
  return viewOncePhotoResponseSchema.parse(data);
}

export async function shareLiveLocation(
  conversationId: string,
  payload: {
    latitude: number;
    longitude: number;
    label?: string;
    durationMinutes: number;
  }
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/location`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return messageViewSchema.parse(data);
}

export async function updateLiveLocation(
  conversationId: string,
  messageId: string,
  payload: {
    latitude?: number;
    longitude?: number;
    stopSharing?: boolean;
  }
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/location/${messageId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  return messageViewSchema.parse(data);
}

export async function fetchKlipyStickers(
  query = "",
  page = 1,
  perPage = 24
): Promise<KlipyStickerSearchResponseDto> {
  const params = new URLSearchParams({
    page: String(page),
    perPage: String(perPage),
  });
  if (query.trim()) {
    params.set("q", query.trim());
  }
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/stickers/klipy?${params.toString()}`,
    { cache: "no-store" }
  );
  return klipyStickerSearchResponseSchema.parse(data);
}

export async function fetchCallIceServers(): Promise<RTCIceServer[]> {
  const data = await apiFetch<unknown>("/api/v1/conversations/ice-servers", {
    cache: "no-store",
  });
  const parsed = iceServersResponseSchema.parse(data);
  return parsed.iceServers.map((entry) => {
    const server: RTCIceServer = { urls: entry.urls };
    if (entry.username) server.username = entry.username;
    if (entry.credential) server.credential = entry.credential;
    return server;
  });
}

export const safeSpotSuggestionSchema = z.object({
  name: z.string(),
  category: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  addressLabel: z.string(),
  distanceLabel: z.string(),
});

export const safeSpotsResponseSchema = z.object({
  midpointLatitude: z.number(),
  midpointLongitude: z.number(),
  suggestions: z.array(safeSpotSuggestionSchema),
});

export type SafeSpotSuggestionDto = z.infer<typeof safeSpotSuggestionSchema>;
export type SafeSpotsResponseDto = z.infer<typeof safeSpotsResponseSchema>;

export async function sendDoodleMessage(
  conversationId: string,
  doodlePayload: string
): Promise<MessageViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/doodles`,
    {
      method: "POST",
      body: JSON.stringify({ doodlePayload }),
    }
  );
  return messageViewSchema.parse(data);
}

export async function fetchSafeSpotSuggestions(
  conversationId: string
): Promise<SafeSpotsResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/conversations/${conversationId}/safe-spots`,
    { method: "POST" }
  );
  return safeSpotsResponseSchema.parse(data);
}
