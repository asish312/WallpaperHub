# WallpaperHub MCP Server

This folder contains the remote MCP adapter. It exposes WallpaperHub's existing REST capabilities as discoverable MCP tools for compatible AI hosts.

## Why it is separate

- Apps Script remains the deterministic business-logic backend.
- The MCP service is a transport adapter only; it does not scan Drive or hold a second catalogue.
- Every operation calls the same authenticated Apps Script POST API used by non-MCP clients.
- The service is stateless and horizontally scalable. Reservation state and durable data stay in WallpaperHub.
- Gemini/OpenAI/Claude are image-analysis provider choices, not dependencies of the MCP service.

## Runtime

- Node.js 22+
- Official MCP TypeScript SDK v2
- Streamable HTTP using `createMcpHandler`
- Stateless JSON responses; one fresh `McpServer` per request

## Environment variables

| Variable | Purpose |
|---|---|
| `WALLPAPERHUB_APPS_SCRIPT_URL` | Deployed Apps Script `/exec` URL |
| `WALLPAPERHUB_AGENT_API_TOKEN` | Same token stored as Apps Script Script Property |
| `ALLOWED_HOSTS` | Comma-separated exact public hostnames |
| `ALLOWED_ORIGINS` | Optional comma-separated browser origins; requests without Origin are allowed |
| `MCP_ENABLE_ADMIN_TOOLS` | Exposes library-index and queue-worker tools; default false |
| `MCP_PATH` | MCP endpoint path; default `/mcp` |
| `MCP_MAX_BODY_BYTES` | Request-body limit |
| `MCP_RATE_LIMIT_PER_MINUTE` | Per-instance request limit |
| `PORT` | Cloud Run port; default 8080 |

Use Secret Manager for `WALLPAPERHUB_AGENT_API_TOKEN`. Do not commit `.env` files or tokens.

## Local run

1. Copy `.env.example` to a local `.env` file and fill in your private values.
2. Run `npm install`.
3. Export the environment values in your shell or use a local secret manager.
4. Run `npm start`.
5. Connect an MCP Inspector or compatible MCP client to `http://localhost:8080/mcp` using the bearer token.

The server does not load `.env` automatically.

## Cloud Run deployment

From this directory:

```bash
gcloud run deploy wallpaperhub-mcp \
  --source . \
  --region YOUR_REGION \
  --allow-unauthenticated \
  --set-env-vars WALLPAPERHUB_APPS_SCRIPT_URL=YOUR_APPS_SCRIPT_EXEC_URL,ALLOWED_HOSTS=YOUR_CLOUD_RUN_HOSTNAME \
  --set-secrets WALLPAPERHUB_AGENT_API_TOKEN=wallpaperhub-agent-token:latest
```

Cloud Run needs a public ingress endpoint for external MCP hosts. Application-level bearer authentication is enforced before MCP requests reach the SDK. The agent token is forwarded to Apps Script in the POST JSON body.

After deploying, set the exact Cloud Run hostname in `ALLOWED_HOSTS`. For browser-based hosts, also set exact origins in `ALLOWED_ORIGINS`. Avoid logging authorization headers or request bodies.

## Exposed tools

- `wallpaperhub_capabilities`
- `wallpaperhub_status`
- `wallpaperhub_search`
- `wallpaperhub_preview`
- `wallpaperhub_reserve`
- `wallpaperhub_confirm_applied`
- `wallpaperhub_feedback`

Administrative indexing tools are registered only when `MCP_ENABLE_ADMIN_TOOLS=true`; the Apps Script feature flags and API token still apply.

## Safety model

- Search and preview return approved catalogue items only.
- A reservation requires explicit confirmation by default.
- The device must report successful application before the backend advances last-played state.
- Feedback is explicit; it is not treated as inferred preference.
- No tool identifies people by face. Search by configured people uses owner-assigned IDs in the AI catalogue.
- Admin tools are absent unless explicitly enabled.
- Exact host allow-listing, optional origin allow-listing, constant-time bearer-token comparison and rate limiting are applied in the HTTP wrapper.

## Limitations

This service is source code checked into the repository; it is not deployed to Cloud Run by the GitHub commit. Install dependencies and run staging protocol tests before production. The Apps Script endpoint remains independently usable by Shortcuts and REST clients.
