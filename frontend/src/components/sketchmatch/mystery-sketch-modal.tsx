"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Brush,
  Clock,
  Heart,
  Highlighter,
  MapPin,
  MessageCircle,
  PenTool,
  RefreshCw,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { AvatarMakeoverModal } from "@/components/doodle/avatar-makeover-modal";
import {
  type DoodleStroke,
  parseDoodlePayload,
} from "@/components/doodle/doodle-canvas-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ApiError, userProfileHref } from "@/lib/api-client";
import {
  DOODLE_BRUSH_SIZES,
  DOODLE_PALETTE,
  DOODLE_STAMPS,
  type DoodleStampId,
  buildStampStrokes,
  renderVectorStrokes,
} from "@/lib/doodle-tools";
import { cn } from "@/lib/utils";
import { sendFriendRequest } from "@/services/friendship";
import { sendAvatarMakeover } from "@/services/makeovers";
import {
  appendSketchMatchStroke,
  completeSketchMatchDrawing,
  fetchCurrentSketchMatch,
  joinSketchMatchQueue,
  leaveSketchMatch,
  type MysterySketchViewDto,
  voteSketchMatchReveal,
} from "@/services/sketch-match";
import { useSketchMatchStore } from "@/store/sketch-match-store";
import { useUiStore } from "@/store/ui-store";

const SKETCH_WIDTH = 480;
const SKETCH_HEIGHT = 340;

interface PendingStroke {
  sessionId: string;
  baseCount: number;
  stroke: DoodleStroke;
}

export function MysterySketchModal({
  open,
  onClose,
  radiusKm,
}: {
  open: boolean;
  onClose: () => void;
  radiusKm: number;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const storeSession = useSketchMatchStore((s) => s.session);
  const setStoreSession = useSketchMatchStore((s) => s.setSession);
  const stompSender = useSketchMatchStore((s) => s.stompSender);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activeStrokeRef = useRef<DoodleStroke | null>(null);
  const stampCountRef = useRef(0);

  const [selectedColor, setSelectedColor] = useState<string>(
    DOODLE_PALETTE[0].value
  );
  const [brushSize, setBrushSize] = useState<number>(
    DOODLE_BRUSH_SIZES[1].size
  );
  const [highlighter, setHighlighter] = useState(false);
  const [pendingStrokes, setPendingStrokes] = useState<PendingStroke[]>([]);
  const [countdownState, setCountdownState] = useState<{
    sessionId: string;
    seconds: number;
  } | null>(null);
  const [revealedSessionId, setRevealedSessionId] = useState<string | null>(
    null
  );
  const [friendSentUserId, setFriendSentUserId] = useState<string | null>(null);
  const [makeoverModalOpen, setMakeoverModalOpen] = useState(false);
  const completionTriggeredRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetchCurrentSketchMatch()
      .then((current) => {
        if (active && current) {
          setStoreSession(current);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, setStoreSession]);

  useEffect(() => {
    if (!open || !storeSession) return;
    if (
      storeSession.status !== "WAITING" &&
      storeSession.status !== "DRAWING" &&
      storeSession.status !== "VOTING"
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      fetchCurrentSketchMatch()
        .then((fresh) => {
          if (fresh && fresh.id === storeSession.id) {
            setStoreSession(fresh);
          }
        })
        .catch(() => undefined);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [open, storeSession, setStoreSession]);

  useEffect(() => {
    if (storeSession?.status !== "REVEALED") return;
    const t = window.setTimeout(() => setRevealedSessionId(storeSession.id), 120);
    return () => window.clearTimeout(t);
  }, [storeSession?.id, storeSession?.status]);

  useEffect(() => {
    if (
      !open ||
      storeSession?.status !== "DRAWING" ||
      !storeSession.drawingEndsAt
    ) {
      return;
    }
    const sessionId = storeSession.id;
    const endMs = new Date(storeSession.drawingEndsAt).getTime();
    const tick = () => {
      const secs = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
      setCountdownState({ sessionId, seconds: secs });
      if (secs <= 0 && completionTriggeredRef.current !== sessionId) {
        completionTriggeredRef.current = sessionId;
        completeSketchMatchDrawing(sessionId)
          .then((updated) => setStoreSession(updated))
          .catch(() => undefined);
      }
    };
    const immediate = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 500);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(interval);
    };
  }, [open, storeSession, setStoreSession]);

  const serverStrokes = useMemo(() => {
    const parsed = parseDoodlePayload(storeSession?.strokesJson);
    return parsed ? parsed.strokes : [];
  }, [storeSession?.strokesJson]);

  const combinedStrokes = useMemo(() => {
    if (!storeSession) return serverStrokes;
    const unconfirmed = pendingStrokes
      .filter(
        (item) =>
          item.sessionId === storeSession.id &&
          serverStrokes.length <= item.baseCount
      )
      .map((item) => item.stroke);
    return unconfirmed.length > 0
      ? [...serverStrokes, ...unconfirmed]
      : serverStrokes;
  }, [storeSession, serverStrokes, pendingStrokes]);

  const redrawCanvas = useCallback(
    (strokesList: DoodleStroke[], activeStroke?: DoodleStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const merged = activeStroke ? [...strokesList, activeStroke] : strokesList;
      renderVectorStrokes(canvas, merged, SKETCH_WIDTH, SKETCH_HEIGHT);
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    redrawCanvas(combinedStrokes, activeStrokeRef.current);
  }, [open, combinedStrokes, redrawCanvas]);

  const queueMutation = useMutation({
    mutationFn: () => joinSketchMatchQueue(radiusKm),
    onSuccess: (session) => {
      completionTriggeredRef.current = null;
      setPendingStrokes([]);
      setStoreSession(session);
    },
    onError: (err) => {
      pushToast({
        title: "Could not join Mystery Draw",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const voteMutation = useMutation({
    mutationFn: ({ id, reveal }: { id: string; reveal: boolean }) =>
      voteSketchMatchReveal(id, reveal),
    onSuccess: (updated) => {
      setStoreSession(updated);
      if (updated.status === "REVEALED") {
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      }
    },
    onError: (err) => {
      pushToast({
        title: "Could not submit choice",
        description: err instanceof ApiError ? err.message : "Try again.",
        variant: "warning",
      });
    },
  });

  const finishEarlyMutation = useMutation({
    mutationFn: (id: string) => completeSketchMatchDrawing(id),
    onSuccess: (updated) => setStoreSession(updated),
  });

  const addFriendMutation = useMutation({
    mutationFn: (userId: string) => sendFriendRequest(userId),
    onSuccess: (_res, userId) => {
      setFriendSentUserId(userId);
      void queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] });
      pushToast({ title: "Friend request sent!", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not add friend",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const makeoverMutation = useMutation({
    mutationFn: ({ userId, strokesJson }: { userId: string; strokesJson: string }) =>
      sendAvatarMakeover(userId, strokesJson),
    onSuccess: () => {
      setMakeoverModalOpen(false);
      pushToast({
        title: "Avatar makeover sent!",
        description: "They'll get a notification to preview & wear it for 24h.",
        variant: "info",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not send makeover",
        description: err instanceof ApiError ? err.message : "Try again.",
        variant: "warning",
      });
    },
  });

  const canDraw =
    storeSession?.status === "WAITING" || storeSession?.status === "DRAWING";

  const remainingSeconds =
    storeSession?.status === "DRAWING" &&
    countdownState?.sessionId === storeSession.id
      ? countdownState.seconds
      : null;

  const revealedSharp =
    storeSession?.status === "REVEALED" &&
    revealedSessionId === storeSession.id;

  const pushStrokeToSession = (completed: DoodleStroke) => {
    if (!storeSession) return;
    const currentSessionId = storeSession.id;
    const baseCount = serverStrokes.length;
    setPendingStrokes((prev) => [
      ...prev.filter((p) => p.sessionId === currentSessionId),
      { sessionId: currentSessionId, baseCount, stroke: completed },
    ]);

    const serialized = JSON.stringify(completed);
    const sentViaWs = stompSender?.(currentSessionId, serialized);
    if (!sentViaWs) {
      appendSketchMatchStroke(currentSessionId, serialized)
        .then((updated: MysterySketchViewDto) => setStoreSession(updated))
        .catch(() => undefined);
    }
  };

  const pointerPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SKETCH_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * SKETCH_HEIGHT;
    return [
      Math.round(Math.max(0, Math.min(SKETCH_WIDTH, x)) * 10) / 10,
      Math.round(Math.max(0, Math.min(SKETCH_HEIGHT, y)) * 10) / 10,
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !storeSession) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = pointerPoint(e);
    if (!pt) return;
    drawingRef.current = true;
    const stroke: DoodleStroke = {
      color: selectedColor,
      size: highlighter ? Math.max(14, brushSize * 2) : brushSize,
      opacity: highlighter ? 0.42 : 1,
      points: pt,
    };
    activeStrokeRef.current = stroke;
    redrawCanvas(combinedStrokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pt = pointerPoint(e);
    if (!pt) return;
    const pts = activeStrokeRef.current.points;
    const lx = pts[pts.length - 2];
    const ly = pts[pts.length - 1];
    if (Math.hypot(pt[0] - lx, pt[1] - ly) < 2.2) return;
    pts.push(pt[0], pt[1]);
    redrawCanvas(combinedStrokes, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !storeSession) return;
    drawingRef.current = false;
    const completed = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (!completed || completed.points.length < 2) return;
    pushStrokeToSession(completed);
  };

  const handleAddStamp = (stampId: DoodleStampId) => {
    if (!canDraw || !storeSession) return;
    const step = stampCountRef.current++;
    const offsets: Array<[number, number]> = [
      [0, 0],
      [-105, -55],
      [105, -55],
      [-105, 60],
      [105, 60],
    ];
    const [ox, oy] = offsets[step % offsets.length];
    const strokesToAdd = buildStampStrokes(
      stampId,
      SKETCH_WIDTH / 2 + ox,
      SKETCH_HEIGHT / 2 + oy,
      1.1,
      selectedColor,
      Math.max(4, Math.min(8, brushSize))
    );
    strokesToAdd.forEach((s) => pushStrokeToSession(s));
  };

  const handleCancelOrLeave = async () => {
    if (
      storeSession &&
      (storeSession.status === "WAITING" ||
        storeSession.status === "DRAWING" ||
        storeSession.status === "VOTING")
    ) {
      try {
        await leaveSketchMatch(storeSession.id);
      } catch {
        // Ignore leave errors
      }
      setStoreSession(null);
    }
    onClose();
  };

  const handlePlayAgain = async () => {
    if (
      storeSession &&
      (storeSession.status === "WAITING" ||
        storeSession.status === "DRAWING" ||
        storeSession.status === "VOTING")
    ) {
      await leaveSketchMatch(storeSession.id).catch(() => undefined);
    }
    setStoreSession(null);
    queueMutation.mutate();
  };

  const partner = storeSession?.partnerProfile ?? null;
  const friendSent = partner != null && friendSentUserId === partner.userId;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Mystery Sketch Match"
        description="Play a 35s co-op doodle anonymously. Profiles unlock only if you both tap Reveal!"
        className="max-w-2xl"
      >
        {!storeSession && (
          <div className="space-y-4 py-3 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--primary)]/12 text-[var(--primary)]">
              <Sparkles className="h-8 w-8" />
            </div>
            <div className="space-y-1.5 px-2">
              <h3 className="text-base font-bold text-[var(--foreground)]">
                Draw First, Meet After
              </h3>
              <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                We pair you with someone new within{" "}
                <span className="font-semibold text-[var(--foreground)]">
                  {radiusKm <= 0 ? "All over" : `${radiusKm} km`}
                </span>{" "}
                (existing friends are excluded). Names and photos stay hidden
                until both of you vote Reveal.
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Not now
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                disabled={queueMutation.isPending}
                onClick={() => queueMutation.mutate()}
                className="gap-1.5 rounded-full px-6"
              >
                <Brush className="h-4 w-4" />
                {queueMutation.isPending ? "Pairing..." : "Find Mystery Partner"}
              </Button>
            </div>
          </div>
        )}

        {storeSession &&
          (storeSession.status === "WAITING" ||
            storeSession.status === "DRAWING" ||
            storeSession.status === "VOTING") && (
            <div className="space-y-3">
              {/* Header status bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-muted)]/80 px-3.5 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "h-2.5 w-2.5 shrink-0 rounded-full",
                      storeSession.status === "WAITING"
                        ? "animate-pulse bg-amber-500"
                        : "bg-emerald-500"
                    )}
                  />
                  <span className="truncate text-xs font-semibold text-[var(--foreground)]">
                    {storeSession.status === "WAITING"
                      ? "Waiting for a nearby partner (start sketching!)"
                      : storeSession.status === "DRAWING"
                        ? "Mystery Partner connected — draw together!"
                        : "Round complete — want to reveal?"}
                  </span>
                </div>

                {storeSession.status === "DRAWING" &&
                  remainingSeconds !== null && (
                    <Badge
                      className={cn(
                        "gap-1 font-mono text-xs",
                        remainingSeconds <= 10
                          ? "bg-rose-500 text-white"
                          : "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      )}
                    >
                      <Clock className="h-3 w-3" />
                      {remainingSeconds}s
                    </Badge>
                  )}
              </div>

              {/* Prompt Banner */}
              <div className="rounded-xl border border-[var(--primary)]/25 bg-[var(--primary)]/8 px-3 py-2 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary)]">
                  Prompt
                </p>
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {storeSession.prompt}
                </p>
              </div>

              {/* Large Co-Op Drawing Canvas */}
              <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-white dark:bg-slate-950">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={cn(
                    "block aspect-[48/34] min-h-[260px] w-full touch-none sm:min-h-[340px]",
                    canDraw ? "cursor-crosshair" : "cursor-default"
                  )}
                />
              </div>

              {canDraw ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setHighlighter(false)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
                          !highlighter
                            ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                            : "bg-[var(--surface)] text-[var(--foreground)]"
                        )}
                      >
                        <PenTool className="h-3.5 w-3.5" />
                        Pen
                      </button>
                      <button
                        type="button"
                        onClick={() => setHighlighter(true)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
                          highlighter
                            ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                            : "bg-[var(--surface)] text-[var(--foreground)]"
                        )}
                      >
                        <Highlighter className="h-3.5 w-3.5" />
                        Glow
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {DOODLE_BRUSH_SIZES.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setBrushSize(b.size)}
                          aria-label={`${b.label} size`}
                          className={cn(
                            "flex h-7 w-7 items-center justify-center rounded-full border",
                            brushSize === b.size
                              ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]"
                          )}
                        >
                          <span
                            className="rounded-full bg-current"
                            style={{
                              width: Math.min(16, b.size + 2),
                              height: Math.min(16, b.size + 2),
                            }}
                          />
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      {DOODLE_STAMPS.map((stamp) => (
                        <button
                          key={stamp.id}
                          type="button"
                          onClick={() => handleAddStamp(stamp.id)}
                          title={`Add ${stamp.label}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-sm hover:scale-110"
                        >
                          {stamp.emoji}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DOODLE_PALETTE.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          aria-label={c.label}
                          onClick={() => setSelectedColor(c.value)}
                          style={{ backgroundColor: c.value }}
                          className={cn(
                            "h-6 w-6 rounded-full border border-black/15 transition",
                            selectedColor === c.value
                              ? "scale-110 ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--surface)]"
                              : "opacity-85 hover:opacity-100"
                          )}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleCancelOrLeave}
                      >
                        Leave
                      </Button>
                      {storeSession.status === "DRAWING" && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={finishEarlyMutation.isPending}
                          onClick={() =>
                            finishEarlyMutation.mutate(storeSession.id)
                          }
                          className="rounded-full text-xs"
                        >
                          Done Drawing
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {storeSession.myRevealVote === true ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface-muted)] px-4 py-3 text-xs">
                      <span className="font-medium text-[var(--foreground)]">
                        You voted Reveal! Waiting for your Mystery Partner…
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handlePlayAgain}
                      >
                        Next Match
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        disabled={voteMutation.isPending}
                        onClick={() =>
                          voteMutation.mutate({
                            id: storeSession.id,
                            reveal: false,
                          })
                        }
                        className="flex-1 gap-1.5 rounded-full"
                      >
                        <X className="h-4 w-4" />
                        Pass / Next
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        disabled={voteMutation.isPending}
                        onClick={() =>
                          voteMutation.mutate({
                            id: storeSession.id,
                            reveal: true,
                          })
                        }
                        className="flex-1 gap-1.5 rounded-full"
                      >
                        <Heart className="h-4 w-4" />
                        Reveal & Chat
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        {storeSession &&
          (storeSession.status === "PASSED" ||
            storeSession.status === "EXPIRED") && (
            <div className="space-y-4 py-4 text-center">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {storeSession.status === "PASSED"
                  ? "Round ended — identities stayed private."
                  : "That Mystery Draw session expired."}
              </p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Ready to jump into another 35-second sketch?
              </p>
              <div className="flex justify-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStoreSession(null);
                    onClose();
                  }}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handlePlayAgain}
                  className="gap-1.5 rounded-full"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Play Again
                </Button>
              </div>
            </div>
          )}

        {storeSession?.status === "REVEALED" && partner && (
          <div className="space-y-4 py-1">
            <div
              className={cn(
                "flex flex-col items-center rounded-3xl border border-[var(--primary)]/30 bg-gradient-to-b from-[var(--primary)]/12 to-transparent p-5 text-center transition-all duration-700",
                revealedSharp ? "blur-none opacity-100 scale-100" : "blur-md opacity-75 scale-95"
              )}
            >
              <Avatar
                userId={partner.userId}
                src={partner.avatarUrl}
                name={partner.displayName}
                gender={partner.gender}
                className="h-20 w-20 text-2xl ring-4 ring-[var(--surface)] shadow-md"
              />
              <Badge className="mt-3 gap-1 bg-[var(--primary)] text-[var(--primary-foreground)]">
                <Sparkles className="h-3 w-3" />
                Mutual Mystery Match!
              </Badge>
              <h3 className="mt-2 text-lg font-bold text-[var(--foreground)]">
                {partner.displayName}
                {partner.age != null ? `, ${partner.age}` : ""}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                @{partner.username}
                {(partner.areaLabel || partner.city) &&
                  ` • ${[partner.areaLabel, partner.city].filter(Boolean).join(", ")}`}
              </p>
              <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)]">
                <MapPin className="h-3.5 w-3.5" />
                {partner.distanceLabel}
              </span>
              {partner.bio && (
                <p className="mt-2.5 max-w-sm text-xs leading-relaxed text-[var(--foreground)]">
                  {partner.bio}
                </p>
              )}
              {partner.interests.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {partner.interests.slice(0, 4).map((interest) => (
                    <Badge key={interest} variant="outline" className="text-[11px]">
                      {interest}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {storeSession.conversationId && (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => {
                    const convId = storeSession.conversationId;
                    setStoreSession(null);
                    onClose();
                    router.push(`/chats?conversationId=${convId}`);
                  }}
                  className="flex-1 gap-1.5 rounded-full text-xs font-semibold"
                >
                  <MessageCircle className="h-4 w-4" />
                  Open Unlocked Chat
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setMakeoverModalOpen(true)}
                className="gap-1.5 rounded-full text-xs font-semibold"
              >
                <Brush className="h-3.5 w-3.5" />
                Doodle Avatar
              </Button>
              {!partner.isFriend && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={friendSent || addFriendMutation.isPending}
                  onClick={() => addFriendMutation.mutate(partner.userId)}
                  className="gap-1.5 rounded-full text-xs font-semibold"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {friendSent ? "Request Sent" : "Add Friend"}
                </Button>
              )}
              <Link
                href={userProfileHref(partner.userId)}
                onClick={onClose}
                className="rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              >
                View Profile
              </Link>
            </div>
          </div>
        )}
      </Modal>

      {partner && (
        <AvatarMakeoverModal
          open={makeoverModalOpen}
          onClose={() => setMakeoverModalOpen(false)}
          targetName={partner.displayName}
          targetAvatarUrl={partner.avatarUrl}
          targetGender={partner.gender}
          sending={makeoverMutation.isPending}
          onSend={(strokesJson) =>
            makeoverMutation.mutate({ userId: partner.userId, strokesJson })
          }
        />
      )}
    </>
  );
}
