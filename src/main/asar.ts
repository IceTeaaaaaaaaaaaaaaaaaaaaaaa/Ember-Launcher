import { closeSync, openSync, readSync } from "node:fs";

/**
 * Reads one file out of an .asar archive with a plain read that is closed straight away.
 * Electron's own transparent .asar reading keeps the archive open for the life of the process,
 * which stops the app's installer from replacing it while Ember Launcher runs.
 * Format: [uint32 4][uint32 headerSize] then a pickle [uint32 payload][uint32 len][JSON header].
 */
export function readFromAsar(archive: string, name: string): Buffer | null {
  const proc = process as NodeJS.Process & { noAsar?: boolean };
  const prev = proc.noAsar;
  proc.noAsar = true; // treat app.asar as an ordinary file
  let fd = -1;
  try {
    fd = openSync(archive, "r");
    const head = Buffer.alloc(16);
    if (readSync(fd, head, 0, 16, 0) < 16) return null;
    const headerSize = head.readUInt32LE(4);
    const jsonLen = head.readUInt32LE(12);
    const json = Buffer.alloc(jsonLen);
    readSync(fd, json, 0, jsonLen, 16);
    let node = JSON.parse(json.toString("utf8"));
    for (const part of name.split("/")) node = node?.files?.[part];
    if (!node || node.unpacked || typeof node.size !== "number") return null;
    const out = Buffer.alloc(node.size);
    readSync(fd, out, 0, node.size, 8 + headerSize + Number(node.offset));
    return out;
  } catch {
    return null;
  } finally {
    if (fd >= 0) closeSync(fd);
    proc.noAsar = prev;
  }
}
