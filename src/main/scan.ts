// Finds apps to import: Start Menu and Desktop shortcuts, and installed Steam games.
import { shell } from "electron";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { execFile } from "node:child_process";
import path from "node:path";
import os from "node:os";
import type { ScanCandidate } from "../core/types.js";
import { isJunkShortcut } from "../core/library.js";
import { gameFromManifest, libraryPaths, parseVdf } from "../core/steam.js";

function walk(dir: string, depth: number, out: string[]) {
  if (depth < 0) return;
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const n of names) {
    const p = path.join(dir, n);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(p, depth - 1, out);
    else if (/\.lnk$/i.test(n)) out.push(p);
  }
}

const GAME_HINT = /\b(game|games|steam|epic|gog|riot|battle\.net|ubisoft|ea app|origin|minecraft|roblox|xbox)\b/i;

export function scanShortcuts(): ScanCandidate[] {
  if (process.platform !== "win32") return [];
  const env = process.env;
  const roots = [
    env.APPDATA && path.join(env.APPDATA, "Microsoft/Windows/Start Menu/Programs"),
    env.ProgramData && path.join(env.ProgramData, "Microsoft/Windows/Start Menu/Programs"),
    path.join(os.homedir(), "Desktop"),
    env.PUBLIC && path.join(env.PUBLIC, "Desktop"),
  ].filter(Boolean) as string[];
  const files: string[] = [];
  for (const r of roots) walk(r, 3, files);
  const seen = new Set<string>();
  const out: ScanCandidate[] = [];
  for (const f of files) {
    const name = path.basename(f, ".lnk").trim();
    let target = "";
    let args = "";
    let cwd = "";
    try {
      const l = shell.readShortcutLink(f);
      target = l.target;
      args = l.args ?? "";
      cwd = l.cwd ?? "";
    } catch {
      continue;
    }
    if (!target || isJunkShortcut(name, target)) continue;
    if (!/\.exe$/i.test(target)) continue; // skip shortcuts to documents, folders and MSI advertised links
    const key = (target + "|" + args).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!existsSync(target)) continue;
    out.push({ name, kind: "exe", target, args, cwd, source: "startmenu", cover: "", category: GAME_HINT.test(f) || GAME_HINT.test(target) ? "Games" : "", exists: false });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function regValue(key: string, value: string): Promise<string> {
  return new Promise((resolve) => {
    execFile("reg", ["query", key, "/v", value], { windowsHide: true }, (err, stdout) => {
      if (err) return resolve("");
      const m = stdout.match(new RegExp(`${value}\\s+REG_\\w+\\s+(.+)`));
      resolve(m ? m[1].trim() : "");
    });
  });
}

export async function steamRoot(override = ""): Promise<string> {
  if (override && existsSync(override)) return override;
  if (process.platform === "win32") {
    const fromReg = (await regValue("HKCU\\Software\\Valve\\Steam", "SteamPath")).replace(/\//g, "\\");
    if (fromReg && existsSync(fromReg)) return fromReg;
    for (const p of ["C:\\Program Files (x86)\\Steam", "C:\\Program Files\\Steam"]) if (existsSync(p)) return p;
    return "";
  }
  const home = os.homedir();
  for (const p of [path.join(home, "Library/Application Support/Steam"), path.join(home, ".steam/steam"), path.join(home, ".local/share/Steam")]) if (existsSync(p)) return p;
  return "";
}

/** The best local header art for a Steam game, or the store CDN URL. */
export function steamCover(root: string, appid: string): string {
  const cache = path.join(root, "appcache", "librarycache");
  for (const p of [path.join(cache, appid, "header.jpg"), path.join(cache, `${appid}_header.jpg`), path.join(cache, appid, "library_header.jpg")]) if (existsSync(p)) return p;
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`;
}

export async function scanSteam(override = ""): Promise<ScanCandidate[]> {
  const root = await steamRoot(override);
  if (!root) return [];
  let libs: string[] = [root];
  try {
    libs = [...new Set([root, ...libraryPaths(parseVdf(readFileSync(path.join(root, "steamapps", "libraryfolders.vdf"), "utf8")))])];
  } catch {
    /* single library */
  }
  const out: ScanCandidate[] = [];
  const seen = new Set<string>();
  for (const lib of libs) {
    const dir = path.join(lib, "steamapps");
    let names: string[] = [];
    try {
      names = readdirSync(dir).filter((n) => /^appmanifest_\d+\.acf$/.test(n));
    } catch {
      continue;
    }
    for (const n of names) {
      try {
        const g = gameFromManifest(parseVdf(readFileSync(path.join(dir, n), "utf8")));
        if (!g || seen.has(g.appid)) continue;
        seen.add(g.appid);
        out.push({ name: g.name, kind: "steam", target: g.appid, args: "", cwd: "", source: "steam", cover: steamCover(root, g.appid), category: "Games", exists: false });
      } catch {
        /* unreadable manifest */
      }
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
