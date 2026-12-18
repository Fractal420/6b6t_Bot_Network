/**
 * Embedded Prismarine Viewer (prismarine-viewer) for the dashboard 3D stage.
 *
 * Serves the prebuilt viewer bundle and its textures under /viewer/ on the
 * existing control server, so the iframe stays same-origin. A socket.io
 * endpoint at /viewer/socket.io streams live chunks from the selected bot's
 * real prismarine world (Minecraft textures, block models, entities).
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { Server as SocketIOServer } from "socket.io";
import type { Bot } from "mineflayer";
import type { FleetManager } from "../fleet/FleetManager.ts";
import { log } from "../logger.ts";

const require = createRequire(import.meta.url);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
};

let publicDir: string | null | undefined;
let WorldViewClass: new (world: unknown, viewDistance: number, position: unknown, emitter: unknown) => any =
  null as never;

function loadPrismarineViewer(): boolean {
  if (publicDir !== undefined) return Boolean(publicDir && WorldViewClass);
  try {
    const pkg = require.resolve("prismarine-viewer/package.json");
    publicDir = path.join(path.dirname(pkg), "public");
    // Require worldView directly: the viewer index also loads node-canvas for
    // texture rendering, which the server-side chunk stream does not need.
    const viewer = require("prismarine-viewer/viewer/lib/worldView.js");
    WorldViewClass = viewer.WorldView;
    if (!fs.existsSync(path.join(publicDir, "index.js"))) {
      log.warn("prismarine-viewer public/index.js is missing");
      publicDir = null;
    }
  } catch (error) {
    publicDir = null;
    log.warn(`prismarine-viewer unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
  return Boolean(publicDir && WorldViewClass);
}

const VIEWER_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "referrer-policy": "no-referrer",
  "content-security-policy":
    "default-src 'self' data: blob:; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'self'",
};

/** Serve /viewer/... static files from prismarine-viewer/public. */
export function servePrismarineViewerAsset(urlPath: string, res: http.ServerResponse): boolean {
  if (urlPath !== "/viewer" && !urlPath.startsWith("/viewer/")) return false;
  if (!loadPrismarineViewer() || !publicDir) {
    res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
    res.end("prismarine-viewer is not installed");
    return true;
  }
  let rel = urlPath.slice("/viewer".length);
  if (rel === "" || rel === "/") rel = "/index.html";
  let decoded: string;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    res.end("bad path");
    return true;
  }
  const rootDir = path.resolve(publicDir);
  const full = path.resolve(rootDir, `.${decoded}`);
  const relative = path.relative(rootDir, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
    res.end("forbidden");
    return true;
  }
  fs.stat(full, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("not found");
      return;
    }
    const type = MIME[path.extname(full).toLowerCase()] ?? "application/octet-stream";
    res.writeHead(200, {
      ...VIEWER_HEADERS,
      "content-type": type,
      "content-length": String(stat.size),
      "cache-control": path.basename(full) === "index.html" ? "no-store" : "public, max-age=86400",
    });
    fs.createReadStream(full).pipe(res);
  });
  return true;
}

function botIdFromReferer(referer: string | undefined, socketQuery: Record<string, unknown>): string | null {
  const q = socketQuery?.botId;
  if (typeof q === "string" && q) return q;
  if (!referer) return null;
  try {
    return new URL(referer).searchParams.get("botId");
  } catch {
    return null;
  }
}

export interface PrismarineViewerHandle {
  io: SocketIOServer;
  close(): void;
}

/**
 * Attach the prismarine-viewer socket host to the control server's HTTP server.
 * The websocket upgrade handler for /v1/events must ignore non-matching paths.
 */
export function attachPrismarineViewer(
  server: http.Server,
  fleet: FleetManager,
): PrismarineViewerHandle {
  const io = new SocketIOServer(server, {
    path: "/viewer/socket.io",
    serveClient: false,
    maxHttpBufferSize: 1e6,
  });

  io.on("connection", (socket) => {
    if (!loadPrismarineViewer() || !WorldViewClass) {
      socket.emit("viewerError", "prismarine-viewer is not installed");
      socket.disconnect(true);
      return;
    }
    const botId = botIdFromReferer(socket.handshake.headers.referer, socket.handshake.query as Record<string, unknown>);
    const fractal = fleet.resolveBot(botId || undefined);
    const bot = fractal?.getRawBot() as (Bot & { entity?: any; world?: any; version?: string }) | null;
    if (!bot || !bot.entity?.position || !bot.world) {
      socket.emit("viewerError", "bot is offline");
      socket.disconnect(true);
      return;
    }
    try {
      socket.emit("version", bot.version);
      const worldView = new WorldViewClass(bot.world, 4, bot.entity.position, socket);
      worldView.init(bot.entity.position);
      worldView.on("blockClicked", (block: unknown, face: unknown, button: unknown) => {
        // Read-only viewer: ignore block clicks for now.
        void block;
        void face;
        void button;
      });
      const botPosition = () => {
        if (!bot.entity?.position) return;
        socket.emit("position", {
          pos: bot.entity.position,
          yaw: bot.entity.yaw,
          addMesh: true,
        });
        worldView.updatePosition(bot.entity.position);
      };
      bot.on("move", botPosition);
      worldView.listenToBot(bot);
      socket.on("disconnect", () => {
        bot.removeListener("move", botPosition);
        try {
          worldView.removeListenersFromBot(bot);
        } catch {
          /* ignore */
        }
      });
    } catch (error) {
      log.warn(`prismarine viewer attach failed: ${error instanceof Error ? error.message : String(error)}`);
      socket.emit("viewerError", error instanceof Error ? error.message : String(error));
      socket.disconnect(true);
    }
  });

  return {
    io,
    close() {
      io.close();
    },
  };
}

export function prismarineViewerAvailable(): boolean {
  return loadPrismarineViewer();
}
