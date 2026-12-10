"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CameraOff,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { useCurrentUser } from "@/hooks/use-auth";
import {
  acceptIncomingCall,
  declineIncomingCall,
  endCall,
  setCallMinimized,
  switchCallCamera,
  toggleCallCamera,
  toggleCallMic,
  useCallStore,
} from "@/lib/webrtc-call";
import { cn } from "@/lib/utils";
import { fetchMyProfile } from "@/services/profile";

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CallOverlay() {
  const status = useCallStore((s) => s.status);
  const mediaType = useCallStore((s) => s.mediaType);
  const peer = useCallStore((s) => s.peer);
  const localStream = useCallStore((s) => s.localStream);
  const remoteStream = useCallStore((s) => s.remoteStream);
  const micMuted = useCallStore((s) => s.micMuted);
  const cameraOff = useCallStore((s) => s.cameraOff);
  const remoteCameraOff = useCallStore((s) => s.remoteCameraOff);
  const cameraFacing = useCallStore((s) => s.cameraFacing);
  const minimized = useCallStore((s) => s.minimized);
  const connectedAt = useCallStore((s) => s.connectedAt);

  const { data: currentUser } = useCurrentUser();
  const { data: myProfile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: fetchMyProfile,
    enabled: Boolean(currentUser),
    staleTime: 60_000,
  });

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const [nowMs, setNowMs] = useState<number>(0);
  const [remoteVideoMuted, setRemoteVideoMuted] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [switchingCamera, setSwitchingCamera] = useState(false);

  const [pipPos, setPipPos] = useState<{ left: number; top: number } | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (status !== "connected" || !connectedAt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [connectedAt, status]);

  const localVideoCallbackRef = useCallback((el: HTMLVideoElement | null) => {
    localVideoRef.current = el;
    if (el && localStream) {
      el.srcObject = localStream;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.srcObject = localStream ?? null;
  }, [localStream, minimized, status]);

  useEffect(() => {
    if (!remoteStream) {
      const id = setTimeout(() => {
        setHasRemoteVideo(false);
        setRemoteVideoMuted(false);
      }, 0);
      return () => clearTimeout(id);
    }
    const tracks = remoteStream.getVideoTracks();
    if (tracks.length === 0) {
      const id = setTimeout(() => setHasRemoteVideo(false), 0);
      return () => clearTimeout(id);
    }
    const update = () => {
      setHasRemoteVideo(tracks.some((t) => t.readyState === "live"));
      setRemoteVideoMuted(tracks.some((t) => t.muted || !t.enabled));
    };
    const id = setTimeout(update, 0);
    tracks.forEach((t) => {
      t.addEventListener("mute", update);
      t.addEventListener("unmute", update);
      t.addEventListener("ended", update);
    });
    return () => {
      clearTimeout(id);
      tracks.forEach((t) => {
        t.removeEventListener("mute", update);
        t.removeEventListener("unmute", update);
        t.removeEventListener("ended", update);
      });
    };
  }, [remoteStream]);

  const remoteVideoCallbackRef = useCallback((el: HTMLVideoElement | null) => {
    remoteVideoRef.current = el;
    if (el && remoteStream) {
      el.srcObject = remoteStream;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remoteAudioCallbackRef = useCallback((el: HTMLAudioElement | null) => {
    remoteAudioRef.current = el;
    if (el && remoteStream) {
      el.srcObject = remoteStream;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mediaType === "VIDEO" && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream ?? null;
    } else if (mediaType === "AUDIO" && remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream ?? null;
    }
  }, [remoteStream, mediaType, minimized, status]);

  if (status === "idle" || !peer) return null;

  const isVideo = mediaType === "VIDEO";
  const canMinimize = status !== "incoming";

  const elapsedSeconds =
    status === "connected" && connectedAt && nowMs >= connectedAt
      ? Math.floor((nowMs - connectedAt) / 1000)
      : 0;

  const statusLabel =
    status === "incoming"
      ? isVideo ? "Incoming Video Call" : "Incoming Audio Call"
      : status === "calling"
        ? "Calling..."
        : status === "ringing"
          ? "Ringing..."
          : status === "connecting"
            ? "Connecting..."
            : formatDuration(elapsedSeconds);

  const showRemoteVideo =
    isVideo && hasRemoteVideo && !remoteVideoMuted && !remoteCameraOff;
  const showRemoteAvatar = !showRemoteVideo;
  const isBackCamera = cameraFacing === "environment";
  const myDisplayName =
    myProfile?.displayName || currentUser?.fullName || "You";
  const myAvatarUrl = myProfile?.avatarUrl ?? null;

  const handleFlipCamera = () => {
    if (switchingCamera) return;
    setSwitchingCamera(true);
    void switchCallCamera().finally(() => setSwitchingCamera(false));
  };

  // Draggable WhatsApp-style minimized floating PiP window
  if (minimized && canMinimize) {
    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originLeft: rect.left,
        originTop: rect.top,
        width: rect.width,
        height: rect.height,
        moved: false,
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        drag.moved = true;
      }
      if (!drag.moved) return;
      const maxLeft = Math.max(8, window.innerWidth - drag.width - 8);
      const maxTop = Math.max(8, window.innerHeight - drag.height - 8);
      setPipPos({
        left: Math.min(maxLeft, Math.max(8, drag.originLeft + dx)),
        top: Math.min(maxTop, Math.max(8, drag.originTop + dy)),
      });
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const wasDrag = drag.moved;
      dragStateRef.current = null;
      if (!wasDrag) {
        setControlsVisible(true);
        setCallMinimized(false);
      }
    };

    return (
      <div
        role="region"
        aria-label={`Minimized ${isVideo ? "video" : "audio"} call with ${peer.displayName}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStateRef.current = null;
        }}
        style={pipPos ? { left: pipPos.left, top: pipPos.top } : undefined}
        className={cn(
          "fixed z-50 touch-none select-none overflow-hidden rounded-2xl border border-white/25 bg-zinc-950 text-white shadow-2xl cursor-grab active:cursor-grabbing",
          !pipPos && "bottom-24 right-4",
          isVideo ? "h-48 w-32 sm:h-56 sm:w-36" : "w-64"
        )}
      >
        {/* Keep audio element active when minimized */}
        {!isVideo && (
          <audio ref={remoteAudioCallbackRef} autoPlay playsInline className="hidden" />
        )}

        {isVideo ? (
          <div className="relative flex h-full w-full items-center justify-center bg-zinc-900">
            <video
              ref={remoteVideoCallbackRef}
              autoPlay
              playsInline
              className={cn(
                "h-full w-full object-cover transition-opacity duration-300",
                showRemoteVideo ? "opacity-100" : "opacity-0"
              )}
            />

            <div
              className={cn(
                "absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-zinc-900 px-2 text-center transition-opacity duration-300",
                showRemoteAvatar ? "opacity-100" : "pointer-events-none opacity-0"
              )}
            >
              <Avatar
                src={peer.avatarUrl ?? null}
                name={peer.displayName}
                className="h-16 w-16 text-lg ring-2 ring-white/20"
              />
              <p className="max-w-full truncate text-[11px] font-semibold">
                {peer.displayName}
              </p>
            </div>

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-2 py-1.5 text-[10px]">
              <span className="truncate font-semibold text-emerald-300">
                {statusLabel}
              </span>
              <Maximize2 className="h-3 w-3 shrink-0 text-white/85" />
            </div>

            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-black/85 to-transparent px-2 py-2"
            >
              <button
                type="button"
                onClick={toggleCallMic}
                aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full transition",
                  micMuted ? "bg-white text-zinc-950" : "bg-white/20 text-white"
                )}
              >
                {micMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => void endCall()}
                aria-label="End call"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-600 text-white transition hover:bg-rose-500"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 p-2.5">
            <Avatar
              src={peer.avatarUrl}
              name={peer.displayName}
              className="h-10 w-10 shrink-0 text-xs ring-1 ring-white/20"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {peer.displayName}
              </p>
              <p className="text-[11px] font-medium text-emerald-300">
                {statusLabel}
              </p>
            </div>
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="flex shrink-0 items-center gap-1"
            >
              <button
                type="button"
                onClick={toggleCallMic}
                aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full transition",
                  micMuted ? "bg-white text-zinc-950" : "bg-white/15 text-white"
                )}
              >
                {micMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => void endCall()}
                aria-label="End call"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-600 text-white"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${isVideo ? "Video" : "Audio"} call with ${peer.displayName}`}
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center",
        isVideo ? "bg-black" : "bg-black/80 p-3 backdrop-blur-md sm:p-6"
      )}
      style={isVideo ? { height: "100dvh" } : undefined}
    >
      <div
        className={cn(
          "relative flex text-white",
          isVideo
            ? "h-full w-full flex-col overflow-hidden bg-zinc-950"
            : "w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/15 bg-zinc-950 shadow-2xl"
        )}
        style={isVideo ? { height: "100dvh" } : undefined}
      >
        {mediaType === "AUDIO" && (
          <audio ref={remoteAudioCallbackRef} autoPlay playsInline className="hidden" />
        )}

        {isVideo ? (
          <div
            onClick={() => {
              if (status !== "incoming") {
                setControlsVisible((v) => !v);
              }
            }}
            className="relative flex flex-1 cursor-pointer items-center justify-center overflow-hidden bg-zinc-900"
            style={{ minHeight: 0 }}
          >
            {/* Remote video */}
            <video
              ref={remoteVideoCallbackRef}
              autoPlay
              playsInline
              className={cn(
                "h-full w-full object-cover transition-opacity duration-300",
                showRemoteVideo ? "opacity-100" : "opacity-0"
              )}
            />

            {/* Remote big avatar fallback when camera is off / connecting */}
            <div
              className={cn(
                "pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center transition-opacity duration-300",
                showRemoteAvatar ? "opacity-100" : "opacity-0"
              )}
            >
              <div className="relative flex items-center justify-center">
                {(status === "incoming" || status === "calling" || status === "ringing") && (
                  <span className="wefriends-center-pulse absolute h-40 w-40 rounded-full bg-violet-500/30" />
                )}
                <Avatar
                  src={peer.avatarUrl ?? null}
                  name={peer.displayName}
                  className="relative h-36 w-36 text-4xl ring-4 ring-white/20 shadow-2xl sm:h-44 sm:w-44"
                />
              </div>
              <div>
                <p className="text-xl font-bold text-white">{peer.displayName}</p>
                <p className="mt-1 text-sm text-zinc-300">
                  {remoteCameraOff || remoteVideoMuted ? "Camera off" : statusLabel}
                </p>
              </div>
            </div>

            {/* Top bar: Peer pill + Minimize button (toggles cleanly on tap) */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "absolute inset-x-4 top-4 z-20 flex items-center justify-between gap-2 transition-all duration-200",
                controlsVisible || status === "incoming"
                  ? "translate-y-0 opacity-100"
                  : "pointer-events-none -translate-y-3 opacity-0"
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5 rounded-full border border-white/10 bg-black/55 px-3.5 py-1.5 backdrop-blur-md">
                <Avatar src={peer.avatarUrl} name={peer.displayName} className="h-7 w-7 text-[10px]" />
                <div className="min-w-0">
                  <p className="max-w-[160px] truncate text-xs font-semibold text-white">
                    {peer.displayName}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                    <Lock className="h-2.5 w-2.5 shrink-0" />
                    <span>{statusLabel} · Encrypted</span>
                  </p>
                </div>
              </div>

              {canMinimize && (
                <button
                  type="button"
                  onClick={() => setCallMinimized(true)}
                  aria-label="Minimize video call"
                  title="Minimize"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 active:scale-95"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Local self-preview PiP */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "absolute right-4 z-10 h-32 w-24 overflow-hidden rounded-2xl border border-white/25 bg-zinc-900 shadow-xl transition-all duration-200 sm:h-44 sm:w-32",
                controlsVisible || status === "incoming" ? "top-16" : "top-4"
              )}
            >
              <div
                className={cn(
                  "absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-zinc-800 px-1 text-center text-zinc-300 transition-opacity duration-200",
                  !localStream || cameraOff ? "opacity-100" : "pointer-events-none opacity-0"
                )}
              >
                <Avatar
                  src={myAvatarUrl}
                  name={myDisplayName}
                  gender={myProfile?.gender}
                  className="h-14 w-14 text-sm ring-2 ring-white/20 sm:h-16 sm:w-16"
                />
                {cameraOff && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-300">
                    <CameraOff className="h-3 w-3" />
                    Off
                  </span>
                )}
              </div>
              <video
                ref={localVideoCallbackRef}
                autoPlay
                playsInline
                muted
                className={cn(
                  "h-full w-full object-cover transition-opacity duration-200",
                  !isBackCamera && "-scale-x-100",
                  !localStream || cameraOff ? "opacity-0" : "opacity-100"
                )}
              />
            </div>

            {/* Bottom control dock (toggles cleanly on tap) */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "absolute inset-x-0 bottom-5 z-20 flex justify-center px-4 pb-[env(safe-area-inset-bottom)] transition-all duration-200",
                controlsVisible || status === "incoming"
                  ? "translate-y-0 opacity-100"
                  : "pointer-events-none translate-y-4 opacity-0"
              )}
            >
              {status === "incoming" ? (
                <div className="flex items-center justify-center gap-8 rounded-full border border-white/10 bg-black/65 px-7 py-3.5 backdrop-blur-xl">
                  <button
                    type="button"
                    onClick={() => void declineIncomingCall()}
                    aria-label="Decline call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500 active:scale-95"
                  >
                    <PhoneOff className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void acceptIncomingCall()}
                    aria-label="Accept video call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition hover:bg-emerald-500 active:scale-95"
                  >
                    <Video className="h-6 w-6" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-3.5 rounded-full border border-white/10 bg-black/65 px-5 py-3 backdrop-blur-xl">
                  <button
                    type="button"
                    onClick={toggleCallMic}
                    aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95",
                      micMuted ? "bg-white text-zinc-950" : "bg-white/15 text-white hover:bg-white/25"
                    )}
                  >
                    {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>

                  <button
                    type="button"
                    onClick={toggleCallCamera}
                    aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95",
                      cameraOff ? "bg-white text-zinc-950" : "bg-white/15 text-white hover:bg-white/25"
                    )}
                  >
                    {cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                  </button>

                  <button
                    type="button"
                    disabled={switchingCamera}
                    onClick={handleFlipCamera}
                    aria-label="Flip camera"
                    title="Flip front / back camera"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95 disabled:opacity-50"
                  >
                    <SwitchCamera className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void endCall()}
                    aria-label="End call"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500 active:scale-95"
                  >
                    <PhoneOff className="h-5 w-5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Audio Call Card Layout */
          <div className="relative flex flex-col items-center justify-between gap-8 px-6 py-10 text-center">
            {canMinimize && (
              <button
                type="button"
                onClick={() => setCallMinimized(true)}
                aria-label="Minimize audio call"
                title="Minimize"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            )}

            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-zinc-200">
              <Phone className="h-3.5 w-3.5 text-emerald-400" />
              Doodle Voice Call
              <span className="ml-1 inline-flex items-center gap-1 text-[10px] text-emerald-300">
                <Lock className="h-2.5 w-2.5" />
                Encrypted
              </span>
            </span>

            <div className="flex flex-col items-center gap-4">
              <div className="relative flex items-center justify-center">
                {(status === "incoming" || status === "calling" || status === "ringing" || status === "connected") && (
                  <span className="wefriends-center-pulse absolute h-28 w-28 rounded-full bg-violet-500/25" />
                )}
                <Avatar
                  src={peer.avatarUrl}
                  name={peer.displayName}
                  className="relative h-24 w-24 text-2xl ring-4 ring-white/15"
                />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">{peer.displayName}</h2>
                <p className="mt-1 text-sm font-medium text-emerald-300">{statusLabel}</p>
              </div>
            </div>

            {status === "incoming" ? (
              <div className="flex items-center justify-center gap-10">
                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void declineIncomingCall()}
                    aria-label="Decline call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500 active:scale-95"
                  >
                    <PhoneOff className="h-6 w-6" />
                  </button>
                  <span className="text-xs text-zinc-300">Decline</span>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void acceptIncomingCall()}
                    aria-label="Accept audio call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition hover:bg-emerald-500 active:scale-95"
                  >
                    <Phone className="h-6 w-6" />
                  </button>
                  <span className="text-xs text-zinc-300">Accept</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-5">
                <button
                  type="button"
                  onClick={toggleCallMic}
                  aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95",
                    micMuted ? "bg-white text-zinc-950" : "bg-white/15 text-white hover:bg-white/25"
                  )}
                >
                  {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                <button
                  type="button"
                  onClick={() => void endCall()}
                  aria-label="End call"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500 active:scale-95"
                >
                  <PhoneOff className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
