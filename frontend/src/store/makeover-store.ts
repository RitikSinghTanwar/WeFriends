import { create } from "zustand";
import type { ActiveAvatarMakeoverSummaryDto } from "@/services/makeovers";

interface AvatarMakeoverStoreState {
  byUserId: Record<string, ActiveAvatarMakeoverSummaryDto>;
  setMakeovers: (items: ActiveAvatarMakeoverSummaryDto[]) => void;
  clear: () => void;
}

export const useAvatarMakeoverStore = create<AvatarMakeoverStoreState>(
  (set) => ({
    byUserId: {},
    setMakeovers: (items) => {
      const next: Record<string, ActiveAvatarMakeoverSummaryDto> = {};
      const now = Date.now();
      for (const item of items) {
        const exp = new Date(item.expiresAt).getTime();
        if (!Number.isFinite(exp) || exp > now) {
          next[item.targetUserId] = item;
        }
      }
      set({ byUserId: next });
    },
    clear: () => set({ byUserId: {} }),
  })
);
