import { useEffect, useState } from "react";
import { call, errText } from "../api";

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; error: string; loading: boolean; reload: () => void; setData: (d: T) => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    fn()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(errText(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return { data, error, loading, reload: () => setN((x) => x + 1), setData };
}

const icons = new Map<string, string>();
const waiting = new Map<string, Promise<string>>();
/** The program icon for an app (cached for the session). */
export function useIcon(id: string, key = ""): string {
  const k = id + "|" + key;
  const [src, setSrc] = useState(icons.get(k) ?? "");
  useEffect(() => {
    if (icons.has(k)) return setSrc(icons.get(k)!);
    let alive = true;
    let p = waiting.get(k);
    if (!p) {
      p = call<string>("icon", id).catch(() => "");
      waiting.set(k, p);
    }
    void p.then((d) => {
      icons.set(k, d);
      waiting.delete(k);
      if (alive) setSrc(d);
    });
    return () => {
      alive = false;
    };
  }, [k, id]);
  return src;
}

const covers = new Map<string, string>();
export function useCover(p: string): string {
  const [src, setSrc] = useState(covers.get(p) ?? (/^https:/.test(p) ? p : ""));
  useEffect(() => {
    if (!p) return setSrc("");
    if (/^https:/.test(p)) return setSrc(p);
    if (covers.has(p)) return setSrc(covers.get(p)!);
    let alive = true;
    void call<string>("cover", p).then((d) => {
      covers.set(p, d);
      if (alive) setSrc(d);
    });
    return () => {
      alive = false;
    };
  }, [p]);
  return src;
}

/** Ctrl on Windows/Linux, ⌘ on macOS. */
export const modKey = () => (window.ember.platform === "darwin" ? "⌘" : "Ctrl");
