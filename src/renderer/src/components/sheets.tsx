// Modal sheets: add an app, import from Start menu / Steam, add a link, edit an app.
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AppWindow, Check, Folder, Gamepad2, Globe, ImagePlus, LayoutGrid, Search, X } from "lucide-react";
import type { ScanCandidate } from "../../../core/types";
import { appStore, nav, toast } from "../store";
import { call, errText } from "../api";
import { addFromPicker, newCategory } from "../actions";
import { spring, Spinner, Switch } from "./bits";
import { AppIcon } from "./tiles";
import { useCover } from "../lib/hooks";
import { score } from "../../../core/library";

export function Sheets() {
  const sheet = appStore.use((s) => s.sheet);
  const close = () => appStore.set({ sheet: null });
  useEffect(() => {
    if (!sheet) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [sheet]);
  return (
    <AnimatePresence>
      {sheet && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
          <motion.div className={`sheet modal-glass sheet-${sheet.kind}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={spring} onMouseDown={(e) => e.stopPropagation()}>
            <button className="icon-btn sheet-close" onClick={close} aria-label="Close">
              <X size={16} />
            </button>
            {sheet.kind === "add" && <AddSheet />}
            {sheet.kind === "url" && <UrlSheet />}
            {sheet.kind === "import" && <ImportSheet source={sheet.source} />}
            {sheet.kind === "edit" && <EditSheet id={sheet.id} />}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AddSheet() {
  const opts = [
    { icon: <AppWindow size={22} />, title: "Program or game", text: "An .exe or shortcut on this PC", run: () => (appStore.set({ sheet: null }), void addFromPicker("file")) },
    { icon: <Folder size={22} />, title: "Folder", text: "Opens in File Explorer", run: () => (appStore.set({ sheet: null }), void addFromPicker("folder")) },
    { icon: <Globe size={22} />, title: "Website or link", text: "https://, steam://, discord://…", run: () => appStore.set({ sheet: { kind: "url" } }) },
    { icon: <LayoutGrid size={22} />, title: "Import from Start menu", text: "Pick from the apps Windows knows", run: () => appStore.set({ sheet: { kind: "import", source: "startmenu" } }) },
    { icon: <Gamepad2 size={22} />, title: "Import Steam games", text: "Every installed game, with its art", run: () => appStore.set({ sheet: { kind: "import", source: "steam" } }) },
  ];
  return (
    <>
      <h3>Add to your library</h3>
      <p className="muted sheet-lede">Or drop programs, shortcuts and folders anywhere on the window.</p>
      <div className="add-grid">
        {opts.map((o) => (
          <button key={o.title} className="add-opt" onClick={o.run}>
            <span className="add-ic">{o.icon}</span>
            <span className="add-t">{o.title}</span>
            <span className="add-s">{o.text}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function UrlSheet() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const submit = async () => {
    const u = url.trim();
    const full = /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
    let n = name.trim();
    if (!n) {
      try {
        n = new URL(full).hostname.replace(/^www\./, "") || full;
      } catch {
        n = full;
      }
    }
    try {
      const e = await call("addUrl", n, full);
      appStore.set({ sheet: null });
      if (e) toast(`Added ${n}`, "ok", { label: "Open", run: () => nav({ name: "app", id: e.id }) });
      else toast("Already in your library", "info");
    } catch (err) {
      toast(errText(err), "error");
    }
  };
  return (
    <form onSubmit={(e) => (e.preventDefault(), void submit())}>
      <h3>Add a link</h3>
      <div className="form-col">
        <label>
          <span>Address</span>
          <input className="input" autoFocus placeholder="https://… or steam://rungameid/…" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label>
          <span>Name</span>
          <input className="input" placeholder="Optional" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn ghost" onClick={() => appStore.set({ sheet: { kind: "add" } })}>
          Back
        </button>
        <button type="submit" className="btn primary" disabled={!url.trim()}>
          Add
        </button>
      </div>
    </form>
  );
}

function CandIcon({ c }: { c: ScanCandidate }) {
  const cover = useCover(c.cover);
  if (c.kind === "steam") return <span className="cand-cover">{cover ? <img src={cover} alt="" /> : <Gamepad2 size={16} />}</span>;
  return <CandFileIcon target={c.target} />;
}

const fileIcons = new Map<string, string>();
function CandFileIcon({ target }: { target: string }) {
  // Icons for not-yet-added files come from a temporary library-less call.
  const [src, setSrc] = useState(fileIcons.get(target) ?? "");
  useEffect(() => {
    if (fileIcons.has(target)) return;
    let alive = true;
    void call<string>("fileIcon", target).then((d) => {
      fileIcons.set(target, d);
      if (alive) setSrc(d);
    });
    return () => {
      alive = false;
    };
  }, [target]);
  return <span className="app-icon" style={{ width: 28, height: 28 }}>{src ? <img src={src} alt="" /> : <AppWindow size={15} />}</span>;
}

function ImportSheet({ source }: { source: "startmenu" | "steam" | "all" }) {
  const [list, setList] = useState<ScanCandidate[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(source === "steam" ? "Games" : "");
  const cats = appStore.use((s) => s.config?.categories) ?? [];
  const key = (c: ScanCandidate) => c.kind + "|" + c.target + "|" + c.args;
  useEffect(() => {
    void call<ScanCandidate[]>("scan", source).then((l) => {
      setList(l);
      // Steam games are all worth adding; Start menu picks start empty.
      if (source === "steam") setSel(new Set(l.filter((c) => !c.exists).map(key)));
    });
  }, [source]);
  const shown = useMemo(() => (list ?? []).filter((c) => !q.trim() || score(q, c.name) > 0), [list, q]);
  const fresh = shown.filter((c) => !c.exists);
  const allOn = fresh.length > 0 && fresh.every((c) => sel.has(key(c)));
  const toggle = (c: ScanCandidate) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(key(c))) n.delete(key(c));
      else n.add(key(c));
      return n;
    });
  const add = async () => {
    const items = (list ?? []).filter((c) => sel.has(key(c))).map((c) => ({ ...c, category: cat || c.category }));
    const n: number = await call("addMany", items);
    appStore.set({ sheet: null });
    toast(n ? `Added ${n} app${n === 1 ? "" : "s"}` : "Nothing new to add", n ? "ok" : "info");
    if (n && appStore.get().config?.firstRun) void call("setConfig", { firstRun: false });
  };
  return (
    <>
      <h3>{source === "steam" ? "Import Steam games" : "Import from Start menu"}</h3>
      {!list ? (
        <div className="center-pad">
          <Spinner size={22} />
        </div>
      ) : !list.length ? (
        <p className="muted sheet-lede">{source === "steam" ? "No Steam games found. If Steam lives somewhere unusual, set its folder in Settings → Library." : "No apps found."}</p>
      ) : (
        <>
          <div className="import-tools">
            <label className="lib-search">
              <Search size={14} />
              <input autoFocus placeholder={`Filter ${list.length} found`} value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <button className="btn ghost sm" onClick={() => setSel((s) => {
              const n = new Set(s);
              for (const c of fresh) allOn ? n.delete(key(c)) : n.add(key(c));
              return n;
            })}>
              {allOn ? "Select none" : "Select all"}
            </button>
          </div>
          <div className="cand-list">
            {shown.map((c) => (
              <button key={key(c)} className={`cand ${sel.has(key(c)) ? "on" : ""}`} disabled={c.exists} onClick={() => toggle(c)}>
                <span className="cand-check">{(sel.has(key(c)) || c.exists) && <Check size={12} strokeWidth={3} />}</span>
                <CandIcon c={c} />
                <span className="cand-name">
                  {c.name}
                  <small>{c.exists ? "Already added" : c.kind === "steam" ? `Steam · ${c.target}` : c.target}</small>
                </span>
              </button>
            ))}
          </div>
          <div className="dialog-actions spread">
            <label className="cat-pick">
              <span>Category</span>
              <select className="input" value={cat} onChange={(e) => (e.target.value === "__new" ? newCategory((n) => setCat(n)) : setCat(e.target.value))}>
                <option value="">{source === "steam" ? "None" : "Automatic"}</option>
                {cats.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__new">New category…</option>
              </select>
            </label>
            <button className="btn primary" disabled={!sel.size} onClick={() => void add()}>
              Add {sel.size || ""} {sel.size === 1 ? "app" : "apps"}
            </button>
          </div>
        </>
      )}
    </>
  );
}

function EditSheet({ id }: { id: string }) {
  const app = appStore.use((s) => s.apps.find((a) => a.id === id));
  const cats = appStore.use((s) => s.config?.categories) ?? [];
  const [f, setF] = useState(() => (app ? { name: app.name, target: app.target, args: app.args, cwd: app.cwd, category: app.category, cover: app.cover, admin: app.admin, hidden: app.hidden } : null));
  const cover = useCover(f?.cover ?? "");
  if (!app || !f) return null;
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const save = async () => {
    if (!f.name.trim() || !f.target.trim()) return;
    await call("updateApp", id, { ...f, name: f.name.trim(), target: f.target.trim() });
    appStore.set({ sheet: null });
    toast("Saved");
  };
  const isExe = app.kind === "exe" || app.kind === "ember";
  return (
    <form onSubmit={(e) => (e.preventDefault(), void save())}>
      <div className="edit-head">
        <AppIcon app={app} size={44} />
        <h3>Edit {app.name}</h3>
      </div>
      <div className="form-col">
        <label>
          <span>Name</span>
          <input className="input" autoFocus value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label>
          <span>{app.kind === "steam" ? "Steam app id" : app.kind === "url" ? "Address" : "Path"}</span>
          <div className="inline-form">
            <input className="input mono" value={f.target} onChange={(e) => set({ target: e.target.value })} />
            {(app.kind === "exe" || app.kind === "shortcut" || app.kind === "folder") && (
              <button type="button" className="btn ghost sm" onClick={() => void call<string>("pick", app.kind === "folder" ? "folder" : "file").then((p) => p && set({ target: p }))}>
                Browse
              </button>
            )}
          </div>
        </label>
        {isExe && (
          <>
            <label>
              <span>Launch arguments</span>
              <input className="input mono" placeholder="e.g. --fullscreen" value={f.args} onChange={(e) => set({ args: e.target.value })} />
            </label>
            <label>
              <span>Start in</span>
              <div className="inline-form">
                <input className="input mono" placeholder="The program's own folder" value={f.cwd} onChange={(e) => set({ cwd: e.target.value })} />
                <button type="button" className="btn ghost sm" onClick={() => void call<string>("pick", "folder").then((p) => p && set({ cwd: p }))}>
                  Browse
                </button>
              </div>
            </label>
          </>
        )}
        <label>
          <span>Category</span>
          <select className="input" value={f.category} onChange={(e) => (e.target.value === "__new" ? newCategory((n) => set({ category: n })) : set({ category: e.target.value }))}>
            <option value="">None</option>
            {[...new Set([...cats, ...(f.category ? [f.category] : [])])].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value="__new">New category…</option>
          </select>
        </label>
        <div className="cover-row">
          <span className="cover-prev">{cover ? <img src={cover} alt="" /> : <ImagePlus size={18} />}</span>
          <div>
            <div className="set-title">Cover image</div>
            <div className="set-sub">Shown on the card instead of the icon.</div>
          </div>
          <button type="button" className="btn ghost sm" onClick={() => void call<string>("pick", "image").then((p) => p && set({ cover: p }))}>
            Choose…
          </button>
          {f.cover && (
            <button type="button" className="btn ghost sm" onClick={() => set({ cover: "" })}>
              Clear
            </button>
          )}
        </div>
        {isExe && window.ember.platform === "win32" && (
          <div className="set-row compact">
            <div className="set-text">
              <div className="set-title">Run as administrator</div>
            </div>
            <Switch on={f.admin} onChange={(v) => set({ admin: v })} />
          </div>
        )}
        <div className="set-row compact">
          <div className="set-text">
            <div className="set-title">Hide from library</div>
          </div>
          <Switch on={f.hidden} onChange={(v) => set({ hidden: v })} />
        </div>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn ghost" onClick={() => appStore.set({ sheet: null })}>
          Cancel
        </button>
        <button type="submit" className="btn primary">
          Save
        </button>
      </div>
    </form>
  );
}
