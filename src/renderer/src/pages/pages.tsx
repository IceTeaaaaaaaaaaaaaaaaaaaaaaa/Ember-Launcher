// Pages: Home, Library, Ember apps, app details and play time.
import { useMemo, useState } from "react";
import { ArrowDownUp, Check, ChevronDown, Clock3, FolderOpen, Gamepad2, LayoutGrid, List, MoreHorizontal, Pencil, Play, Plus, RefreshCw, Search, Star, Tag, Rocket, Download, Globe, ExternalLink } from "lucide-react";
import type { AppEntry } from "../../../core/types";
import { EMBER_APPS } from "../../../core/ember";
import { formatPlaytime, greeting, searchApps, sortApps, SortKey, timeAgo } from "../../../core/library";
import { appStore, LibraryFilter, nav, openMenu, Route, toast } from "../store";
import { call, errText } from "../api";
import { AppCard, AppIcon, AppRow, EmberButton, EmberCard, EmberGlyph, emberLine, kindLabel } from "../components/tiles";
import { appMenu, categoryMenu, emberMenu, launchApp, setFav } from "../actions";
import { Empty, Glide } from "../components/bits";
import { useCover, useIcon } from "../lib/hooks";
import { Markdown } from "../lib/md";

export function RoutePage({ r }: { r: Route }) {
  switch (r.name) {
    case "home":
      return <Home />;
    case "library":
      return <LibraryPage filter={r.filter} />;
    case "ember":
      return <EmberPage focus={r.id} />;
    case "app":
      return <AppPage id={r.id} />;
    case "stats":
      return <StatsPage />;
  }
}

function Shelf({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="shelf">
      <div className="shelf-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Welcome() {
  return (
    <div className="welcome-card">
      <div className="wc-text">
        <h3>Bring your apps and games here</h3>
        <p>Import what's already on this PC, or drop any program, shortcut or folder onto this window.</p>
      </div>
      <div className="wc-actions">
        <button className="btn primary" onClick={() => appStore.set({ sheet: { kind: "import", source: "startmenu" } })}>
          <LayoutGrid size={15} /> Import from Start menu
        </button>
        <button className="btn ghost" onClick={() => appStore.set({ sheet: { kind: "import", source: "steam" } })}>
          <Gamepad2 size={15} /> Steam games
        </button>
        <button className="btn ghost" onClick={() => appStore.set({ sheet: { kind: "add" } })}>
          <Plus size={15} /> Add one
        </button>
      </div>
    </div>
  );
}

function Home() {
  const apps = appStore.use((s) => s.apps);
  const ember = appStore.use((s) => s.ember);
  const showEmber = appStore.use((s) => s.config?.showEmber ?? true);
  const running = appStore.use((s) => s.running);
  const visible = apps.filter((a) => !a.hidden);
  const recent = sortApps(visible.filter((a) => a.lastLaunched), "recent").slice(0, 4);
  const favs = sortApps(visible.filter((a) => a.favorite), "name");
  const today = new Date().setHours(0, 0, 0, 0);
  const playedToday = visible.filter((a) => a.lastLaunched >= today).length;
  const sub = [`${visible.length} app${visible.length === 1 ? "" : "s"}`, running.length ? `${running.length} running` : "", playedToday ? `${playedToday} opened today` : ""].filter(Boolean).join(" · ");
  const top = recent[0];
  return (
    <div className="page">
      <div className="home-hero">
        <div className="hh-label">{greeting()}</div>
        <div className="hh-big">{top ? top.name : "Ember Launcher"}</div>
        <div className="hh-sub">{top ? `Last opened ${timeAgo(top.lastLaunched)} · ${sub}` : sub || "Everything you run, in one place"}</div>
        {top ? (
          <button className="hh-pill liquid" onClick={() => void launchApp(top)}>
            <Play size={14} fill="currentColor" style={{ marginRight: 8, verticalAlign: -2 }} />
            Continue
          </button>
        ) : (
          <button className="hh-pill liquid" onClick={() => appStore.set({ sheet: { kind: "add" } })}>
            Add your first app
          </button>
        )}
        <div className="hh-actions">
          <button className="hh-act" onClick={() => appStore.set({ palette: true, paletteQuery: "" })}>
            <span className="hh-ico liquid"><Search size={22} /></span>Search
          </button>
          <button className="hh-act" onClick={() => appStore.set({ sheet: { kind: "add" } })}>
            <span className="hh-ico liquid"><Plus size={22} /></span>Add
          </button>
          <button className="hh-act" onClick={() => nav({ name: "library", filter: "all" })}>
            <span className="hh-ico liquid"><LayoutGrid size={22} /></span>Library
          </button>
          <button className="hh-act" onClick={() => nav({ name: "stats" })}>
            <span className="hh-ico liquid"><Clock3 size={22} /></span>Play time
          </button>
        </div>
      </div>
      {!visible.length && <Welcome />}
      {recent.length > 0 && (
        <Shelf title="Jump back in" action={<a className="link" onClick={() => nav({ name: "library", filter: "recent" })}>See all</a>}>
          <div className="grid wide-grid">
            {recent.map((a) => (
              <AppCard key={a.id} app={a} wide />
            ))}
          </div>
        </Shelf>
      )}
      {showEmber && (
        <Shelf title="Ember apps" action={<a className="link" onClick={() => nav({ name: "ember" })}>Details</a>}>
          <div className="ember-grid">
            {EMBER_APPS.map((a) => {
              const s = ember.find((x) => x.id === a.id);
              return s ? <EmberCard key={a.id} app={a} s={s} /> : null;
            })}
          </div>
        </Shelf>
      )}
      {favs.length > 0 && (
        <Shelf title="Favorites">
          <div className="grid">
            {favs.map((a) => (
              <AppCard key={a.id} app={a} />
            ))}
          </div>
        </Shelf>
      )}
      {visible.length > 0 && !favs.length && (
        <Shelf title="Your library" action={<a className="link" onClick={() => nav({ name: "library", filter: "all" })}>See all</a>}>
          <div className="grid">
            {sortApps(visible, "most").slice(0, 12).map((a) => (
              <AppCard key={a.id} app={a} />
            ))}
          </div>
        </Shelf>
      )}
    </div>
  );
}

const SORTS: { id: SortKey; label: string }[] = [
  { id: "recent", label: "Recently played" },
  { id: "name", label: "Name" },
  { id: "most", label: "Most launched" },
  { id: "playtime", label: "Play time" },
  { id: "added", label: "Recently added" },
];

function filterTitle(f: LibraryFilter): string {
  if (f === "all") return "All apps";
  if (f === "favorites") return "Favorites";
  if (f === "recent") return "Recently played";
  if (f === "hidden") return "Hidden";
  return f.slice(4);
}

function LibraryPage({ filter }: { filter: LibraryFilter }) {
  const apps = appStore.use((s) => s.apps);
  const cfg = appStore.use((s) => s.config);
  const [q, setQ] = useState("");
  const view = cfg?.view ?? "grid";
  const sort: SortKey = filter === "recent" ? "recent" : (cfg?.sort ?? "recent");
  const list = useMemo(() => {
    let l = apps.filter((a) => (filter === "hidden" ? a.hidden : !a.hidden));
    if (filter === "favorites") l = l.filter((a) => a.favorite);
    if (filter === "recent") l = l.filter((a) => a.lastLaunched);
    if (filter.startsWith("cat:")) l = l.filter((a) => a.category === filter.slice(4));
    l = sortApps(l, sort);
    return q.trim() ? searchApps(l, q) : l;
  }, [apps, filter, sort, q]);
  const setView = (v: "grid" | "list") => void call("setConfig", { view: v });
  return (
    <div className="page">
      <div className="page-head row">
        <div>
          <h1>{filterTitle(filter)}</h1>
          <div className="lede">
            {list.length} {list.length === 1 ? "app" : "apps"}
            {filter.startsWith("cat:") ? " in this category" : ""}
          </div>
        </div>
        <div className="lib-tools">
          <label className="lib-search">
            <Search size={14} />
            <input placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} />
          </label>
          {filter !== "recent" && (
            <button className="btn ghost sm" onClick={(e) => openMenu(e, SORTS.map((s) => ({ label: s.label, checked: sort === s.id, onClick: () => void call("setConfig", { sort: s.id }) })))}>
              <ArrowDownUp size={14} /> {SORTS.find((s) => s.id === sort)?.label} <ChevronDown size={13} />
            </button>
          )}
          <div className="seg">
            <button className={view === "grid" ? "on" : ""} onClick={() => setView("grid")} aria-label="Grid" title="Grid">
              {view === "grid" && <Glide id="lib-view" />}
              <LayoutGrid size={15} />
            </button>
            <button className={view === "list" ? "on" : ""} onClick={() => setView("list")} aria-label="List" title="List">
              {view === "list" && <Glide id="lib-view" />}
              <List size={15} />
            </button>
          </div>
        </div>
      </div>
      {!list.length ? (
        q ? (
          <Empty icon={<Search size={28} />} title="No matches" text={`Nothing here matches “${q}”.`} />
        ) : filter === "all" ? (
          <Welcome />
        ) : (
          <Empty
            icon={filter === "favorites" ? <Star size={28} /> : filter === "recent" ? <Clock3 size={28} /> : <Tag size={28} />}
            title={filter === "favorites" ? "No favorites yet" : filter === "recent" ? "Nothing played yet" : filter === "hidden" ? "Nothing hidden" : "Nothing in this category"}
            text={filter === "favorites" ? "Star an app to keep it on Home." : filter === "recent" ? "Apps you start from here show up in this list." : filter.startsWith("cat:") ? "Right-click an app and choose Category." : undefined}
          />
        )
      ) : view === "grid" ? (
        <div className="grid">
          {list.map((a) => (
            <AppCard key={a.id} app={a} />
          ))}
        </div>
      ) : (
        <div className="app-list">
          <div className="app-row head">
            <span className="ar-num">#</span>
            <span />
            <span className="ar-name">Name</span>
            <span className="ar-cat">Category</span>
            <span className="ar-when">Last played</span>
            <span className="ar-time">Play time</span>
            <span />
          </div>
          {list.map((a, i) => (
            <AppRow key={a.id} app={a} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmberPage({ focus }: { focus?: string }) {
  const ember = appStore.use((s) => s.ember);
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      await call("emberRefresh", true);
      toast("Checked GitHub for new versions");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const ordered = focus ? [...EMBER_APPS].sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : 0)) : EMBER_APPS;
  return (
    <div className="page">
      <div className="page-head row">
        <div>
          <h1>Ember apps</h1>
          <div className="lede">Install, open and update the whole Ember family in one place.</div>
        </div>
        <button className="btn ghost sm" onClick={() => void refresh()} disabled={busy}>
          <RefreshCw size={14} className={busy ? "spin" : ""} /> Check for updates
        </button>
      </div>
      <div className="ember-list">
        {ordered.map((a) => {
          const s = ember.find((x) => x.id === a.id);
          if (!s) return null;
          return (
            <section key={a.id} className={`ember-detail ${focus === a.id ? "focus" : ""}`} onContextMenu={(e) => openMenu(e, emberMenu(s))}>
              <div className="ed-head">
                <EmberGlyph app={a} size={72} />
                <div className="ed-meta">
                  <div className="ed-name">
                    {a.name}
                    {s.running && <span className="run-badge static"><i />Running</span>}
                  </div>
                  <div className="ed-tag">{a.tagline}</div>
                  <div className={`ec-status ${s.updateAvailable ? "update" : s.installed ? "ok" : ""}`}>{emberLine(s)}</div>
                </div>
                <div className="ed-actions">
                  <EmberButton s={s} size="" />
                  <button className="icon-btn" onClick={(e) => openMenu(e, emberMenu(s))} aria-label="More">
                    <MoreHorizontal size={18} />
                  </button>
                </div>
              </div>
              {s.latest && (
                <div className="ed-notes">
                  <div className="ed-notes-head">
                    <span>What's new in v{s.latest}</span>
                    {s.publishedAt && <span className="faint">{new Date(s.publishedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>}
                    <a className="link" onClick={() => void call("external", s.releaseUrl)}>
                      GitHub <ExternalLink size={11} />
                    </a>
                  </div>
                  <Markdown text={s.notes} />
                </div>
              )}
              {!s.latest && s.error && <p className="muted ed-err">{s.error === "No release yet" ? "Not released yet — check back soon." : `Couldn't reach GitHub: ${s.error}`}</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="stat-v">{value}</div>
      <div className="stat-l">{label}</div>
    </div>
  );
}

function AppPage({ id }: { id: string }) {
  const app = appStore.use((s) => s.apps.find((a) => a.id === id));
  const running = appStore.use((s) => s.running.includes(id));
  const icon = useIcon(id, app?.target ?? "");
  const cover = useCover(app?.cover ?? "");
  const [note, setNote] = useState<string | null>(null);
  if (!app) return <Empty icon={<Rocket size={28} />} title="This app was removed" action={<button className="btn ghost" onClick={() => nav({ name: "library", filter: "all" })}>Back to library</button>} />;
  const where = app.kind === "steam" ? `Steam app ${app.target}` : app.target;
  return (
    <div className="page app-page">
      <div className={`app-hero ${cover ? "has-cover" : ""}`}>
        <div className="ah-back">{cover ? <img src={cover} alt="" /> : icon ? <img src={icon} alt="" className="blurred" /> : null}</div>
        <div className="ah-body">
          <AppIcon app={app} size={84} />
          <div className="ah-meta">
            <div className="eyebrow">
              {kindLabel(app)}
              {app.category ? ` · ${app.category}` : ""}
            </div>
            <h1>{app.name}</h1>
            <div className="ah-sub">
              {running ? (
                <span className="run-badge static"><i />Running now</span>
              ) : (
                `Last played ${timeAgo(app.lastLaunched)}`
              )}
            </div>
            <div className="ah-actions">
              <button className="btn primary lg" onClick={() => void launchApp(app)}>
                <Play size={16} fill="currentColor" /> {running ? "Launch again" : "Launch"}
              </button>
              <button className={`icon-btn lg ${app.favorite ? "on" : ""}`} onClick={() => setFav(app, !app.favorite)} title={app.favorite ? "Remove from favorites" : "Add to favorites"} aria-label="Favorite">
                <Star size={19} fill={app.favorite ? "currentColor" : "none"} />
              </button>
              <button className="icon-btn lg" onClick={() => appStore.set({ sheet: { kind: "edit", id } })} title="Edit" aria-label="Edit">
                <Pencil size={18} />
              </button>
              <button className="icon-btn lg" onClick={(e) => openMenu(e, appMenu(app))} title="More" aria-label="More">
                <MoreHorizontal size={19} />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="stats-row">
        <Stat label="Time played" value={app.playtime >= 60 ? formatPlaytime(app.playtime) : "—"} />
        <Stat label="Launches" value={String(app.launches)} />
        <Stat label="Last played" value={app.lastLaunched ? timeAgo(app.lastLaunched) : "Never"} />
        <Stat label="Added" value={new Date(app.addedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} />
      </div>
      <div className="detail-grid">
        <div className="set-card">
          <h5>Details</h5>
          <div className="kv">
            <span>Opens</span>
            <code className="mono">{where}</code>
            {app.args && (
              <>
                <span>Arguments</span>
                <code className="mono">{app.args}</code>
              </>
            )}
            {app.cwd && (
              <>
                <span>Starts in</span>
                <code className="mono">{app.cwd}</code>
              </>
            )}
            <span>Category</span>
            <span>
              <button className="btn ghost xs" onClick={(e) => openMenu(e, categoryMenu(app))}>
                {app.category || "None"} <ChevronDown size={12} />
              </button>
            </span>
            {app.admin && (
              <>
                <span>Runs as</span>
                <span>Administrator</span>
              </>
            )}
          </div>
          <div className="detail-btns">
            {(app.kind === "exe" || app.kind === "shortcut" || app.kind === "folder") && (
              <button className="btn ghost sm" onClick={() => void call("reveal", id)}>
                <FolderOpen size={14} /> Show in folder
              </button>
            )}
            {app.kind === "steam" && (
              <button className="btn ghost sm" onClick={() => void call("external", `https://store.steampowered.com/app/${app.target}`)}>
                <Globe size={14} /> Steam store
              </button>
            )}
          </div>
        </div>
        <div className="set-card">
          <h5>Notes</h5>
          <textarea
            className="input notes-box"
            placeholder="Keys, mods, save locations, anything…"
            value={note ?? app.note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== null && note !== app.note && void call("updateApp", id, { note }).then(() => setNote(null))}
          />
        </div>
      </div>
    </div>
  );
}

function StatsPage() {
  const apps = appStore.use((s) => s.apps);
  const played = sortApps(apps.filter((a) => a.playtime >= 60), "playtime");
  const total = apps.reduce((n, a) => n + a.playtime, 0);
  const launches = apps.reduce((n, a) => n + a.launches, 0);
  const max = played[0]?.playtime ?? 1;
  const most = sortApps(apps.filter((a) => a.launches), "most").slice(0, 8);
  return (
    <div className="page">
      <div className="page-head">
        <h1>Play time</h1>
        <div className="lede">Time counts while an app from your library is running.</div>
      </div>
      <div className="stats-row">
        <Stat label="Total time" value={total >= 60 ? formatPlaytime(total) : "—"} />
        <Stat label="Launches" value={String(launches)} />
        <Stat label="Apps played" value={String(played.length)} />
        <Stat label="Top app" value={played[0]?.name ?? "—"} />
      </div>
      {!played.length ? (
        <Empty icon={<Clock3 size={28} />} title="No play time yet" text="Start something from the launcher and come back later." />
      ) : (
        <Shelf title="Most played">
          <div className="bars-list">
            {played.slice(0, 15).map((a) => (
              <div key={a.id} className="bar-row" role="button" onClick={() => nav({ name: "app", id: a.id })} onContextMenu={(e) => openMenu(e, appMenu(a))}>
                <AppIcon app={a} size={26} />
                <span className="br-name">{a.name}</span>
                <span className="br-track">
                  <i style={{ width: `${Math.max(2, (a.playtime / max) * 100)}%` }} />
                </span>
                <span className="br-val">{formatPlaytime(a.playtime)}</span>
              </div>
            ))}
          </div>
        </Shelf>
      )}
      {most.length > 0 && (
        <Shelf title="Most launched">
          <div className="grid">
            {most.map((a) => (
              <AppCard key={a.id} app={a} />
            ))}
          </div>
        </Shelf>
      )}
    </div>
  );
}


