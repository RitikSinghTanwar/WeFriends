"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Edit3,
  Flag,
  Globe,
  Heart,
  Lock,
  MessageSquare,
  Send,
  Trash2,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { ReportModal } from "@/components/safety/report-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, resolveBackendMediaUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  addComment,
  deleteComment,
  deletePost,
  fetchComments,
  togglePostReaction,
  updatePost,
  type PostViewDto,
  type PostVisibility,
} from "@/services/feed";
import { useUiStore } from "@/store/ui-store";

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

export function PostCard({ post }: { post: PostViewDto }) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editContent, setEditContent] = useState(post.content ?? "");
  const [editVisibility, setEditVisibility] = useState<PostVisibility>(
    post.visibility
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const commentsQuery = useQuery({
    queryKey: ["post-comments", post.id],
    queryFn: () => fetchComments(post.id),
    enabled: commentsOpen,
    retry: false,
  });

  const invalidateFeed = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["social-feed"] }),
      queryClient.invalidateQueries({ queryKey: ["user-posts"] }),
    ]);
  };

  const reactionMutation = useMutation({
    mutationFn: () => togglePostReaction(post.id, "LIKE"),
    onSuccess: async () => {
      await invalidateFeed();
    },
    onError: (err) => {
      pushToast({
        title: "Could not update reaction",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const commentMutation = useMutation({
    mutationFn: (body: string) => addComment(post.id, body),
    onSuccess: async () => {
      setCommentText("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["post-comments", post.id] }),
        invalidateFeed(),
      ]);
    },
    onError: (err) => {
      pushToast({
        title: "Could not post comment",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => deleteComment(post.id, commentId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["post-comments", post.id] }),
        invalidateFeed(),
      ]);
      pushToast({ title: "Comment deleted", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not delete comment",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const updatePostMutation = useMutation({
    mutationFn: () =>
      updatePost(post.id, {
        content: editContent,
        visibility: editVisibility,
      }),
    onSuccess: async () => {
      setEditOpen(false);
      await invalidateFeed();
      pushToast({ title: "Post updated", variant: "default" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not update post",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const deletePostMutation = useMutation({
    mutationFn: () => deletePost(post.id),
    onSuccess: async () => {
      setConfirmDeleteOpen(false);
      await invalidateFeed();
      pushToast({ title: "Post deleted", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not delete post",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const authorAvatar = resolveBackendMediaUrl(post.author.avatarUrl);

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {authorAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={authorAvatar}
              alt={post.author.displayName}
              className="h-11 w-11 rounded-full object-cover ring-2 ring-white"
            />
          ) : (
            <Avatar name={post.author.displayName} className="h-11 w-11" />
          )}
          <div>
            <Link
              href={`/users/${post.author.userId}`}
              className="font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
            >
              {post.author.displayName}
            </Link>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <span>{formatRelativeTime(post.createdAt)}</span>
              {(post.author.areaLabel || post.author.city) && (
                <span>
                  ·{" "}
                  {[post.author.areaLabel, post.author.city]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="px-2.5 py-0.5 text-[11px]">
            {post.visibility === "FRIENDS" ? (
              <>
                <Lock className="h-3 w-3" />
                Friends
              </>
            ) : (
              <>
                <Globe className="h-3 w-3" />
                Public
              </>
            )}
          </Badge>

          {post.isAuthor ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Edit post"
                onClick={() => {
                  setEditContent(post.content ?? "");
                  setEditVisibility(post.visibility);
                  setEditOpen(true);
                }}
              >
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Delete post"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Report post"
              onClick={() => setReportOpen(true)}
            >
              <Flag className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {post.content && (
        <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--foreground)]">
          {post.content}
        </p>
      )}

      {post.media.length > 0 && (
        <div
          className={cn(
            "grid gap-2",
            post.media.length === 1 ? "grid-cols-1" : "grid-cols-2"
          )}
        >
          {post.media.map((item) => {
            const src = resolveBackendMediaUrl(item.mediaUrl);
            if (!src) return null;
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={item.id}
                src={src}
                alt="Post attachment"
                className="max-h-80 w-full rounded-2xl border border-[var(--border)] object-cover"
              />
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-3 border-t border-[var(--border)]/60 pt-3">
        <Button
          type="button"
          variant={post.likedByMe ? "secondary" : "ghost"}
          size="sm"
          disabled={reactionMutation.isPending}
          onClick={() => reactionMutation.mutate()}
        >
          <Heart
            className={cn(
              "h-4 w-4",
              post.likedByMe && "fill-[var(--primary)] text-[var(--primary)]"
            )}
          />
          {post.likeCount} {post.likeCount === 1 ? "Like" : "Likes"}
        </Button>

        <Button
          type="button"
          variant={commentsOpen ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setCommentsOpen((open) => !open)}
        >
          <MessageSquare className="h-4 w-4" />
          {post.commentCount}{" "}
          {post.commentCount === 1 ? "Comment" : "Comments"}
        </Button>
      </div>

      {commentsOpen && (
        <div className="space-y-3 rounded-2xl bg-[var(--surface-muted)]/40 p-3.5">
          {commentsQuery.isLoading ? (
            <Skeleton className="h-14" />
          ) : commentsQuery.isError ? (
            <p className="text-xs text-rose-600">Could not load comments.</p>
          ) : (commentsQuery.data?.items.length ?? 0) === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              No comments yet. Start the conversation.
            </p>
          ) : (
            <div className="space-y-2.5">
              {commentsQuery.data?.items.map((comment) => {
                const cAvatar = resolveBackendMediaUrl(comment.authorAvatarUrl);
                return (
                  <div
                    key={comment.id}
                    className="flex items-start justify-between gap-2 rounded-xl bg-white p-2.5 shadow-2xs"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {cAvatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cAvatar}
                          alt={comment.authorDisplayName}
                          className="h-7 w-7 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <Avatar
                          name={comment.authorDisplayName}
                          className="h-7 w-7 text-[10px]"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/users/${comment.authorId}`}
                            className="text-xs font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                          >
                            {comment.authorDisplayName}
                          </Link>
                          <span className="text-[11px] text-[var(--muted-foreground)]">
                            {formatRelativeTime(comment.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--foreground)]">
                          {comment.body}
                        </p>
                      </div>
                    </div>

                    {comment.isAuthor && (
                      <button
                        type="button"
                        aria-label="Delete comment"
                        disabled={deleteCommentMutation.isPending}
                        onClick={() => deleteCommentMutation.mutate(comment.id)}
                        className="rounded-full p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!commentText.trim()) return;
              commentMutation.mutate(commentText.trim());
            }}
          >
            <Input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment..."
              maxLength={1000}
              className="h-9 rounded-full bg-white text-xs"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!commentText.trim() || commentMutation.isPending}
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Post"
      >
        <div className="space-y-4">
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={4}
            maxLength={2000}
            className="w-full rounded-2xl border border-[var(--border)] bg-white p-3 text-sm focus:border-[var(--primary)] focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <select
              value={editVisibility}
              onChange={(e) =>
                setEditVisibility(e.target.value as PostVisibility)
              }
              className="rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-medium"
            >
              <option value="FRIENDS">Friends Only</option>
              <option value="PUBLIC">Public</option>
            </select>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={updatePostMutation.isPending}
                onClick={() => updatePostMutation.mutate()}
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete post?"
        description="This post and its comments will be removed from the feed."
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDeleteOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deletePostMutation.isPending}
            onClick={() => deletePostMutation.mutate()}
          >
            Delete
          </Button>
        </div>
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="POST"
        targetId={post.id}
        title="Report Post"
      />
    </Card>
  );
}
