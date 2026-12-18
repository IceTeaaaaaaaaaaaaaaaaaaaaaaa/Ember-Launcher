// Top strip and sidebar, as in the other Ember apps.
import { useEffect, useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight, Clock3, EyeOff, Flame, House, LayoutGrid, Moon, PanelLeft, Plus, Search, Settings as Gear, Star, Sun, Tag, Pencil, Trash2 } from "lucide-react";
import { appStore, back, forward, LibraryFilter, nav, openMenu, Route } from "../store";
import { call } from "../api";
import { Glide, Logo } from "./bits";
import { modKey } from "../lib/hooks";
import { isLight } from "../lib/theme";
import { newCategory } from "../actions";

export function TopBar() {
  const canBack = appStore.use((s) => s.at > 0);
  const canFwd = appStore.use((s) => s.at < s.history.length - 1);
  const theme = appStore.use((s) => s.config?.appearance.theme ?? "dark");
  const collapsed = appStore.use((s) => s.config?.sidebarCollapsed ?? false);
  const platform = appStore.use((s) => s.platform);
  const light = isLight(theme);
  const setTheme = () => {
    const cfg = appStore.get().config;
    if (!cfg) return;
    void call("setConfig", { appearance: { ...cfg.appearance, theme: light ? "dark" : "light" } });
  };
  return (
    <div className={`topbar ${platform === "darwin" ? "mac" : ""}`}>
      <div className="tb-left">
        <div className="brand-mark">
          <Logo size={18} />
          <b>Ember Launcher</b>
        </div>
        <button className="icon-btn" onClick={() => void call("setConfig", { sidebarCollapsed: !collapsed })} aria-label="Toggle sidebar" title="Toggle sidebar">
          <PanelLeft size={17} strokeWidth={1.75} />
        </button>
        <button className="icon-btn" disabled={!canBack} onClick={back} aria-label="Back" title="Back">
          <ChevronLeft size={19} strokeWidth={1.75} />
        </button>
        <button className="icon-btn" disabled={!canFwd} onClick={forward} aria-label="Forward" title="Forward">
          <ChevronRight size={19} strokeWidth={1.75} />
        </button>
      </div>
      <button className="search-pill liquid" onClick={() => appStore.set({ palette: true, paletteQuery: "" })}>
        <Search size={14} />
        <span>Search apps, games and commands</span>
        <span className="kbd">{modKey()} K</span>
      </button>
      <div className="tb-right">
        <button className="icon-btn round liquid" onClick={() => appStore.set({ sheet: { kind: "add" } })} aria-label="Add app" title="Add an app">
          <Plus size={18} strokeWidth={1.75} />
        </button>
        <button className="icon-btn round liquid" onClick={setTheme} aria-label="Switch theme" title={light ? "Dark mode" : "Light mode"}>
          {light ? <Moon size={17} strokeWidth={1.75} /> : <Sun size={17} strokeWidth={1.75} />}
        </button>
        <button className="icon-btn round liquid" onClick={() => appStore.set({ settings: "general" })} aria-label="Settings" title="Settings">
          <Gear size={17} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}

function NavRow({ icon, label, route, active, count, onContextMenu, dot }: { icon: React.ReactNode; label: string; route: Route; active: boolean; count?: number; onContextMenu?: (e: React.MouseEvent) => void; dot?: boolean }) {
  return (
    <button className={`nav-row ${active ? "active" : ""}`} onClick={() => nav(route)} onContextMenu={onContextMenu}>
      {active && <Glide id="nav" className="liquid" />}
      <span className="nav-ic">{icon}</span>
      <span className="nav-label">{label}</span>
      {dot && <span className="nav-dot" title="Updates available" />}
      {count !== undefined && count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
}

export function Sidebar() {
  const r = appStore.use((s) => s.history[s.at]);
  const apps = appStore.use((s) => s.apps);
  const cats = appStore.use((s) => s.config?.categories) ?? [];
  const emberUpdates = appStore.use((s) => s.ember.some((e) => e.updateAvailable));
  const runningCount = appStore.use((s) => s.running.length);
  const lib = (f: LibraryFilter) => r.name === "library" && r.filter === f;
  const visible = apps.filter((a) => !a.hidden);
  const hidden = apps.length - visible.length;
  const catMenu = (c: string) => (e: React.MouseEvent) =>
    openMenu(e, [
      {
        label: "Rename…",
        icon: <Pencil size={15} />,
        onClick: () =>
          appStore.set({
            dialog: { title: "Rename category", label: "Name", value: c, confirm: "Rename", onSubmit: (v) => v.trim() && v.trim() !== c && void call("renameCategory", c, v.trim()) },
          }),
      },
      { label: "Delete category", icon: <Trash2 size={15} />, danger: true, onClick: () => void call("renameCategory", c, "") },
    ]);
  return (
    <nav className="sidebar">
      <div className="side-scroll">
        <NavRow icon={<House size={16} strokeWidth={1.75} />} label="Home" route={{ name: "home" }} active={r.name === "home"} />
        <NavRow icon={<Flame size={16} strokeWidth={1.75} />} label="Ember apps" route={{ name: "ember" }} active={r.name === "ember"} dot={emberUpdates} />
        <div className="side-label">Library</div>
        <NavRow icon={<LayoutGrid size={16} strokeWidth={1.75} />} label="All apps" route={{ name: "library", filter: "all" }} active={lib("all")} count={visible.length} />
        <NavRow icon={<Star size={16} strokeWidth={1.75} />} label="Favorites" route={{ name: "library", filter: "favorites" }} active={lib("favorites")} count={visible.filter((a) => a.favorite).length} />
        <NavRow icon={<Clock3 size={16} strokeWidth={1.75} />} label="Recently played" route={{ name: "library", filter: "recent" }} active={lib("recent")} />
        <NavRow icon={<BarChart3 size={16} strokeWidth={1.75} />} label="Play time" route={{ name: "stats" }} active={r.name === "stats"} />
        {hidden > 0 && <NavRow icon={<EyeOff size={16} strokeWidth={1.75} />} label="Hidden" route={{ name: "library", filter: "hidden" }} active={lib("hidden")} count={hidden} />}
        <div className="side-label with-action">
          <span>Categories</span>
          <button className="icon-btn xs" onClick={() => newCategory()} aria-label="New category" title="New category">
            <Plus size={14} />
          </button>
        </div>
        {cats.map((c) => (
          <NavRow key={c} icon={<Tag size={15} strokeWidth={1.75} />} label={c} route={{ name: "library", filter: `cat:${c}` }} active={lib(`cat:${c}`)} count={visible.filter((a) => a.category === c).length} onContextMenu={catMenu(c)} />
        ))}
      </div>
      <SidebarFoot running={runningCount} />
    </nav>
  );
}

// Bottom of the sidebar, as in Ember Notes and Ember Music: MCP status and a settings button.
function SidebarFoot({ running }: { running: number }) {
  const [mcp, setMcp] = useState<{ running: boolean } | null>(null);
  useEffect(() => {
    void call("mcpInfo").then(setMcp);
    return window.ember.on("mcp", setMcp);
  }, []);
  const on = !!mcp?.running;
  return (
    <div className="sidebar-foot">
      <button className="ai-chip liquid" onClick={() => appStore.set({ settings: "integrations" })} title="AI agents (MCP server)">
        <span className={`dot ${on ? "live" : ""}`} />
        {on ? "MCP on" : "MCP off"}
      </button>
      {running > 0 && <span className="foot-running" title="Apps from your library that are running">{running} running</span>}
      <button className="icon-btn" onClick={() => appStore.set({ settings: "general" })} aria-label="Settings" title="Settings">
        <Gear size={15} strokeWidth={1.75} />
      </button>
    </div>
  );
}
