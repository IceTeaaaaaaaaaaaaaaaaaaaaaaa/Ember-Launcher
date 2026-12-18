// The Ember icon family: each app's glyph in an orange gradient on the dark Ember tile.
// Renders every icon the four apps ship (desktop, Android, Tauri, favicon) from one place.
// usage: npx electron scripts/make-icons.mjs [launcher|notes|music|design ...]   (default: all)
// Sibling repos are found next to this one (D:\NonImportant\Claude\Ember-*); missing ones are skipped.
import { app, BrowserWindow } from "electron";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const sib = (name) => path.resolve(root, "..", name);
const lucide = async (name) => (await import(pathToFileURL(path.join(root, "node_modules/lucide-react/dist/esm/icons", name + ".mjs")).href)).__iconData.node;

const GLYPHS = { launcher: "rocket", notes: "notebook-pen", music: "disc-3", design: "pen-tool" };

const attrs = (o) => Object.entries(o).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ");
const glyphSvg = (node) => node.map(([tag, a]) => `<${tag} ${attrs(a)}/>`).join("");

/** mode: tile (rounded tile with margin), square (Android legacy), round (circle), bg (full-bleed background), fg (glyph only). */
export function iconSvg(node, mode = "tile", S = 1024) {
  const g = glyphSvg(node);
  const k = S / 1024;
  // Tile geometry.
  const m = mode === "tile" ? 56 : mode === "square" || mode === "round" ? 40 : 0;
  const size = 1024 - m * 2;
  const rx = mode === "round" ? size / 2 : mode === "bg" || mode === "fg" ? 0 : mode === "square" ? 230 : 204;
  // Glyph box: ~52% of the tile; on Android layers it must sit inside the 66/108 safe circle.
  const box = mode === "fg" ? 470 : mode === "bg" ? 0 : size * 0.54;
  const s = box / 24;
  const o = 512 - box / 2;
  const tile =
    mode === "fg"
      ? ""
      : `<rect x="${m}" y="${m}" width="${size}" height="${size}" rx="${rx}" fill="url(#bg)"/>
<circle cx="512" cy="540" r="${size * 0.44}" fill="url(#glow)"/>
${mode === "bg" ? "" : `<rect x="${m + 0.5}" y="${m + 0.5}" width="${size - 1}" height="${size - 1}" rx="${rx}" fill="none" stroke="#fff" stroke-opacity=".09"/>`}`;
  const glyph = box
    ? `<g transform="translate(${o} ${o}) scale(${s})" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <g stroke="url(#og)" stroke-width="2.2" filter="url(#soft)" opacity=".55">${g}</g>
  <g stroke="url(#og)" stroke-width="1.9">${g}</g>
</g>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 1024 1024" style="display:block">
<defs>
 <radialGradient id="bg" cx="30%" cy="20%" r="95%"><stop offset="0" stop-color="#2c2a2a"/><stop offset="1" stop-color="#101011"/></radialGradient>
 <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff9f0a" stop-opacity=".26"/><stop offset="1" stop-color="#ff9f0a" stop-opacity="0"/></radialGradient>
 <linearGradient id="og" gradientUnits="userSpaceOnUse" x1="3" y1="2" x2="21" y2="22"><stop offset="0" stop-color="#ffd60a"/><stop offset=".45" stop-color="#ff9f0a"/><stop offset="1" stop-color="#ff5a00"/></linearGradient>
 <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".9"/></filter>
</defs>
${tile}
${glyph}
</svg>`.replace(/\s*\n\s*/g, "\n") + (k ? "" : "");
}

const DENS = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const ADAPTIVE = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;

function androidJobs(res, node) {
  const jobs = [];
  if (!fs.existsSync(res)) return jobs;
  for (const [d, f] of Object.entries(DENS)) {
    const dir = path.join(res, `mipmap-${d}`);
    if (!fs.existsSync(dir)) continue;
    jobs.push({ svg: iconSvg(node, "square"), size: Math.round(48 * f), out: path.join(dir, "ic_launcher.png") });
    jobs.push({ svg: iconSvg(node, "round"), size: Math.round(48 * f), out: path.join(dir, "ic_launcher_round.png") });
    jobs.push({ svg: iconSvg(node, "fg"), size: Math.round(108 * f), out: path.join(dir, "ic_launcher_foreground.png") });
    jobs.push({ svg: iconSvg(node, "bg"), size: Math.round(108 * f), out: path.join(dir, "ic_launcher_background.png") });
  }
  const any = path.join(res, "mipmap-anydpi-v26");
  if (fs.existsSync(any)) for (const n of ["ic_launcher.xml", "ic_launcher_round.xml"]) fs.writeFileSync(path.join(any, n), ADAPTIVE);
  return jobs;
}

async function plan(which) {
  const jobs = [];
  const after = [];
  for (const id of which) {
    const node = await lucide(GLYPHS[id]);
    if (id === "launcher") jobs.push({ svg: iconSvg(node), size: 512, out: path.join(root, "resources/icon.png") });
    if (id === "notes" && fs.existsSync(sib("Ember-Notes"))) {
      jobs.push({ svg: iconSvg(node), size: 1024, out: path.join(sib("Ember-Notes"), "resources/icon.png") });
      jobs.push(...androidJobs(path.join(sib("Ember-Notes"), "android/app/src/main/res"), node));
    }
    if (id === "music" && fs.existsSync(sib("Ember-Music"))) {
      jobs.push({ svg: iconSvg(node), size: 512, out: path.join(sib("Ember-Music"), "resources/icon.png") });
      jobs.push(...androidJobs(path.join(sib("Ember-Music"), "mobile/android/app/src/main/res"), node));
    }
    if (id === "design" && fs.existsSync(sib("Ember-Design"))) {
      const d = sib("Ember-Design");
      const src = path.join(app.getPath("temp"), "ember-design-icon-1024.png");
      jobs.push({ svg: iconSvg(node), size: 1024, out: src });
      for (const p of ["public/favicon.svg"]) if (fs.existsSync(path.join(d, p))) fs.writeFileSync(path.join(d, p), iconSvg(node) + "\n");
      // Tauri makes every platform size (ico, icns, Square*Logo …) from the 1024 px source.
      after.push(() => {
        const before = new Set(fs.readdirSync(path.join(d, "src-tauri/icons")));
        execSync(`npx tauri icon "${src}"`, { cwd: d, stdio: "inherit" });
        // Keep only the files the app already shipped (tauri icon also adds android/ and ios/ sets).
        for (const n of fs.readdirSync(path.join(d, "src-tauri/icons"))) if (!before.has(n)) fs.rmSync(path.join(d, "src-tauri/icons", n), { recursive: true, force: true });
      });
    }
  }
  return { jobs, after };
}

app.disableHardwareAcceleration();
// 512 css px at 2x = 1024 px renders, whatever the display scaling is.
app.commandLine.appendSwitch("force-device-scale-factor", "2");
app.whenReady().then(async () => {
  const args = process.argv.slice(2).filter((a) => Object.hasOwn(GLYPHS, a));
  const { jobs, after } = await plan(args.length ? args : Object.keys(GLYPHS));
  const R = 512;
  const w = new BrowserWindow({ width: R, height: R, show: false, frame: false, transparent: true, backgroundColor: "#00000000", useContentSize: true, webPreferences: { offscreen: true } });
  for (const j of jobs) {
    await w.loadURL("data:text/html," + encodeURIComponent(`<html><head><style>html,body{margin:0;background:transparent;overflow:hidden}</style></head><body>${j.svg.replace('width="1024" height="1024"', `width="${R}" height="${R}"`)}</body></html>`));
    await new Promise((r) => setTimeout(r, 450));
    const shot = await w.webContents.capturePage({ x: 0, y: 0, width: R, height: R });
    const img = shot.getSize().width === 1024 ? shot : shot.resize({ width: 1024, height: 1024, quality: "best" });
    fs.mkdirSync(path.dirname(j.out), { recursive: true });
    fs.writeFileSync(j.out, (j.size === 1024 ? img : img.resize({ width: j.size, height: j.size, quality: "best" })).toPNG());
    console.log(`${j.size}px  ${path.relative(path.resolve(root, ".."), j.out)}`);
  }
  for (const f of after) f();
  app.quit();
});
