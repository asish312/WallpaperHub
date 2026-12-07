# WallpaperHub Configuration Reference

## 1. One-time setup

Run `WALLPAPERHUB_INITIALIZE_AI()` once from the Apps Script editor.

It creates these tabs if they do not exist:

- `SystemConfig`
- `AI_Job_Queue`
- `AI_Asset_Catalog`
- `AI_Feedback`
- `People`

It does not enable AI, contact a provider or analyse images. If an existing tab has an incompatible header schema, setup fails rather than overwriting it.

## 2. SystemConfig schema

| Column | Meaning |
|---|---|
| Key | Unique setting identifier |
| Value | Editable value |
| Type | BOOLEAN, NUMBER or STRING |
| Description | Human-readable setting purpose |

The application merges configured values with safe defaults. Missing flags default to the documented value. Settings are cached for 60 seconds; allow that interval after changing a flag.

## 3. Provider credentials

Set only the selected provider key as a Script Property:

| Provider | Script Property |
|---|---|
| Gemini | `WALLPAPERHUB_GEMINI_API_KEY` |
| OpenAI | `WALLPAPERHUB_OPENAI_API_KEY` |
| Anthropic Claude | `WALLPAPERHUB_ANTHROPIC_API_KEY` |

In `SystemConfig`, set:

- `AI_PROVIDER`: `GEMINI`, `OPENAI` or `ANTHROPIC`.
- `AI_MODEL`: a currently supported model identifier for that provider.

The model value is deliberately not prefilled, because model availability and names change. Do not store provider API keys in the workbook or source code.

## 4. Enable image analysis deliberately

After considering that image bytes will be sent to the chosen provider, set:

| Key | Value |
|---|---|
| AI_ENABLED | TRUE |
| AI_IMAGE_ANALYSIS_ENABLED | TRUE |
| AI_EXTERNAL_PROCESSING_CONSENT | TRUE |
| AI_PROVIDER | Your selected provider |
| AI_MODEL | Current supported model ID |
| AI_AUTO_APPROVE_METADATA | FALSE |

Then run:

1. `WALLPAPERHUB_ENQUEUE_AI_INDEX()` to scan Drive and queue changed/new assets.
2. `WALLPAPERHUB_PROCESS_AI_QUEUE()` to process one bounded batch.
3. Review `AI_Asset_Catalog`; change the `ReviewStatus` cell to `APPROVED` only for good metadata.

A time-driven trigger may run `WALLPAPERHUB_PROCESS_AI_QUEUE()` after manual testing. Start with a small batch and watch provider quota and cost.

## 5. Agent access

Create a long, random token and store it as Script Property:

`WALLPAPERHUB_AGENT_API_TOKEN`

Then enable:

- `AGENT_API_ENABLED = TRUE`
- `AI_SEARCH_ENABLED = TRUE` after at least some catalogue rows are approved.
- `AGENT_WRITE_ENABLED = TRUE` only if you intend to allow feedback/indexing/selection writes.
- `AI_SELECTION_ENABLED = TRUE` only when reserve-and-confirm actions are tested.
- Keep `AGENT_REQUIRE_CONFIRMATION = TRUE`.

The API token is sent only in the HTTPS POST JSON body. Do not put it in a URL, query parameter, spreadsheet or source file.

## 6. Operational tables

### AI_Job_Queue

Tracks pending, processing, complete and failed image-analysis jobs. It includes attempts, timestamps and error messages. Do not edit a PROCESSING row while a batch is running.

### AI_Asset_Catalog

Stores the model and the generated metadata. `ReviewStatus` is `PENDING_REVIEW` by default. Only `APPROVED` records are visible in agent search and preview.

### AI_Feedback

Stores explicit FAVOURITE, SKIP, AVOID and NOT_RELEVANT feedback. It is collected for future preference learning; the current version does not silently train or mutate selection weights from feedback.

## 7. Recommended rollout profiles

| Mode | Configuration | Behaviour |
|---|---|---|
| Legacy only | All AI and agent flags FALSE | Existing deterministic rotation |
| Image indexing pilot | AI + image analysis + external consent TRUE; agent off | Batch catalogue creation and human review |
| Read-only AI search | Add AI search and agent API TRUE; write off | Agents search and preview approved items |
| Controlled agent selection | Add agent write + selection TRUE; confirmation remains TRUE | Reserve selected items and confirm device application |

Never enable all flags in one step. Verify each stage before progressing.


## 8. Owner-managed People directory

The `People` tab is created with these headers:

| Column | Meaning |
|---|---|
| Person ID | Stable owner-defined ID used in catalogue tags |
| Display Name | Label that agents can search for |
| Profile ID | Optional matching WallpaperHub profile/device ID |
| Enabled | TRUE/FALSE |
| Notes | Optional owner notes |

The owner may assign one or more Person IDs to an image in the `ManualPeopleTags` column of `AI_Asset_Catalog`, separated by commas. Search expands these IDs to their configured display names.

This is manual curation. The AI image model does not identify, name or match real people by face.
