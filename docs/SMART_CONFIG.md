# WallpaperHub — configuration contract (v1)

The current Shortcut action=next and response shape are unchanged. Smart behavior is opt-in. Existing profiles with blank Operating Mode remain Classic. No deployment or live workbook changes occur from a Git commit.

## Gemini / workbook migration

Back up the workbook. Use the existing spreadsheet, preserving all IDs, columns and data. In the Apps Script editor, after installing ALL updated Code files, run `WALLPAPERHUB_MIGRATE_SMART_CONFIG()` once; it appends missing headers and config keys, without replacing existing values. Repeat safely. Alternatively Gemini can create the exact schema below; do not invent real profiles, IDs or category values. Keep flags off until staged. Set text format for dates (YYYY-MM-DD), weekdays (English full names, comma separated), and times (HH:mm); override timestamps must be ISO-8601 with offset or Sheets datetime values. IDs are case-sensitive. Profiles/Category IDs already in the workbook remain unchanged. Use checkbox/boolean values. No credentials in Sheets. Existing AI setup can be run separately if needed.

## Schema (new headers; preserve other columns)

### Profiles

- Operating Mode
- Time Zone
- Rotation Strategy
- Repeat Cooldown Days
- Default Experience
- Allow Agent Overrides

### Categories

- Allowed Profiles
- Allow AI Analysis
- Drive Folder ID
- Display Name

### Experiences

- Experience ID
- Enabled
- Category IDs
- Rotation Strategy
- Repeat Cooldown Days

### ContextRules

- Rule ID
- Enabled
- Profile ID
- Weekdays
- Start Time
- End Time
- Start Date
- End Date
- Experience ID
- Category ID
- Priority

### Overrides

- Override ID
- Enabled
- Profile ID
- Action
- Target ID
- Start At
- Expires At
- Priority
- Source
- Created At
- Cancel ID

### SpecialDates

- Event ID
- Enabled
- Profile ID
- Date
- Repeat Annually
- Experience ID
- Category ID
- Priority

### SelectionHistory

- Timestamp
- Profile ID
- File ID
- Category ID
- Reason
- Status

## SystemConfig rows

Existing Key, Value, Type, Description schema. Missing values have safe defaults. Do not overwrite existing settings.

| Key | Default | Type | Meaning |
|---|---|---|---|
| SMART_ROTATION_ENABLED | FALSE | BOOLEAN | Enable smart profile selection. |
| CONTEXT_RULES_ENABLED | FALSE | BOOLEAN | Enable contextual rules. |
| TEMPORARY_OVERRIDES_ENABLED | FALSE | BOOLEAN | Enable profile overrides. |
| SPECIAL_DATES_ENABLED | FALSE | BOOLEAN | Enable configured occasions. |
| SELECTION_HISTORY_ENABLED | FALSE | BOOLEAN | Record smart selections, not device application. |
| AGENT_CONFIG_WRITE_ENABLED | FALSE | BOOLEAN | Allow scoped agent override mutations. |
| LEGACY_AUTH_REQUIRED | FALSE | BOOLEAN | Require legacy API token; migrate Shortcut before enabling. |
| DEFAULT_TIMEZONE | Asia/Kolkata | STRING | Default profile timezone. |
| DEFAULT_REPEAT_COOLDOWN_DAYS | 30 | NUMBER | Repeat cooldown for smart shuffle. |
| MAX_OVERRIDE_DURATION_DAYS | 30 | NUMBER | Maximum agent override duration. |
| SMART_HISTORY_LIMIT | 50 | NUMBER | Bounded recent asset count in profile state. |
| AI_CATEGORY_CONSENT_REQUIRED | FALSE | BOOLEAN | Require explicit category consent; explicit FALSE always blocks. |

## Rules

Profile ID on rules/events is an existing profile ID or ALL. Overrides always target one exact profile. Allowed Profiles on Categories is comma-separated; blank or ALL preserves legacy shared access. Explicit FALSE in Allow AI Analysis blocks image analysis; set AI_CATEGORY_CONSENT_REQUIRED TRUE to require explicit TRUE for every category. Existing AI catalogue search is owner-wide; do not share owner agent credentials with other users. Existing AI metadata may persist after consent revocation; review/delete it manually. For stable IDs, fill Drive Folder ID with the ID of the existing direct child folder and retain its existing Category ID. Display Name is optional. Unmapped folders retain legacy name-derived IDs. A mapped missing folder is not silently substituted; duplicate mappings fail closed.

Operating Mode: CLASSIC (blank/default), SMART, AI_ENHANCED (currently same deterministic runtime; existing AI search remains independent). Rotation Strategy: SEQUENTIAL or SHUFFLE_NO_REPEAT. ContextRules use time windows inclusive start/exclusive end; overnight windows belong to the starting weekday. Blank conditions mean unrestricted; malformed times are ignored. Dates are text. Enabled must be TRUE. Higher Priority wins, then lexicographic ID. SpecialDates Date can recur annually. Experiences Category IDs is a comma-separated list of existing IDs; available categories rotate in configured order. Default Experience follows weekly schedule. A rule or override may intentionally take precedence over weekday OFF; disabling a profile always blocks selection. Missing target falls through. Manual category override takes precedence and still enforces profile/category permissions. PAUSE_ROTATION returns skip; PIN_WALLPAPER returns a permitted image ID. Override start required, expiry exclusive; manual blank expiry means indefinite. CANCEL rows reference an earlier Override ID for the same profile. Do not reuse IDs. History records SELECTED, never claims applied. Recent shuffle history is bounded; cooldown is best effort when inventory is exhausted. History append is best effort and should be archived periodically by owner.

## Scoped Gemini / REST override

Manual Sheets edits work without AI; a trusted spreadsheet editor can add/cancel rows. For a programmatic agent, set SMART_ROTATION_ENABLED, TEMPORARY_OVERRIDES_ENABLED, AGENT_API_ENABLED, AGENT_WRITE_ENABLED, AGENT_CONFIG_WRITE_ENABLED TRUE and set profile Operating Mode SMART and Allow Agent Overrides TRUE. Set a unique long random Script Property WH_PROFILE_AGENT_TOKEN_<exact-profile-id>. Never expose it to other profiles. POST JSON to Apps Script /exec:

```json
{"action":"manageOverride","profileId":"example_profile","profileToken":"SECRET","requestId":"unique_request_001","overrideAction":"SET_CATEGORY","targetId":"existing_category","startAt":"2027-01-01T00:00:00+05:30","expiresAt":"2027-01-03T00:00:00+05:30","confirmed":false}
```

Preview first; send identical payload with confirmed:true only after explicit user approval. Request IDs provide retry protection for matching payloads. Cancellation uses overrideAction CANCEL and targetId equal to the previous override ID. PAUSE_ROTATION takes no target. Maximum duration is configurable, agent expiry required. Agent priority is fixed at zero; owner can configure manual priorities. No arbitrary cell editing. MCP adapter does not expose this action yet; use direct HTTPS or manually add an override row in Sheets. Keep workbook private. Legacy endpoint authentication is optional until Shortcut migration: WH_LEGACY_API_TOKEN in Script Properties and LEGACY_AUTH_REQUIRED TRUE; prefer authenticated JSON POST, do not expose tokens in URLs. Existing public legacy deployment remains a security risk until migrated.

## Rollout

1. Copy workbook and Drive to staging. Install all Code sources (including existing extensionless Apps Script files). Run migration; verify rerun adds nothing. Validate existing profiles and categories.
2. Test Classic with flags off; verify response and Shortcut unchanged. Run `testWallpaperSmartRules()` and existing AI tests. Test failed download behavior: legacy selection still advances before application, unchanged for compatibility.
3. Enable SMART_ROTATION_ENABLED for one SMART profile; add rules and enable their flags one at a time. Verify time zone, fallback, disabled profile, restrictions, expired and overlapping overrides. Test profile token isolation and idempotency before agent enablement.
4. Enable AI independently after explicit consent; no vision calls on smart next. Existing AI metadata and feedback are not yet used by Smart ranking. Device acknowledgment for legacy rotation, Memory Lane asset capture dates, durable history archive, richer preference learning, and MCP override tool remain future work. Apps Script Sheets and locks target personal/small household scale, not high-concurrency production; use staged quotas and monitoring before rollout.


## Workbook migration follow-up

For deployment, set Script Properties `WH_CONFIG_SPREADSHEET_ID` and `WH_DRIVE_ROOT_FOLDER_ID` to the private live identifiers. Existing installations without these properties fall back to their existing Configuration.gs values. Never commit private IDs. Cache keys are scoped to the configuration workbook. Switching workbook does not reset rotation history; use a separate staging Apps Script project.

Run `WALLPAPERHUB_MIGRATE_SMART_CONFIG()` to append missing keys. Run `WALLPAPERHUB_INITIALIZE_AI()` only when preparing optional AI: it creates missing AI sheets and appends absent configuration keys without overwriting existing values, even if SystemConfig already contains Smart rows. Run `WALLPAPERHUB_VALIDATE_CONFIG()` for a read-only structural/reference audit. It reports warnings for disabled categories referenced by enabled profiles, missing explicit config keys and optional AI sheets. It does not test Drive permissions or device application.

Native Sheets date/time values are normalized to the spreadsheet time zone for rule/event fields. Use plain text ISO dates and HH:mm for predictable manual entry. Unknown SystemConfig keys do not affect runtime; known keys use their documented type, and duplicate keys or malformed types are rejected. Blank known values retain defaults. Profile and category IDs must be unique. AI provider calls recheck consent and uncached Drive category membership before sending images. For private libraries set explicit category consent and enable strict consent; do not enable external processing globally until reviewed.
