import { app, BrowserWindow, ipcMain, shell, nativeTheme, globalShortcut, Tray, Menu, clipboard, dialog, nativeImage } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { loadConfig, saveConfig, Config } from "./config.js";
import { Library } from "./store.js";
import { exeOf, launch, runningImages, Watcher } from "./launch.js";
import { scanShortcuts, scanSteam } from "./scan.js";
import { EmberManager } from "./ember.js";
import { startMcp, McpHandle, LauncherApi } from "./mcp.js";
import { Updater } from "./updater.js";
import { icons } from "./icons.js";
import type { AppEntry, ScanCandidate } from "../core/types.js";
import { kindForPath, nameFromPath, sameTarget } from "../core/library.js";
import { appUserModelId, fixShortcuts } from "./winid";

const here = path.dirname(fileURLToPath(import.meta.url));
const TOP_BAR = 44;

function releasesUrl(): string {
  try {
    const pkg = JSON.parse(readFileSync(path.join(app.getAppPath(), "package.json"), "utf8"));
    const m = String(pkg.repository?.url ?? "").match(/github\.com[/:]([^/]+)\/([^/.]+)/);
    if (m) return `https://github.com/${m[1]}/${m[2]}/releases/latest`;
  } catch {
    /* ignore */
  }
  return "https://github.com";
}

app.setName("Ember Launcher");
const AUMID = appUserModelId("app.ember.launcher");
if (process.platform === "win32") app.setAppUserModelId(AUMID);
if (process.env.EMBER_LAUNCHER_DATA) app.setPath("userData", path.resolve(process.env.EMBER_LAUNCHER_DATA));

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let config: Config = loadConfig();
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let mcp: McpHandle | null = null;
let mcpError = "";
let shortcut = "";

function broadcast(channel: string, payload: unknown) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

const library = new Library((apps) => {
  broadcast("apps", apps);
  updateTray();
});
const ember = new EmberManager((s) => {
  broadcast("ember", s);
  updateTray();
});
const updater = new Updater((u) => broadcast("update", u), releasesUrl());

let running: string[] = [];
const watcher = new Watcher(
  () => library.apps,
  (r, elapsed) => {
    if (config.trackPlaytime && elapsed.size) {
      for (const [id, dt] of elapsed) {
        const a = library.get(id);
        if (a) a.playtime += dt;
      }
      library.changed(true);
    }
    if (r.join() !== running.join()) {
      running = r;
      broadcast("running", r);
      broadcast("apps", library.apps);
    }
  },
);
// Ember apps share the same process poll.
const emberPoll = setInterval(() => void runningImages().then((s) => ember.setRunning(s)), 8000);
void emberPoll;

function applyLoginItem() {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: config.openAtLogin, args: ["--hidden"] });
}

// ---------- launching ----------

async function launchApp(id: string) {
  const a = library.get(id);
  if (!a) throw new Error("That app is no longer in the library");
  if (a.kind === "ember") await ember.launch(a.target);
  else await launch(a);
  library.update(id, { lastLaunched: Date.now(), launches: a.launches + 1 });
  if (config.hideOnLaunch) win?.hide();
  setTimeout(() => void watcher.tick(), 2500);
}

async function launchEmber(id: string) {
  await ember.launch(id);
  if (config.hideOnLaunch) win?.hide();
  setTimeout(() => void runningImages().then((s) => ember.setRunning(s)), 2500);
}

function addPath(p: string, name?: string, category?: string): AppEntry | null {
  const kind = kindForPath(p);
  if (kind !== "url" && !existsSync(p)) throw new Error(`Can't find ${p}`);
  const added = library.add([{ name: name?.trim() || nameFromPath(p), kind, target: p, category: category ?? "", source: "manual" }]);
  return added[0] ?? null;
}

// ---------- icons ----------

const iconCache = new Map<string, string>();
async function iconFor(id: string): Promise<string> {
  const a = library.get(id);
  if (!a) return "";
  const exe = a.kind === "shortcut" ? exeOf(a) || a.target : a.kind === "folder" ? a.target : exeOf(a);
  if (!exe) return "";
  const hit = iconCache.get(exe);
  if (hit !== undefined) return hit;
  let data = "";
  try {
    const img = await app.getFileIcon(exe, { size: "large" });
    data = img.isEmpty() ? "" : img.toDataURL();
  } catch {
    /* no icon */
  }
  iconCache.set(exe, data);
  return data;
}

const coverCache = new Map<string, string>();
function coverData(p: string): string {
  if (!p || /^https:\/\//.test(p)) return p;
  const hit = coverCache.get(p);
  if (hit) return hit;
  try {
    const ext = path.extname(p).slice(1).toLowerCase();
    if (!["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) return "";
    const d = `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${readFileSync(p).toString("base64")}`;
    coverCache.set(p, d);
    return d;
  } catch {
    return "";
  }
}

// ---------- tray & shortcut ----------

function createTray() {
  if (tray) return;
  tray = new Tray(icons.tray());
  tray.setToolTip("Ember Launcher");
  tray.on("click", showMain);
  updateTray();
}

function updateTray() {
  if (!tray) return;
  const recent = [...library.apps].filter((a) => a.lastLaunched && !a.hidden).sort((a, b) => b.lastLaunched - a.lastLaunched).slice(0, 6);
  const fav = library.apps.filter((a) => a.favorite && !a.hidden && !recent.includes(a)).slice(0, 6);
  const em = ember.list().filter((s) => s.installed);
  const item = (a: AppEntry) => ({ label: a.name.slice(0, 50), click: () => void launchApp(a.id).catch((e) => broadcast("toast", { kind: "error", text: String(e?.message ?? e) })) });
  tray.setContextMenu(
    Menu.buildFromTemplate([
      ...(em.length ? [{ label: "Ember apps", enabled: false }, ...em.map((s) => ({ label: nameOf(s.id), click: () => void launchEmber(s.id).catch(() => {}) })), { type: "separator" as const }] : []),
      ...(recent.length ? [{ label: "Recent", enabled: false }, ...recent.map(item), { type: "separator" as const }] : []),
      ...(fav.length ? [{ label: "Favorites", enabled: false }, ...fav.map(item), { type: "separator" as const }] : []),
      { label: "Show Ember Launcher", click: showMain },
      { label: "Quick launch…", click: () => openPalette() },
      { type: "separator" },
      { label: "Quit", click: () => quit() },
    ]),
  );
}

const nameOf = (id: string) => ({ "ember-notes": "Ember Notes", "ember-music": "Ember Music", "ember-design": "Ember Design" })[id] ?? id;

function openPalette() {
  showMain();
  broadcast("palette", true);
}

function registerShortcut() {
  if (shortcut) globalShortcut.unregister(shortcut);
  shortcut = "";
  if (!config.globalShortcut) return;
  for (const accel of ["Alt+Shift+Space", "Ctrl+Alt+L", "Ctrl+Shift+Alt+L"]) {
    try {
      if (globalShortcut.register(accel, () => (win?.isVisible() && win.isFocused() ? win.hide() : openPalette()))) {
        shortcut = accel;
        return;
      }
    } catch {
      /* taken */
    }
  }
}

// ---------- window ----------

function frame() {
  const light = config.appearance.theme === "light" || (config.appearance.theme === "system" && !nativeTheme.shouldUseDarkColors);
  return { bg: light ? "#f2f2f4" : "#0b0b0d", symbols: light ? "#1d1d1f" : "#f5f5f7" };
}

function loadRenderer(w: BrowserWindow) {
  if (process.env.ELECTRON_RENDERER_URL) void w.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void w.loadFile(path.join(here, "../renderer/index.html"));
}

function createMain() {
  const f = frame();
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: "Ember Launcher",
    titleBarStyle: "hidden",
    backgroundColor: f.bg,
    ...(process.platform === "darwin" ? { trafficLightPosition: { x: 16, y: 15 } } : { titleBarOverlay: { color: "#00000000", symbolColor: f.symbols, height: TOP_BAR } }),
    icon: path.join(here, "../../resources/icon.png"),
    webPreferences: { preload: path.join(here, "../preload/index.cjs"), sandbox: true, contextIsolation: true },
  });
  win.once("ready-to-show", () => {
    if (!process.argv.includes("--hidden")) win?.show();
  });
  win.on("close", (e) => {
    if (quitting || !config.trayOnClose || process.platform === "darwin") return;
    e.preventDefault();
    win?.hide();
  });
  win.on("closed", () => {
    win = null;
    if (!config.trayOnClose) quit();
  });
  win.on("focus", () => void watcher.tick());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  loadRenderer(win);
}

function showMain() {
  if (!win) createMain();
  win?.show();
  if (win?.isMinimized()) win.restore();
  win?.focus();
}

function quit() {
  quitting = true;
  app.quit();
}

// ---------- MCP ----------

const mcpApi: LauncherApi = {
  apps: () => library.apps,
  running: () => running,
  launch: launchApp,
  add: addPath,
  ember: () => ember.list(),
  launchEmber,
};

async function restartMcp() {
  await mcp?.close().catch(() => {});
  mcp = null;
  mcpError = "";
  if (!config.mcp.enabled) return;
  try {
    mcp = await startMcp(mcpApi, config.mcp.port, config.mcp.token);
  } catch (e) {
    mcpError = e instanceof Error ? e.message : String(e);
  }
}

function mcpInfo() {
  const url = mcp ? `http://127.0.0.1:${mcp.port}/mcp/${config.mcp.token}` : "";
  return { enabled: config.mcp.enabled, running: !!mcp, url, error: mcpError, claudeCommand: url ? `claude mcp add --transport http ember-launcher ${url}` : "" };
}

// ---------- IPC ----------

let lastScan: ScanCandidate[] = [];

type Fn = (...args: any[]) => unknown; // eslint-disable-line @typescript-eslint/no-explicit-any
const api: Record<string, Fn> = {
  apps: () => library.apps,
  running: () => running,
  launch: (id: string) => launchApp(id),
  addPath: (p: string, name?: string, category?: string) => addPath(p, name, category),
  addUrl: (name: string, url: string, category?: string) => {
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) throw new Error("That doesn't look like a link");
    return library.add([{ name, kind: "url", target: url, category: category ?? "", source: "manual" }])[0] ?? null;
  },
  addMany: (items: ScanCandidate[]) => library.add(items.map((c) => ({ name: c.name, kind: c.kind, target: c.target, args: c.args, cwd: c.cwd, source: c.source, cover: c.cover, category: c.category }))).length,
  updateApp: (id: string, patch: Partial<AppEntry>) => library.update(id, patch),
  removeApps: (ids: string[]) => library.remove(ids),
  resetStats: (id: string) => library.update(id, { playtime: 0, launches: 0, lastLaunched: 0 }),
  icon: (id: string) => iconFor(id),
  fileIcon: async (p: string) => {
    if (iconCache.has(p)) return iconCache.get(p);
    let d = "";
    try {
      const img = await app.getFileIcon(p, { size: "large" });
      d = img.isEmpty() ? "" : img.toDataURL();
    } catch {
      /* none */
    }
    iconCache.set(p, d);
    return d;
  },
  cover: (p: string) => coverData(p),
  pick: async (kind: "file" | "folder" | "image") => {
    const r = await dialog.showOpenDialog(win!, {
      title: kind === "folder" ? "Choose a folder" : kind === "image" ? "Choose a cover image" : "Choose a program",
      properties: kind === "folder" ? ["openDirectory"] : ["openFile"],
      filters: kind === "image" ? [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] : kind === "file" ? [{ name: "Programs and shortcuts", extensions: ["exe", "lnk", "bat", "cmd", "app"] }, { name: "All files", extensions: ["*"] }] : [],
    });
    return r.canceled ? "" : r.filePaths[0];
  },
  scan: async (which: "startmenu" | "steam" | "all") => {
    const out: ScanCandidate[] = [];
    if (which !== "steam") out.push(...scanShortcuts());
    if (which !== "startmenu") out.push(...(await scanSteam(config.steamPath)));
    lastScan = out.map((c) => ({ ...c, exists: library.apps.some((a) => sameTarget(a, c)) }));
    return lastScan;
  },
  reveal: (id: string) => {
    const a = library.get(id);
    const p = a ? (a.kind === "shortcut" ? exeOf(a) || a.target : a.target) : "";
    if (p && existsSync(p)) shell.showItemInFolder(p);
  },
  revealPath: (p: string) => p && existsSync(p) && shell.showItemInFolder(p),
  ember: () => ember.list(),
  emberRefresh: async (force?: boolean) => {
    await ember.detect();
    await ember.checkReleases(!!force);
    return ember.list();
  },
  emberLaunch: (id: string) => launchEmber(id),
  emberInstall: (id: string) => ember.install(id),
  emberUninstall: (id: string) => ember.uninstallApp(id),
  config: () => config,
  setConfig: (patch: Partial<Config>) => {
    const before = config;
    config = { ...config, ...patch, appearance: { ...config.appearance, ...patch.appearance }, mcp: { ...config.mcp, ...patch.mcp } };
    saveConfig(config);
    if (patch.openAtLogin !== undefined) applyLoginItem();
    if (patch.globalShortcut !== undefined) registerShortcut();
    if (patch.mcp && (before.mcp.enabled !== config.mcp.enabled || before.mcp.port !== config.mcp.port)) void restartMcp().then(() => broadcast("mcp", mcpInfo()));
    if (patch.appearance) {
      nativeTheme.themeSource = config.appearance.theme === "system" ? "system" : config.appearance.theme;
      if (win && process.platform !== "darwin") {
        const f = frame();
        win.setTitleBarOverlay({ color: "#00000000", symbolColor: f.symbols, height: TOP_BAR });
        win.setBackgroundColor(f.bg);
      }
    }
    broadcast("config", config);
    return config;
  },
  renameCategory: (from: string, to: string) => {
    library.renameCategory(from, to);
    const cats = config.categories.map((c) => (c === from ? to : c)).filter((c, i, arr) => c && arr.indexOf(c) === i);
    return api.setConfig({ categories: cats });
  },
  shortcut: () => shortcut,
  mcpInfo: () => mcpInfo(),
  updateStatus: () => updater.status,
  checkUpdate: () => updater.check(),
  installUpdate: () => updater.install(),
  version: () => app.getVersion(),
  platform: () => process.platform,
  external: (url: string) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
  },
  copy: (s: string) => clipboard.writeText(String(s)),
  hide: () => win?.hide(),
};

ipcMain.handle("call", async (_e, name: string, ...args: unknown[]) => {
  const fn = api[name];
  if (!fn) throw new Error(`Unknown call ${name}`);
  return fn(...args);
});

// ---------- lifecycle ----------

app.on("second-instance", () => showMain());
app.on("activate", () => showMain());
app.on("before-quit", () => {
  quitting = true;
  saveConfig(config, true);
  library.flush();
});
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => {
  if (quitting || !config.trayOnClose) app.quit();
});

app.whenReady().then(async () => {
    fixShortcuts(AUMID);
  nativeTheme.themeSource = config.appearance.theme === "system" ? "system" : config.appearance.theme;
  if (process.platform === "darwin") app.dock?.setIcon(nativeImage.createFromPath(path.join(here, "../../resources/icon.png")));
  createMain();
  createTray();
  registerShortcut();
  applyLoginItem();
  watcher.start();
  void restartMcp().then(() => broadcast("mcp", mcpInfo()));
  if (config.autoUpdate) updater.schedule(() => config.autoUpdate);
  await ember.detect();
  void runningImages().then((s) => ember.setRunning(s));
  if (config.emberUpdates) void ember.checkReleases();
  setInterval(() => config.emberUpdates && void ember.checkReleases(), 30 * 60 * 1000);
});
