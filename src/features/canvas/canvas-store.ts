import { createStore } from "zustand/vanilla";
import type { Block } from "./blocks/block-registry";

export type Draft = {
  title: string;
  blocks: Block[];
  contentFormatVersion: number;
  description?: string;
  thumbnailAssetId?: string | null;
  tagLabels?: string[];
  canonicalUrlOverride?: string | null;
  readerThemeCode?: number;
  wide?: boolean;
};

type CanvasState = {
  draft: Draft;
  past: Draft[];
  future: Draft[];
  edit: (update: (draft: Draft) => Draft) => void;
  undo: () => void;
  redo: () => void;
  replace: (draft: Draft) => void;
};

export function createCanvasStore(draft: Draft) {
  return createStore<CanvasState>((set) => ({
    draft,
    replace: (draft) => set({ draft, past: [], future: [] }),
    past: [],
    future: [],
    edit: (update) =>
      set((state) => {
        const draft = update(state.draft);
        return draft === state.draft
          ? state
          : {
              draft,
              past: [...state.past.slice(-99), state.draft],
              future: [],
            };
      }),
    undo: () =>
      set((state) => {
        const previous = state.past.at(-1);
        if (!previous) return state;
        return {
          draft: previous,
          past: state.past.slice(0, -1),
          future: [state.draft, ...state.future],
        };
      }),
    redo: () =>
      set((state) => {
        const next = state.future[0];
        if (!next) return state;
        return {
          draft: next,
          past: [...state.past, state.draft],
          future: state.future.slice(1),
        };
      }),
  }));
}
