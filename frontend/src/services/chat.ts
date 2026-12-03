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
  online: z.boolean(),
});

export const replyPreviewSchema = z.object({
  messageId: z.string(),
  senderId: z.string(),
  body: z.string(),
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
});

export const conversationSummarySchema = z.object({
  id: z.string(),
  peer: chatPeerSummarySchema,
  lastMessagePreview: z.string().nullable().optional(),
  lastMessageAt: z.string().nullable().optional(),
  unreadCount: z.number(),
});

export const messagePageResponseSchema = z.object({
  items: z.array(messageViewSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
});

export const chatStreamEventSchema = z.object({
  eventType: z.enum(["MESSAGE", "TYPING", "DELIVERED", "READ"]),
  conversationId: z.string(),
  actorId: z.string(),
  message: messageViewSchema.nullable().optional(),
  typing: z.boolean().nullable().optional(),
  timestamp: z.string(),
});

export type MessageStatus = z.infer<typeof messageStatusSchema>;
export type ChatPeerSummaryDto = z.infer<typeof chatPeerSummarySchema>;
export type ReplyPreviewDto = z.infer<typeof replyPreviewSchema>;
export type MessageViewDto = z.infer<typeof messageViewSchema>;
export type ConversationSummaryDto = z.infer<typeof conversationSummarySchema>;
export type MessagePageResponseDto = z.infer<typeof messagePageResponseSchema>;
export type ChatStreamEventDto = z.infer<typeof chatStreamEventSchema>;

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

export async function sendTypingSignal(
  conversationId: string,
  typing: boolean
): Promise<void> {
  await apiFetch<void>(`/api/v1/conversations/${conversationId}/typing`, {
    method: "POST",
    body: JSON.stringify({ typing }),
  });
}
