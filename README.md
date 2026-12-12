# WallpaperHub

**A personal wallpaper library that understands images, remembers preferences and chooses what to show next.**

WallpaperHub started as a deterministic iPhone wallpaper rotator. It keeps that simple workflow intact, while adding an optional image-intelligence layer and a provider-neutral agent API.

The central principle is simple:

> The library stays yours. The rotation engine stays deterministic. AI adds understanding when you enable it.

## Development priorities

See [PRIORITIES.md](PRIORITIES.md) for the current baseline, staging checklist, remaining enhancements and acceptance gates. Validate existing behaviour before enabling additional features.

## What it does today

- Reads category folders and nested image folders from Google Drive.
- Reads profile, weekday, default category and enabled-category configuration from Google Sheets.
- Resolves the category for the day, including `OFF`, `DEFAULT` and temporary API overrides.
- Rotates images sequentially and keeps per-profile/category state in Script Properties.
- Exposes the existing `next`, `categories` and `status` REST actions to the iOS Shortcut.
- Keeps the Shortcut thin: request, download and set the wallpaper.

## Optional AI intelligence

AI is **off by default**. When explicitly enabled, WallpaperHub can:

1. Scan the configured image library in bounded batches.
2. Send selected image bytes to a configured vision provider.
3. Generate searchable descriptions, visual tags, scene, mood, palette, orientation and neutral usage suggestions.
4. Save suggestions to an AI catalogue with a human-review state.
5. Search approved catalogue entries, including owner-assigned person tags from the People directory.
6. Let an authenticated agent preview, reserve and confirm a wallpaper selection.
7. Record explicit favourites, skips and avoid feedback.

Supported image-analysis adapters in this release: **Gemini, OpenAI and Anthropic Claude**. Provider and model are selected dynamically through `SystemConfig`; credentials are stored only in Apps Script Script Properties.

AI image analysis never runs as part of the legacy `action=next` request. When flags are off, the current no-AI workflow remains the default.

## Architecture at a glance

~~~mermaid
flowchart TD
  A[Google Drive image library] --> B[Drive Repository + short-lived cache]
  C[Google Sheets profiles/categories] --> D[Settings Repository]
  D --> E[Category Resolver]
  B --> F[Deterministic Rotation Service]
  E --> F
  F --> G[Legacy REST API]
  G --> H[iOS Shortcut]
  H --> I[Set iPhone wallpaper]

  A --> J[Explicit AI indexing job]
  K[SystemConfig feature flags] --> J
  J --> L[AI job queue]
  L --> M[Provider adapter]
  M --> N[Gemini / OpenAI / Claude]
  N --> O[AI asset catalogue]
  O --> P[Human review]
  P --> Q[Approved visual metadata]

  Q --> R[Authenticated Agent REST API]
  R --> S[ChatGPT / Gemini / Claude / Other clients]
  R --> H
~~~

## First-time AI setup

1. Deploy or update the Apps Script project with the new `Code/` files.
2. Run `WALLPAPERHUB_INITIALIZE_AI()` once from the Apps Script editor. It creates `SystemConfig`, `AI_Job_Queue`, `AI_Asset_Catalog`, `AI_Feedback` and an owner-managed `People` directory. All AI and agent flags are seeded disabled.
3. Add the API key for the chosen provider in Script Properties. For example: `WALLPAPERHUB_GEMINI_API_KEY`.
4. Set `AI_ENABLED`, `AI_IMAGE_ANALYSIS_ENABLED` and `AI_EXTERNAL_PROCESSING_CONSENT` to TRUE in `SystemConfig`. Set `AI_PROVIDER` and `AI_MODEL`.
5. Run `WALLPAPERHUB_ENQUEUE_AI_INDEX()`, then `WALLPAPERHUB_PROCESS_AI_QUEUE()` in bounded batches.
6. Review AI results in `AI_Asset_Catalog`. Change `ReviewStatus` from `PENDING_REVIEW` to `APPROVED` only when the tags are useful and accurate.
7. Enable `AI_SEARCH_ENABLED` to make approved metadata searchable.

Read [AI integration plan](docs/AI_INTEGRATION_PLAN.md), [configuration reference](docs/CONFIGURATION.md) and [agent API](docs/AGENT_API.md) before enabling external processing or agent writes.

## AI-agent interoperability

The Apps Script endpoint exposes authenticated JSON POST actions. A separate MCP adapter can map the same stable actions into MCP tools for compatible agent clients. This repository currently contains the REST capability layer; the hosted MCP adapter is a planned deployment component, not something automatically deployed by Apps Script.

See [OpenAPI contract](docs/openapi/wallpaperhub-agent-api.yaml).

## Repository structure

| Path | Responsibility |
|---|---|
| `Code/00_Bootstrap.gs` | Test functions and explicit AI setup/indexing entry points |
| `Code/01_Configuration.gs` | Central runtime and sheet-name configuration |
| `Code/02_Api.gs` | Legacy GET routes and authenticated JSON POST routes |
| `Code/10_*.gs`, `Code/11_*.gs`, `Code/12_*.gs` | Domain models |
| `Code/20_*.gs`, `Code/21_*.gs`, `Code/22_*.gs`, `Code/23_*.gs` | Drive, state, settings and AI repositories |
| `Code/30_*.gs`–`Code/33_*.gs` | Category, rotation and schedule services |
| `Code/34_Service_AIProvider.gs` | Gemini, OpenAI and Anthropic multimodal adapters |
| `Code/35_Service_AIAnalysis.gs` | AI image analysis, indexing, review, search and selection |
| `Code/36_Service_AgentApi.gs` | Authenticated, agent-facing capability facade |
| `Code/40_*.gs`–`Code/52_*.gs` | Response and utility helpers |
| `Code/90_Test_AI.gs` | Offline AI configuration/parser checks |
| `docs/` | Architecture, setup, configuration, API and roadmap |

## Important security notes

- Never put API keys or agent tokens in Google Sheets or source files.
- Image bytes leave Google Drive only when both AI and external-processing consent flags are enabled and an indexing job is run.
- Image analysis must not identify people or infer names, relationships or sensitive attributes. Person labels are entered by the owner in the People directory and assigned manually to catalogue rows.
- Agent API access requires `AGENT_API_ENABLED` and the Script Property `WALLPAPERHUB_AGENT_API_TOKEN`.
- Agent writes require the separate `AGENT_WRITE_ENABLED` flag.
- The existing legacy GET endpoints are retained for compatibility. Review Apps Script deployment access settings; the new agent token does not retroactively secure legacy GET routes.
- The committed configuration workbook in `Files/` should be checked for real profile names, folder identifiers or personal configuration before keeping this public repository public.

## Status and limitations

The repository now includes the optional multimodal processing and authenticated REST scaffolding. It has **not** been connected to your live Drive/Sheets or deployed to Apps Script from this change. Provider calls, queue triggers, permissions, and iOS application acknowledgement must be tested in a staging copy before production rollout.

The job queue and asset catalogue use Google Sheets for the initial deployment. For very large libraries or high concurrency, the documented next scaling step is to move these repositories behind Firestore or Cloud SQL without changing the service/API contracts.

## License

Project-owned software and documentation are licensed under [GNU GPL-3.0-only](LICENSE). Third-party dependencies, image collections, external services and separately licensed materials retain their own terms. This license does not grant rights to private wallpapers or images.

## Smart configuration and profile overrides

An opt-in deterministic Smart layer adds profile-specific experiences, time/weekday rules, special dates, temporary overrides, repeat-aware shuffle and scoped REST override management. See [configuration contract and safe rollout](docs/SMART_CONFIG.md). The existing Shortcut stays unchanged; new flags default off. AI indexing is still independent of the rotation request.

Run `node scripts/test-smart.mjs` for offline regression and syntax checks.
