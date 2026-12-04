"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CameraOff,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { useCurrentUser } from "@/hooks/use-auth";
import {
  acceptIncomingCall,
  declineIncomingCall,
  endCall,
  toggleCallCamera,
  toggleCallMic,
  useCallStore,
} from "@/lib/webrtc-call";
import { cn } from "@/lib/utils";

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
  const connectedAt = useCallStore((s) => s.connectedAt);

  const { data: currentUser } = useCurrentUser();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const [nowMs, setNowMs] = useState<number>(0);
  const [remoteVideoMuted, setRemoteVideoMuted] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  useEffect(() => {
    if (status !== "connected" || !connectedAt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [connectedAt, status]);

  // Stable ref callback — only called when the element mounts/unmounts, not on every render
  const localVideoCallbackRef = useCallback((el: HTMLVideoElement | null) => {
    localVideoRef.current = el;
    if (el && localStream) {
      el.srcObject = localStream;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-attach srcObject when localStream changes (e.g. camera toggle)
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.srcObject = localStream ?? null;
  }, [localStream]);

  // Track remote video track live/mute state — only via event callbacks, never synchronously
  useEffect(() => {
    if (!remoteStream) {
      // Use a microtask so we're not calling setState synchronously in the effect body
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
    // Schedule initial read after paint so it's not synchronous in the effect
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

  useEffect(() => {
    if (mediaType === "VIDEO" && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream ?? null;
    } else if (mediaType === "AUDIO" && remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream ?? null;
    }
  }, [remoteStream, mediaType]);

  if (status === "idle" || !peer) return null;

  const isVideo = mediaType === "VIDEO";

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

  const showRemoteVideo = isVideo && hasRemoteVideo && !remoteVideoMuted;
  const showRemoteAvatar = !showRemoteVideo;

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
          <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        )}

        {isVideo ? (
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-zinc-900" style={{ minHeight: 0 }}>

            {/* Remote video — always mounted, opacity-toggled to avoid remount flash */}
            <video
              ref={remoteVideoCallbackRef}
              autoPlay
              playsInline
              className={cn(
                "h-full w-full object-cover transition-opacity duration-300",
                showRemoteVideo ? "opacity-100" : "opacity-0"
              )}
            />

            {/* Remote avatar fallback — always in DOM, opacity-toggled */}
            <div className={cn(
              "absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center transition-opacity duration-300",
              showRemoteAvatar ? "opacity-100" : "opacity-0 pointer-events-none"
            )}>
              <div className="relative flex items-center justify-center">
                {(status === "incoming" || status === "calling" || status === "ringing") && (
                  <span className="wefriends-center-pulse absolute h-28 w-28 rounded-full bg-violet-500/30" />
                )}
                <Avatar
                  src={peer.avatarUrl ?? null}
                  name={peer.displayName}
                  className="relative h-24 w-24 text-2xl ring-4 ring-white/15"
                />
              </div>
              <div>
                <p className="text-xl font-bold text-white">{peer.displayName}</p>
                <p className="mt-1 text-sm text-zinc-300">{remoteVideoMuted ? "Camera off" : statusLabel}</p>
              </div>
            </div>

            {/* Top-left peer pill — always visible */}
            <div className="absolute left-4 top-4 z-10 flex items-center gap-2.5 rounded-full border border-white/10 bg-black/55 px-3.5 py-1.5 backdrop-blur-md">
              <Avatar src={peer.avatarUrl} name={peer.displayName} className="h-7 w-7 text-[10px]" />
              <div className="min-w-0">
                <p className="max-w-[160px] truncate text-xs font-semibold text-white">{peer.displayName}</p>
                <p className="text-[11px] font-medium text-emerald-300">{statusLabel}</p>
              </div>
            </div>

            {/* Top-right local PiP — always visible */}
            <div className="absolute right-4 top-4 z-10 h-32 w-24 overflow-hidden rounded-2xl border border-white/20 bg-zinc-900 shadow-xl sm:h-44 sm:w-32">
              {/* Avatar fallback — shown when camera off; kept in DOM always to avoid remount flash */}
              <div className={cn(
                "absolute inset-0 flex flex-col items-center justify-center gap-1 bg-zinc-800 text-zinc-400 transition-opacity duration-200",
                (!localStream || cameraOff) ? "opacity-100" : "opacity-0 pointer-events-none"
              )}>
                <Avatar src={null} name={currentUser?.fullName ?? "You"} className="h-12 w-12 text-sm" />
                {cameraOff && <CameraOff className="h-4 w-4 mt-1" />}
              </div>
              {/* Video — always mounted, hidden via opacity when camera off */}
              <video
                ref={localVideoCallbackRef}
                autoPlay
                playsInline
                muted
                className={cn(
                  "h-full w-full -scale-x-100 object-cover transition-opacity duration-200",
                  (!localStream || cameraOff) ? "opacity-0" : "opacity-100"
                )}
              />
            </div>

            {/* Bottom control dock — always visible, no auto-hide */}
            <div className="absolute inset-x-0 bottom-5 z-20 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]">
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
                <div className="flex items-center justify-center gap-4 rounded-full border border-white/10 bg-black/65 px-6 py-3 backdrop-blur-xl">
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
          <div className="flex flex-col items-center justify-between gap-8 px-6 py-10 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-zinc-200">
              <Phone className="h-3.5 w-3.5 text-emerald-400" />
              Doodle Voice Call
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
