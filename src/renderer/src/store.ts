// Tiny global store (useSyncExternalStore) for the app UI state.
import { useSyncExternalStore } from "react";
import type { AppEntry, EmberStatus } from "../../core/types";

export function createStore<T extends object>(init: T) {
  let state = init;
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return {
    get: () => state,
    set(patch: Partial<T> | ((s: T) => Partial<T>)) {
      state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
      listeners.forEach((l) => l());
    },
    subscribe,
    /** Select a primitive or an existing reference (never build new objects in `sel`). */
    use<U>(sel: (s: T) => U): U {
      return useSyncExternalStore(subscribe, () => sel(state));
    },
  };
}

export type LibraryFilter = "all" | "favorites" | "recent" | "hidden" | `cat:${string}`;

export type Route = { name: "home" } | { name: "library"; filter: LibraryFilter } | { name: "ember"; id?: string } | { name: "app"; id: string } | { name: "stats" };

export interface MenuItem {
  label?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  checked?: boolean;
  hint?: string;
  submenu?: () => MenuItem[];
}

export interface Toast {
  id: number;
  text: string;
  kind: "ok" | "error" | "info";
  action?: { label: string; run: () => void };
}

export interface Config {
  appearance: { theme: "dark" | "light" | "system"; accent: string; artGlow: boolean; scene: string; glow: string; themeColors: boolean };
  trayOnClose: boolean;
  hideOnLaunch: boolean;
  openAtLogin: boolean;
  autoUpdate: boolean;
  emberUpdates: boolean;
  sidebarCollapsed: boolean;
  globalShortcut: boolean;
  trackPlaytime: boolean;
  view: "grid" | "list";
  sort: "name" | "recent" | "most" | "playtime" | "added";
  categories: string[];
  showEmber: boolean;
  mcp: { enabled: boolean; port: number; token: string };
  steamPath: string;
  firstRun: boolean;
}

export const appStore = createStore({
  history: [{ name: "home" } as Route],
  at: 0,
  palette: false,
  paletteQuery: "",
  settings: false as false | string,
  /** Add-app sheet: "menu" chooser, "import" scanner, or editing an app id. */
  sheet: null as null | { kind: "add" } | { kind: "import"; source: "startmenu" | "steam" | "all" } | { kind: "edit"; id: string } | { kind: "url" },
  config: null as Config | null,
  apps: [] as AppEntry[],
  running: [] as string[],
  ember: [] as EmberStatus[],
  toasts: [] as Toast[],
  menu: null as null | { x: number; y: number; items: MenuItem[] },
  dialog: null as null | { title: string; label: string; value: string; confirm: string; onSubmit: (v: string) => void },
  /** Kept for the shared Backdrop (album colors in Ember Music); always null here. */
  artColors: null as null | number[][],
  nowPlaying: false,
  update: { state: "idle" } as { state: string; version?: string; percent?: number; error?: string; manual?: boolean },
  version: "",
  platform: "win32",
  dragging: false,
});

export const route = () => {
  const s = appStore.get();
  return s.history[s.at];
};

export function nav(r: Route) {
  appStore.set((s) => {
    const cur = s.history[s.at];
    if (JSON.stringify(cur) === JSON.stringify(r)) return {};
    const history = [...s.history.slice(0, s.at + 1), r].slice(-60);
    return { history, at: history.length - 1 };
  });
}

export const back = () => appStore.set((s) => ({ at: Math.max(0, s.at - 1) }));
export const forward = () => appStore.set((s) => ({ at: Math.min(s.history.length - 1, s.at + 1) }));

let toastId = 0;
export function toast(text: string, kind: Toast["kind"] = "ok", action?: Toast["action"]) {
  const id = ++toastId;
  appStore.set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind, action }] }));
  setTimeout(() => appStore.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === "error" ? 5200 : 2800);
}

export function openMenu(e: { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void }, items: MenuItem[]) {
  e.preventDefault?.();
  e.stopPropagation?.();
  appStore.set({ menu: { x: e.clientX, y: e.clientY, items } });
}
