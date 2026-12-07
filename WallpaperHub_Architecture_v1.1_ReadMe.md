# WallpaperHub Architecture v2.0

> **Deterministic wallpaper automation with optional, provider-neutral visual intelligence.**

## 1. Vision

WallpaperHub manages a personal wallpaper library, understands image content when explicitly enabled, and makes it available to scheduled automation and compatible AI agents.

The application has two separate execution paths:

- **Core path:** profile configuration → category resolution → deterministic rotation → iOS Shortcut.
- **Optional intelligence path:** Drive index → queue → configured vision provider → reviewed metadata catalogue → agent API.

AI is not a dependency of the core path. Turning off AI returns WallpaperHub to the existing deterministic workflow.

## 2. Responsibilities

| Layer | Responsibility |
|---|---|
| Google Drive | Original wallpaper images and folder hierarchy |
| Google Sheets | Profiles, categories, system feature flags, AI queue, reviewed catalogue and feedback |
| Apps Script | Category resolution, rotation, AI orchestration, REST API and repository implementations |
| Script Properties | Provider API keys, agent API token and rotation/reservation state |
| Vision provider | Optional image understanding (Gemini, OpenAI or Anthropic) |
| iOS Shortcut | Thin device client: request, download, apply and report success |
| AI agent / MCP client | Interprets natural language and calls WallpaperHub capabilities |

## 3. Project structure

```text
Code/
  00_Bootstrap.gs
  01_Configuration.gs
  02_Api.gs

  10_Model_Category.gs
  11_Model_WallpaperAsset.gs
  12_Model_RotationState.gs

  20_Repository_Drive.gs
  21_Repository_State.gs
  22_Repository_Settings.gs
  23_Repository_AI.gs

  30_Service_Category
  31_Service_Rotation
  32_Service_Schedule
  33_Service_CategoryResolver.gs
  34_Service_AIProvider.gs
  35_Service_AIAnalysis.gs
  36_Service_AgentApi.gs

  40_ResponseBuilder.gs
  50_Utility_Logger
  51_Utility_Validator
  52_Utility_DateTime
  90_Test_AI.gs

docs/
  AI_INTEGRATION_PLAN.md
  CONFIGURATION.md
  AGENT_API.md
  openapi/wallpaperhub-agent-api.yaml
```

## 4. Core deterministic path

```text
Google Sheet Profiles + Categories
            |
            v
     SettingsRepository
            |
            v
      CategoryResolver <----- API category override
            |
            v
       DriveRepository
            |
            v
       RotationService
            |
            v
        REST API
            |
            v
        iOS Shortcut
            |
            v
     Apply wallpaper
```

Legacy actions `next`, `categories` and `status` are retained. Sequential rotation remains the deterministic fallback and is not replaced by AI.

## 5. Optional image intelligence path

```text
Drive category library
       |
       v
Explicit library scan
       |
       v
AI_Job_Queue ----> bounded worker batch
                         |
                         v
               AIProviderFactory
             /        |         \
         Gemini    OpenAI     Anthropic
                         |
                         v
                 structured metadata
                         |
                         v
                 AI_Asset_Catalog
                         |
                  human review
                         |
                         v
                  approved index
```

Image analysis is never triggered from the normal wallpaper request. It requires all of:

- `AI_ENABLED = TRUE`
- `AI_IMAGE_ANALYSIS_ENABLED = TRUE`
- `AI_EXTERNAL_PROCESSING_CONSENT = TRUE`
- Valid configured provider/model and a Script Property API key.

Every batch has a configurable size and per-image byte limit. Interrupted jobs can be recovered after the configured processing timeout.

## 6. Agent interface

The Apps Script POST route exposes an authenticated action facade:

- `capabilities`, `aiStatus`
- `searchWallpapers`, `previewWallpaper`
- `reserveWallpaper`, `confirmWallpaperApplied`
- `recordFeedback`
- `indexLibrary`, `processAiQueue`

A separate MCP adapter can map these same actions to MCP tools. The MCP server must not contain a second implementation of the wallpaper business logic. It is a transport bridge and can be hosted independently.

See [Agent API](docs/AGENT_API.md) and [OpenAPI contract](docs/openapi/wallpaperhub-agent-api.yaml).

## 7. Configuration and state

### Google Sheets

Existing tabs:
- `Profiles`
- `Categories`

AI-enabled setup creates:
- `SystemConfig`
- `AI_Job_Queue`
- `AI_Asset_Catalog`
- `AI_Feedback`
- `People` (owner-defined person labels and optional profile mapping)

### Script Properties

- `ROTATION_STATE_<profileId>` — current rotation state.
- `WALLPAPERHUB_GEMINI_API_KEY`, `WALLPAPERHUB_OPENAI_API_KEY` or `WALLPAPERHUB_ANTHROPIC_API_KEY` — selected provider credential.
- `WALLPAPERHUB_AGENT_API_TOKEN` — token protecting agent POST actions.
- `WH_SELECTION_RESERVATION_<profileId>` — short-lived selection reservation.

Never store API keys/tokens in the workbook or source code.

## 8. Selection and application consistency

Agent selection uses a reservation handshake:

1. Search and preview an approved image.
2. Require user confirmation when the confirmation flag is enabled.
3. Reserve the selected image for a short period.
4. Device downloads and applies it.
5. Device/client confirms successful application.
6. Only then update last-played state.

The legacy sequential endpoint keeps its existing behaviour for old Shortcuts. A new agent selection cannot advance the state until it is confirmed.

## 9. Scalability model

The current persistence implementation uses Google Sheets. Repository interfaces isolate catalogue and job operations to allow a future Firestore/Cloud SQL backend.

Implemented scale protections:
- Script Cache for recursive Drive listing results.
- Batch catalogue snapshot for library scans.
- Bulk queue writes instead of row-by-row queue reads/writes.
- Bounded worker batches.
- Processing timeout recovery.
- Script locks around worker batches and reservation updates.

For very large libraries or concurrent devices, move queue/catalogue persistence to a database and a distributed queue. Add semantic embeddings/vector search, pagination, provider backoff and cost controls without changing the agent contract.

## 10. Privacy and security

- External image analysis is opt-in.
- AI does not identify people or infer names, relationships or sensitive traits.
- AI results are untrusted suggestions and are not searchable until approved unless owner explicitly enables auto-approval. Person labels remain owner-assigned in the People directory and catalogue.
- Agent API access and agent writes have separate flags.
- The new token does not protect existing legacy GET endpoints; Apps Script deployment access must be configured appropriately.
- The committed configuration workbook should be checked for private profile values and identifiers before keeping the repository public.

## 11. Deployment and compatibility

Repository paths organise source control; they do not automatically import files into Apps Script. Copy the files into the intended Apps Script project while keeping top-level function names unique.

The current change adds optional services and agent routes. It does not deploy or execute anything against the live Google Drive or spreadsheet. Validate in a staging project first.

See:
- [AI integration plan](docs/AI_INTEGRATION_PLAN.md)
- [Configuration reference](docs/CONFIGURATION.md)
- [Agent API](docs/AGENT_API.md)
