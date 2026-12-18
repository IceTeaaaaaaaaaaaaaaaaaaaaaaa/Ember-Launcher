// Settings, in <userData>/config.json.
import { app } from "electron";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export interface Appearance {
  theme: "dark" | "light" | "system";
  accent: string;
  artGlow: boolean;
  scene: string;
  glow: string;
  themeColors: boolean;
}

export interface Config {
  appearance: Appearance;
  trayOnClose: boolean;
  /** Hide the launcher after starting something. */
  hideOnLaunch: boolean;
  openAtLogin: boolean;
  autoUpdate: boolean;
  /** Check GitHub for new versions of the Ember apps. */
  emberUpdates: boolean;
  sidebarCollapsed: boolean;
  globalShortcut: boolean;
  /** Count time while library apps are running. */
  trackPlaytime: boolean;
  view: "grid" | "list";
  sort: "name" | "recent" | "most" | "playtime" | "added";
  /** User categories, in sidebar order. */
  categories: string[];
  /** Show the Ember apps on Home. */
  showEmber: boolean;
  mcp: { enabled: boolean; port: number; token: string };
  /** Steam folder override; empty = auto. */
  steamPath: string;
  firstRun: boolean;
}

const DEFAULTS: Config = {
  appearance: { theme: "dark", accent: "orange", artGlow: true, scene: "auto", glow: "strong", themeColors: true },
  trayOnClose: true,
  hideOnLaunch: false,
  openAtLogin: false,
  autoUpdate: true,
  emberUpdates: true,
  sidebarCollapsed: false,
  globalShortcut: true,
  trackPlaytime: true,
  view: "grid",
  sort: "recent",
  categories: ["Games", "Work", "Creative", "Tools"],
  showEmber: true,
  mcp: { enabled: true, port: 39471, token: "" },
  steamPath: "",
  firstRun: true,
};

const file = () => path.join(app.getPath("userData"), "config.json");

export function loadConfig(): Config {
  let raw: Partial<Config> = {};
  try {
    raw = JSON.parse(readFileSync(file(), "utf8"));
  } catch {
    /* first run */
  }
  const c: Config = { ...DEFAULTS, ...raw, appearance: { ...DEFAULTS.appearance, ...raw.appearance }, mcp: { ...DEFAULTS.mcp, ...raw.mcp } };
  if (!Array.isArray(c.categories)) c.categories = [...DEFAULTS.categories];
  if (!c.mcp.token) c.mcp.token = crypto.randomBytes(12).toString("hex");
  return c;
}

let pending: NodeJS.Timeout | null = null;
export function saveConfig(c: Config, now = false) {
  const write = () => {
    pending = null;
    const tmp = file() + ".tmp";
    writeFileSync(tmp, JSON.stringify(c, null, 2));
    renameSync(tmp, file());
  };
  if (pending) clearTimeout(pending);
  if (now) write();
  else pending = setTimeout(write, 400);
}
