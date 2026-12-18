// App icons, cards and rows; Ember app tiles.
import { Download, NotebookPen, Disc3, PenTool, Rocket, Play, Star, Globe, Folder, Gamepad2, AppWindow, ExternalLink } from "lucide-react";
import { useId } from "react";
import type { AppEntry, EmberApp, EmberStatus } from "../../../core/types";
import { formatPlaytime, timeAgo } from "../../../core/library";
import { useCover, useIcon } from "../lib/hooks";
import { appStore, nav, openMenu } from "../store";
import { appMenu, emberMenu, installEmber, launchApp, launchEmber } from "../actions";
import { call } from "../api";

const KIND_ICON = { url: Globe, folder: Folder, steam: Gamepad2, exe: AppWindow, shortcut: AppWindow, ember: Rocket } as const;

export function AppIcon({ app, size = 40 }: { app: AppEntry; size?: number }) {
  const icon = useIcon(app.id, app.target);
  const Fallback = KIND_ICON[app.kind] ?? AppWindow;
  return (
    <span className="app-icon" style={{ width: size, height: size }}>
      {icon ? <img src={icon} alt="" draggable={false} /> : <Fallback size={size * 0.55} strokeWidth={1.6} />}
    </span>
  );
}

/** A big square-ish card: cover art if there is one, else the icon on glass with its own color glowing behind. */
export function AppCard({ app, wide }: { app: AppEntry; wide?: boolean }) {
  const running = appStore.use((s) => s.running.includes(app.id));
  const icon = useIcon(app.id, app.target);
  const cover = useCover(app.cover);
  return (
    <div
      className={`card app-card ${wide ? "wide" : ""}`}
      tabIndex={0}
      role="button"
      onClick={() => nav({ name: "app", id: app.id })}
      onDoubleClick={() => void launchApp(app)}
      onKeyDown={(e) => e.key === "Enter" && void launchApp(app)}
      onContextMenu={(e) => openMenu(e, appMenu(app))}
      title={app.name}
    >
      <div className={`app-art ${cover ? "has-cover" : ""}`}>
        {cover ? (
          <>
            <AppIcon app={app} size={wide ? 40 : 34} />
            <img className="app-cover" src={cover} alt="" draggable={false} onLoad={(e) => e.currentTarget.classList.add("loaded")} />
          </>
        ) : (
          <>
            {icon && <img className="app-halo" src={icon} alt="" draggable={false} />}
            <AppIcon app={app} size={wide ? 58 : 52} />
          </>
        )}
        {running && <span className="run-badge"><i />Running</span>}
        {app.favorite && <Star className="fav-badge" size={14} fill="currentColor" />}
        <button className="card-play" aria-label={`Launch ${app.name}`} onClick={(e) => (e.stopPropagation(), void launchApp(app))}>
          <Play size={17} fill="currentColor" />
        </button>
      </div>
      <div className="card-title">{app.name}</div>
      <div className="card-sub">{app.lastLaunched ? `${timeAgo(app.lastLaunched)}${app.playtime >= 60 ? " · " + formatPlaytime(app.playtime) : ""}` : app.category || kindLabel(app)}</div>
    </div>
  );
}

export function kindLabel(a: AppEntry): string {
  return { exe: "Program", shortcut: "Shortcut", url: "Link", steam: "Steam game", folder: "Folder", ember: "Ember app" }[a.kind];
}

export function AppRow({ app, index }: { app: AppEntry; index: number }) {
  const running = appStore.use((s) => s.running.includes(app.id));
  return (
    <div className="app-row" role="button" tabIndex={0} onClick={() => nav({ name: "app", id: app.id })} onDoubleClick={() => void launchApp(app)} onKeyDown={(e) => e.key === "Enter" && void launchApp(app)} onContextMenu={(e) => openMenu(e, appMenu(app))}>
      <span className="ar-num">{index + 1}</span>
      <AppIcon app={app} size={30} />
      <span className="ar-name">
        <b>{app.name}</b>
        {running && <span className="run-dot" title="Running" />}
        {app.favorite && <Star size={12} fill="currentColor" className="ar-star" />}
      </span>
      <span className="ar-cat">{app.category || kindLabel(app)}</span>
      <span className="ar-when">{timeAgo(app.lastLaunched)}</span>
      <span className="ar-time">{app.playtime >= 60 ? formatPlaytime(app.playtime) : "—"}</span>
      <button className="btn ghost sm ar-go" onClick={(e) => (e.stopPropagation(), void launchApp(app))}>
        <Play size={13} fill="currentColor" /> Launch
      </button>
    </div>
  );
}

const GLYPH = { notebook: NotebookPen, music: Disc3, pen: PenTool, rocket: Rocket } as const;

/** The app's icon, as on the desktop: its glyph in an orange gradient on the dark Ember tile (scripts/make-icons.mjs). */
export function EmberGlyph({ app, size = 56 }: { app: EmberApp; size?: number }) {
  const G = GLYPH[app.glyph];
  const id = "eg" + useId().replace(/[^a-z0-9]/gi, "");
  return (
    <span className="ember-glyph" style={{ width: size, height: size, borderRadius: size * 0.22, ["--gs" as string]: `${Math.max(2, size * 0.05)}px` }}>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="3" y1="2" x2="21" y2="22">
            <stop offset="0" stopColor="#ffd60a" />
            <stop offset=".45" stopColor="#ff9f0a" />
            <stop offset="1" stopColor="#ff5a00" />
          </linearGradient>
        </defs>
      </svg>
      <G size={size * 0.56} strokeWidth={1.9} color={`url(#${id})`} />
    </span>
  );
}

export function emberLine(s: EmberStatus): string {
  if (s.busy === "downloading") return `Downloading… ${s.progress}%`;
  if (s.busy === "installing") return "Installing…";
  if (!s.installed) return s.latest ? `Not installed · v${s.latest} available` : s.error ? s.error : "Not installed";
  if (s.updateAvailable) return `v${s.version} · update to v${s.latest}`;
  return s.version ? `v${s.version} · up to date` : "Installed";
}

export function EmberButton({ s, size = "sm" }: { s: EmberStatus; size?: "sm" | "" }) {
  if (s.busy)
    return (
      <div className="ember-progress" title={emberLine(s)}>
        <i style={{ width: `${s.busy === "installing" ? 100 : Math.max(4, s.progress)}%` }} className={s.busy === "installing" ? "pulse" : ""} />
      </div>
    );
  if (s.installed && s.updateAvailable)
    return (
      <span className="ember-btns">
        <button className={`btn ghost ${size}`} onClick={(e) => (e.stopPropagation(), void launchEmber(s.id))} disabled={!s.installed}>
          Open
        </button>
        <button className={`btn primary ${size}`} onClick={(e) => (e.stopPropagation(), void installEmber(s))} disabled={s.running || !s.assetUrl} title={s.running ? "Quit the app first" : undefined}>
          <Download size={13} /> Update
        </button>
      </span>
    );
  if (s.installed)
    return (
      <button className={`btn primary ${size}`} onClick={(e) => (e.stopPropagation(), void launchEmber(s.id))}>
        <Play size={13} fill="currentColor" /> {s.running ? "Show" : "Open"}
      </button>
    );
  if (s.assetUrl)
    return (
      <button className={`btn primary ${size}`} onClick={(e) => (e.stopPropagation(), void installEmber(s))}>
        <Download size={13} /> Install
      </button>
    );
  return (
    <button className={`btn ghost ${size}`} onClick={(e) => (e.stopPropagation(), void call("external", s.releaseUrl))} disabled={!s.releaseUrl}>
      <ExternalLink size={13} /> GitHub
    </button>
  );
}

export function EmberCard({ app, s }: { app: EmberApp; s: EmberStatus }) {
  return (
    <div className="ember-card" role="button" tabIndex={0} onClick={() => nav({ name: "ember", id: app.id })} onContextMenu={(e) => openMenu(e, emberMenu(s))}>
      <div className="ec-top">
        <EmberGlyph app={app} size={52} />
        {s.running && <span className="run-badge static"><i />Running</span>}
      </div>
      <div className="ec-name">{app.name}</div>
      <div className="ec-tag">{app.tagline}</div>
      <div className="ec-foot">
        <span className={`ec-status ${s.updateAvailable ? "update" : s.installed ? "ok" : ""}`}>{emberLine(s)}</span>
        <EmberButton s={s} />
      </div>
    </div>
  );
}
