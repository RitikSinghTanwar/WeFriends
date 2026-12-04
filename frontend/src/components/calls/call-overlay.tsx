"use client";

import { useEffect, useRef, useState } from "react";
import {
  CameraOff,
  FlipHorizontal,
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

async function switchCamera(localStream: MediaStream): Promise<void> {
  const videoTrack = localStream.getVideoTracks()[0];
  if (!videoTrack) return;
  try {
    const settings = videoTrack.getSettings();
    const nextFacing =
      settings.facingMode === "environment" ? "user" : "environment";
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: nextFacing },
      audio: false,
    });
    const newVideoTrack = newStream.getVideoTracks()[0];
    if (!newVideoTrack) return;
    // Replace track in peer connection via sender
    const senders = (window as unknown as { _rtcSenders?: RTCRtpSender[] })._rtcSenders;
    if (senders) {
      const videoSender = senders.find((s) => s.track?.kind === "video");
      if (videoSender) await videoSender.replaceTrack(newVideoTrack);
    }
    // Replace track in local stream
    localStream.removeTrack(videoTrack);
    videoTrack.stop();
    localStream.addTrack(newVideoTrack);
    // Trigger re-render by updating store
    useCallStore.setState((prev) => ({ ...prev }));
  } catch {
    // Camera switch not supported or permission denied — ignore silently
  }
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

  // Ref callback — sets srcObject whenever the video element mounts or remounts
  const localVideoCallbackRef = (el: HTMLVideoElement | null) => {
    localVideoRef.current = el;
    if (el && localStream) {
      el.srcObject = localStream;
    }
  };

  const [nowMs, setNowMs] = useState<number>(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (status !== "connected" || !connectedAt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [connectedAt, status]);

  // Auto-hide controls after 4s in video call when connected
  useEffect(() => {
    if (mediaType !== "VIDEO" || status !== "connected") {
      setControlsVisible(true);
      return;
    }
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 4000);
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    };
  }, [mediaType, status]);

  const handleVideoTap = () => {
    if (mediaType !== "VIDEO") return;
    setControlsVisible((v) => {
      const next = !v;
      if (next) {
        if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
        controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 4000);
      }
      return next;
    });
  };

  const elapsedSeconds =
    status === "connected" && connectedAt && nowMs >= connectedAt
      ? Math.floor((nowMs - connectedAt) / 1000)
      : 0;

  // Keep srcObject in sync if localStream changes while element is already mounted
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (el.srcObject !== localStream) {
      el.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (mediaType === "VIDEO" && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    } else if (mediaType === "AUDIO" && remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, mediaType, status]);

  if (status === "idle" || !peer) return null;

  const isVideo = mediaType === "VIDEO";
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

  const hasRemoteVideoTrack = Boolean(
    isVideo &&
      remoteStream &&
      remoteStream.getVideoTracks().some((t) => t.readyState === "live")
  );

  const hasMultipleCameras =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.enumerateDevices === "function";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${isVideo ? "Video" : "Audio"} call with ${peer.displayName}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
    >
      <div
        className={cn(
          "relative flex w-full flex-col overflow-hidden rounded-3xl border border-white/15 bg-zinc-950 text-white shadow-2xl",
          isVideo ? "h-[82dvh] max-h-[760px] max-w-4xl" : "max-w-md"
        )}
      >
        {mediaType === "AUDIO" && (
          <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        )}

        {isVideo ? (
          <div
            className="relative flex flex-1 items-center justify-center overflow-hidden bg-zinc-900"
            onClick={handleVideoTap}
          >
            {/* Remote video */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={cn(
                "h-full w-full object-cover transition-opacity duration-300",
                hasRemoteVideoTrack ? "opacity-100" : "opacity-0"
              )}
            />

            {/* Remote avatar fallback when no video */}
            {!hasRemoteVideoTrack && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
                <div className="relative flex items-center justify-center">
                  {(status === "incoming" || status === "calling" || status === "ringing") && (
                    <span className="wefriends-center-pulse absolute h-28 w-28 rounded-full bg-violet-500/30" />
                  )}
                  <Avatar
                    src={peer.avatarUrl}
                    name={peer.displayName}
                    className="relative h-24 w-24 text-2xl ring-4 ring-white/15"
                  />
                </div>
                <div>
                  <p className="text-xl font-bold text-white">{peer.displayName}</p>
                  <p className="mt-1 text-sm text-zinc-300">{statusLabel}</p>
                </div>
              </div>
            )}

            {/* Top-left peer status pill */}
            {controlsVisible && (
              <div className="absolute left-4 top-4 z-10 flex items-center gap-2.5 rounded-full border border-white/10 bg-black/55 px-3.5 py-1.5 backdrop-blur-md">
                <Avatar src={peer.avatarUrl} name={peer.displayName} className="h-7 w-7 text-[10px]" />
                <div className="min-w-0">
                  <p className="max-w-[160px] truncate text-xs font-semibold text-white">{peer.displayName}</p>
                  <p className="text-[11px] font-medium text-emerald-300">{statusLabel}</p>
                </div>
              </div>
            )}

            {/* Top-right local PiP */}
            {localStream && controlsVisible && (
              <div className="absolute right-4 top-4 z-10 h-32 w-24 overflow-hidden rounded-2xl border border-white/20 bg-zinc-900 shadow-xl sm:h-44 sm:w-32">
                {cameraOff ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-zinc-800 text-zinc-400">
                    <Avatar
                      src={currentUser?.avatarUrl ?? null}
                      name={currentUser?.displayName ?? "You"}
                      className="h-12 w-12 text-sm"
                    />
                    <CameraOff className="h-4 w-4 mt-1" />
                  </div>
                ) : (
                  <video
                    ref={localVideoCallbackRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full -scale-x-100 object-cover"
                  />
                )}
              </div>
            )}

            {/* Bottom control dock */}
            <div
              className={cn(
                "absolute inset-x-0 bottom-5 z-10 flex justify-center px-4 transition-opacity duration-300",
                controlsVisible ? "opacity-100" : "opacity-0 pointer-events-none"
              )}
            >
              {status === "incoming" ? (
                <div className="flex items-center justify-center gap-8 rounded-full border border-white/10 bg-black/65 px-7 py-3.5 backdrop-blur-xl">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); void declineIncomingCall(); }}
                    aria-label="Decline call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500 active:scale-95"
                  >
                    <PhoneOff className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); void acceptIncomingCall(); }}
                    aria-label="Accept video call"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition hover:bg-emerald-500 active:scale-95"
                  >
                    <Video className="h-6 w-6" />
                  </button>
                </div>
              ) : (
                <div
                  className="flex items-center justify-center gap-4 rounded-full border border-white/10 bg-black/65 px-6 py-3 backdrop-blur-xl"
                  onClick={(e) => e.stopPropagation()}
                >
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

                  {hasMultipleCameras && localStream && !cameraOff && (
                    <button
                      type="button"
                      onClick={() => void switchCamera(localStream)}
                      aria-label="Switch camera"
                      className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95"
                    >
                      <FlipHorizontal className="h-5 w-5" />
                    </button>
                  )}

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
