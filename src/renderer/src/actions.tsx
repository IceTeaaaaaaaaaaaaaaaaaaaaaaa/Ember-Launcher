// Things the interface does: launch, add, edit and organize apps.
import { ExternalLink, FolderOpen, Info, Pencil, Play, Star, StarOff, Trash2, EyeOff, Eye, Tag, RotateCcw, Download, Power } from "lucide-react";
import type { AppEntry, EmberStatus } from "../../core/types";
import { EMBER_APPS } from "../../core/ember";
import { call, errText } from "./api";
import { appStore, MenuItem, nav, toast } from "./store";

export async function launchApp(a: AppEntry) {
  try {
    await call("launch", a.id);
    toast(`Starting ${a.name}`, "info");
  } catch (e) {
    toast(errText(e), "error");
  }
}

export async function launchEmber(id: string) {
  const info = EMBER_APPS.find((x) => x.id === id);
  try {
    await call("emberLaunch", id);
    toast(`Starting ${info?.name ?? id}`, "info");
  } catch (e) {
    toast(errText(e), "error");
  }
}

export async function installEmber(s: EmberStatus) {
  const info = EMBER_APPS.find((x) => x.id === s.id)!;
  try {
    await call("emberInstall", s.id);
    toast(`${info.name} ${s.installed ? "updated" : "installed"}`, "ok", { label: "Open", run: () => void launchEmber(s.id) });
  } catch (e) {
    toast(errText(e), "error");
  }
}

export const setFav = (a: AppEntry, on: boolean) => void call("updateApp", a.id, { favorite: on });

export function removeApp(a: AppEntry) {
  appStore.set({
    dialog: {
      title: `Remove ${a.name} from the launcher?`,
      label: "",
      value: "",
      confirm: "Remove",
      onSubmit: () => {
        void call("removeApps", [a.id]).then(() => toast(`Removed ${a.name}`, "ok", { label: "Undo", run: () => void call("addMany", [{ ...a, exists: false }]) }));
        const r = appStore.get().history[appStore.get().at];
        if (r.name === "app" && r.id === a.id) nav({ name: "library", filter: "all" });
      },
    },
  });
}

export function newCategory(then?: (name: string) => void) {
  appStore.set({
    dialog: {
      title: "New category",
      label: "Name, like Games or Work",
      value: "",
      confirm: "Create",
      onSubmit: (v) => {
        const name = v.trim();
        const cfg = appStore.get().config;
        if (!cfg || !name) return;
        if (!cfg.categories.includes(name)) void call("setConfig", { categories: [...cfg.categories, name] });
        then?.(name);
      },
    },
  });
}

export function categoryMenu(a: AppEntry): MenuItem[] {
  const cats = appStore.get().config?.categories ?? [];
  return [
    { label: "None", checked: !a.category, onClick: () => void call("updateApp", a.id, { category: "" }) },
    ...cats.map((c) => ({ label: c, checked: a.category === c, onClick: () => void call("updateApp", a.id, { category: c }) })),
    { separator: true },
    { label: "New category…", onClick: () => newCategory((n) => void call("updateApp", a.id, { category: n })) },
  ];
}

export function appMenu(a: AppEntry): MenuItem[] {
  const canReveal = a.kind === "exe" || a.kind === "shortcut" || a.kind === "folder";
  return [
    { label: "Launch", icon: <Play size={15} />, onClick: () => void launchApp(a) },
    { label: "Details", icon: <Info size={15} />, onClick: () => nav({ name: "app", id: a.id }) },
    { separator: true },
    { label: a.favorite ? "Remove from favorites" : "Add to favorites", icon: a.favorite ? <StarOff size={15} /> : <Star size={15} />, onClick: () => setFav(a, !a.favorite) },
    { label: "Category", icon: <Tag size={15} />, submenu: () => categoryMenu(a) },
    { label: "Edit…", icon: <Pencil size={15} />, onClick: () => appStore.set({ sheet: { kind: "edit", id: a.id } }) },
    ...(canReveal ? [{ label: "Show in folder", icon: <FolderOpen size={15} />, onClick: () => void call("reveal", a.id) }] : []),
    ...(a.kind === "steam" ? [{ label: "Open in Steam store", icon: <ExternalLink size={15} />, onClick: () => void call("external", `https://store.steampowered.com/app/${a.target}`) }] : []),
    { label: a.hidden ? "Show in library" : "Hide from library", icon: a.hidden ? <Eye size={15} /> : <EyeOff size={15} />, onClick: () => void call("updateApp", a.id, { hidden: !a.hidden }) },
    { label: "Reset play time", icon: <RotateCcw size={15} />, onClick: () => void call("resetStats", a.id).then(() => toast("Stats reset")) },
    { separator: true },
    { label: "Remove", icon: <Trash2 size={15} />, danger: true, onClick: () => removeApp(a) },
  ];
}

export function emberMenu(s: EmberStatus): MenuItem[] {
  const info = EMBER_APPS.find((x) => x.id === s.id)!;
  return [
    ...(s.installed ? [{ label: "Open", icon: <Play size={15} />, onClick: () => void launchEmber(s.id) }] : []),
    ...(!s.installed || s.updateAvailable ? [{ label: s.installed ? `Update to ${s.latest}` : "Install", icon: <Download size={15} />, disabled: !s.assetUrl || !!s.busy, onClick: () => void installEmber(s) }] : []),
    { label: "Release page", icon: <ExternalLink size={15} />, onClick: () => void call("external", s.releaseUrl || `https://github.com/${info.repo}/releases`) },
    ...(s.installed ? [{ label: "Show in folder", icon: <FolderOpen size={15} />, onClick: () => void call("revealPath", s.path) }] : []),
    ...(s.installed
      ? [
          { separator: true },
          {
            label: "Uninstall…",
            icon: <Power size={15} />,
            danger: true,
            disabled: s.running,
            onClick: () =>
              appStore.set({
                dialog: {
                  title: `Uninstall ${info.name}?`,
                  label: "",
                  value: "",
                  confirm: "Delete",
                  onSubmit: () => void call("emberUninstall", s.id).then(() => toast(`${info.name} uninstalled`)).catch((e) => toast(errText(e), "error")),
                },
              }),
          },
        ]
      : []),
  ];
}

export async function addFromPicker(kind: "file" | "folder") {
  const p: string = await call("pick", kind);
  if (!p) return;
  await addPaths([p]);
}

export async function addPaths(paths: string[]) {
  let added = 0;
  let last: AppEntry | null = null;
  for (const p of paths) {
    try {
      const e: AppEntry | null = await call("addPath", p);
      if (e) {
        added++;
        last = e;
      }
    } catch (err) {
      toast(errText(err), "error");
    }
  }
  if (added === 1 && last) toast(`Added ${last.name}`, "ok", { label: "Open", run: () => nav({ name: "app", id: last!.id }) });
  else if (added > 1) toast(`Added ${added} apps`);
  else if (paths.length) toast("Already in your library", "info");
}
