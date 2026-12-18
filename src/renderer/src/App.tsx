import { useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Download } from "lucide-react";
import { call, on } from "./api";
import { appStore, toast, back, forward, nav } from "./store";
import { applyAppearance } from "./lib/theme";
import { resolveScene } from "./lib/scenes";
import { PanelRain } from "./components/raindrops";
import { Backdrop, ContextMenu, Dialog, Toasts } from "./components/bits";
import { Sidebar, TopBar } from "./components/chrome";
import { CommandPalette } from "./components/palette";
import { Settings } from "./components/settings";
import { Sheets } from "./components/sheets";
import { RoutePage } from "./pages/pages";
import { addPaths, launchApp } from "./actions";
import { sortApps } from "../../core/library";

// Light on the glass follows the pointer, as in the other Ember apps.
function useSheen() {
  useEffect(() => {
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        for (const el of document.querySelectorAll<HTMLElement>(".panel, .glass, .settings-win, .palette")) {
          const r = el.getBoundingClientRect();
          el.style.setProperty("--mx", `${e.clientX - r.left}px`);
          el.style.setProperty("--my", `${e.clientY - r.top}px`);
        }
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => (cancelAnimationFrame(raf), window.removeEventListener("pointermove", onMove));
  }, []);
}

function useBridge() {
  useEffect(() => {
    void call("config").then((c) => appStore.set({ config: c }));
    void call("apps").then((a) => appStore.set({ apps: a }));
    void call("running").then((r) => appStore.set({ running: r }));
    void call("ember").then((e) => appStore.set({ ember: e }));
    void call("version").then((v) => appStore.set({ version: v }));
    void call("platform").then((p) => appStore.set({ platform: p }));
    void call("updateStatus").then((u) => appStore.set({ update: u }));
    const offs = [
      on("config", (c) => appStore.set({ config: c })),
      on("apps", (a) => appStore.set({ apps: [...a] })),
      on("running", (r) => appStore.set({ running: r })),
      on("ember", (e) => appStore.set({ ember: e })),
      on("palette", () => appStore.set({ palette: true, paletteQuery: "", settings: false, sheet: null })),
      on("update", (u) => {
        appStore.set({ update: u });
        if (u.state === "ready") toast(`Ember Launcher ${u.version} is ready`, "info", { label: "Restart", run: () => void call("installUpdate") });
      }),
      on("toast", (t) => toast(t.text, t.kind)),
    ];
    return () => offs.forEach((f) => f());
  }, []);

  const cfg = appStore.use((s) => s.config);
  useEffect(() => {
    if (!cfg) return;
    applyAppearance(cfg.appearance);
    if (cfg.appearance.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const f = () => applyAppearance(cfg.appearance);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [cfg]);
}

function useShortcuts() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, select, [contenteditable]");
      const mod = e.ctrlKey || e.metaKey;
      const s = appStore.get();
      if (mod && (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "f")) {
        e.preventDefault();
        appStore.set({ palette: !s.palette, paletteQuery: "" });
        return;
      }
      if (mod && e.key === ",") return void (e.preventDefault(), appStore.set({ settings: "general" }));
      if (typing || s.palette || s.dialog || s.settings || s.sheet) return;
      if (mod && e.key.toLowerCase() === "n") (e.preventDefault(), appStore.set({ sheet: { kind: "add" } }));
      else if (mod && /^[1-9]$/.test(e.key)) {
        const favs = sortApps(s.apps.filter((a) => a.favorite && !a.hidden), "name");
        const a = favs[Number(e.key) - 1];
        if (a) (e.preventDefault(), void launchApp(a));
      } else if (e.altKey && e.key === "ArrowLeft") back();
      else if (e.altKey && e.key === "ArrowRight") forward();
    };
    const mouse = (e: MouseEvent) => {
      if (e.button === 3) back();
      if (e.button === 4) forward();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("mouseup", mouse);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("mouseup", mouse);
    };
  }, []);
}

/** Drop programs, shortcuts or folders anywhere to add them. */
function useDrop() {
  const [over, setOver] = useState(false);
  useEffect(() => {
    let depth = 0;
    const has = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => has(e) && (depth++, setOver(true));
    const leave = (e: DragEvent) => has(e) && --depth <= 0 && ((depth = 0), setOver(false));
    const overFn = (e: DragEvent) => has(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!has(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      const paths = [...(e.dataTransfer?.files ?? [])].map((f) => window.ember.pathForFile(f)).filter(Boolean);
      if (paths.length) void addPaths(paths);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overFn);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overFn);
      window.removeEventListener("drop", drop);
    };
  }, []);
  return over;
}

function Main() {
  const r = appStore.use((s) => s.history[s.at]);
  const at = appStore.use((s) => s.at);
  const scroller = useRef<HTMLDivElement>(null);
  const scrolls = useRef(new Map<number, number>());
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = scrolls.current.get(at) ?? 0;
    const save = () => scrolls.current.set(at, el.scrollTop);
    el.addEventListener("scroll", save, { passive: true });
    return () => el.removeEventListener("scroll", save);
  }, [at]);
  return (
    <main className="content panel">
      <div className="content-scroll" ref={scroller}>
        <motion.div className="route" key={at + JSON.stringify(r)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
          <RoutePage r={r} />
        </motion.div>
      </div>
    </main>
  );
}

export function App() {
  useBridge();
  useShortcuts();
  useSheen();
  const over = useDrop();
  const collapsed = appStore.use((s) => s.config?.sidebarCollapsed ?? false);
  const rain = appStore.use((s) => resolveScene(s.config?.appearance.scene ?? "auto") === "rain");
  const platform = appStore.use((s) => s.platform);
  useEffect(() => {
    document.documentElement.classList.add(`platform-${platform}`, "launcher");
  }, [platform]);
  return (
    <MotionConfig reducedMotion="user">
      <Backdrop />
      <div className={`shell ${collapsed ? "collapsed" : ""}`}>
        <TopBar />
        <div className="workspace">
          <AnimatePresence initial={false}>
            {!collapsed && (
              <motion.div className="sidebar-shell" initial={{ width: 0, marginRight: -10, opacity: 0 }} animate={{ width: 220, marginRight: 0, opacity: 1 }} exit={{ width: 0, marginRight: -10, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 40 }}>
                <Sidebar />
              </motion.div>
            )}
          </AnimatePresence>
          <Main />
        </div>
        {rain && <PanelRain />}
      </div>
      <AnimatePresence>
        {over && (
          <motion.div className="drop-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="drop-card modal-glass">
              <Download size={28} />
              <strong>Drop to add to your library</strong>
              <span>Programs, shortcuts and folders</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <CommandPalette />
      <Settings />
      <Sheets />
      <Dialog />
      <ContextMenu />
      <Toasts />
    </MotionConfig>
  );
}

export { nav };
