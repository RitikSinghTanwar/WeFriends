import { create } from "zustand";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "info" | "warning";
}

interface UiState {
  nearbySharingPreview: boolean;
  discoveryView: "map" | "cards";
  isNavDrawerOpen: boolean;
  toasts: ToastMessage[];
  setNearbySharingPreview: (enabled: boolean) => void;
  setDiscoveryView: (view: "map" | "cards") => void;
  setNavDrawerOpen: (open: boolean) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  nearbySharingPreview: true,
  discoveryView: "map",
  isNavDrawerOpen: false,
  toasts: [],
  setNearbySharingPreview: (enabled) => set({ nearbySharingPreview: enabled }),
  setDiscoveryView: (view) => set({ discoveryView: view }),
  setNavDrawerOpen: (open) => set({ isNavDrawerOpen: open }),
  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((item) => item.id !== id),
      }));
    }, 4000);
  },
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id),
    })),
}));

