// Ctrl+K (or Alt+Shift+Space from anywhere): find and launch apps, run commands.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Clock3, Flame, Gamepad2, House, Keyboard, LayoutGrid, Moon, Plus, Search, Settings2, Sparkles, Star, Globe, FolderPlus, RefreshCw } from "lucide-react";
import type { AppEntry } from "../../../core/types";
import { EMBER_APPS } from "../../../core/ember";
import { score, searchApps, sortApps, timeAgo } from "../../../core/library";
import { call } from "../api";
import { appStore, nav } from "../store";
import { modKey } from "../lib/hooks";
import { SCENES } from "../lib/scenes";
import { launchApp, launchEmber, addFromPicker } from "../actions";
import { spring } from "./bits";
import { AppIcon, EmberGlyph, kindLabel } from "./tiles";

interface Cmd {
  id: string;
  label: string;
  icon: React.ReactNode;
  hint?: string;
  run: () => void;
  keywords?: string;
}

function commands(): Cmd[] {
  const cfg = appStore.get().config;
  const m = modKey();
  return [
    { id: "add", label: "Add a program or game", icon: <Plus size={16} />, keywords: "new exe", run: () => void addFromPicker("file") },
    { id: "addfolder", label: "Add a folder", icon: <FolderPlus size={16} />, run: () => void addFromPicker("folder") },
    { id: "addurl", label: "Add a website or link", icon: <Globe size={16} />, keywords: "url web", run: () => appStore.set({ sheet: { kind: "url" } }) },
    { id: "import", label: "Import from Start menu", icon: <LayoutGrid size={16} />, keywords: "scan", run: () => appStore.set({ sheet: { kind: "import", source: "startmenu" } }) },
    { id: "steam", label: "Import Steam games", icon: <Gamepad2 size={16} />, keywords: "scan games", run: () => appStore.set({ sheet: { kind: "import", source: "steam" } }) },
    { id: "home", label: "Go to Home", icon: <House size={16} />, run: () => nav({ name: "home" }) },
    { id: "all", label: "Go to All apps", icon: <LayoutGrid size={16} />, keywords: "library", run: () => nav({ name: "library", filter: "all" }) },
    { id: "fav", label: "Go to Favorites", icon: <Star size={16} />, run: () => nav({ name: "library", filter: "favorites" }) },
    { id: "recent", label: "Go to Recently played", icon: <Clock3 size={16} />, run: () => nav({ name: "library", filter: "recent" }) },
    { id: "stats", label: "Play time", icon: <BarChart3 size={16} />, keywords: "stats hours", run: () => nav({ name: "stats" }) },
    { id: "ember", label: "Ember apps", icon: <Flame size={16} />, keywords: "notes music design install update", run: () => nav({ name: "ember" }) },
    { id: "emberupd", label: "Check Ember apps for updates", icon: <RefreshCw size={16} />, run: () => (nav({ name: "ember" }), void call("emberRefresh", true)) },
    ...SCENES.map((sc) => ({ id: "scene-" + sc.id, label: "Theme: " + sc.name, icon: <Sparkles size={16} />, keywords: "background theme season " + sc.text, run: () => { const c = appStore.get().config; if (c) void call("setConfig", { appearance: { ...c.appearance, scene: sc.id } }); } })),
    { id: "keys", label: "Keyboard shortcuts", icon: <Keyboard size={16} />, keywords: "keys hotkeys", run: () => appStore.set({ settings: "shortcuts" }) },
    {
      id: "theme",
      label: cfg?.appearance.theme === "light" ? "Switch to dark mode" : "Switch to light mode",
      icon: <Moon size={16} />,
      keywords: "theme appearance",
      run: () => cfg && void call("setConfig", { appearance: { ...cfg.appearance, theme: cfg.appearance.theme === "light" ? "dark" : "light" } }),
    },
    { id: "settings", label: "Settings", icon: <Settings2 size={16} />, hint: `${m} ,`, run: () => appStore.set({ settings: "general" }) },
  ];
}

type Row = { kind: "cmd"; cmd: Cmd } | { kind: "app"; app: AppEntry } | { kind: "ember"; id: string };

let opens = 0;
export function CommandPalette() {
  const open = appStore.use((s) => s.palette);
  const key = useMemo(() => (open ? ++opens : opens), [open]);
  return <AnimatePresence>{open && <PaletteBody key={key} />}</AnimatePresence>;
}

function PaletteBody() {
  const [q, setQ] = useState(appStore.get().paletteQuery);
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const apps = appStore.use((s) => s.apps);
  const ember = appStore.use((s) => s.ember);
  const running = appStore.use((s) => s.running);
  const close = () => appStore.set({ palette: false });

  const rows: Row[] = useMemo(() => {
    const ql = q.trim();
    const visible = apps.filter((a) => !a.hidden);
    const found = ql ? searchApps(visible, ql).slice(0, 8) : sortApps(visible.filter((a) => a.lastLaunched), "recent").slice(0, 6);
    const em = EMBER_APPS.filter((a) => ember.find((s) => s.id === a.id)?.installed && (!ql || score(ql, a.name) > 0));
    const cmds = commands().filter((c) => !ql || score(ql, `${c.label} ${c.keywords ?? ""}`) > 0 || `${c.label} ${c.keywords ?? ""}`.toLowerCase().includes(ql.toLowerCase()));
    return [...found.map((app) => ({ kind: "app" as const, app })), ...em.map((a) => ({ kind: "ember" as const, id: a.id })), ...cmds.slice(0, ql ? 5 : 8).map((cmd) => ({ kind: "cmd" as const, cmd }))];
  }, [q, apps, ember]);

  useEffect(() => setSel(0), [rows.length, q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-row="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const runRow = (r: Row, alt = false) => {
    close();
    if (r.kind === "cmd") r.cmd.run();
    else if (r.kind === "ember") alt ? nav({ name: "ember", id: r.id }) : void launchEmber(r.id);
    else if (alt) nav({ name: "app", id: r.app.id });
    else void launchApp(r.app);
  };

  let lastGroup = "";
  return (
    <motion.div className="scrim top" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
      <motion.div className="palette modal-glass" initial={{ opacity: 0, scale: 0.96, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={spring} onMouseDown={(e) => e.stopPropagation()}>
        <div className="pal-input">
          <Search size={18} />
          <input
            autoFocus
            value={q}
            placeholder="Launch an app or type a command"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              else if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(rows.length - 1, s + 1)));
              else if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
              else if (e.key === "Enter" && rows[sel]) (e.preventDefault(), runRow(rows[sel], e.shiftKey));
            }}
          />
        </div>
        <div className="pal-list" ref={listRef}>
          {rows.length === 0 && <div className="pal-empty">Nothing matches “{q}”</div>}
          {rows.map((r, i) => {
            const group = r.kind === "cmd" ? "Commands" : r.kind === "ember" ? "Ember apps" : q.trim() ? "Apps" : "Recent";
            const head = group !== lastGroup ? <div className="pal-group">{group}</div> : null;
            lastGroup = group;
            const info = r.kind === "ember" ? EMBER_APPS.find((a) => a.id === r.id)! : null;
            return (
              <div key={i}>
                {head}
                <button data-row={i} className={`pal-row ${i === sel ? "sel" : ""}`} onMouseMove={() => setSel(i)} onClick={() => runRow(r)}>
                  {r.kind === "cmd" ? (
                    <>
                      <span className="pal-ic">{r.cmd.icon}</span>
                      <span className="pal-label">{r.cmd.label}</span>
                      {r.cmd.hint && <kbd>{r.cmd.hint}</kbd>}
                    </>
                  ) : r.kind === "ember" ? (
                    <>
                      <EmberGlyph app={info!} size={30} />
                      <span className="pal-label two">
                        <span>{info!.name}</span>
                        <small>Ember app</small>
                      </span>
                      {i === sel && <span className="pal-hint">Open · ⇧ Details</span>}
                    </>
                  ) : (
                    <>
                      <AppIcon app={r.app} size={30} />
                      <span className="pal-label two">
                        <span>{r.app.name}</span>
                        <small>
                          {running.includes(r.app.id) ? "Running · " : ""}
                          {r.app.category || kindLabel(r.app)}
                          {r.app.lastLaunched ? ` · ${timeAgo(r.app.lastLaunched)}` : ""}
                        </small>
                      </span>
                      {i === sel && <span className="pal-hint">Launch · ⇧ Details</span>}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
