import { create } from "zustand";
import type { MysterySketchViewDto } from "@/services/sketch-match";

type SketchStrokeSender = (sessionId: string, strokeJson: string) => boolean;

interface SketchMatchStoreState {
  session: MysterySketchViewDto | null;
  stompSender: SketchStrokeSender | null;
  setSession: (session: MysterySketchViewDto | null) => void;
  registerStompSender: (sender: SketchStrokeSender | null) => void;
}

export const useSketchMatchStore = create<SketchMatchStoreState>((set) => ({
  session: null,
  stompSender: null,
  setSession: (session) => set({ session }),
  registerStompSender: (stompSender) => set({ stompSender }),
}));
