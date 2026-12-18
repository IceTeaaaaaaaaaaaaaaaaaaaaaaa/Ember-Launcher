// Settings window: general, library, appearance, integrations, updates, shortcuts.
import { useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Copy, Download, Palette, Plug, SlidersHorizontal, X, Moon, Sun, Monitor, Plus, Keyboard, LayoutGrid, Gamepad2, Trash2 } from "lucide-react";
import { call } from "../api";
import { appStore, toast, Config } from "../store";
import { ACCENTS, accentColor, isLight } from "../lib/theme";
import { modKey } from "../lib/hooks";
import { Glide, Switch, spring, Logo, GLOW_LEVELS, SceneCanvas } from "./bits";
import { SCENES, seasonFor } from "../lib/scenes";
import { newCategory } from "../actions";

const TABS = [
  { id: "general", label: "General", icon: <SlidersHorizontal size={20} strokeWidth={1.6} /> },
  { id: "library", label: "Library", icon: <LayoutGrid size={20} strokeWidth={1.6} /> },
  { id: "appearance", label: "Appearance", icon: <Palette size={20} strokeWidth={1.6} /> },
  { id: "integrations", label: "Integrations", icon: <Plug size={20} strokeWidth={1.6} /> },
  { id: "updates", label: "Updates", icon: <Download size={20} strokeWidth={1.6} /> },
  { id: "shortcuts", label: "Shortcuts", icon: <Keyboard size={20} strokeWidth={1.6} /> },
];

const set = (patch: Partial<Config>) => void call("setConfig", patch);

function Row({ title, text, children }: { title: string; text?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-text">
        <div className="set-title">{title}</div>
        {text && <div className="set-sub">{text}</div>}
      </div>
      <div className="set-ctl">{children}</div>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const gid = useId();
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.id} className={value === o.id ? "on" : ""} onClick={() => onChange(o.id)}>
          {value === o.id && <Glide id={"seg" + gid} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Settings() {
  const tab = appStore.use((s) => s.settings);
  return <AnimatePresence>{tab && <SettingsBody tab={tab} />}</AnimatePresence>;
}

function SettingsBody({ tab }: { tab: string }) {
  const cfg = appStore.use((s) => s.config);
  const close = () => appStore.set({ settings: false });
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  if (!cfg) return null;
  return (
    <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
      <motion.div className="settings-win" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={spring} onMouseDown={(e) => e.stopPropagation()}>
        <div className="settings-head">
          <button className="icon-btn settings-close" onClick={close} aria-label="Close settings" title="Close (Esc)">
            <X size={16} />
          </button>
          <h3>{TABS.find((t) => t.id === tab)?.label ?? "Settings"}</h3>
          <div className="settings-tabs">
            {TABS.map((t) => (
              <button key={t.id} className={`settings-tab ${tab === t.id ? "on" : ""}`} onClick={() => appStore.set({ settings: t.id })}>
                {tab === t.id && <Glide id="set-tab" />}
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>
        <section className="sheet-body">
          {tab === "general" && <GeneralTab cfg={cfg} />}
          {tab === "library" && <LibraryTab cfg={cfg} />}
          {tab === "appearance" && <AppearanceTab cfg={cfg} />}
          {tab === "shortcuts" && <ShortcutsTab />}
          {tab === "integrations" && <IntegrationsTab cfg={cfg} />}
          {tab === "updates" && <UpdatesTab cfg={cfg} />}
        </section>
      </motion.div>
    </motion.div>
  );
}

function GeneralTab({ cfg }: { cfg: Config }) {
  const [accel, setAccel] = useState("");
  useEffect(() => void call<string>("shortcut").then(setAccel), [cfg.globalShortcut]);
  return (
    <div className="set-card">
      <Row title="Quick launch shortcut" text={cfg.globalShortcut ? (accel ? <>Press <kbd>{accel.replace(/\+/g, " + ")}</kbd> anywhere to search and launch.</> : "Every shortcut we tried is taken by another app.") : "Open the launcher's search from anywhere."}>
        <Switch on={cfg.globalShortcut} onChange={(v) => set({ globalShortcut: v })} />
      </Row>
      <Row title="Hide after launching" text="Tuck the launcher away once something starts.">
        <Switch on={cfg.hideOnLaunch} onChange={(v) => set({ hideOnLaunch: v })} />
      </Row>
      <Row title="Keep running in the tray" text="Closing the window keeps the launcher in the tray, with your recent apps one click away.">
        <Switch on={cfg.trayOnClose} onChange={(v) => set({ trayOnClose: v })} />
      </Row>
      <Row title="Start with Windows" text="Open the launcher in the tray when you sign in (installed app only).">
        <Switch on={cfg.openAtLogin} onChange={(v) => set({ openAtLogin: v })} />
      </Row>
      <Row title="Count play time" text="Add up the time apps from your library are running.">
        <Switch on={cfg.trackPlaytime} onChange={(v) => set({ trackPlaytime: v })} />
      </Row>
      <Row title="Ember apps on Home">
        <Switch on={cfg.showEmber} onChange={(v) => set({ showEmber: v })} />
      </Row>
    </div>
  );
}

function LibraryTab({ cfg }: { cfg: Config }) {
  const [steam, setSteam] = useState(cfg.steamPath);
  return (
    <>
      <div className="set-card">
        <h5>Import</h5>
        <p>Find apps that are already on this PC. Nothing is added until you pick it.</p>
        <div className="detail-btns">
          <button className="btn ghost sm" onClick={() => appStore.set({ settings: false, sheet: { kind: "import", source: "startmenu" } })}>
            <LayoutGrid size={14} /> Start menu and Desktop
          </button>
          <button className="btn ghost sm" onClick={() => appStore.set({ settings: false, sheet: { kind: "import", source: "steam" } })}>
            <Gamepad2 size={14} /> Steam games
          </button>
        </div>
      </div>
      <div className="set-card">
        <Row title="Steam folder" text="Leave empty to find Steam automatically.">
          <div className="inline-form">
            <input className="input mono" placeholder="Automatic" value={steam} onChange={(e) => setSteam(e.target.value)} onBlur={() => steam !== cfg.steamPath && set({ steamPath: steam.trim() })} />
            <button className="btn ghost sm" onClick={() => void call<string>("pick", "folder").then((p) => p && (setSteam(p), set({ steamPath: p })))}>
              Browse
            </button>
          </div>
        </Row>
      </div>
      <div className="set-card">
        <div className="shelf-head" style={{ marginBottom: 8 }}>
          <h5 style={{ margin: 0 }}>Categories</h5>
          <button className="btn ghost xs" onClick={() => newCategory()}>
            <Plus size={12} /> New
          </button>
        </div>
        {cfg.categories.length === 0 && <p>No categories.</p>}
        {cfg.categories.map((c) => (
          <div key={c} className="set-row compact">
            <div className="set-text">
              <div className="set-title">{c}</div>
            </div>
            <button
              className="icon-btn xs"
              aria-label={`Delete ${c}`}
              title="Delete category (apps stay in the library)"
              onClick={() => void call("renameCategory", c, "").then(() => toast(`Deleted ${c}`))}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

function AppearanceTab({ cfg }: { cfg: Config }) {
  const a = cfg.appearance;
  const light = isLight(a.theme);
  const custom = a.accent.startsWith("#");
  const themes: ["dark" | "light" | "system", string, React.ReactNode][] = [
    ["dark", "Dark", <Moon key="m" size={14} />],
    ["light", "Light", <Sun key="s" size={14} />],
    ["system", "Auto", <Monitor key="a" size={14} />],
  ];
  return (
    <>
      <div className="set-card">
        <h5>Theme</h5>
        <div className="theme-cards">
          {themes.map(([id, label, icon]) => (
            <button key={id} className={`theme-card ${a.theme === id ? "on" : ""}`} onClick={() => set({ appearance: { ...a, theme: id } })}>
              <span className={`theme-preview ${id}`}>
                <i />
                <i />
                <b style={{ background: accentColor(a.accent, id === "light") }} />
              </span>
              <span className="theme-label">
                {icon}
                {label}
              </span>
            </button>
          ))}
        </div>
        <p style={{ margin: "10px 0 0" }}>Auto follows Windows' light or dark setting.</p>
      </div>
      <div className="set-card">
        <h5>Accent color</h5>
        <div className="swatches">
          {ACCENTS.map((c) => (
            <button key={c.id} className={`swatch ${a.accent === c.id ? "on" : ""}`} style={{ background: light ? c.light : c.dark }} title={c.name} aria-label={c.name} onClick={() => set({ appearance: { ...a, accent: c.id } })} />
          ))}
          <label className={`swatch custom ${custom ? "on" : ""}`} title="Custom color" style={custom ? { background: a.accent } : undefined}>
            {!custom && <Plus size={14} />}
            <input type="color" value={custom ? a.accent : accentColor(a.accent, light)} onChange={(e) => set({ appearance: { ...a, accent: e.target.value } })} />
          </label>
        </div>
        <p style={{ margin: "10px 0 0" }}>Used for buttons, selection, icons and the background glow.</p>
      </div>
      <ScenePicker cfg={cfg} />
      <div className="set-card">
        <Row title="Colors follow the theme" text="Themes like Winter or Synthwave recolor buttons, highlights and the glass. Turn off to keep your accent color.">
          <Switch on={a.themeColors !== false} onChange={(v) => set({ appearance: { ...a, themeColors: v } })} />
        </Row>
        <Row title="Glow strength" text="How bright the colored light behind the glass is.">
          <Seg value={a.glow ?? "strong"} options={GLOW_LEVELS.map((g) => ({ id: g.id, label: g.label }))} onChange={(v) => set({ appearance: { ...a, glow: v } })} />
        </Row>
      </div>
    </>
  );
}

function ScenePicker({ cfg }: { cfg: Config }) {
  const a = cfg.appearance;
  const cur = a.scene ?? "auto";
  const now = seasonFor();
  const [hover, setHover] = useState<string | null>(null);
  const info = SCENES.find((s) => s.id === (hover ?? cur)) ?? SCENES[0];
  return (
    <div className="set-card">
      <h5>Background</h5>
      <div className="scene-grid">
        {SCENES.map((s) => {
          const shown = s.id === "auto" ? now : s.id;
          const g = SCENES.find((x) => x.id === shown)?.glow;
          return (
            <button key={s.id} className={`scene-tile ${cur === s.id ? "on" : ""}`} onClick={() => set({ appearance: { ...a, scene: s.id } })} aria-pressed={cur === s.id} onPointerEnter={() => setHover(s.id)} onPointerLeave={() => setHover(null)}>
              <span className="scene-prev" style={(g ? { "--g1": g[0], "--g2": g[1] } : {}) as React.CSSProperties}>
                {shown !== "glow" && <SceneCanvas id={shown} className="scene-mini" page={s.id} zoom={0.3} maxFps={30} live={hover === s.id || cur === s.id} />}
              </span>
              <span className="scene-name">
                {s.name}
                {s.id === "auto" && <em>{SCENES.find((x) => x.id === now)?.name}</em>}
              </span>
            </button>
          );
        })}
      </div>
      <p style={{ margin: "10px 0 0" }}>{info.text}</p>
    </div>
  );
}

function ShortcutsTab() {
  const m = modKey();
  const [accel, setAccel] = useState("");
  useEffect(() => void call<string>("shortcut").then(setAccel), []);
  const rows: [string, string][] = [
    ...(accel ? ([[accel.replace(/\+/g, " "), "Quick launch from anywhere"]] as [string, string][]) : []),
    [`${m} K  or  ${m} F`, "Search apps and commands"],
    ["Enter", "Launch the selected app"],
    ["⇧ Enter", "Open its details instead"],
    [`${m} N`, "Add an app"],
    [`${m} 1 … 9`, "Launch a favorite"],
    [`${m} ,`, "Settings"],
    ["Alt ←  /  Alt →", "Back / forward"],
    ["Esc", "Close the current view"],
  ];
  return (
    <div className="set-card keys">
      {rows.map(([k, what]) => (
        <div className="key-row" key={k}>
          <span>{what}</span>
          <kbd>{k}</kbd>
        </div>
      ))}
    </div>
  );
}

function CopyField({ value }: { value: string }) {
  return (
    <div className="copy-field">
      <code>{value}</code>
      <button className="icon-btn xs" onClick={() => void call("copy", value).then(() => toast("Copied"))} aria-label="Copy">
        <Copy size={14} />
      </button>
    </div>
  );
}

function IntegrationsTab({ cfg }: { cfg: Config }) {
  const [mcp, setMcp] = useState<{ running: boolean; url: string; error: string; claudeCommand: string } | null>(null);
  useEffect(() => {
    void call("mcpInfo").then(setMcp);
    return window.ember.on("mcp", setMcp);
  }, []);
  return (
    <div className="set-card">
      <Row title="MCP server" text="Lets Claude and other AI agents list your apps, launch them and add new ones.">
        <Switch on={cfg.mcp.enabled} onChange={(v) => set({ mcp: { ...cfg.mcp, enabled: v } })} />
      </Row>
      {cfg.mcp.enabled && mcp && (
        <div className="set-indent">
          {mcp.running ? (
            <>
              <div className="set-sub">Server address</div>
              <CopyField value={mcp.url} />
              <div className="set-sub">Add it to Claude Code</div>
              <CopyField value={mcp.claudeCommand} />
              <p className="set-note">Works while Ember Launcher is open (it keeps running in the tray).</p>
            </>
          ) : (
            <p className="status warn">{mcp.error || "Starting…"}</p>
          )}
        </div>
      )}
    </div>
  );
}

function UpdatesTab({ cfg }: { cfg: Config }) {
  const u = appStore.use((s) => s.update);
  const version = appStore.use((s) => s.version);
  const label: Record<string, string> = {
    idle: "",
    checking: "Checking for updates…",
    none: "You're on the latest version.",
    unsupported: "Updates work in the installed app.",
    available: `Version ${u.version} is available.`,
    downloading: `Downloading ${u.version}… ${u.percent ?? 0}%`,
    ready: `Version ${u.version} is ready. Restart to update.`,
    error: `Couldn't check: ${u.error}`,
  };
  return (
    <>
      <div className="about">
        <Logo size={40} />
        <div>
          <strong>Ember Launcher</strong>
          <span className="mono faint">v{version}</span>
        </div>
      </div>
      <Row title="Update automatically" text="The launcher checks GitHub for new versions and installs them on restart.">
        <Switch on={cfg.autoUpdate} onChange={(v) => set({ autoUpdate: v })} />
      </Row>
      <Row title="Watch the Ember apps" text="Check GitHub for new versions of Ember Notes, Music and Design and show them on Home.">
        <Switch on={cfg.emberUpdates} onChange={(v) => set({ emberUpdates: v })} />
      </Row>
      <div className="update-line">
        <span>{label[u.state] ?? ""}</span>
        {u.state === "ready" || u.state === "available" ? (
          <button className="btn primary sm" onClick={() => void call("installUpdate")}>
            {u.state === "ready" ? "Restart and update" : "Download"}
          </button>
        ) : (
          <button className="btn ghost sm" onClick={() => void call("checkUpdate")} disabled={u.state === "checking" || u.state === "downloading"}>
            Check now
          </button>
        )}
      </div>
    </>
  );
}
