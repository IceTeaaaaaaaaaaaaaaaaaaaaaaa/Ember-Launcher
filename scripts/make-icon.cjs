// Renders resources/icon.png (512px): four app tiles on the dark Ember tile, the last one holding the flame.
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");
const S = 512;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" style="display:block" viewBox="0 0 1024 1024">
<defs>
 <radialGradient id="bg" cx="30%" cy="20%" r="95%"><stop offset="0" stop-color="#2c2a2a"/><stop offset="1" stop-color="#121213"/></radialGradient>
 <radialGradient id="glow" cx="50%" cy="52%" r="50%"><stop offset="0" stop-color="#ff9f0a" stop-opacity=".4"/><stop offset="1" stop-color="#ff9f0a" stop-opacity="0"/></radialGradient>
 <linearGradient id="t1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb340"/><stop offset="1" stop-color="#f07800"/></linearGradient>
 <linearGradient id="t2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a7a"/><stop offset="1" stop-color="#ff9f0a"/></linearGradient>
 <linearGradient id="t3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c97af5"/><stop offset="1" stop-color="#2b8cff"/></linearGradient>
 <linearGradient id="t4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3a3e"/><stop offset="1" stop-color="#1f1f22"/></linearGradient>
 <linearGradient id="hi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
<rect x="56" y="56" width="912" height="912" rx="204" fill="url(#bg)"/>
<rect x="56.5" y="56.5" width="911" height="911" rx="203.5" fill="none" stroke="#fff" stroke-opacity=".08"/>
<circle cx="512" cy="512" r="420" fill="url(#glow)"/>
${[["t1",222,222],["t2",542,222],["t3",222,542],["t4",542,542]].map(([g,x,y])=>`<rect x="${x}" y="${y}" width="260" height="260" rx="72" fill="url(#${g})"/><rect x="${x}" y="${y}" width="260" height="260" rx="72" fill="url(#hi)"/>`).join("")}
<g transform="translate(672 676) scale(7.2) translate(-12 -12)">
 <path d="M12 2.2c.5 3.1-1.3 4.9-3 6.7C7.3 10.6 6 12.4 6 14.9 6 18.4 8.7 21 12 21s6-2.6 6-6.1c0-2.4-1.1-4.2-2.4-5.6-.2 1.6-.9 2.8-2.1 3.4.5-3.9-.6-7.4-1.5-9.5Z" fill="#ff9f0a"/>
 <path d="M12 21c-1.9 0-3.3-1.4-3.3-3.3 0-1.6 1-2.6 2-3.6.6-.6 1.1-1.3 1.3-2.2 1.6 1.2 3.3 3 3.3 5.8 0 1.9-1.4 3.3-3.3 3.3Z" fill="#ffd60a"/>
</g>
</svg>`;
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: S, height: S, show: false, frame: false, transparent: true, backgroundColor: "#00000000", useContentSize: true, webPreferences: { offscreen: true } });
  await w.loadURL("data:text/html," + encodeURIComponent(`<html><head><style>html,body{margin:0;background:transparent;overflow:hidden}</style></head><body>${svg}</body></html>`));
  await new Promise((r) => setTimeout(r, 400));
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: S, height: S });
  fs.writeFileSync(path.join(__dirname, "../resources/icon.png"), img.resize({ width: 512, height: 512 }).toPNG());
  app.quit();
});
