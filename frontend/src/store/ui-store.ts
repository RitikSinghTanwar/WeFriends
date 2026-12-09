import { create } from "zustand";

export type AppTheme = "light" | "dark";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "info" | "warning";
  href?: string;
  actorName?: string;
  avatarUrl?: string | null;
}

const THEME_STORAGE_KEY = "doodle_theme";

function applyThemeToDom(theme: AppTheme) {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }
}

interface UiState {
  nearbySharingPreview: boolean;
  discoveryView: "map" | "cards";
  discoveryRadiusKm: number;
  discoverySelectedInterest: string;
  isNavDrawerOpen: boolean;
  isChatThreadOpen: boolean;
  activeChatConversationId: string | null;
  stompConnected: boolean;
  theme: AppTheme;
  toasts: ToastMessage[];
  setNearbySharingPreview: (enabled: boolean) => void;
  setDiscoveryView: (view: "map" | "cards") => void;
  setDiscoveryRadiusKm: (km: number) => void;
  setDiscoverySelectedInterest: (interest: string) => void;
  setNavDrawerOpen: (open: boolean) => void;
  setChatThreadOpen: (open: boolean) => void;
  setActiveChatConversationId: (conversationId: string | null) => void;
  setStompConnected: (connected: boolean) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  nearbySharingPreview: true,
  discoveryView: "map",
  discoveryRadiusKm: 5,
  discoverySelectedInterest: "All",
  isNavDrawerOpen: false,
  isChatThreadOpen: false,
  activeChatConversationId: null,
  stompConnected: false,
  theme: "light",
  toasts: [],
  setNearbySharingPreview: (enabled) => set({ nearbySharingPreview: enabled }),
  setDiscoveryView: (view) => set({ discoveryView: view }),
  setDiscoveryRadiusKm: (km) => set({ discoveryRadiusKm: km }),
  setDiscoverySelectedInterest: (interest) => set({ discoverySelectedInterest: interest }),
  setNavDrawerOpen: (open) => set({ isNavDrawerOpen: open }),
  setChatThreadOpen: (open) => set({ isChatThreadOpen: open }),
  setActiveChatConversationId: (conversationId) =>
    set({ activeChatConversationId: conversationId }),
  setStompConnected: (connected) => set({ stompConnected: connected }),
  setTheme: (theme) => {
    applyThemeToDom(theme);
    set({ theme });
  },
  toggleTheme: () =>
    set((state) => {
      const next: AppTheme = state.theme === "dark" ? "light" : "dark";
      applyThemeToDom(next);
      return { theme: next };
    }),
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
