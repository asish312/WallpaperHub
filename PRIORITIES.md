# WallpaperHub — Priorities & progress

**Every glance, a little meaning.**

A living checklist for continuing development when a real need arises. This is the prioritization and acceptance-gate document, not a replacement for the [Smart configuration contract](docs/SMART_CONFIG.md), [AI integration plan](docs/AI_INTEGRATION_PLAN.md), or [agent API](docs/AGENT_API.md). Do not enable a capability merely because it appears in this roadmap.

## 1. Product direction

WallpaperHub should remain a small, reliable, personal wallpaper system. The user should be able to enjoy a meaningful image without managing another daily application. Classic rotation must work independently of AI; Smart adds deterministic context; optional AI understands imagery and natural language, but does not control permissions or invent personal memories.

- Deterministic first. Formulas for diagnostics and reporting; Apps Script for state, time, permissions, scheduling and selection. Use an external model only for semantic work that needs it.
- Analyse an image only when necessary, cache approved metadata, reuse it for later selections. Normal rotation must make zero external AI calls.
- Configuration-driven profiles, categories, experiences and flags. No hardcoded personal identifiers, API keys, model names or private folder mappings in public code.
- Preserve existing Shortcut compatibility; new capabilities are opt-in, independently reversible and safe when unavailable.
- Privacy and reliability before novelty. No new worksheets or services without a concrete use case.
- Small household scale first. Measure quotas, latency and library growth before changing storage technology.

## 2. Baseline — 13 December 2026 (IST)

Verified backend: [803e242](https://github.com/asish312/WallpaperHub/commit/803e242be321c2d845d7cc27501994d5df7668a3). [GitHub Actions run](https://github.com/asish312/WallpaperHub/actions/runs/49016907589) passed. Existing regression suite has 20 rule, 11 mocked API and 8 settings/migration assertions plus source syntax checks. These are offline tests, not live Apps Script, Drive, provider or iPhone verification.

| Capability | Status at baseline |
|---|---|
| Classic sequential rotation and existing REST/Shortcut workflow | Implemented; live regression pending |
| Profile schedules, category permissions and stable optional Drive folder mappings | Implemented; live validation pending |
| Smart experiences, context rules, special dates, temporary overrides, repeat-aware shuffle | Implemented; opt-in |
| Scoped profile override REST action with token, preview and retry checks | Implemented; live authorization and confirmation tests pending |
| Configuration migration, read-only validation, Script Property deployment IDs | Implemented |
| AI provider adapters, explicit indexing queue, approved catalogue, search and feedback | Implemented; provider execution and privacy review pending |
| Agent reserve/confirm flow and MCP adapter source | Present; hosting/interoperability and device application not verified |
| AI_ENHANCED metadata ranking | Pending; currently same deterministic rotation as SMART |
| Device application acknowledgement for ordinary rotation | Pending; selection history is not proof of application |
| Memory Lane, preference learning, optional Studio | Proposed; not implemented |

The private deterministic workbook was delivered separately in chat (WallpaperHub_Configuration_Smart_v1_Deterministic.xlsx). It is not in this public repository. It contains the 12 operational sheets, 32 supported configuration keys and a read-only ConfigHealth formula sheet. The delivered workbook was checked offline; Google Sheets import/recalculation and native validation are unverified. Do not publish private workbook data, images, personal IDs or credentials. The bundled repository workbook is an older template; see P2.

## 3. P0 — Validate the existing system before expanding it

Current next step: staging deployment. Keep production unchanged until the owner approves the results.

- [ ] Keep a private backup of the current live spreadsheet, Apps Script version, deployment settings and rotation state; retain a tested rollback route.
- [ ] Import the latest deterministic workbook into Google Sheets in a private staging copy; preserve existing profile/category IDs, data, mappings and schedules.
- [ ] Resolve references to disabled categories (including the Travel/default conflict flagged during the prior workbook audit) with the owner; do not silently change preferences.
- [ ] Verify native dropdowns, expanding validation ranges, ALL for global rules/events, exact headers, boolean/number types, text date/time formats and ConfigHealth recalculation. Check formula diagnostics against actual backend decisions; diagnostics do not grant permissions or prove execution.
- [ ] Install all Code sources, including existing extensionless Apps Script files, in a separate staging project. Set Script Properties WH_CONFIG_SPREADSHEET_ID and WH_DRIVE_ROOT_FOLDER_ID to private staging identifiers. Verify correct Drive folder membership and access. Do not copy secrets into the sheet or repo.
- [ ] Run WALLPAPERHUB_MIGRATE_SMART_CONFIG(); rerun and verify no additional columns/keys are added. Run WALLPAPERHUB_VALIDATE_CONFIG(); resolve errors and review warnings. Optional AI schema initialization: WALLPAPERHUB_INITIALIZE_AI().
- [ ] With new feature flags off and existing profiles CLASSIC, test next/categories/status, OFF, DEFAULT, manual category request, disabled profile/category, empty folders, fallback and existing Shortcut response compatibility.
- [ ] Test on real iPhone: request, download, set wallpaper, skip handling, network failure and retry. Record expected vs actual and any manual steps. Existing Classic advances state before application; do not treat selection as applied.
- [ ] Enable SMART_ROTATION_ENABLED for exactly one opted-in SMART profile; enable context rules, temporary overrides, special dates and history separately. Test rule priority/ties, time zone, overnight windows, expired/cancelled overrides, repeat cooldown, unavailable targets and fallback.
- [ ] Confirm no external AI calls with AI disabled and no image-provider calls in ordinary next.
- [ ] Review security before production: legacy routes are optionally authenticated. Migrate Shortcut to authenticated JSON POST, configure WH_LEGACY_API_TOKEN, enable LEGACY_AUTH_REQUIRED only after compatibility tests, verify invalid/missing credentials are rejected. Restrict deployment/Drive sharing as appropriate. Avoid tokens in URLs/logs. Test profile isolation, owner-wide agent access risks, category restrictions and revocation.
- [ ] Review the public repo and Git history for private workbook contents, screenshots, identifiers or credentials. Rotate exposed credentials if any; deleting a file from main does not erase history.
- [ ] Owner approves staging results and rollback plan before production cutover.

**Gate:** real Classic and Smart workflows function on the target phone; permissions and failure behaviour are demonstrated; native workbook diagnostics agree with tested configuration. Record date, commit, Apps Script deployment/version, sanitized results and unresolved issues. Never record secrets or private image links here.

## 4. P1 — Reliability and intelligent selection

Pick one item at a time after P0. Each feature requires regression tests, feature flags where appropriate, updated contract/docs, and real-device or staging checks.

### P1.1 Device acknowledgement (highest-value code enhancement)

- [ ] Design an opt-in reserve/apply/acknowledge protocol for ordinary rotation, compatible with existing Classic clients.
- [ ] Bind reservation to profile, file, request ID and expiry; prevent cross-profile confirmation and stale/duplicate commits. Handle concurrent requests, retry, expired reservations and failed downloads.
- [ ] Record SELECTED separately from client-reported APPLIED, FAILED or EXPIRED. Advance acknowledged rotation state only after successful confirmation in the new mode. Legacy mode retains old semantics until migrated.
- [ ] Shortcut sends acknowledgement only after a successful Set Wallpaper action where supported; test actual iOS error handling. Do not claim independent OS verification when only the client reports success.

**Gate:** a failed download does not consume a new-mode rotation slot; repeated acknowledgement is idempotent; existing clients still work.

### P1.2 AI_ENHANCED cached ranking

- [ ] Define a small, explainable, deterministic ranking policy using approved cached metadata and explicit experience preferences, recent history and optional feedback. Eligibility/permissions always precede ranking.
- [ ] Configurable ranking weights, tie-breaking, diversity and repeat safeguards; missing/stale/unapproved metadata falls back to ordinary Smart rotation.
- [ ] Keep privacy controls effective for existing metadata and revocation; never infer identity or sensitive traits. No live model calls on next.
- [ ] Compare ranked and deterministic baselines on synthetic/staging assets. Record reason codes and measured latency.

**Gate:** same inputs/state produce the same ranking (except explicitly configured seeded randomness); no out-of-scope asset or extra provider call; no regression when metadata is absent or AI is off.

### P1.3 Agent override interoperability

- [ ] Extend MCP tool registry and OpenAPI contract to include scoped manageOverride preview/confirm/cancel.
- [ ] Harden confirmation to bind an approved immutable proposal, expiry and profile authorization; avoid relying only on a caller-supplied confirmation boolean.
- [ ] Verify idempotency after expiry, invalid targets, conflicting retries, cancellation and token isolation. Keep owner-wide search credentials separate from profile-scoped tokens.
- [ ] Test actual Gemini/other compatible client connectivity; do not assume a consumer Gemini app can call an arbitrary REST/MCP endpoint. Trusted manual Sheets override rows remain a fallback.
- [ ] Support natural language requests such as “use nature for three days,” resolving dates/time zones and showing what will change before execution.

**Gate:** authorized, bounded temporary override expires back to the ordinary schedule; no unrestricted sheet mutation or unauthorized access.

## 5. P2 — Meaningful experiences and maintainability

- [ ] **Memory Lane:** use reliable capture dates (EXIF where supported, explicit owner metadata), not Drive upload/modified dates presented as capture facts. Support anniversary windows, opt-in people tags, permitted categories, missing-date fallback and no repeated resurfacing of the same image. AI may suggest themes; never identify people or fabricate memories.
- [ ] **Preference learning:** derive optional per-profile ranking signals from explicit likes/avoid/skip feedback. Distinguish failed application from dislike; decay old preferences, support reset, preserve diversity and explain changes. Do not assume silent usage means approval.
- [ ] **Wallpaper Studio (optional):** lightweight mobile-friendly preview, experience selection, scheduling, temporary changes, privacy settings and diagnostics. Use the same API/configuration; no parallel source of truth. Avoid mandatory daily engagement or heavy visual effects.
- [ ] **Public template:** publish a sanitized reusable version of the latest schema and ConfigHealth formulas in Files/ after checking no real profiles, folder IDs, catalogue metadata, images or credentials are present. Use placeholders clearly identified as samples. Document import, formula compatibility and configuration setup.
- [ ] **Documentation alignment:** update README/setup/API descriptions as features are actually verified. Distinguish MCP source from hosted adapter and selection from applied status.

**Gate:** each addition saves effort or improves wallpaper relevance; no new permanent sheets unless a documented need cannot be met by existing tables.

## 6. P3 — Library intelligence and scaling, only if needed

- [ ] Detect stale catalogue entries, missing/moved assets, unsupported media and unused collections deterministically; exact duplicates via content hash only when worth the cost, near-duplicates optionally via image similarity. Never auto-delete personal images.
- [ ] Bounded history retention and private archive with a recovery strategy; preserve enough state for repeat avoidance, feedback and audit.
- [ ] Measure Drive listing cache hit rate, Apps Script execution time, storage limits, queue backlog, provider cost and failure rate. Batch operations and bounded queries first.
- [ ] Add configurable background indexing budgets, retries/backoff, consent rechecks, metadata refresh and explicit review; verify actual provider quotas and terms. No unlimited background jobs.
- [ ] Consider a database or alternative hosting only if measured household workloads exceed Sheets/Apps Script limits. Keep repository and API boundaries stable.

## 7. Standing acceptance criteria

- Run node scripts/test-smart.mjs locally/CI for each code change; add focused tests for new logic and update existing expectations deliberately.
- Test with AI off and on (when explicitly opted in); unsupported or unavailable provider must not break ordinary rotation.
- Validate schema changes and migration idempotency, preserve existing IDs and user data, document flags and rollback.
- Require explicit consent for external image processing, use category permission checks, and keep credentials server-side. Do not publish private assets or metadata.
- Verify time zones, missing/disabled categories, malformed config, expiry, retries and concurrency at the appropriate boundary.
- Keep public documentation truthful: implemented does not mean deployed, selected does not mean applied, and CI success is not an end-to-end test.
- Stop when the current use case is satisfied. Do not build features solely to complete the list.

## 8. Progress log

| Date (IST) | Item | Evidence / outcome |
|---|---|---|
| 2026-12-13 | Smart backend and configuration hardening | Baseline 803e242; CI passed. |
| 2026-12-13 | Private deterministic workbook prepared | Delivered separately; live import pending. |
| 2026-12-13 | Roadmap consolidated | Documentation only; no new implementation or live deployment. |

For future sessions, update the relevant checklist item only after verification; append a dated row with commit/test evidence and any known limitations. Prefer a small scoped change over another comprehensive redesign.
