# WallpaperHub AI Integration Plan

## 1. Product objective

Evolve WallpaperHub from a folder-based wallpaper rotator into a personal wallpaper intelligence system.

It should understand what is visible in a library, discover useful image context, respect profile rules and preferences, and allow different AI assistants to use the same capabilities.

The non-AI product remains fully usable. AI is an optional intelligence layer, not a required runtime dependency.

## 2. Architecture principles

1. **AI optionality:** every AI capability has a separate flag; the legacy `next` route does not call an AI provider.
2. **Provider neutrality:** image analysis uses provider adapters behind one service interface.
3. **Agent neutrality:** agents use a stable REST contract. MCP, Siri/Shortcuts and other adapters map to the same core actions.
4. **Configuration driven:** provider, model, batch sizes, limits, review behaviour, cache and feature availability live in `SystemConfig`; credentials stay in Script Properties.
5. **Human control:** AI metadata is a suggestion by default. No person identification and no automatic Drive moves/deletes.
6. **Asynchronous processing:** indexing happens in bounded jobs, never in the latency-sensitive wallpaper rotation request.
7. **Replaceable persistence:** queue/catalogue operations sit behind repository classes so Sheets can later be replaced without rewriting services.

## 3. Two independent AI layers

### Layer A — Visual intelligence

For each image, the analysis provider returns structured metadata:

- Literal description of visible content.
- Visual tags and scene.
- Mood-like visual character (for example, calm, energetic or dramatic), not an inference about the user.
- Dominant colour palette.
- Orientation and composition notes.
- Approximate visible-person count, if useful; never identity. Person-to-name matching is owner-managed, not AI-derived.
- Suggested categories and suitable moments.
- Quality notes and a confidence estimate.

The output is stored in `AI_Asset_Catalog`. New output is `PENDING_REVIEW` unless the owner explicitly enables confidence-gated metadata auto-approval.

### Owner-managed people tagging

The one-time setup creates a `People` directory with Person ID, Display Name, optional Profile ID, Enabled and Notes. The owner manually assigns comma-separated Person IDs in the `ManualPeopleTags` field of `AI_Asset_Catalog`.

Search matches both the configured display names and person IDs. This supports profile-specific libraries without asking a vision model to recognise or name real people. The vision provider returns only a general visible-person count.

### Layer B — Agent interoperability

A stable action API lets agents:

- Read capabilities and AI status.
- Search approved image metadata.
- Preview a specific candidate.
- Reserve a selected candidate after confirmation.
- Confirm that the device actually applied the wallpaper.
- Record explicit feedback.
- Start or process library indexing when authorised.

ChatGPT, Gemini, Claude and other compatible systems do not need separate business logic. A thin client or MCP adapter calls the same actions.

## 4. Image indexing lifecycle

~~~mermaid
flowchart TD
  A[Google Drive categories] --> B[Library scan]
  B --> C{Already indexed and unchanged?}
  C -->|Yes| D[Skip]
  C -->|No| E[Create idempotent AI job]
  E --> F[Bounded batch processor]
  F --> G[Check MIME, size and consent]
  G --> H[Selected vision provider]
  H --> I[Validate structured metadata]
  I --> J[AI Asset Catalog: pending review]
  J --> K{Owner approves?}
  K -->|Approve| L[Searchable catalogue]
  K -->|Reject or edit| M[Not searchable until corrected]
~~~

- Jobs are unique per Drive file while pending/processing.
- Failed jobs record attempts and an error for review/retry.
- Changed or stale files can be re-queued after the configured re-analysis interval.
- The provider sees the image bytes only after explicit external-processing consent.
- No analysis is performed by the daily wallpaper request.

## 5. Provider strategy

The code currently includes adapters for:

| Provider | Image input | Credential property |
|---|---|---|
| Gemini | Inline image data | `WALLPAPERHUB_GEMINI_API_KEY` |
| OpenAI | Data URL image input through Responses API | `WALLPAPERHUB_OPENAI_API_KEY` |
| Anthropic Claude | Base64 image block | `WALLPAPERHUB_ANTHROPIC_API_KEY` |

Set `AI_PROVIDER` and `AI_MODEL` in `SystemConfig`. Model names are intentionally not hardcoded into the application. The provider adapters share the same output contract; all credentials stay outside the spreadsheet.

Official API references:
- [Gemini image understanding](https://docs.cloud.google.com/gemini/platform/models/capabilities/image-understanding)
- [OpenAI images and vision](https://developers.openai.com/api/docs/guides/images-vision)
- [Anthropic vision](https://platform.claude.com/docs/en/build-with-claude/vision)

Provider/model availability, request limits and pricing change independently of WallpaperHub. Revalidate the selected model and account limits before enabling a production batch.

## 6. Dynamic feature flags

All flags are stored in `SystemConfig` and cached for 60 seconds.

| Flag | Default | Purpose |
|---|---:|---|
| `AI_ENABLED` | FALSE | Master AI switch |
| `AI_IMAGE_ANALYSIS_ENABLED` | FALSE | Enable image understanding jobs |
| `AI_EXTERNAL_PROCESSING_CONSENT` | FALSE | Explicit permission to send image bytes to a third-party provider |
| `AI_PROVIDER` | GEMINI | Active vision provider |
| `AI_MODEL` | blank | Provider model identifier; owner supplies current value |
| `AI_MAX_IMAGE_BYTES` | 4 MiB | Per-image provider size limit |
| `AI_BATCH_SIZE` | 5 | Maximum image jobs per processor run |
| `AI_MIN_CONFIDENCE` | 0.80 | Auto-approval threshold |
| `AI_AUTO_APPROVE_METADATA` | FALSE | Keep metadata review manual unless deliberately enabled |
| `AI_REANALYZE_AFTER_DAYS` | 90 | Re-analysis window |
| `AI_MAX_RETRIES` | 3 | Retry limit |
| `AI_SEARCH_ENABLED` | FALSE | Expose approved metadata search |
| `AI_SELECTION_ENABLED` | FALSE | Enable reserve-and-confirm selection |
| `AI_SELECTION_RESERVATION_MINUTES` | 15 | Reservation expiry |
| `AGENT_API_ENABLED` | FALSE | Enable authenticated agent POST actions |
| `AGENT_WRITE_ENABLED` | FALSE | Allow authorised agent-side writes |
| `AGENT_REQUIRE_CONFIRMATION` | TRUE | Require explicit confirmation before reservation |
| `DRIVE_ASSET_CACHE_ENABLED` | TRUE | Cache recursive Drive asset listings |
| `DRIVE_ASSET_CACHE_TTL_SECONDS` | 300 | Drive asset cache lifetime |

Unknown keys can be added to the sheet for future features. Code must treat unknown flags as inert until a capability explicitly consumes them.

## 7. Agent API and MCP

The current implementation adds a token-protected JSON POST facade to Apps Script. The stable actions are documented in [Agent API](AGENT_API.md) and the [OpenAPI contract](openapi/wallpaperhub-agent-api.yaml).

The MCP server is deliberately a separate deployment component:

- Host a thin MCP adapter on Cloud Run or another HTTPS runtime.
- Keep only the Apps Script API URL and an API token in its secret store.
- Map MCP tools to existing REST actions.
- Do not duplicate category resolution, rotation, selection or permission logic in the MCP server.
- Expose read-only tools by default; keep write tools gated and require user confirmation.

This lets a new AI client be added without changing WallpaperHub's core.

## 8. Selection handshake

Selection is distinct from application:

1. Agent searches approved catalogue.
2. Agent previews a candidate.
3. User confirms the candidate.
4. Agent calls `reserveWallpaper`.
5. iOS Shortcut downloads and applies the selected wallpaper.
6. Device/client calls `confirmWallpaperApplied`.
7. Only then is the selected file recorded as last played.

An expired reservation does not change rotation history. The legacy sequential route remains unchanged for existing Shortcuts.

## 9. Scale and reliability

### Implemented foundation
- Bounded image-analysis batches.
- Queue states and retry count.
- Script lock around the processing batch and selection reservation.
- Short-lived recursive Drive listing cache.
- AI catalogue/search separated from Drive repository.
- Provider adapters separated from business logic.
- Explicit review and consent gates.

### Next scaling step
Google Sheets is appropriate as a first catalogue and queue store for a personal library. For thousands to tens of thousands of images or concurrent devices, move `AIRepository` behind Firestore or Cloud SQL and add:

- Cursor-based paging and indexed lookup by file ID/category/tag.
- A distributed job queue with worker concurrency and dead-letter queue.
- Provider rate-limit/backoff and cost budgets.
- Semantic vector search using embeddings, with text/keyword fallback.
- Image thumbnails and derived previews rather than repeatedly loading full originals.
- Structured application telemetry with no raw image or secret logging.

The service and agent API contracts should remain stable during that migration.

## 10. Privacy and model safety

- Never upload the entire Drive library in one request. Process one asset at a time.
- External processing is impossible unless both AI master and consent flags are TRUE.
- Do not ask models to recognise or name people. Keep people labels as owner-entered metadata only.
- Never infer identity, family relationships, age, ethnicity, religion, health or other sensitive attributes.
- AI-generated descriptions/tags are untrusted suggestions; review before making them searchable.
- Never let an agent move, overwrite or delete Drive assets in this phase.
- Store API keys in Script Properties, agent tokens in Script Properties/secret manager.
- Restrict Apps Script deployment access. The agent token protects the new POST facade, not the legacy GET endpoints.

## 11. Delivery plan

| Stage | Scope | Exit criteria |
|---|---|---|
| P0 — Safe foundation | Feature flags, auth, queue, provider adapters, catalog, review state, Drive cache | Existing no-AI rotation unchanged; AI off by default |
| P1 — Visual understanding | Explicit setup, index library, analyze batches, review metadata | Verified tags/descriptions for a representative sample |
| P2 — Agent API | Search, preview, reserve, confirm, feedback | Token-authenticated contract tests |
| P3 — MCP and UX | Hosted MCP adapter, library UI, approval UI, preference editor | Multiple agent clients use same backend |
| P4 — Personal intelligence | On-this-day, context-aware schedules, manual people labels, preference learning | Transparent user controls and measurable improvements |
| P5 — Scale | Firestore/Cloud SQL, distributed jobs, vector retrieval and observability | Performance and quota tests at target library size |

## 12. Acceptance checklist before production

- Legacy `next`, `categories` and `status` work with AI flags disabled.
- A provider outage cannot break wallpaper rotation.
- No image is sent externally without explicit consent.
- Analysis only reads supported image types below the configured size limit.
- Pending-review metadata cannot be returned by agent search.
- Invalid agent tokens and disabled flags reject protected routes.
- Agent selection does not advance last-played state before application confirmation.
- Expired reservations do not change rotation state.
- Two concurrent reservation requests cannot both reserve a profile.
- Failed image jobs remain inspectable and retryable.
- API keys and tokens are absent from workbook cells, source, responses and logs.
