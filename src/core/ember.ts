// The Ember family: where each app lives on GitHub and on disk.
import type { EmberApp } from "./types";

export const OWNER = "IceTeaaaaaaaaaaaaaaaaaaaaaaa"; // 23 a's

export const EMBER_APPS: EmberApp[] = [
  {
    id: "ember-notes",
    name: "Ember Notes",
    tagline: "Notes, boards and whiteboards on your Obsidian vault, with an MCP server for AI agents.",
    repo: `${OWNER}/Ember-Notes`,
    glyph: "notebook",
    colors: ["#ff9f0a", "#ff6a00"],
    exe: ["Ember.exe"],
    dirs: ["Programs/ember-notes"],
    registry: /^Ember \d/,
  },
  {
    id: "ember-music",
    name: "Ember Music",
    tagline: "A calm YouTube Music player with a spinning record, synced lyrics and karaoke.",
    repo: `${OWNER}/Ember-Music`,
    glyph: "music",
    colors: ["#ff375f", "#ff9f0a"],
    exe: ["Ember Music.exe"],
    dirs: ["Programs/ember-music"],
    registry: /^Ember Music\b/,
  },
  {
    id: "ember-design",
    name: "Ember Design",
    tagline: "Design on an infinite canvas: frames, vectors, components and prototypes.",
    repo: `${OWNER}/Ember-Design`,
    glyph: "pen",
    colors: ["#bf5af2", "#0a84ff"],
    exe: ["Ember Design.exe", "ember-design.exe"],
    dirs: ["Ember Design", "Programs/Ember Design", "Programs/ember-design"],
    registry: /^Ember Design\b/,
  },
];

/** Compare dotted versions ("v0.6.1" vs "0.10.0"). Returns -1, 0 or 1. */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, "").split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

/** The installer to download for this platform from a release's assets. */
export function pickAsset(assets: ReleaseAsset[], platform: string, arch = "x64"): ReleaseAsset | null {
  const by = (re: RegExp) => assets.find((a) => re.test(a.name)) ?? null;
  if (platform === "win32") return by(/setup.*\.exe$/i) ?? by(/\.msi$/i) ?? by(/\.exe$/i);
  if (platform === "darwin") return by(new RegExp(`${arch === "arm64" ? "arm64" : "x64"}.*\\.dmg$`, "i")) ?? by(/\.dmg$/i);
  return by(/\.AppImage$/i) ?? by(/\.deb$/i);
}

/** Version from a registry DisplayName like "Ember Music 0.1.4". */
export function versionFromName(name: string): string {
  return name.match(/(\d+\.\d+(?:\.\d+)?)\s*$/)?.[1] ?? "";
}
