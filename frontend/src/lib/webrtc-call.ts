import { create } from "zustand";
import { ApiError } from "@/lib/api-client";
import {
  fetchCallIceServers,
  sendCallSignalRest,
  type CallMediaType,
  type CallSignalEventDto,
  type CallSignalPayload,
} from "@/services/chat";
import { useUiStore } from "@/store/ui-store";

export type CallStatus =
  | "idle"
  | "calling"
  | "ringing"
  | "incoming"
  | "connecting"
  | "connected";

export interface CallPeerInfo {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
}

export interface CallHistoryEntry {
  conversationId: string;
  callId: string;
  mediaType: CallMediaType;
  outcome: "ended" | "declined" | "missed" | "no_answer";
  durationSeconds: number | null;
  initiatedByMe: boolean;
  timestamp: string;
}

interface CallState {
  status: CallStatus;
  callId: string | null;
  conversationId: string | null;
  mediaType: CallMediaType;
  peer: CallPeerInfo | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micMuted: boolean;
  cameraOff: boolean;
  cameraFacing: "user" | "environment";
  remoteCameraOff: boolean;
  minimized: boolean;
  connectedAt: number | null;
  errorMessage: string | null;
  callHistory: CallHistoryEntry[];
}

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun.cloudflare.com:3478",
    ],
  },
];

export const useCallStore = create<CallState>(() => ({
  status: "idle",
  callId: null,
  conversationId: null,
  mediaType: "AUDIO",
  peer: null,
  localStream: null,
  remoteStream: null,
  micMuted: false,
  cameraOff: false,
  cameraFacing: "user",
  remoteCameraOff: false,
  minimized: false,
  connectedAt: null,
  errorMessage: null,
  callHistory: [],
}));

type StompSignalSender = (
  conversationId: string,
  payload: CallSignalPayload
) => boolean;

let stompSignalSender: StompSignalSender | null = null;
let peerConnection: RTCPeerConnection | null = null;
let pendingOfferSdp: string | null = null;
let pendingIceCandidates: RTCIceCandidateInit[] = [];
let noAnswerTimer: ReturnType<typeof setTimeout> | null = null;
let disconnectGraceTimer: ReturnType<typeof setTimeout> | null = null;
let ringtoneTimer: ReturnType<typeof setInterval> | null = null;
let audioCtx: AudioContext | null = null;

export function registerCallStompSender(sender: StompSignalSender | null): void {
  stompSignalSender = sender;
}

function stopRingtone(): void {
  if (ringtoneTimer) {
    clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
  if (audioCtx) {
    void audioCtx.close().catch(() => {});
    audioCtx = null;
  }
}

function playTonePulse(freqA: number, freqB: number, durationSec: number): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    const ctx = audioCtx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    gain.connect(ctx.destination);

    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freqA, now);
    osc1.connect(gain);
    osc1.start(now);
    osc1.stop(now + durationSec);

    if (freqB > 0) {
      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freqB, now + 0.14);
      osc2.connect(gain);
      osc2.start(now + 0.14);
      osc2.stop(now + durationSec);
    }
  } catch {
    // Ignore autoplay/audio restrictions cleanly
  }
}

function startRingtone(mode: "incoming" | "outgoing"): void {
  stopRingtone();
  const playOnce = () => {
    if (mode === "incoming") {
      playTonePulse(660, 880, 0.45);
    } else {
      playTonePulse(440, 0, 0.35);
    }
  };
  playOnce();
  ringtoneTimer = setInterval(playOnce, mode === "incoming" ? 2100 : 2600);
}

function clearCallTimers(): void {
  if (noAnswerTimer) {
    clearTimeout(noAnswerTimer);
    noAnswerTimer = null;
  }
  if (disconnectGraceTimer) {
    clearTimeout(disconnectGraceTimer);
    disconnectGraceTimer = null;
  }
  stopRingtone();
}

function recordCallHistory(outcome: CallHistoryEntry["outcome"]): void {
  const state = useCallStore.getState();
  if (!state.conversationId || !state.callId) return;
  const durationSeconds =
    outcome === "ended" && state.connectedAt
      ? Math.floor((Date.now() - state.connectedAt) / 1000)
      : null;
  const entry: CallHistoryEntry = {
    conversationId: state.conversationId,
    callId: state.callId,
    mediaType: state.mediaType,
    outcome,
    durationSeconds,
    initiatedByMe: state.status !== "incoming",
    timestamp: new Date().toISOString(),
  };
  useCallStore.setState((prev) => ({
    callHistory: [entry, ...prev.callHistory].slice(0, 50),
  }));
}

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function cleanupCallResources(): void {
  clearCallTimers();
  const state = useCallStore.getState();
  stopMediaStream(state.localStream);
  stopMediaStream(state.remoteStream);
  if (peerConnection) {
    peerConnection.onicecandidate = null;
    peerConnection.ontrack = null;
    peerConnection.onconnectionstatechange = null;
    peerConnection.close();
    peerConnection = null;
  }
  pendingOfferSdp = null;
  pendingIceCandidates = [];
  useCallStore.setState({
    status: "idle",
    callId: null,
    conversationId: null,
    mediaType: "AUDIO",
    peer: null,
    localStream: null,
    remoteStream: null,
    micMuted: false,
    cameraOff: false,
    cameraFacing: "user",
    remoteCameraOff: false,
    minimized: false,
    connectedAt: null,
    errorMessage: null,
  });
}

async function emitSignal(
  conversationId: string,
  payload: CallSignalPayload
): Promise<void> {
  if (stompSignalSender && stompSignalSender(conversationId, payload)) {
    return;
  }
  await sendCallSignalRest(conversationId, payload);
}

async function resolveIceServersFast(): Promise<RTCIceServer[]> {
  try {
    const result = await Promise.race<RTCIceServer[]>([
      fetchCallIceServers(),
      new Promise<RTCIceServer[]>((resolve) =>
        setTimeout(() => resolve(DEFAULT_STUN_SERVERS), 1500)
      ),
    ]);
    return result.length > 0 ? result : DEFAULT_STUN_SERVERS;
  } catch {
    return DEFAULT_STUN_SERVERS;
  }
}

async function captureUserMedia(mediaType: CallMediaType): Promise<MediaStream> {
  if (
    typeof window === "undefined" ||
    !window.isSecureContext ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    throw new Error(
      "Voice and video calls require HTTPS or localhost with microphone permissions."
    );
  }
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video:
      mediaType === "VIDEO"
        ? {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : false,
  });
}

async function flushQueuedIceCandidates(pc: RTCPeerConnection): Promise<void> {
  const queue = pendingIceCandidates;
  pendingIceCandidates = [];
  for (const candidate of queue) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore stale candidate errors
    }
  }
}

function createPeerConnectionInstance(
  callId: string,
  conversationId: string,
  iceServers: RTCIceServer[],
  localStream: MediaStream
): RTCPeerConnection {
  const pc = new RTCPeerConnection({ iceServers });
  const inboundStream = new MediaStream();

  for (const track of localStream.getTracks()) {
    pc.addTrack(track, localStream);
  }

  pc.onicecandidate = (event) => {
    if (!event.candidate) return;
    if (useCallStore.getState().callId !== callId) return;
    void emitSignal(conversationId, {
      callId,
      signalType: "ICE_CANDIDATE",
      candidate: JSON.stringify(event.candidate.toJSON()),
    }).catch(() => {});
  };

  pc.ontrack = (event) => {
    if (useCallStore.getState().callId !== callId) return;
    const stream = event.streams?.[0] ?? inboundStream;
    if (!event.streams?.[0]) {
      inboundStream.addTrack(event.track);
    }
    useCallStore.setState({ remoteStream: stream });
  };

  pc.onconnectionstatechange = () => {
    if (useCallStore.getState().callId !== callId) return;
    const connState = pc.connectionState;
    if (connState === "connected") {
      clearCallTimers();
      useCallStore.setState((prev) => ({
        status: "connected",
        connectedAt: prev.connectedAt ?? Date.now(),
        errorMessage: null,
      }));
    } else if (connState === "disconnected") {
      if (!disconnectGraceTimer) {
        disconnectGraceTimer = setTimeout(() => {
          if (
            useCallStore.getState().callId === callId &&
            peerConnection?.connectionState !== "connected"
          ) {
            useUiStore.getState().pushToast({
              title: "Call disconnected",
              description: "Network connection was lost.",
              variant: "warning",
            });
            void endCall();
          }
        }, 5000);
      }
    } else if (connState === "failed" || connState === "closed") {
      if (connState === "failed") {
        useUiStore.getState().pushToast({
          title: "Call connection failed",
          description: "Unable to establish a peer-to-peer connection.",
          variant: "warning",
        });
      }
      cleanupCallResources();
    }
  };

  return pc;
}

export async function startCall(params: {
  conversationId: string;
  peer: CallPeerInfo;
  mediaType: CallMediaType;
}): Promise<void> {
  const current = useCallStore.getState();
  if (current.status !== "idle") {
    useUiStore.getState().pushToast({
      title: "Already in a call",
      description: "Finish your current call before starting a new one.",
      variant: "info",
    });
    return;
  }

  const callId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  pendingOfferSdp = null;
  pendingIceCandidates = [];

  useCallStore.setState({
    status: "calling",
    callId,
    conversationId: params.conversationId,
    mediaType: params.mediaType,
    peer: params.peer,
    localStream: null,
    remoteStream: null,
    micMuted: false,
    cameraOff: false,
    cameraFacing: "user",
    remoteCameraOff: false,
    minimized: false,
    connectedAt: null,
    errorMessage: null,
  });

  try {
    const [localStream, iceServers] = await Promise.all([
      captureUserMedia(params.mediaType),
      resolveIceServersFast(),
    ]);

    if (useCallStore.getState().callId !== callId) {
      stopMediaStream(localStream);
      return;
    }

    const pc = createPeerConnectionInstance(
      callId,
      params.conversationId,
      iceServers,
      localStream
    );
    peerConnection = pc;
    useCallStore.setState({ localStream });

    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: params.mediaType === "VIDEO",
    });
    await pc.setLocalDescription(offer);

    await emitSignal(params.conversationId, {
      callId,
      signalType: "OFFER",
      mediaType: params.mediaType,
      sdp: offer.sdp ?? "",
    });

    if (useCallStore.getState().callId !== callId) {
      cleanupCallResources();
      return;
    }

    startRingtone("outgoing");
    noAnswerTimer = setTimeout(() => {
      const latest = useCallStore.getState();
      if (
        latest.callId === callId &&
        (latest.status === "calling" || latest.status === "ringing")
      ) {
        useUiStore.getState().pushToast({
          title: "No answer",
          description: `${params.peer.displayName} did not answer.`,
          variant: "info",
        });
        recordCallHistory("no_answer");
        void endCall();
      }
    }, 45000);
  } catch (err) {
    cleanupCallResources();
    const message =
      err instanceof ApiError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Could not start call.";
    useUiStore.getState().pushToast({
      title: "Unable to place call",
      description: message,
      variant: "warning",
    });
  }
}

export async function acceptIncomingCall(): Promise<void> {
  const state = useCallStore.getState();
  if (
    state.status !== "incoming" ||
    !state.callId ||
    !state.conversationId ||
    !pendingOfferSdp
  ) {
    return;
  }

  const { callId, conversationId, mediaType } = state;
  const offerSdp = pendingOfferSdp;
  stopRingtone();
  useCallStore.setState({ status: "connecting", errorMessage: null });

  try {
    const [localStream, iceServers] = await Promise.all([
      captureUserMedia(mediaType),
      resolveIceServersFast(),
    ]);

    if (useCallStore.getState().callId !== callId) {
      stopMediaStream(localStream);
      return;
    }

    const pc = createPeerConnectionInstance(
      callId,
      conversationId,
      iceServers,
      localStream
    );
    peerConnection = pc;
    useCallStore.setState({ localStream });

    await pc.setRemoteDescription(
      new RTCSessionDescription({ type: "offer", sdp: offerSdp })
    );
    await flushQueuedIceCandidates(pc);

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    await emitSignal(conversationId, {
      callId,
      signalType: "ANSWER",
      mediaType,
      sdp: answer.sdp ?? "",
    });
  } catch (err) {
    const message =
      err instanceof ApiError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Could not access microphone or camera.";
    useUiStore.getState().pushToast({
      title: "Could not answer call",
      description: message,
      variant: "warning",
    });
    await emitSignal(conversationId, {
      callId,
      signalType: "DECLINE",
      mediaType,
    }).catch(() => {});
    cleanupCallResources();
  }
}

export async function declineIncomingCall(): Promise<void> {
  const state = useCallStore.getState();
  if (state.status !== "incoming" || !state.callId || !state.conversationId) {
    cleanupCallResources();
    return;
  }
  const { callId, conversationId, mediaType } = state;
  recordCallHistory("declined");
  cleanupCallResources();
  await emitSignal(conversationId, {
    callId,
    signalType: "DECLINE",
    mediaType,
  }).catch(() => {});
}

export async function endCall(): Promise<void> {
  const state = useCallStore.getState();
  const { callId, conversationId, mediaType } = state;
  const outcome: CallHistoryEntry["outcome"] =
    state.status === "calling" || state.status === "ringing"
      ? "no_answer"
      : "ended";
  recordCallHistory(outcome);
  cleanupCallResources();
  if (callId && conversationId) {
    await emitSignal(conversationId, {
      callId,
      signalType: "HANGUP",
      mediaType,
    }).catch(() => {});
  }
}

export function setCallMinimized(minimized: boolean): void {
  useCallStore.setState({ minimized });
}

export function toggleCallMic(): void {
  const state = useCallStore.getState();
  if (!state.localStream) return;
  const nextMuted = !state.micMuted;
  for (const track of state.localStream.getAudioTracks()) {
    track.enabled = !nextMuted;
  }
  useCallStore.setState({ micMuted: nextMuted });
}

export function toggleCallCamera(): void {
  const state = useCallStore.getState();
  if (!state.localStream) return;
  const nextOff = !state.cameraOff;
  for (const track of state.localStream.getVideoTracks()) {
    track.enabled = !nextOff;
  }
  useCallStore.setState({ cameraOff: nextOff });
  if (state.callId && state.conversationId) {
    void emitSignal(state.conversationId, {
      callId: state.callId,
      signalType: nextOff ? "CAMERA_OFF" : "CAMERA_ON",
      mediaType: state.mediaType,
    }).catch(() => {});
  }
}

export async function switchCallCamera(): Promise<void> {
  const state = useCallStore.getState();
  const localStream = state.localStream;
  if (!localStream || !peerConnection) return;
  const videoTrack = localStream.getVideoTracks()[0];
  if (!videoTrack) return;

  const settings = videoTrack.getSettings();
  const currentFacing: "user" | "environment" =
    settings.facingMode === "environment" || state.cameraFacing === "environment"
      ? "environment"
      : "user";
  const nextFacing: "user" | "environment" =
    currentFacing === "environment" ? "user" : "environment";
  const oldDeviceId = settings.deviceId;
  const videoSender = peerConnection
    .getSenders()
    .find((s) => s.track?.kind === "video");

  const acquireCamera = async (
    constraints: MediaTrackConstraints
  ): Promise<MediaStream | null> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: constraints,
        audio: false,
      });
      return stream.getVideoTracks().length > 0 ? stream : null;
    } catch {
      return null;
    }
  };

  // Release the active hardware lens BEFORE requesting the opposite camera
  // so Android/iOS camera sensors don't throw NotReadableError / OverconstrainedError.
  localStream.removeTrack(videoTrack);
  videoTrack.stop();

  let newStream: MediaStream | null =
    (await acquireCamera({ facingMode: { exact: nextFacing } })) ??
    (await acquireCamera({ facingMode: { ideal: nextFacing } }));

  let acquiredOtherDevice = false;
  if (!newStream) {
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    const videoInputs = devices.filter((d) => d.kind === "videoinput");
    const alternateInputs = videoInputs.filter(
      (d) => d.deviceId && d.deviceId !== oldDeviceId
    );
    for (const alt of alternateInputs) {
      newStream = await acquireCamera({ deviceId: { exact: alt.deviceId } });
      if (newStream) {
        acquiredOtherDevice = true;
        break;
      }
    }
  }

  let newVideoTrack = newStream?.getVideoTracks()[0] ?? null;
  let resolvedFacing: "user" | "environment" = nextFacing;

  if (!newVideoTrack) {
    // Restore original camera cleanly if the device genuinely has a single lens
    const restored =
      (await acquireCamera({ facingMode: currentFacing })) ??
      (await acquireCamera({})) ??
      null;
    newVideoTrack = restored?.getVideoTracks()[0] ?? null;
    resolvedFacing = currentFacing;

    useUiStore.getState().pushToast({
      title: "Unable to switch camera",
      description: "Could not access a secondary camera on this device.",
      variant: "info",
    });

    if (!newVideoTrack) return;
  } else {
    const newFacingSetting = newVideoTrack.getSettings().facingMode;
    if (newFacingSetting === "user" || newFacingSetting === "environment") {
      resolvedFacing = newFacingSetting;
    } else if (acquiredOtherDevice) {
      resolvedFacing = nextFacing;
    }
  }

  try {
    newVideoTrack.enabled = true;
    if (videoSender) {
      await videoSender.replaceTrack(newVideoTrack);
    } else {
      peerConnection.addTrack(newVideoTrack, localStream);
    }
    localStream.addTrack(newVideoTrack);
    const updatedStream = new MediaStream(localStream.getTracks());
    useCallStore.setState({
      localStream: updatedStream,
      cameraOff: false,
      cameraFacing: resolvedFacing,
    });
    if (state.callId && state.conversationId && state.cameraOff) {
      void emitSignal(state.conversationId, {
        callId: state.callId,
        signalType: "CAMERA_ON",
        mediaType: state.mediaType,
      }).catch(() => {});
    }
  } catch {
    useUiStore.getState().pushToast({
      title: "Unable to switch camera",
      description: "Camera switch failed. Please try again.",
      variant: "info",
    });
  }
}

export async function handleIncomingCallSignal(
  event: CallSignalEventDto
): Promise<void> {
  const state = useCallStore.getState();

  if (event.signalType === "OFFER") {
    if (state.status !== "idle" && state.callId !== event.callId) {
      await emitSignal(event.conversationId, {
        callId: event.callId,
        signalType: "BUSY",
        mediaType: event.mediaType ?? "AUDIO",
      }).catch(() => {});
      return;
    }
    if (!event.sdp) return;

    pendingOfferSdp = event.sdp;
    pendingIceCandidates = [];
    const mediaType: CallMediaType = event.mediaType ?? "AUDIO";

    useCallStore.setState({
      status: "incoming",
      callId: event.callId,
      conversationId: event.conversationId,
      mediaType,
      peer: {
        userId: event.actorId,
        displayName: event.actorDisplayName,
        avatarUrl: event.actorAvatarUrl ?? null,
      },
      localStream: null,
      remoteStream: null,
      micMuted: false,
      cameraOff: false,
      remoteCameraOff: false,
      minimized: false,
      connectedAt: null,
      errorMessage: null,
    });

    startRingtone("incoming");
    void emitSignal(event.conversationId, {
      callId: event.callId,
      signalType: "RINGING",
      mediaType,
    }).catch(() => {});
    return;
  }

  if (!state.callId || state.callId !== event.callId) {
    return;
  }

  switch (event.signalType) {
    case "RINGING": {
      if (state.status === "calling") {
        useCallStore.setState({ status: "ringing" });
      }
      break;
    }
    case "ANSWER": {
      if (!peerConnection || !event.sdp) return;
      clearCallTimers();
      useCallStore.setState({ status: "connecting" });
      try {
        await peerConnection.setRemoteDescription(
          new RTCSessionDescription({ type: "answer", sdp: event.sdp })
        );
        await flushQueuedIceCandidates(peerConnection);
      } catch {
        useUiStore.getState().pushToast({
          title: "Call connection failed",
          variant: "warning",
        });
        await endCall();
      }
      break;
    }
    case "ICE_CANDIDATE": {
      if (!event.candidate) return;
      try {
        const init = JSON.parse(event.candidate) as RTCIceCandidateInit;
        if (peerConnection && peerConnection.remoteDescription) {
          await peerConnection.addIceCandidate(new RTCIceCandidate(init));
        } else {
          pendingIceCandidates.push(init);
        }
      } catch {
        // Ignore malformed ICE candidate
      }
      break;
    }
    case "DECLINE": {
      useUiStore.getState().pushToast({
        title: "Call declined",
        description: `${state.peer?.displayName ?? "Your friend"} declined the call.`,
        variant: "info",
      });
      recordCallHistory("declined");
      cleanupCallResources();
      break;
    }
    case "BUSY": {
      useUiStore.getState().pushToast({
        title: "Line busy",
        description: `${state.peer?.displayName ?? "Your friend"} is on another call.`,
        variant: "info",
      });
      recordCallHistory("missed");
      cleanupCallResources();
      break;
    }
    case "HANGUP": {
      useUiStore.getState().pushToast({
        title: "Call ended",
        variant: "info",
      });
      recordCallHistory("ended");
      cleanupCallResources();
      break;
    }
    case "CAMERA_OFF": {
      useCallStore.setState({ remoteCameraOff: true });
      break;
    }
    case "CAMERA_ON": {
      useCallStore.setState({ remoteCameraOff: false });
      break;
    }
  }
}
