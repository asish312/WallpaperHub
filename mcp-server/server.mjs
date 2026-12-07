import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import * as z from "zod/v4";

const PORT = Number(process.env.PORT || 8080);
const MCP_PATH = process.env.MCP_PATH || "/mcp";
const BACKEND_URL = String(process.env.WALLPAPERHUB_APPS_SCRIPT_URL || "").trim();
const BACKEND_TOKEN = String(process.env.WALLPAPERHUB_AGENT_API_TOKEN || "");
const ALLOWED_HOSTS = new Set(
  String(process.env.ALLOWED_HOSTS || "localhost,127.0.0.1")
    .split(",").map(x => x.trim().toLowerCase()).filter(Boolean)
);
const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || "")
    .split(",").map(x => x.trim()).filter(Boolean)
);
const ENABLE_ADMIN_TOOLS = String(process.env.MCP_ENABLE_ADMIN_TOOLS || "false").toLowerCase() === "true";
const MAX_BODY_BYTES = Math.max(16384, Number(process.env.MCP_MAX_BODY_BYTES || 1048576));
const RATE_LIMIT_WINDOW_MS = 60000;
const RATE_LIMIT_MAX = Math.max(10, Number(process.env.MCP_RATE_LIMIT_PER_MINUTE || 120));
const rateBuckets = new Map();

function validateStartupConfig() {
  if (!BACKEND_URL) throw new Error("WALLPAPERHUB_APPS_SCRIPT_URL is required.");
  if (!BACKEND_TOKEN) throw new Error("WALLPAPERHUB_AGENT_API_TOKEN is required.");
  const backend = new URL(BACKEND_URL);
  if (backend.protocol !== "https:" ||
      backend.hostname !== "script.google.com" ||
      !backend.pathname.startsWith("/macros/s/") ||
      !backend.pathname.endsWith("/exec")) {
    throw new Error("WALLPAPERHUB_APPS_SCRIPT_URL must be an HTTPS Google Apps Script /exec URL.");
  }
  if (ALLOWED_HOSTS.size === 0) throw new Error("ALLOWED_HOSTS must contain the public MCP hostname.");
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ""), "utf8");
  const b = Buffer.from(String(right || ""), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

function isAuthorized(req) {
  const header = String(req.headers.authorization || "");
  const match = header.match(/^Bearer\\s+(.+)$/i);
  return Boolean(match && safeEqual(match[1], BACKEND_TOKEN));
}

function allowedHost(req) {
  const host = String(req.headers.host || "").toLowerCase().replace(/:\\d+$/, "");
  return ALLOWED_HOSTS.has(host);
}

function allowedOrigin(req) {
  const origin = String(req.headers.origin || "");
  if (!origin) return true;
  return ALLOWED_ORIGINS.has(origin);
}

function addCorsHeaders(req, res) {
  const origin = String(req.headers.origin || "");
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id");
    res.setHeader("Access-Control-Expose-Headers", "MCP-Protocol-Version");
  }
}

function rateLimit(req, res) {
  const key = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown")
    .split(",")[0].trim();
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.windowStart >= RATE_LIMIT_WINDOW_MS) {
    rateBuckets.set(key, { windowStart: now, count: 1 });
    if (rateBuckets.size > 10000) {
      for (const [ip, value] of rateBuckets) {
        if (now - value.windowStart >= RATE_LIMIT_WINDOW_MS) rateBuckets.delete(ip);
      }
    }
    return true;
  }
  bucket.count++;
  if (bucket.count <= RATE_LIMIT_MAX) return true;
  res.writeHead(429, { "Content-Type": "application/json", "Retry-After": "60" });
  res.end(JSON.stringify({ error: "Rate limit exceeded." }));
  return false;
}

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function callWallpaperHub(action, fields = {}) {
  const response = await fetch(BACKEND_URL, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      action,
      apiToken: BACKEND_TOKEN,
      ...fields
    }),
    signal: AbortSignal.timeout(45000)
  });

  const raw = await response.text();
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (error) {
    throw new Error("WallpaperHub returned a non-JSON response (HTTP " + response.status + ").");
  }

  if (!response.ok || payload.success !== true) {
    const message = payload.errors && payload.errors[0] && payload.errors[0].message;
    throw new Error(message || "WallpaperHub request failed (HTTP " + response.status + ").");
  }
  return payload.data;
}

function toolResult(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function buildMcpServer() {
  const server = new McpServer({ name: "wallpaperhub", version: "1.0.0" });

  server.registerTool(
    "wallpaperhub_capabilities",
    {
      description: "Read WallpaperHub capabilities, AI flags, provider and currently enabled operations.",
      inputSchema: z.object({})
    },
    async () => toolResult(await callWallpaperHub("capabilities"))
  );

  server.registerTool(
    "wallpaperhub_status",
    {
      description: "Read AI configuration status without exposing API keys or tokens.",
      inputSchema: z.object({})
    },
    async () => toolResult(await callWallpaperHub("aiStatus"))
  );

  server.registerTool(
    "wallpaperhub_search",
    {
      description: "Search approved wallpaper descriptions, scenes, moods, colours, categories and owner-assigned person labels. Examples: 'calm blue mountain lake' or a configured person's display name.",
      inputSchema: z.object({
        query: z.string().min(1).max(300),
        limit: z.number().int().min(1).max(50).optional()
      })
    },
    async ({ query, limit }) => toolResult(
      await callWallpaperHub("searchWallpapers", { query, limit: limit || 10 })
    )
  );

  server.registerTool(
    "wallpaperhub_preview",
    {
      description: "Preview an approved wallpaper by its Drive file ID. Does not advance rotation state.",
      inputSchema: z.object({ fileId: z.string().min(1).max(256) })
    },
    async ({ fileId }) => toolResult(await callWallpaperHub("previewWallpaper", { fileId }))
  );

  server.registerTool(
    "wallpaperhub_reserve",
    {
      description: "Request a selected wallpaper for a profile. Confirmation is required by default. A reservation does not mark the wallpaper as applied.",
      inputSchema: z.object({
        profileId: z.string().min(1).max(100),
        fileId: z.string().min(1).max(256),
        confirmed: z.boolean().optional()
      })
    },
    async ({ profileId, fileId, confirmed }) => toolResult(
      await callWallpaperHub("reserveWallpaper", {
        profileId, fileId, confirmed: confirmed === true
      })
    )
  );

  server.registerTool(
    "wallpaperhub_confirm_applied",
    {
      description: "Confirm that the device successfully applied a previously reserved wallpaper. Call only after the device reports success.",
      inputSchema: z.object({
        profileId: z.string().min(1).max(100),
        reservationToken: z.string().min(1).max(256)
      })
    },
    async ({ profileId, reservationToken }) => toolResult(
      await callWallpaperHub("confirmWallpaperApplied", { profileId, reservationToken })
    )
  );

  server.registerTool(
    "wallpaperhub_feedback",
    {
      description: "Record explicit user feedback for a wallpaper.",
      inputSchema: z.object({
        profileId: z.string().min(1).max(100),
        fileId: z.string().min(1).max(256),
        feedback: z.enum(["FAVOURITE", "SKIP", "AVOID", "NOT_RELEVANT"]),
        note: z.string().max(300).optional()
      })
    },
    async ({ profileId, fileId, feedback, note }) => toolResult(
      await callWallpaperHub("recordFeedback", { profileId, fileId, feedback, note: note || "" })
    )
  );

  if (ENABLE_ADMIN_TOOLS) {
    server.registerTool(
      "wallpaperhub_index_library",
      {
        description: "Administrative action: scan configured Drive categories and enqueue new or changed images. External processing must already be enabled in WallpaperHub SystemConfig.",
        inputSchema: z.object({})
      },
      async () => toolResult(await callWallpaperHub("indexLibrary"))
    );

    server.registerTool(
      "wallpaperhub_process_ai_queue",
      {
        description: "Administrative action: process one bounded batch of queued image-analysis jobs.",
        inputSchema: z.object({})
      },
      async () => toolResult(await callWallpaperHub("processAiQueue"))
    );
  }

  return server;
}

validateStartupConfig();

const mcpHandler = createMcpHandler(
  () => buildMcpServer(),
  { responseMode: "json" }
);
const nodeHandler = toNodeHandler(mcpHandler);

const httpServer = createServer(async (req, res) => {
  const path = String(req.url || "/").split("?")[0];

  if (path === "/healthz" && req.method === "GET") {
    return sendJson(res, 200, { ok: true, service: "wallpaperhub-mcp" });
  }
  if (path !== MCP_PATH) return sendJson(res, 404, { error: "Not found." });
  if (req.method === "OPTIONS") {
    if (!allowedHost(req) || !allowedOrigin(req)) return sendJson(res, 403, { error: "Host or origin is not allowed." });
    addCorsHeaders(req, res);
    res.writeHead(204);
    return res.end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return sendJson(res, 405, { error: "Streamable HTTP MCP endpoint accepts POST requests." });
  }

  addCorsHeaders(req, res);
  if (!allowedHost(req)) return sendJson(res, 403, { error: "Host is not allowed." });
  if (!allowedOrigin(req)) return sendJson(res, 403, { error: "Origin is not allowed." });
  if (!isAuthorized(req)) return sendJson(res, 401, { error: "Unauthorized." });
  if (Number(req.headers["content-length"] || 0) > MAX_BODY_BYTES) {
    return sendJson(res, 413, { error: "Request body is too large." });
  }
  if (!rateLimit(req, res)) return;

  try {
    await nodeHandler(req, res);
  } catch (error) {
    if (!res.headersSent) sendJson(res, 500, { error: "MCP request failed." });
    console.error("MCP request failed:", String(error && error.message || error));
  }
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log("WallpaperHub MCP listening on port " + PORT + " at " + MCP_PATH);
});

async function shutdown() {
  await mcpHandler.close();
  httpServer.close(() => process.exit(0));
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
