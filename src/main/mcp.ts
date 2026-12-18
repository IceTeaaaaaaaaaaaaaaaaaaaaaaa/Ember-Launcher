// MCP server: lets AI agents list, launch and add apps. Streamable HTTP on 127.0.0.1; the token in the path is the credential.
import http from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import type { AppEntry, EmberStatus } from "../core/types.js";
import { formatPlaytime, searchApps, timeAgo } from "../core/library.js";

export interface LauncherApi {
  apps: () => AppEntry[];
  running: () => string[];
  launch: (id: string) => Promise<void>;
  add: (path: string, name?: string, category?: string) => AppEntry | null;
  ember: () => EmberStatus[];
  launchEmber: (id: string) => Promise<void>;
}

const INSTRUCTIONS = `Ember Launcher is the user's app and game launcher.
- list_apps returns the library with ids; launch_app starts one by id or name.
- Ember apps (Ember Notes, Ember Music, Ember Design) are listed by ember_apps and started with launch_ember_app.
- Only launch things the user asked for.`;

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const json = (v: unknown) => text(JSON.stringify(v, null, 2));
const fail = (e: unknown) => ({ content: [{ type: "text" as const, text: `Error: ${e instanceof Error ? e.message : String(e)}` }], isError: true });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const wrap = <A>(fn: (a: A) => Promise<any>) => async (a: A) => {
  try {
    return await fn(a);
  } catch (e) {
    return fail(e);
  }
};

export function createServer(api: LauncherApi): McpServer {
  const server = new McpServer({ name: "ember-launcher", version: "0.1.0" }, { instructions: INSTRUCTIONS });
  const ro = { readOnlyHint: true };
  const brief = (a: AppEntry) => ({ id: a.id, name: a.name, kind: a.kind, category: a.category || undefined, favorite: a.favorite || undefined, running: api.running().includes(a.id), lastLaunched: timeAgo(a.lastLaunched), playtime: formatPlaytime(a.playtime) });

  server.registerTool(
    "list_apps",
    { title: "List apps", description: "Apps and games in the launcher, optionally filtered by a search query or category.", inputSchema: { query: z.string().optional(), category: z.string().optional() }, annotations: ro },
    wrap(async ({ query, category }) => {
      let list = api.apps().filter((a) => !a.hidden);
      if (category) list = list.filter((a) => a.category.toLowerCase() === category.toLowerCase());
      if (query) list = searchApps(list, query);
      return json(list.map(brief));
    }),
  );
  server.registerTool(
    "launch_app",
    { title: "Launch app", description: "Start an app or game from the library by id or name.", inputSchema: { app: z.string() } },
    wrap(async ({ app }) => {
      const list = api.apps();
      const hit = list.find((a) => a.id === app) ?? searchApps(list, app)[0];
      if (!hit) throw new Error(`No app matches "${app}"`);
      await api.launch(hit.id);
      return text(`Started ${hit.name}.`);
    }),
  );
  server.registerTool(
    "add_app",
    { title: "Add app", description: "Add a program (.exe or .lnk path), folder or URL to the library.", inputSchema: { path: z.string(), name: z.string().optional(), category: z.string().optional() } },
    wrap(async ({ path, name, category }) => {
      const e = api.add(path, name, category);
      return e ? json(brief(e)) : text("Already in the library.");
    }),
  );
  server.registerTool(
    "ember_apps",
    { title: "Ember apps", description: "Install state, versions and available updates of Ember Notes, Ember Music and Ember Design.", annotations: ro },
    wrap(async () => json(api.ember().map((s) => ({ id: s.id, installed: s.installed, version: s.version || undefined, latest: s.latest || undefined, updateAvailable: s.updateAvailable, running: s.running })))),
  );
  server.registerTool(
    "launch_ember_app",
    { title: "Launch Ember app", description: "Start an installed Ember app.", inputSchema: { id: z.enum(["ember-notes", "ember-music", "ember-design"]) } },
    wrap(async ({ id }) => {
      await api.launchEmber(id);
      return text(`Started ${id}.`);
    }),
  );
  return server;
}

export interface McpHandle {
  port: number;
  close: () => Promise<void>;
}

export async function startMcp(api: LauncherApi, port: number, token: string): Promise<McpHandle> {
  const endpoint = `/mcp/${token}`;
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/health") return void res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true,"name":"ember-launcher"}');
    if (url.pathname !== endpoint) return void res.writeHead(404).end("Not found");
    if (req.method !== "POST") return void res.writeHead(405, { allow: "POST" }).end();
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : undefined;
      const server = createServer(api);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32603, message: String(e) }, id: null }));
    }
  });
  await new Promise<void>((resolve, reject) => {
    srv.once("error", reject);
    srv.listen(port, "127.0.0.1", () => resolve());
  });
  return { port: (srv.address() as import("node:net").AddressInfo).port, close: () => new Promise((r) => srv.close(() => r())) };
}
