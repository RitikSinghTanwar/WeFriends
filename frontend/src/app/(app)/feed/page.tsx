"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Newspaper,
  Send,
  Users,
  X,
} from "lucide-react";
import { PostCard } from "@/components/feed/post-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-auth";
import { ApiError, resolveBackendMediaUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  createPost,
  fetchFeed,
  uploadPostMedia,
  type PostVisibility,
  type UploadedPostMediaDto,
} from "@/services/feed";
import { useUiStore } from "@/store/ui-store";

export default function FeedPage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const { data: currentUser, isLoading: authLoading } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [scope, setScope] = useState<"ALL" | "FRIENDS">("ALL");
  const [page, setPage] = useState(0);
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<PostVisibility>("FRIENDS");
  const [uploadedMedia, setUploadedMedia] = useState<UploadedPostMediaDto[]>([]);

  const feedQuery = useQuery({
    queryKey: ["social-feed", scope, page],
    queryFn: () => fetchFeed({ scope, page, size: 15 }),
    enabled: isAuthenticated,
    refetchInterval: () => (useUiStore.getState().stompConnected ? false : 8000),
    retry: false,
  });

  const uploadMediaMutation = useMutation({
    mutationFn: uploadPostMedia,
    onSuccess: (uploaded) => {
      setUploadedMedia((prev) => [...prev.slice(0, 3), uploaded]);
    },
    onError: (err) => {
      pushToast({
        title: "Image upload failed",
        description:
          err instanceof ApiError
            ? err.message
            : "Please upload a valid PNG or JPEG image.",
        variant: "warning",
      });
    },
  });

  const createPostMutation = useMutation({
    mutationFn: () =>
      createPost({
        content,
        visibility,
        mediaKeys: uploadedMedia.map((m) => m.objectKey),
      }),
    onSuccess: async () => {
      setContent("");
      setUploadedMedia([]);
      setPage(0);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["social-feed"] }),
        queryClient.invalidateQueries({ queryKey: ["user-posts"] }),
      ]);
      pushToast({ title: "Post published", variant: "default" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not publish post",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  if (authLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-36" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-[var(--foreground)]">
          Social Feed
        </h1>
        <EmptyState
          icon={Newspaper}
          title="Sign in to view the feed"
          action={
            <Link href="/login" className={buttonVariants({ variant: "primary" })}>
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  const canPublish =
    (content.trim().length > 0 || uploadedMedia.length > 0) &&
    !createPostMutation.isPending &&
    !uploadMediaMutation.isPending;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[var(--foreground)] sm:text-2xl">
          Feed
        </h1>

        <div className="grid w-full grid-cols-2 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xs sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setScope("ALL");
              setPage(0);
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-medium transition sm:px-3.5 sm:text-xs",
              scope === "ALL"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            All Updates
          </button>
          <button
            type="button"
            onClick={() => {
              setScope("FRIENDS");
              setPage(0);
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-medium transition sm:px-3.5 sm:text-xs",
              scope === "FRIENDS"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            Friends Only
          </button>
        </div>
      </div>

      {/* Composer */}
      <Card className="space-y-3 p-4">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="What's happening nearby?"
          rows={3}
          maxLength={2000}
          className="w-full resize-none rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 text-sm text-[var(--foreground)] placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none"
        />

        {uploadedMedia.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {uploadedMedia.map((media) => {
              const src = resolveBackendMediaUrl(media.mediaUrl);
              return (
                <div key={media.objectKey} className="relative">
                  {src && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={src}
                      alt="Uploaded attachment"
                      className="h-20 w-20 rounded-xl border border-[var(--border)] object-cover"
                    />
                  )}
                  <button
                    type="button"
                    aria-label="Remove uploaded image"
                    onClick={() =>
                      setUploadedMedia((prev) =>
                        prev.filter((item) => item.objectKey !== media.objectKey)
                      )
                    }
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white shadow"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  uploadMediaMutation.mutate(file);
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadedMedia.length >= 4 || uploadMediaMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadMediaMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              Add Photo ({uploadedMedia.length}/4)
            </Button>

            <button
              type="button"
              onClick={() =>
                setVisibility((v) => (v === "FRIENDS" ? "PUBLIC" : "FRIENDS"))
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
            >
              {visibility === "FRIENDS" ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Friends Only
                </>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Public
                </>
              )}
            </button>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={!canPublish}
            onClick={() => createPostMutation.mutate()}
          >
            {createPostMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Post
          </Button>
        </div>
      </Card>

      {/* Feed List */}
      {feedQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : feedQuery.isError ? (
        <EmptyState
          icon={Newspaper}
          badge="Feed Error"
          title="Could not load posts"
          description={
            feedQuery.error instanceof ApiError
              ? feedQuery.error.message
              : "Please try again."
          }
          action={
            <Button type="button" onClick={() => void feedQuery.refetch()}>
              Retry
            </Button>
          }
        />
      ) : (feedQuery.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          icon={Newspaper}
          title={
            scope === "FRIENDS"
              ? "No friend posts yet"
              : "Your feed is quiet right now"
          }
          description="Share an update above or connect with people nearby in Discover."
          action={
            <Link
              href="/discover"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Explore Nearby
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {feedQuery.data?.items.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </Button>
            <span className="text-xs text-[var(--muted-foreground)]">
              Page {page + 1}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!feedQuery.data?.hasNext}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
