import { describe, expect, it } from "vitest";
import { compareVersions, pickAsset, versionFromName, EMBER_APPS } from "../src/core/ember";
import { parseVdf, libraryPaths, gameFromManifest } from "../src/core/steam";
import { formatPlaytime, isJunkShortcut, kindForPath, nameFromPath, newEntry, normalize, sameTarget, score, searchApps, sortApps, splitArgs, timeAgo } from "../src/core/library";

describe("versions", () => {
  it("compares dotted versions", () => {
    expect(compareVersions("v0.6.1", "0.6.0")).toBe(1);
    expect(compareVersions("0.9.0", "0.10.0")).toBe(-1);
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
  });
  it("reads versions from registry names", () => {
    expect(versionFromName("Ember Music 0.1.4")).toBe("0.1.4");
    expect(versionFromName("Ember")).toBe("");
  });
  it("matches the registry names of each app without overlap", () => {
    const notes = EMBER_APPS.find((a) => a.id === "ember-notes")!;
    expect(notes.registry.test("Ember 0.3.1")).toBe(true);
    expect(notes.registry.test("Ember Music 0.1.4")).toBe(false);
  });
});

describe("pickAsset", () => {
  const assets = [
    { name: "Ember-Music-0.1.4.apk", browser_download_url: "a", size: 1 },
    { name: "Ember-Music-Setup-0.1.4.exe", browser_download_url: "b", size: 2 },
    { name: "Ember-Music-0.1.4-arm64.dmg", browser_download_url: "c", size: 3 },
    { name: "Ember-Music-0.1.4-x64.dmg", browser_download_url: "d", size: 3 },
  ];
  it("finds the Windows installer", () => expect(pickAsset(assets, "win32")?.browser_download_url).toBe("b"));
  it("finds the right mac build", () => expect(pickAsset(assets, "darwin", "arm64")?.browser_download_url).toBe("c"));
  it("handles Tauri setup names", () => expect(pickAsset([{ name: "Ember Design_0.1.1_x64-setup.exe", browser_download_url: "t", size: 1 }], "win32")?.browser_download_url).toBe("t"));
  it("returns null without installers", () => expect(pickAsset([assets[0]], "win32")).toBeNull());
});

describe("steam", () => {
  const vdf = `"libraryfolders"
{
  "0"
  {
    "path"    "C:\\\\Program Files (x86)\\\\Steam"
    "apps" { "730" "123" }
  }
  "1" { "path" "D:\\\\SteamLibrary" }
}`;
  it("lists library folders", () => expect(libraryPaths(parseVdf(vdf))).toEqual(["C:\\Program Files (x86)\\Steam", "D:\\SteamLibrary"]));
  it("reads a manifest and skips tools", () => {
    expect(gameFromManifest(parseVdf(`"AppState" { "appid" "730" "name" "Counter-Strike 2" }`))).toEqual({ appid: "730", name: "Counter-Strike 2" });
    expect(gameFromManifest(parseVdf(`"AppState" { "appid" "1493710" "name" "Proton Experimental" }`))).toBeNull();
  });
});

describe("library", () => {
  const a = newEntry({ name: "Blender", kind: "exe", target: "C:\\Blender\\blender.exe", launches: 3, lastLaunched: 10, playtime: 100 }, 1);
  const b = newEntry({ name: "Visual Studio Code", kind: "exe", target: "C:/Code/Code.exe", launches: 9, lastLaunched: 5, playtime: 50, category: "Work" }, 2);
  const c = newEntry({ name: "Counter-Strike 2", kind: "steam", target: "730", category: "Games" }, 3);
  it("scores prefix, initials and subsequences", () => {
    expect(score("blen", "Blender")).toBeGreaterThan(score("ndr", "Blender"));
    expect(score("vsc", "Visual Studio Code")).toBeGreaterThan(0);
    expect(score("zzz", "Blender")).toBe(0);
  });
  it("searches across names and categories", () => {
    expect(searchApps([a, b, c], "code")[0].name).toBe("Visual Studio Code");
    expect(searchApps([a, b, c], "games").map((x) => x.name)).toEqual(["Counter-Strike 2"]);
  });
  it("sorts", () => {
    expect(sortApps([a, b, c], "most")[0].name).toBe("Visual Studio Code");
    expect(sortApps([a, b, c], "recent")[0].name).toBe("Blender");
    expect(sortApps([a, b, c], "name").map((x) => x.name)).toEqual(["Blender", "Counter-Strike 2", "Visual Studio Code"]);
  });
  it("detects duplicates regardless of slashes and case", () => {
    expect(sameTarget(b, { kind: "exe", target: "c:\\code\\code.exe" })).toBe(true);
    expect(sameTarget(b, { kind: "exe", target: "c:\\code\\code.exe", args: "--new" })).toBe(false);
  });
  it("normalizes stored entries", () => {
    expect(normalize({ name: "X" } as never)).toBeNull();
    expect(normalize({ name: "X", kind: "exe", target: "x.exe", id: "keep" })?.id).toBe("keep");
  });
  it("formats", () => {
    expect(formatPlaytime(0)).toBe("never");
    expect(formatPlaytime(3600 * 2 + 60 * 14)).toBe("2h 14m");
    expect(formatPlaytime(38 * 60)).toBe("38m");
    expect(timeAgo(0)).toBe("never");
    expect(timeAgo(1000, 1000 + 86400 * 1000 * 1.5)).toBe("yesterday");
  });
  it("splits arguments with quotes", () => expect(splitArgs('--a "b c" d ""')).toEqual(["--a", "b c", "d", ""]));
  it("filters junk shortcuts", () => {
    expect(isJunkShortcut("Uninstall Foo", "C:\\foo\\unins000.exe")).toBe(true);
    expect(isJunkShortcut("Foo Help", "C:\\foo\\help.chm")).toBe(true);
    expect(isJunkShortcut("Blender 4.2", "C:\\Blender\\blender.exe")).toBe(false);
  });
  it("guesses kinds and names from paths", () => {
    expect(kindForPath("steam://rungameid/730")).toBe("url");
    expect(kindForPath("C:\\x\\Thing.lnk")).toBe("shortcut");
    expect(kindForPath("C:\\x\\game.exe")).toBe("exe");
    expect(kindForPath("D:\\Projects")).toBe("folder");
    expect(nameFromPath("C:\\Games\\Hollow_Knight.exe")).toBe("Hollow Knight");
  });
});

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFromAsar } from "../src/main/asar";

describe("readFromAsar", () => {
  it("reads a file out of an asar archive", () => {
    const body = Buffer.from(JSON.stringify({ name: "x", version: "1.2.3" }));
    const other = Buffer.from("hello");
    const header = Buffer.from(JSON.stringify({ files: { "a.txt": { size: other.length, offset: "0" }, "package.json": { size: body.length, offset: String(other.length) } } }));
    const pad = (4 - (header.length % 4)) % 4;
    const pickle = Buffer.alloc(8 + header.length + pad);
    pickle.writeUInt32LE(4 + header.length + pad, 0);
    pickle.writeUInt32LE(header.length, 4);
    header.copy(pickle, 8);
    const size = Buffer.alloc(8);
    size.writeUInt32LE(4, 0);
    size.writeUInt32LE(pickle.length, 4);
    const file = join(mkdtempSync(join(tmpdir(), "asar-")), "app.asar");
    writeFileSync(file, Buffer.concat([size, pickle, other, body]));
    expect(JSON.parse(readFromAsar(file, "package.json")!.toString()).version).toBe("1.2.3");
    expect(readFromAsar(file, "a.txt")!.toString()).toBe("hello");
    expect(readFromAsar(file, "missing.json")).toBeNull();
  });
});
