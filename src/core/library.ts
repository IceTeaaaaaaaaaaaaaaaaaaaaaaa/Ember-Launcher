// Pure helpers for the app library: ids, search, sorting, display.
import type { AppEntry, AppKind } from "./types";

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "app";
}

export function newEntry(p: Partial<AppEntry> & { name: string; kind: AppKind; target: string }, now = Date.now()): AppEntry {
  return {
    id: p.id ?? `${slug(p.name)}-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: p.name,
    kind: p.kind,
    target: p.target,
    args: p.args ?? "",
    cwd: p.cwd ?? "",
    category: p.category ?? "",
    favorite: p.favorite ?? false,
    hidden: p.hidden ?? false,
    source: p.source ?? "manual",
    addedAt: p.addedAt ?? now,
    lastLaunched: p.lastLaunched ?? 0,
    launches: p.launches ?? 0,
    playtime: p.playtime ?? 0,
    cover: p.cover ?? "",
    admin: p.admin ?? false,
    note: p.note ?? "",
  };
}

/** Normalize a stored entry (older files may miss fields). */
export function normalize(raw: Partial<AppEntry>): AppEntry | null {
  if (!raw || typeof raw.name !== "string" || typeof raw.target !== "string" || !raw.kind) return null;
  return newEntry(raw as AppEntry, raw.addedAt ?? Date.now());
}

/** Same target = same app (case-insensitive on Windows paths). */
export function sameTarget(a: { kind: string; target: string; args?: string }, b: { kind: string; target: string; args?: string }): boolean {
  const n = (s: string) => s.trim().replace(/\//g, "\\").toLowerCase();
  return a.kind === b.kind && n(a.target) === n(b.target) && (a.args ?? "").trim() === (b.args ?? "").trim();
}

/** Fuzzy match score: higher is better, 0 = no match. Prefix and word-start hits win. */
export function score(query: string, text: string): number {
  const q = query.trim().toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 1;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 800 - t.length;
  const words = t.split(/[\s\-_.:]+/);
  if (words.some((w) => w.startsWith(q))) return 600 - t.length;
  const initials = words.map((w) => w[0] ?? "").join("");
  if (initials.startsWith(q)) return 500 - t.length;
  const at = t.indexOf(q);
  if (at >= 0) return 400 - at;
  // subsequence
  let i = 0;
  let gaps = 0;
  for (const ch of t) {
    if (ch === q[i]) i++;
    else if (i > 0) gaps++;
    if (i === q.length) return Math.max(1, 200 - gaps * 4);
  }
  return 0;
}

export type SortKey = "name" | "recent" | "most" | "playtime" | "added";

export function sortApps(list: AppEntry[], key: SortKey): AppEntry[] {
  const by: Record<SortKey, (a: AppEntry, b: AppEntry) => number> = {
    name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    recent: (a, b) => b.lastLaunched - a.lastLaunched || a.name.localeCompare(b.name),
    most: (a, b) => b.launches - a.launches || a.name.localeCompare(b.name),
    playtime: (a, b) => b.playtime - a.playtime || a.name.localeCompare(b.name),
    added: (a, b) => b.addedAt - a.addedAt,
  };
  return [...list].sort(by[key]);
}

export function searchApps(list: AppEntry[], q: string): AppEntry[] {
  if (!q.trim()) return list;
  return list
    .map((a) => ({ a, s: Math.max(score(q, a.name), score(q, a.category) * 0.5, score(q, a.note) * 0.3) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .map((x) => x.a);
}

/** "2h 14m", "38m", "under a minute". */
export function formatPlaytime(sec: number): string {
  if (sec < 60) return sec > 0 ? "under a minute" : "never";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h >= 100) return `${h}h`;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** "just now", "5 minutes ago", "yesterday", "3 days ago", or a date. */
export function timeAgo(ts: number, now = Date.now()): string {
  if (!ts) return "never";
  const s = Math.max(0, (now - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} minute${s < 120 ? "" : "s"} ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hour${s < 7200 ? "" : "s"} ago`;
  const d = Math.floor(s / 86400);
  if (d === 1) return "yesterday";
  if (d < 30) return `${d} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** Split a command-line argument string, honoring double quotes. */
export function splitArgs(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  let has = false;
  for (const ch of s) {
    if (ch === '"') {
      q = !q;
      has = true;
    } else if (/\s/.test(ch) && !q) {
      if (cur || has) out.push(cur);
      cur = "";
      has = false;
    } else cur += ch;
  }
  if (cur || has) out.push(cur);
  return out;
}

/** Shortcut names that are uninstallers, docs or helpers rather than apps. */
export function isJunkShortcut(name: string, target: string): boolean {
  return /\b(uninstall|uninst|remove|readme|read me|help|documentation|manual|license|release notes|website|support|changelog|what's new|setup|repair|update)\b/i.test(name) || /(unins\d*|uninstall|setup|update)\.exe$/i.test(target) || /\.(url|txt|pdf|html?|chm|rtf|md)$/i.test(target);
}

export function kindForPath(p: string): AppKind {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(p) && !/^[a-z]:\\/i.test(p)) return "url";
  if (/\.lnk$/i.test(p)) return "shortcut";
  if (/\.(exe|bat|cmd|com|appref-ms)$/i.test(p) || /\.app$/i.test(p)) return "exe";
  return "folder";
}

export function nameFromPath(p: string): string {
  const base = p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? p;
  return base.replace(/\.(exe|lnk|bat|cmd|app|appref-ms)$/i, "").replace(/[_]+/g, " ").trim() || p;
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
