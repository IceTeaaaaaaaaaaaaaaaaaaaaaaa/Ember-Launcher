// Minimal parser for Valve's KeyValues text format (libraryfolders.vdf, appmanifest_*.acf).
export type KV = { [k: string]: string | KV };

export function parseVdf(text: string): KV {
  const tokens: string[] = [];
  const re = /"((?:\\.|[^"\\])*)"|([{}])/g;
  let m: RegExpExecArray | null;
  // Strip // comments outside quotes first (rare in these files).
  const clean = text.replace(/^\s*\/\/.*$/gm, "");
  while ((m = re.exec(clean))) tokens.push(m[2] ?? m[1].replace(/\\\\/g, "\\").replace(/\\"/g, '"'));
  let i = 0;
  const obj = (): KV => {
    const out: KV = {};
    while (i < tokens.length) {
      const k = tokens[i++];
      if (k === "}") return out;
      const v = tokens[i++];
      if (v === "{") out[k] = obj();
      else if (v !== undefined) out[k] = v;
    }
    return out;
  };
  return obj();
}

/** Library folder paths from libraryfolders.vdf. */
export function libraryPaths(vdf: KV): string[] {
  const root = (vdf.libraryfolders ?? vdf.LibraryFolders) as KV | undefined;
  if (!root || typeof root !== "object") return [];
  const out: string[] = [];
  for (const v of Object.values(root)) {
    if (typeof v === "string") {
      if (/[\\/]/.test(v)) out.push(v);
    } else if (typeof v.path === "string") out.push(v.path);
  }
  return out;
}

/** Steam app ids that are tools, not games (Proton, runtimes, redistributables). */
const TOOLS = /^(Steamworks Common Redistributables|Proton|Steam Linux Runtime|SteamVR)/i;

export function gameFromManifest(acf: KV): { appid: string; name: string } | null {
  const st = acf.AppState as KV | undefined;
  if (!st || typeof st.appid !== "string" || typeof st.name !== "string") return null;
  if (TOOLS.test(st.name) || st.appid === "228980") return null;
  return { appid: st.appid, name: st.name };
}
