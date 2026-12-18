// Drives the built app in a throwaway profile with a seeded library and saves screenshots.
// usage: node tests/e2e/smoke.mjs <scratch dir>   (never launches the seeded apps)
import { _electron as electron } from "playwright";
import path from "node:path";
import fs from "node:fs";
import { appWindow } from "./appwin.mjs";

const dir = path.resolve(process.argv[2] ?? ".e2e");
const profile = path.join(dir, "profile");
fs.rmSync(profile, { recursive: true, force: true });
fs.mkdirSync(profile, { recursive: true });
const shots = path.join(dir, "shots");
fs.mkdirSync(shots, { recursive: true });
const results = [];
const check = (name, ok, extra = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const now = Date.now();
const win32 = process.env.SystemRoot ?? "C:\\Windows";
const entry = (o) => ({ args: "", cwd: "", category: "", favorite: false, hidden: false, source: "manual", addedAt: now - 9e8, lastLaunched: 0, launches: 0, playtime: 0, cover: "", admin: false, note: "", ...o });
fs.writeFileSync(
  path.join(profile, "library.json"),
  JSON.stringify({
    version: 1,
    apps: [
      entry({ id: "notepad", name: "Notepad", kind: "exe", target: path.join(win32, "System32", "notepad.exe"), category: "Tools", favorite: true, lastLaunched: now - 3600e3, launches: 12, playtime: 5400 }),
      entry({ id: "paint", name: "Paint", kind: "exe", target: path.join(win32, "System32", "mspaint.exe"), category: "Creative", lastLaunched: now - 86400e3 * 2, launches: 3, playtime: 1500 }),
      entry({ id: "cs2", name: "Counter-Strike 2", kind: "steam", target: "730", category: "Games", favorite: true, cover: "https://cdn.cloudflare.steamstatic.com/steam/apps/730/header.jpg", lastLaunched: now - 600e3, launches: 40, playtime: 3600 * 52 }),
      entry({ id: "portal", name: "Portal 2", kind: "steam", target: "620", category: "Games", cover: "https://cdn.cloudflare.steamstatic.com/steam/apps/620/header.jpg", launches: 2, playtime: 4000, lastLaunched: now - 86400e3 * 9 }),
      entry({ id: "gh", name: "GitHub", kind: "url", target: "https://github.com", category: "Work" }),
      entry({ id: "win", name: "Windows folder", kind: "folder", target: win32 }),
    ],
  }),
);
fs.writeFileSync(path.join(profile, "config.json"), JSON.stringify({ globalShortcut: false, mcp: { enabled: true, port: 0, token: "e2e" }, appearance: { scene: "glow" } }));

const app = await electron.launch({ args: ["."], env: { ...process.env, EMBER_LAUNCHER_DATA: profile } });
const win = await appWindow(app);
await win.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
const shot = (n) => win.screenshot({ path: path.join(shots, n + ".png") });
const errors = [];
win.on("pageerror", (e) => errors.push(String(e)));
win.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));

try {
  await win.waitForSelector(".home-hero", { timeout: 20000 });
  await sleep(4000);
  check("home shows the last played app", (await win.locator(".hh-big").innerText()) === "Counter-Strike 2");
  check("ember apps listed", (await win.locator(".ember-card").count()) === 3);
  await shot("01-home");

  await win.locator(".nav-row", { hasText: "All apps" }).click();
  await win.waitForSelector(".app-card");
  check("library grid", (await win.locator(".app-card").count()) === 6);
  await sleep(800);
  await shot("02-library-grid");
  await win.locator(".lib-search input").fill("note");
  check("filter", (await win.locator(".app-card").count()) === 1);
  await win.locator(".lib-search input").fill("");
  await win.locator('.seg button[aria-label="List"]').click();
  await win.waitForSelector(".app-row");
  await sleep(400);
  await shot("03-library-list");
  await win.locator('.seg button[aria-label="Grid"]').click();

  await win.locator(".nav-row", { hasText: "Games" }).click();
  await sleep(400);
  check("category filter", (await win.locator(".app-card").count()) === 2);

  await win.locator(".app-card", { hasText: "Counter-Strike 2" }).click();
  await win.waitForSelector(".app-hero");
  await sleep(1200);
  check("app page stats", (await win.locator(".stat-v").first().innerText()).includes("52h"));
  await shot("04-app-page");

  await win.locator(".nav-row", { hasText: "Play time" }).click();
  await win.waitForSelector(".bar-row");
  await sleep(500);
  await shot("05-playtime");

  await win.locator(".nav-row", { hasText: "Ember apps" }).click();
  await win.waitForSelector(".ember-detail");
  await sleep(3500);
  await shot("06-ember");

  await win.keyboard.press("Control+K");
  await win.waitForSelector(".palette input");
  await win.keyboard.type("paint");
  await sleep(300);
  check("palette finds apps", (await win.locator(".pal-row.sel").innerText()).includes("Paint"));
  await shot("07-palette");
  await win.keyboard.press("Shift+Enter");
  await win.waitForSelector(".app-hero");
  check("shift+enter opens details", (await win.locator(".ah-meta h1").innerText()) === "Paint");

  await win.locator(".topbar .icon-btn[aria-label='Add app']").click();
  await win.waitForSelector(".add-grid");
  await sleep(300);
  await shot("08-add");
  await win.locator(".add-opt", { hasText: "Import from Start menu" }).click();
  await win.waitForSelector(".cand-list, .sheet .muted", { timeout: 30000 });
  await sleep(1200);
  const found = await win.locator(".cand").count();
  check("start menu scan", found > 0, `${found} found`);
  await shot("09-import");
  await win.keyboard.press("Escape");

  await win.locator(".app-card, .nav-row", { hasText: "Home" }).first().click();
  await win.locator(".topbar .icon-btn[aria-label='Settings']").click();
  await win.waitForSelector(".settings-win");
  await sleep(400);
  await shot("10-settings");
  await win.locator(".settings-tab", { hasText: "Appearance" }).click();
  await sleep(500);
  await shot("11-appearance");
  await win.keyboard.press("Escape");

  await win.locator(".topbar .icon-btn[aria-label='Switch theme']").click();
  await sleep(1200);
  await shot("12-light");
  await win.locator(".topbar .icon-btn[aria-label='Switch theme']").click();

  const lib = JSON.parse(fs.readFileSync(path.join(profile, "library.json"), "utf8"));
  check("library persisted", lib.apps.length === 6);
  check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("run", false, String(e));
  await shot("zz-failure").catch(() => {});
} finally {
  await app.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed. Screenshots in ${shots}`);
process.exit(failed ? 1 : 0);
