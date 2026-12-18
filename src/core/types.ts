// Shared shapes between the main process and the interface.

export type AppKind = "ember" | "exe" | "shortcut" | "url" | "steam" | "folder";

export interface AppEntry {
  id: string;
  name: string;
  kind: AppKind;
  /** Executable / shortcut / folder path, a URL, or for Steam the app id. */
  target: string;
  args: string;
  cwd: string;
  /** User category ("Games", "Work", …); empty = none. */
  category: string;
  favorite: boolean;
  hidden: boolean;
  /** Where it came from: "manual", "startmenu", "steam", "ember". */
  source: string;
  addedAt: number;
  lastLaunched: number;
  launches: number;
  /** Seconds spent running, counted for apps the launcher started itself. */
  playtime: number;
  /** Optional cover image (https or file path) shown on cards; Steam fills it with the game's header art. */
  cover: string;
  /** Run as administrator (Windows, exe only). */
  admin: boolean;
  note: string;
}

export interface EmberApp {
  id: string;
  name: string;
  tagline: string;
  repo: string;
  /** Lucide icon name used for the app tile. */
  glyph: "notebook" | "music" | "pen" | "rocket";
  /** Tile gradient (two hex colors). */
  colors: [string, string];
  /** Executable names we look for in install folders. */
  exe: string[];
  /** Folders under %LOCALAPPDATA% (or Programs) the installer uses. */
  dirs: string[];
  /** Matches the DisplayName in the Windows uninstall registry. */
  registry: RegExp;
}

export interface EmberStatus {
  id: string;
  installed: boolean;
  path: string;
  version: string;
  latest: string;
  notes: string;
  publishedAt: string;
  assetUrl: string;
  assetName: string;
  assetSize: number;
  releaseUrl: string;
  updateAvailable: boolean;
  running: boolean;
  /** Install / update progress 0-100 while downloading, -1 otherwise. */
  progress: number;
  busy: "" | "downloading" | "installing";
  error: string;
}

export interface ScanCandidate {
  name: string;
  kind: AppKind;
  target: string;
  args: string;
  cwd: string;
  source: string;
  cover: string;
  category: string;
  /** Already in the library. */
  exists: boolean;
}

export interface LaunchState {
  /** App ids currently running (started by us or detected). */
  running: string[];
}
