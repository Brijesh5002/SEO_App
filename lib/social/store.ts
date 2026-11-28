import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CreatorSummary {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string | null;
  niche: string;
  platforms: string[];
}

export interface DraftPostPrefill {
  title: string;
  caption?: string;
  platforms?: string[];
  hashtags?: string[];
}

interface CadenceStore {
  activeCreatorId: string;
  setActiveCreatorId: (id: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  draftPrefill: DraftPostPrefill | null;
  setDraftPrefill: (prefill: DraftPostPrefill | null) => void;
}

export const useCadenceStore = create<CadenceStore>()(
  persist(
    (set) => ({
      activeCreatorId: "all",
      setActiveCreatorId: (id) => set({ activeCreatorId: id }),
      globalSearch: "",
      setGlobalSearch: (q) => set({ globalSearch: q }),
      sidebarOpen: false,
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      draftPrefill: null,
      setDraftPrefill: (prefill) => set({ draftPrefill: prefill }),
    }),
    {
      name: "cadence-ui-store",
      partialize: (state) => ({
        activeCreatorId: state.activeCreatorId,
      }),
    }
  )
);
