# WallpaperHub Agent API

The agent API is an authenticated JSON POST facade over the Apps Script web app. It is designed as the stable capability contract for multiple AI agents and future MCP clients.

## Authentication and gates

Every agent request must include `apiToken` in the JSON body.

Required:

- Script Property: `WALLPAPERHUB_AGENT_API_TOKEN`
- SystemConfig: `AGENT_API_ENABLED = TRUE`

Write operations additionally require `AGENT_WRITE_ENABLED = TRUE`. Image search requires `AI_ENABLED = TRUE` and `AI_SEARCH_ENABLED = TRUE`. Selection additionally requires `AI_SELECTION_ENABLED = TRUE`.

Never pass the token in the URL.

## Endpoint

`POST https://script.google.com/macros/s/DEPLOYMENT_ID/exec`

Header:

`Content-Type: application/json`

Every response uses the existing response envelope:

```json
{
  "success": true,
  "application": "WallpaperHub",
  "version": "1.0.0",
  "timestamp": "ISO-8601",
  "data": {},
  "errors": []
}
```

## Actions

### capabilities

Returns supported actions and configured feature states.

```json
{ "action": "capabilities", "apiToken": "..." }
```

### aiStatus

Returns provider, model and flag status. It never returns API keys or the agent token.

```json
{ "action": "aiStatus", "apiToken": "..." }
```

### searchWallpapers

Searches only approved metadata, including owner-assigned people tags. The People directory expands Person IDs to configured display names.

```json
{
  "action": "searchWallpapers",
  "apiToken": "...",
  "query": "misty mountain lake calm blue",
  "limit": 10
}
```

Search is currently metadata/keyword based. Semantic vector retrieval is a future enhancement.

### previewWallpaper

Returns a Drive thumbnail/download URL, approved metadata and any owner-assigned people tags for a catalogue file.

```json
{
  "action": "previewWallpaper",
  "apiToken": "...",
  "fileId": "DRIVE_FILE_ID"
}
```

The requesting device must have the required Google Drive access to retrieve the file.

### reserveWallpaper

Requires `AGENT_WRITE_ENABLED` and `AI_SELECTION_ENABLED`.

First call without `confirmed: true` returns a preview and `requiresConfirmation: true` when confirmation is enabled.

```json
{
  "action": "reserveWallpaper",
  "apiToken": "...",
  "profileId": "my_iphone",
  "fileId": "DRIVE_FILE_ID"
}
```

After the user confirms:

```json
{
  "action": "reserveWallpaper",
  "apiToken": "...",
  "profileId": "my_iphone",
  "fileId": "DRIVE_FILE_ID",
  "confirmed": true
}
```

Returns a short-lived reservation token. This does not itself apply the wallpaper or advance last-played state.

### confirmWallpaperApplied

Call only after the device has successfully applied the selected image.

```json
{
  "action": "confirmWallpaperApplied",
  "apiToken": "...",
  "profileId": "my_iphone",
  "reservationToken": "TOKEN_RETURNED_BY_RESERVE"
}
```

This finalises per-profile/category last-played state. An expired or invalid token is rejected.

### recordFeedback

Records explicit preference feedback.

```json
{
  "action": "recordFeedback",
  "apiToken": "...",
  "profileId": "my_iphone",
  "fileId": "DRIVE_FILE_ID",
  "feedback": "FAVOURITE",
  "note": "Use more like this"
}
```

Allowed feedback: `FAVOURITE`, `SKIP`, `AVOID`, `NOT_RELEVANT`.

### indexLibrary

Requires agent write access and image-analysis consent. Scans enabled Drive categories and adds changed/new items to the queue. It does not call a provider itself.

```json
{ "action": "indexLibrary", "apiToken": "..." }
```

### processAiQueue

Runs one bounded processing batch. Intended for controlled administration or an installable Apps Script trigger.

```json
{ "action": "processAiQueue", "apiToken": "..." }
```

## Agent tool descriptions

| Tool | Read/write | Human confirmation |
|---|---|---|
| Get capabilities/status | Read | No |
| Search wallpapers | Read | No |
| Preview wallpaper | Read | No |
| Reserve wallpaper | Write | Yes by default |
| Confirm applied | Write | After device success |
| Record feedback | Write | User-originated feedback |
| Index library/process queue | Administrative write | Owner-controlled |

## MCP mapping

A separately hosted MCP server should expose these actions as tools. It should not contain image analysis, ranking, category resolution or rotation logic. Its only duties should be authentication, schema validation, calling this REST API and presenting structured results.

Current repository scope includes the REST facade and OpenAPI description. It does not deploy a hosted MCP server automatically.
