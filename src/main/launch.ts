// Starting apps, noticing which are running, and counting their time.
import { shell } from "electron";
import { spawn, execFile } from "node:child_process";
import path from "node:path";
import { existsSync } from "node:fs";
import type { AppEntry } from "../core/types.js";
import { splitArgs } from "../core/library.js";

const linkTargets = new Map<string, string>();

/** The executable an entry runs, when we can know it (for running detection and icons). */
export function exeOf(a: AppEntry): string {
  if (a.kind === "exe" || a.kind === "ember") return a.target;
  if (a.kind === "shortcut") {
    if (!linkTargets.has(a.target)) {
      let t = "";
      try {
        t = shell.readShortcutLink(a.target).target;
      } catch {
        /* not a readable link */
      }
      linkTargets.set(a.target, t);
    }
    return linkTargets.get(a.target) ?? "";
  }
  return "";
}

export async function launch(a: AppEntry): Promise<void> {
  switch (a.kind) {
    case "url":
      await shell.openExternal(a.target);
      return;
    case "steam":
      await shell.openExternal(`steam://rungameid/${a.target}`);
      return;
    case "folder":
    case "shortcut": {
      const err = await shell.openPath(a.target);
      if (err) throw new Error(err);
      return;
    }
    default: {
      if (!existsSync(a.target)) throw new Error(`Can't find ${a.target}`);
      const args = splitArgs(a.args);
      const cwd = a.cwd && existsSync(a.cwd) ? a.cwd : path.dirname(a.target);
      if (a.admin && process.platform === "win32") {
        const list = args.length ? ` -ArgumentList ${args.map((x) => `'${x.replace(/'/g, "''")}'`).join(",")}` : "";
        const ps = `Start-Process -FilePath '${a.target.replace(/'/g, "''")}' -WorkingDirectory '${cwd.replace(/'/g, "''")}' -Verb RunAs${list}`;
        await new Promise<void>((res, rej) => execFile("powershell", ["-NoProfile", "-Command", ps], { windowsHide: true }, (e) => (e ? rej(new Error("Windows didn't allow running as administrator")) : res())));
        return;
      }
      if (/\.(bat|cmd)$/i.test(a.target)) {
        const err = await shell.openPath(a.target);
        if (err) throw new Error(err);
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const child = spawn(a.target, args, { cwd, detached: true, stdio: "ignore", windowsHide: false });
        child.once("error", reject);
        child.once("spawn", () => {
          child.unref();
          resolve();
        });
      });
    }
  }
}

/** Lowercase image names of every running process. */
export function runningImages(): Promise<Set<string>> {
  return new Promise((resolve) => {
    if (process.platform === "win32") {
      execFile("tasklist", ["/fo", "csv", "/nh"], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
        if (err) return resolve(new Set());
        const set = new Set<string>();
        for (const line of stdout.split(/\r?\n/)) {
          const m = line.match(/^"([^"]+)"/);
          if (m) set.add(m[1].toLowerCase());
        }
        resolve(set);
      });
    } else {
      execFile("ps", ["-axco", "comm"], (err, stdout) => resolve(new Set(err ? [] : stdout.split("\n").map((s) => s.trim().toLowerCase()).filter(Boolean))));
    }
  });
}

/** Polls running processes; reports changes and adds elapsed seconds to running apps. */
export class Watcher {
  running = new Set<string>();
  private last = Date.now();
  private timer: NodeJS.Timeout | null = null;
  constructor(
    private readonly apps: () => AppEntry[],
    private readonly onTick: (running: string[], elapsed: Map<string, number>) => void,
  ) {}

  start(ms = 8000) {
    this.stop();
    void this.tick();
    this.timer = setInterval(() => void this.tick(), ms);
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick() {
    const images = await runningImages();
    const now = Date.now();
    const dt = Math.min(60, (now - this.last) / 1000);
    this.last = now;
    const next = new Set<string>();
    const elapsed = new Map<string, number>();
    for (const a of this.apps()) {
      const exe = exeOf(a);
      if (!exe) continue;
      if (images.has(path.basename(exe).toLowerCase())) {
        next.add(a.id);
        if (this.running.has(a.id)) elapsed.set(a.id, dt);
      }
    }
    this.running = next;
    this.onTick([...next], elapsed);
  }
}
