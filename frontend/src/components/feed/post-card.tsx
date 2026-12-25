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
  MoreVertical,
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
import { ApiError, resolveBackendMediaUrl, userProfileHref } from "@/lib/api-client";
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
  const [menuOpen, setMenuOpen] = useState(false);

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

  return (
    <Card className="space-y-3 p-4">
      {/* Author row */}
      <div className="flex items-start gap-3">
        <Avatar
          userId={post.author.userId}
          src={post.author.avatarUrl}
          name={post.author.displayName}
          gender={post.author.gender}
          className="h-10 w-10 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                href={userProfileHref(post.author.userId)}
                className="block truncate font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
              >
                {post.author.displayName}
              </Link>
              <div className="flex flex-wrap items-center gap-1 text-xs text-[var(--muted-foreground)]">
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

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-1">
              <Badge variant="outline" className="px-2 py-0.5 text-[10px]">
                {post.visibility === "FRIENDS" ? (
                  <><Lock className="h-2.5 w-2.5" />Friends</>
                ) : (
                  <><Globe className="h-2.5 w-2.5" />Public</>
                )}
              </Badge>

              {post.isAuthor ? (
                <div className="relative">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Post options"
                    aria-expanded={menuOpen}
                    className="h-7 w-7 rounded-full p-0"
                    onClick={() => setMenuOpen((v) => !v)}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                  {menuOpen && (
                    <div className="absolute right-0 top-8 z-20 min-w-[140px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setEditContent(post.content ?? "");
                          setEditVisibility(post.visibility);
                          setEditOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit post
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setConfirmDeleteOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete post
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Report post"
                  className="h-7 w-7 p-0"
                  onClick={() => setReportOpen(true)}
                >
                  <Flag className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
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
              {commentsQuery.data?.items.map((comment) => (
                <div
                  key={comment.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-[var(--surface)] p-2.5 shadow-2xs"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <Avatar
                      userId={comment.authorId}
                      src={comment.authorAvatarUrl}
                      name={comment.authorDisplayName}
                      className="h-7 w-7 text-[10px]"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={userProfileHref(comment.authorId)}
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
                      className="rounded-full p-1 text-slate-400 transition hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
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
              className="h-9 rounded-full bg-[var(--surface)] text-xs"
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
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <select
              value={editVisibility}
              onChange={(e) =>
                setEditVisibility(e.target.value as PostVisibility)
              }
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)]"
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
