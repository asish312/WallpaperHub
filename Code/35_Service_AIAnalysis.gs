/**
 * WallpaperHub image intelligence.
 * AI is deliberately off by default. Indexing is a separate, explicit job and
 * never runs during the legacy action=next request.
 */
class WallpaperAIService {
  static getDefaultConfigRows() {
    return [
      ["AI_ENABLED", "FALSE", "BOOLEAN", "Master switch for all AI-assisted features."],
      ["AI_IMAGE_ANALYSIS_ENABLED", "FALSE", "BOOLEAN", "Allow visual analysis of library images."],
      ["AI_EXTERNAL_PROCESSING_CONSENT", "FALSE", "BOOLEAN", "Explicit consent to send image bytes to the configured AI provider."],
      ["AI_PROVIDER", "GEMINI", "STRING", "Provider: GEMINI, OPENAI or ANTHROPIC."],
      ["AI_MODEL", "", "STRING", "Provider model identifier; keep this configurable."],
      ["AI_MAX_IMAGE_BYTES", "4194304", "NUMBER", "Maximum image size sent to the provider."],
      ["AI_BATCH_SIZE", "5", "NUMBER", "Maximum images per background processing batch."],
      ["AI_MIN_CONFIDENCE", "0.80", "NUMBER", "Confidence threshold for optional metadata auto-approval."],
      ["AI_AUTO_APPROVE_METADATA", "FALSE", "BOOLEAN", "Allow high-confidence metadata to become searchable without human review."],
      ["AI_REANALYZE_AFTER_DAYS", "90", "NUMBER", "Re-analysis interval when a Drive image changes or metadata becomes stale."],
      ["AI_MAX_RETRIES", "3", "NUMBER", "Maximum attempts before a job is left failed for review."],
      ["AI_PROCESSING_TIMEOUT_MINUTES", "20", "NUMBER", "Recover jobs left PROCESSING after this many minutes."],
      ["AGENT_API_ENABLED", "FALSE", "BOOLEAN", "Enable authenticated agent-facing REST tools."],
      ["AGENT_WRITE_ENABLED", "FALSE", "BOOLEAN", "Allow agents to record feedback or change preferences."],
      ["AGENT_REQUIRE_CONFIRMATION", "TRUE", "BOOLEAN", "Require explicit confirmation before device-changing actions."],
      ["AI_SEARCH_ENABLED", "FALSE", "BOOLEAN", "Enable catalog search using reviewed AI metadata."],
      ["AI_SELECTION_ENABLED", "FALSE", "BOOLEAN", "Enable the reserve-and-confirm wallpaper selection flow."],
      ["AI_SELECTION_RESERVATION_MINUTES", "15", "NUMBER", "Expiry window for an unconfirmed wallpaper reservation."],
      ["DRIVE_ASSET_CACHE_ENABLED", "TRUE", "BOOLEAN", "Cache Drive asset listings to avoid repeated recursive scans."],
      ["DRIVE_ASSET_CACHE_TTL_SECONDS", "300", "NUMBER", "Drive asset listing cache lifetime in seconds."]
    ].concat(WH_SMART_FLAGS);
  }

  static getConfig() {
    return SettingsRepository.getSystemConfig();
  }

  static getStatus() {
    const c = this.getConfig();
    const provider = String(c.AI_PROVIDER || "GEMINI").toUpperCase();
    const keyProperty = "WALLPAPERHUB_" + provider + "_API_KEY";
    return {
      aiEnabled: c.AI_ENABLED === true,
      imageAnalysisEnabled: c.AI_IMAGE_ANALYSIS_ENABLED === true,
      externalProcessingConsent: c.AI_EXTERNAL_PROCESSING_CONSENT === true,
      searchEnabled: c.AI_SEARCH_ENABLED === true,
      agentApiEnabled: c.AGENT_API_ENABLED === true,
      agentWriteEnabled: c.AGENT_WRITE_ENABLED === true,
      provider: provider,
      model: String(c.AI_MODEL || ""),
      apiKeyConfigured: Boolean(PropertiesService.getScriptProperties().getProperty(keyProperty)),
      supportedProviders: AIProviderFactory.supportedProviders(),
      setupRequired: !SettingsRepository.getSpreadsheet().getSheetByName(CONFIGURATION.ai.systemConfigSheetName),
      manualPeopleTagsSupported: true
    };
  }

  static initialize() {
    const result = AIRepository.ensureSchema();
    return {
      success: true,
      message: "AI schema is ready. All AI and agent flags remain disabled until explicitly enabled in SystemConfig.",
      sheets: result.sheets
    };
  }

  static assertImageAnalysisEnabled(config) {
    if (config.AI_ENABLED !== true) throw new Error("AI is disabled in SystemConfig.");
    if (config.AI_IMAGE_ANALYSIS_ENABLED !== true) throw new Error("AI_IMAGE_ANALYSIS_ENABLED is disabled.");
    if (config.AI_EXTERNAL_PROCESSING_CONSENT !== true) {
      throw new Error("External image processing requires explicit AI_EXTERNAL_PROCESSING_CONSENT.");
    }
  }

  static buildImagePrompt(fileName, categoryId) {
    return [
      "Analyse this wallpaper image for a private personal wallpaper library.",
      "Return one JSON object with keys: description, tags, scene, mood, palette, orientation, peopleCount, suggestedCategories, suitableMoments, qualityNotes, confidence.",
      "description: concise literal description of visible content, maximum 240 characters.",
      "tags: up to 15 useful visual search tags. scene, mood, palette and orientation: short values.",
      "peopleCount: approximate visible count or null. Never identify a person, infer a name, relationship, age, ethnicity, health, religion or other sensitive trait.",
      "suggestedCategories: suggestions only; do not claim that the user or a person has approved them.",
      "suitableMoments: neutral contexts such as morning, focus, evening, travel memory or celebration, only when visually supported.",
      "qualityNotes: composition, legibility, resolution suitability or visible image-quality problems.",
      "confidence: a number from 0 to 1 for the overall usefulness of the metadata.",
      "Do not infer personal identity or private facts. Do not identify faces. Do not infer the user's mood.",
      "Filename: " + fileName,
      "Current Drive category: " + categoryId,
      "Return valid JSON only. Do not include markdown fences."
    ].join("\n");
  }

  static enqueueLibraryIndex() {
    const config = this.getConfig();
    this.assertImageAnalysisEnabled(config);
    const categories = DriveRepository.getCategories();
    const catalogIndex = AIRepository.getCatalogIndex();
    const queuedIndex = AIRepository.getQueuedFileIds();
    const toQueue = [];
    let scanned = 0;
    let skippedRecent = 0;
    let skippedQueued = 0;
    const reanalyseDays = Math.max(1, Number(config.AI_REANALYZE_AFTER_DAYS) || 90);
    const now = Date.now();

    categories.forEach(category => {
      if (!WallpaperSmart.aiAllowed(category.id, config)) return;
      const assets = DriveRepository.getWallpaperAssets(category);
      assets.forEach(asset => {
        scanned++;
        const fileId = String(asset.id);
        if (queuedIndex[fileId]) { skippedQueued++; return; }
        const existing = catalogIndex[fileId];
        if (existing) {
          const lastAnalysed = existing.values[6] ? new Date(existing.values[6]).getTime() : 0;
          const sameModified = new Date(existing.values[5]).getTime() === new Date(asset.modifiedDate).getTime();
          const fresh = sameModified && lastAnalysed && (now - lastAnalysed) < reanalyseDays * 86400000;
          if (fresh) { skippedRecent++; return; }
        }
        toQueue.push({
          fileId: fileId, fileName: asset.fileName,
          mimeType: "image/unknown", categoryId: category.id
        });
      });
    });
    const queued = AIRepository.enqueueMany(toQueue, queuedIndex);
    return {
      scanned: scanned,
      queued: queued,
      skippedRecent: skippedRecent,
      skippedAlreadyQueued: skippedQueued
    };
  }

  static processQueue() {
    const config = this.getConfig();
    this.assertImageAnalysisEnabled(config);
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) throw new Error("Another AI indexing batch is already running.");

    const summary = { processed: 0, approved: 0, pendingReview: 0, failed: 0, recoveredStale: 0 };
    try {
      summary.recoveredStale = AIRepository.recoverStaleJobs(config.AI_PROCESSING_TIMEOUT_MINUTES);
      const limit = Math.max(1, Math.min(10, Number(config.AI_BATCH_SIZE) || 5));
      const maxBytes = Math.max(1024, Number(config.AI_MAX_IMAGE_BYTES) || 4194304);
      const maxRetries = Math.max(1, Number(config.AI_MAX_RETRIES) || 3);
      const jobs = AIRepository.getPendingJobs(limit);

      jobs.forEach(job => {
        const attempts = job.attempts + 1;
        AIRepository.updateJob(job.rowNumber, "PROCESSING", attempts, "");
        try {
          const liveConfig = SettingsRepository.getSystemConfig(true);
          this.assertImageAnalysisEnabled(liveConfig);
          if (!WallpaperSmart.aiAllowed(job.categoryId, liveConfig)) throw Error('Category AI processing not permitted.');
          const category = DriveRepository.getCategory(job.categoryId);
          if (!category || !DriveRepository.getWallpaperAssets(category, true).some(a => a.id === job.fileId)) throw Error('Asset is no longer in the authorized category.');
          const file = DriveApp.getFileById(job.fileId);
          const blob = file.getBlob();
          const bytes = blob.getBytes();
          if (!String(blob.getContentType() || "").toLowerCase().startsWith("image/")) {
            throw new Error("Unsupported non-image asset.");
          }
          if (bytes.length > maxBytes) {
            throw new Error("Image exceeds AI_MAX_IMAGE_BYTES. Resize the image or increase the configured limit.");
          }
          const result = AIProviderFactory.analyzeImage(
            blob, this.buildImagePrompt(file.getName(), job.categoryId), liveConfig
          );
          const confidence = Math.max(0, Math.min(1, Number(result.confidence) || 0));
          const autoApprove = config.AI_AUTO_APPROVE_METADATA === true &&
            confidence >= (Number(config.AI_MIN_CONFIDENCE) || 0.8);
          const tags = Array.isArray(result.tags) ? result.tags.slice(0, 15) : [];
          const peopleCountRaw = result.peopleCount === null || result.peopleCount === undefined ? null : Number(result.peopleCount);
          const peopleCount = peopleCountRaw !== null && isFinite(peopleCountRaw) ? Math.max(0, peopleCountRaw) : null;
          const saved = AIRepository.upsertCatalog({
            fileId: file.getId(), fileName: file.getName(), mimeType: blob.getContentType(),
            categoryId: job.categoryId, createdAt: file.getDateCreated(),
            modifiedAt: file.getLastUpdated(), analysedAt: new Date(),
            provider: String(config.AI_PROVIDER || ""), model: String(config.AI_MODEL || ""),
            reviewStatus: autoApprove ? "APPROVED" : "PENDING_REVIEW",
            confidence: confidence, description: String(result.description || "").slice(0, 240),
            tags: tags, scene: String(result.scene || ""), mood: String(result.mood || ""),
            palette: String(result.palette || ""), orientation: String(result.orientation || ""),
            peopleCount: peopleCount,
            suggestedCategories: Array.isArray(result.suggestedCategories) ? result.suggestedCategories.slice(0, 10) : [],
            suitableMoments: Array.isArray(result.suitableMoments) ? result.suitableMoments.slice(0, 10) : [],
            qualityNotes: String(result.qualityNotes || "").slice(0, 500), metadata: result
          });
          AIRepository.updateJob(job.rowNumber, "COMPLETE", attempts, "");
          summary.processed++;
          if (saved.reviewStatus === "APPROVED") summary.approved++;
          else summary.pendingReview++;
        } catch (error) {
          AIRepository.updateJob(job.rowNumber, attempts >= maxRetries ? "FAILED" : "PENDING", attempts, String(error.message || error).slice(0, 800));
          summary.failed++;
        }
      });
      return summary;
    } finally {
      lock.releaseLock();
    }
  }

  static search(query, limit) {
    const config = this.getConfig();
    if (config.AI_ENABLED !== true || config.AI_SEARCH_ENABLED !== true) {
      throw new Error("AI metadata search is disabled in SystemConfig.");
    }
    return AIRepository.searchApproved(query, limit);
  }

  static getPreview(fileId) {
    const record = AIRepository.getCatalogRecord(fileId);
    if (!record || String(record.values[9] || "").toUpperCase() !== "APPROVED") {
      throw new Error("Wallpaper is not available in the approved AI catalog.");
    }
    const file = DriveApp.getFileById(fileId);
    return {
      fileId: file.getId(),
      fileName: file.getName(),
      mimeType: file.getMimeType(),
      thumbnailUrl: "https://drive.google.com/thumbnail?id=" + encodeURIComponent(file.getId()) + "&sz=w1200",
      downloadUrl: "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(file.getId()),
      description: record.values[11],
      tags: AIRepository.parseJsonCell(record.values[12]),
      peopleTags: String(record.values[22] || "").split(",").map(x => x.trim()).filter(Boolean),
      peopleNames: String(record.values[22] || "").split(",").map(x => x.trim()).filter(Boolean).map(id => AIRepository.getPeopleDirectory()[id] || id),
      categoryId: record.values[3]
    };
  }

  static recordFeedback(payload) {
    const config = this.getConfig();
    if (config.AGENT_WRITE_ENABLED !== true) throw new Error("Agent write operations are disabled.");
    const fileId = String(payload.fileId || "").trim();
    if (!fileId || !AIRepository.getCatalogRecord(fileId)) throw new Error("A known catalogue fileId is required.");
    const allowed = ["FAVOURITE", "SKIP", "AVOID", "NOT_RELEVANT"];
    const feedback = String(payload.feedback || "").toUpperCase();
    if (allowed.indexOf(feedback) < 0) throw new Error("Unsupported feedback value.");
    AIRepository.addFeedback(
      String(payload.profileId || "default"),
      fileId,
      feedback,
      String(payload.note || "").slice(0, 300)
    );
    return { saved: true };
  }

  static reserveWallpaper(payload) {
    const config = this.getConfig();
    if (config.AGENT_WRITE_ENABLED !== true) throw new Error("Agent write operations are disabled.");
    if (config.AI_SELECTION_ENABLED !== true) throw new Error("AI_SELECTION_ENABLED is disabled.");

    const fileId = String(payload.fileId || "").trim();
    const profileId = String(payload.profileId || "default").trim();
    SettingsRepository.getProfile(profileId);
    if (!fileId) throw new Error("fileId is required.");

    const preview = this.getPreview(fileId);
    if (!WallpaperSmart.categoryAllowed(preview.categoryId, profileId)) {
      throw new Error("The wallpaper's category is disabled.");
    }

    if (config.AGENT_REQUIRE_CONFIRMATION === true && payload.confirmed !== true) {
      return {
        requiresConfirmation: true,
        message: "Confirm this wallpaper before creating a reservation.",
        preview: preview
      };
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) throw new Error("Wallpaper selection is busy. Retry shortly.");
    try {
      const properties = PropertiesService.getScriptProperties();
      const propertyKey = "WH_SELECTION_RESERVATION_" + profileId;
      const existingText = properties.getProperty(propertyKey);
      if (existingText) {
        try {
          const existing = JSON.parse(existingText);
          if (Number(existing.expiresAt || 0) > Date.now()) {
            throw new Error("A wallpaper selection is already awaiting confirmation for this profile.");
          }
        } catch (e) {
          if (String(e.message || "").indexOf("already awaiting") >= 0) throw e;
        }
      }

      const minutes = Math.max(1, Math.min(60, Number(config.AI_SELECTION_RESERVATION_MINUTES) || 15));
      const reservation = {
        token: Utilities.getUuid(),
        profileId: profileId,
        fileId: fileId,
        categoryId: preview.categoryId,
        createdAt: Date.now(),
        expiresAt: Date.now() + minutes * 60000
      };
      properties.setProperty(propertyKey, JSON.stringify(reservation));
      return {
        reserved: true,
        reservationToken: reservation.token,
        expiresAt: new Date(reservation.expiresAt).toISOString(),
        preview: preview
      };
    } finally {
      lock.releaseLock();
    }
  }

  static confirmWallpaperApplied(payload) {
    const config = this.getConfig();
    if (config.AGENT_WRITE_ENABLED !== true) throw new Error("Agent write operations are disabled.");
    if (config.AI_SELECTION_ENABLED !== true) throw new Error("AI_SELECTION_ENABLED is disabled.");
    const profileId = String(payload.profileId || "default").trim();
    const token = String(payload.reservationToken || "");
    if (!token) throw new Error("reservationToken is required.");

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) throw new Error("Wallpaper state is busy. Retry shortly.");
    try {
      const properties = PropertiesService.getScriptProperties();
      const propertyKey = "WH_SELECTION_RESERVATION_" + profileId;
      const raw = properties.getProperty(propertyKey);
      if (!raw) throw new Error("No pending wallpaper reservation exists.");
      const reservation = JSON.parse(raw);
      if (reservation.token !== token) throw new Error("Reservation token does not match.");
      if (Number(reservation.expiresAt || 0) < Date.now()) {
        properties.deleteProperty(propertyKey);
        throw new Error("Wallpaper reservation has expired.");
      }

      SettingsRepository.getProfile(profileId);
      if (!WallpaperSmart.categoryAllowed(reservation.categoryId, profileId)) throw Error('Category no longer permitted.');
      const state = StateRepository.load(profileId);
      state.lastPlayed = state.lastPlayed || {};
      state.lastPlayed[reservation.categoryId] = reservation.fileId;
      state.activeCategoryId = reservation.categoryId;
      StateRepository.save(profileId, state);
      properties.deleteProperty(propertyKey);
      return {
        confirmed: true,
        profileId: profileId,
        fileId: reservation.fileId,
        categoryId: reservation.categoryId
      };
    } finally {
      lock.releaseLock();
    }
  }

}


