// The app library, in <userData>/library.json.
import { app } from "electron";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import type { AppEntry } from "../core/types.js";
import { newEntry, normalize, sameTarget } from "../core/library.js";

export class Library {
  apps: AppEntry[] = [];
  private pending: NodeJS.Timeout | null = null;
  constructor(private readonly onChange: (apps: AppEntry[]) => void) {
    try {
      const raw = JSON.parse(readFileSync(this.file, "utf8"));
      this.apps = (Array.isArray(raw.apps) ? raw.apps : []).map(normalize).filter(Boolean) as AppEntry[];
    } catch {
      /* first run */
    }
  }

  private get file() {
    return path.join(app.getPath("userData"), "library.json");
  }

  get(id: string) {
    return this.apps.find((a) => a.id === id);
  }

  find(q: string): AppEntry | undefined {
    const l = q.toLowerCase();
    return this.get(q) ?? this.apps.find((a) => a.name.toLowerCase() === l) ?? this.apps.find((a) => a.name.toLowerCase().includes(l));
  }

  /** Add entries, skipping ones whose target is already in the library. Returns the added ones. */
  add(items: (Partial<AppEntry> & { name: string; kind: AppEntry["kind"]; target: string })[]): AppEntry[] {
    const added: AppEntry[] = [];
    for (const it of items) {
      if (this.apps.some((a) => sameTarget(a, it))) continue;
      const e = newEntry(it);
      this.apps.push(e);
      added.push(e);
    }
    if (added.length) this.changed();
    return added;
  }

  update(id: string, patch: Partial<AppEntry>): AppEntry | undefined {
    const i = this.apps.findIndex((a) => a.id === id);
    if (i < 0) return undefined;
    const { id: _ignore, ...rest } = patch;
    this.apps[i] = { ...this.apps[i], ...rest };
    this.changed();
    return this.apps[i];
  }

  remove(ids: string[]) {
    const n = this.apps.length;
    this.apps = this.apps.filter((a) => !ids.includes(a.id));
    if (this.apps.length !== n) this.changed();
  }

  /** Rename a category on every app that uses it ("" clears it). */
  renameCategory(from: string, to: string) {
    let hit = false;
    for (const a of this.apps)
      if (a.category === from) {
        a.category = to;
        hit = true;
      }
    if (hit) this.changed();
  }

  changed(quiet = false) {
    if (!quiet) this.onChange(this.apps);
    if (this.pending) clearTimeout(this.pending);
    this.pending = setTimeout(() => this.flush(), 500);
  }

  flush() {
    if (this.pending) clearTimeout(this.pending);
    this.pending = null;
    const tmp = this.file + ".tmp";
    writeFileSync(tmp, JSON.stringify({ version: 1, apps: this.apps }, null, 2));
    renameSync(tmp, this.file);
  }
}
