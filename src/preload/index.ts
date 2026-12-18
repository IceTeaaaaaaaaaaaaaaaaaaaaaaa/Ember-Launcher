import { contextBridge, ipcRenderer, webUtils } from "electron";

const CHANNELS = ["apps", "running", "ember", "update", "config", "mcp", "toast", "palette", "scan"];

contextBridge.exposeInMainWorld("ember", {
  call: (name: string, ...args: unknown[]) => ipcRenderer.invoke("call", name, ...args),
  on: (channel: string, cb: (payload: unknown) => void) => {
    if (!CHANNELS.includes(channel)) throw new Error(`Unknown channel ${channel}`);
    const fn = (_e: unknown, payload: unknown) => cb(payload);
    ipcRenderer.on(channel, fn);
    return () => ipcRenderer.removeListener(channel, fn);
  },
  /** Real path of a dropped file (sandboxed renderers can't see File.path). */
  pathForFile: (f: File) => webUtils.getPathForFile(f),
  platform: process.platform,
});
