// The Ember apps: find installs, read GitHub releases, download and run installers.
import { app, net, shell } from "electron";
import { createWriteStream, existsSync, readFileSync, mkdirSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import path from "node:path";
import type { EmberApp, EmberStatus } from "../core/types.js";
import { compareVersions, EMBER_APPS, pickAsset, ReleaseAsset, versionFromName } from "../core/ember.js";
import { readFromAsar } from "./asar";

interface RegEntry {
  name: string;
  icon: string;
  location: string;
  uninstall: string;
  version: string;
}

function readUninstallKeys(): Promise<RegEntry[]> {
  if (process.platform !== "win32") return Promise.resolve([]);
  const roots = ["HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall"];
  return Promise.all(
    roots.map(
      (root) =>
        new Promise<RegEntry[]>((resolve) => {
          execFile("reg", ["query", root, "/s", "/f", "Ember", "/d"], { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (_e, stdout) => {
            const out: RegEntry[] = [];
            // "reg /f /d" only lists matching values; query each matching key in full.
            const keys = [...new Set((stdout ?? "").split(/\r?\n/).filter((l) => /^HKEY_/.test(l)).map((l) => l.trim()))];
            if (!keys.length) return resolve(out);
            let left = keys.length;
            for (const k of keys)
              execFile("reg", ["query", k], { windowsHide: true }, (_e2, body) => {
                const val = (n: string) => (body ?? "").match(new RegExp(`^\\s+${n}\\s+REG_\\w+\\s+(.*)$`, "m"))?.[1]?.trim() ?? "";
                const name = val("DisplayName");
                if (name) out.push({ name, icon: val("DisplayIcon").replace(/,\d+$/, "").replace(/^"|"$/g, ""), location: val("InstallLocation").replace(/^"|"$/g, ""), uninstall: val("QuietUninstallString") || val("UninstallString"), version: val("DisplayVersion") });
                if (--left === 0) resolve(out);
              });
          });
        }),
    ),
  ).then((x) => x.flat());
}

/** The installed version from the app's own package.json (packed in app.asar, or unpacked in app/). */
function asarVersion(exe: string): string {
  const res = path.join(path.dirname(exe), "resources");
  try {
    const packed = readFromAsar(path.join(res, "app.asar"), "package.json");
    const v = JSON.parse((packed ?? readFileSync(path.join(res, "app", "package.json"))).toString("utf8")).version;
    if (v) return v;
  } catch {
    /* no readable package.json */
  }
  return "";
}

interface Release {
  tag: string;
  notes: string;
  publishedAt: string;
  url: string;
  asset: ReleaseAsset | null;
  error: string;
}

const RELEASE_TTL = 20 * 60 * 1000;

export class EmberManager {
  status = new Map<string, EmberStatus>();
  private releases = new Map<string, { at: number; r: Release }>();
  private uninstall = new Map<string, string>();

  constructor(private readonly onChange: (s: EmberStatus[]) => void) {
    for (const a of EMBER_APPS) this.status.set(a.id, blank(a.id));
  }

  list(): EmberStatus[] {
    return EMBER_APPS.map((a) => this.status.get(a.id)!);
  }

  private set(id: string, patch: Partial<EmberStatus>, quiet = false) {
    const cur = this.status.get(id)!;
    const next = { ...cur, ...patch };
    next.updateAvailable = next.installed && !!next.latest && !!next.version && compareVersions(next.latest, next.version) > 0;
    this.status.set(id, next);
    if (!quiet) this.onChange(this.list());
  }

  /** Where each app is installed, from the registry and the usual folders. */
  async detect() {
    const reg = await readUninstallKeys();
    const local = process.env.LOCALAPPDATA ?? "";
    for (const a of EMBER_APPS) {
      const hit = reg.find((r) => a.registry.test(r.name));
      let exe = "";
      if (hit?.icon && /\.exe$/i.test(hit.icon) && existsSync(hit.icon)) exe = hit.icon;
      if (!exe && hit?.location) exe = a.exe.map((e) => path.join(hit.location, e)).find(existsSync) ?? "";
      if (!exe && local) for (const d of a.dirs) for (const e of a.exe) if (!exe && existsSync(path.join(local, d, e))) exe = path.join(local, d, e);
      if (hit?.uninstall) this.uninstall.set(a.id, hit.uninstall);
      const version = exe ? asarVersion(exe) || hit?.version || versionFromName(hit?.name ?? "") : "";
      this.set(a.id, { installed: !!exe, path: exe, version }, true);
    }
    this.onChange(this.list());
  }

  setRunning(images: Set<string>) {
    let changed = false;
    for (const a of EMBER_APPS) {
      const s = this.status.get(a.id)!;
      const running = !!s.path && images.has(path.basename(s.path).toLowerCase());
      if (running !== s.running) {
        this.set(a.id, { running }, true);
        changed = true;
      }
    }
    if (changed) this.onChange(this.list());
  }

  async release(a: EmberApp, force = false): Promise<Release> {
    const hit = this.releases.get(a.id);
    if (hit && !force && Date.now() - hit.at < RELEASE_TTL) return hit.r;
    let r: Release;
    try {
      const res = await net.fetch(`https://api.github.com/repos/${a.repo}/releases/latest`, { headers: { "User-Agent": "Ember-Launcher", Accept: "application/vnd.github+json" } });
      if (res.status === 404) r = { tag: "", notes: "", publishedAt: "", url: `https://github.com/${a.repo}`, asset: null, error: "No release yet" };
      else if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
      else {
        const j = (await res.json()) as { tag_name: string; body: string; published_at: string; html_url: string; assets: ReleaseAsset[] };
        r = { tag: j.tag_name.replace(/^v/, ""), notes: j.body ?? "", publishedAt: j.published_at, url: j.html_url, asset: pickAsset(j.assets ?? [], process.platform, process.arch), error: "" };
      }
    } catch (e) {
      r = { tag: hit?.r.tag ?? "", notes: hit?.r.notes ?? "", publishedAt: hit?.r.publishedAt ?? "", url: `https://github.com/${a.repo}/releases`, asset: hit?.r.asset ?? null, error: e instanceof Error ? e.message : String(e) };
    }
    this.releases.set(a.id, { at: Date.now(), r });
    return r;
  }

  async checkReleases(force = false) {
    await Promise.all(
      EMBER_APPS.map(async (a) => {
        const r = await this.release(a, force);
        this.set(a.id, { latest: r.tag, notes: r.notes, publishedAt: r.publishedAt, releaseUrl: r.url, assetUrl: r.asset?.browser_download_url ?? "", assetName: r.asset?.name ?? "", assetSize: r.asset?.size ?? 0, error: r.error }, true);
      }),
    );
    this.onChange(this.list());
  }

  async launch(id: string) {
    const s = this.status.get(id);
    if (!s?.installed) throw new Error("Not installed");
    const child = spawn(s.path, [], { detached: true, stdio: "ignore", cwd: path.dirname(s.path) });
    await new Promise<void>((res, rej) => {
      child.once("error", rej);
      child.once("spawn", () => (child.unref(), res()));
    });
  }

  /** Download the latest installer and run it silently. */
  async install(id: string) {
    const a = EMBER_APPS.find((x) => x.id === id);
    const s = this.status.get(id);
    if (!a || !s) throw new Error("Unknown app");
    if (s.busy) return;
    if (s.running) throw new Error(`Quit ${a.name} first (it also updates itself from its tray menu).`);
    const r = await this.release(a, true);
    if (!r.asset) throw new Error(r.error || `${a.name} has no installer for this computer yet`);
    if (!/^https:\/\/github\.com\//.test(r.asset.browser_download_url)) throw new Error("Unexpected download address");
    const dir = path.join(app.getPath("temp"), "ember-launcher");
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, path.basename(r.asset.name));
    this.set(id, { busy: "downloading", progress: 0, error: "" });
    try {
      const res = await net.fetch(r.asset.browser_download_url, { headers: { "User-Agent": "Ember-Launcher" } });
      if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
      const total = Number(res.headers.get("content-length")) || r.asset.size || 0;
      const out = createWriteStream(file);
      const reader = res.body.getReader();
      let got = 0;
      let lastPct = -1;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.length;
        if (!out.write(Buffer.from(value))) await new Promise((r2) => out.once("drain", r2));
        const pct = total ? Math.floor((got / total) * 100) : 0;
        if (pct !== lastPct) {
          lastPct = pct;
          this.set(id, { progress: pct });
        }
      }
      await new Promise<void>((res2, rej) => out.end((e?: Error | null) => (e ? rej(e) : res2())));
      this.set(id, { busy: "installing", progress: 100 });
      if (process.platform === "win32") {
        await new Promise<void>((res2, rej) => {
          const child = spawn(file, ["/S"], { windowsHide: true });
          child.once("error", rej);
          child.once("exit", (code) => (code === 0 ? res2() : rej(new Error(`Installer exited with code ${code}`))));
        });
      } else {
        const err = await shell.openPath(file);
        if (err) throw new Error(err);
      }
      this.set(id, { busy: "", progress: -1 });
      await this.detect();
    } catch (e) {
      this.set(id, { busy: "", progress: -1, error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }

  async uninstallApp(id: string) {
    const cmd = this.uninstall.get(id);
    if (!cmd) throw new Error("No uninstaller found");
    const m = cmd.match(/^"([^"]+)"\s*(.*)$/) ?? cmd.match(/^(\S+)\s*(.*)$/);
    if (!m) throw new Error("Unreadable uninstaller");
    const args = m[2].split(/\s+/).filter(Boolean);
    if (!args.includes("/S")) args.push("/S");
    await new Promise<void>((res, rej) => {
      const child = spawn(m[1], args, { windowsHide: true });
      child.once("error", rej);
      child.once("exit", () => res());
    });
    await new Promise((r) => setTimeout(r, 1500));
    await this.detect();
  }
}

function blank(id: string): EmberStatus {
  return { id, installed: false, path: "", version: "", latest: "", notes: "", publishedAt: "", assetUrl: "", assetName: "", assetSize: 0, releaseUrl: "", updateAvailable: false, running: false, progress: -1, busy: "", error: "" };
}
