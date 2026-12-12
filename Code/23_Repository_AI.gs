/**
 * WallpaperHub AI repositories.
 * Storage is deliberately kept behind this boundary so Sheets can later be
 * replaced by Firestore, Cloud SQL or another catalog/queue implementation.
 */
const AI_SYSTEM_CONFIG_HEADERS = ["Key", "Value", "Type", "Description"];
const AI_QUEUE_HEADERS = [
  "JobId", "FileId", "FileName", "MimeType", "CategoryId",
  "Status", "Attempts", "QueuedAt", "UpdatedAt", "Error"
];
const AI_CATALOG_HEADERS = [
  "FileId", "FileName", "MimeType", "CategoryId", "CreatedAt", "ModifiedAt",
  "AnalysedAt", "Provider", "Model", "ReviewStatus", "Confidence",
  "Description", "Tags", "Scene", "Mood", "Palette", "Orientation",
  "PeopleCount", "SuggestedCategories", "SuitableMoments", "QualityNotes", "MetadataJson", "ManualPeopleTags"
];
const AI_FEEDBACK_HEADERS = ["ProfileId", "FileId", "Feedback", "Note", "CreatedAt"];
const AI_PEOPLE_HEADERS = ["Person ID", "Display Name", "Profile ID", "Enabled", "Notes"];

class AIRepository {
  static getSpreadsheet() {
    return SettingsRepository.getSpreadsheet();
  }

  static ensureSheet(sheetName, headers) {
    const ss = this.getSpreadsheet();
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) sheet = ss.insertSheet(sheetName);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else {
      const current = sheet.getRange(1, 1, 1, headers.length).getValues()[0].map(v => String(v || "").trim());
      const mismatch = headers.findIndex((h, index) => current[index] !== h);
      if (mismatch >= 0) {
        throw new Error("Schema mismatch in " + sheetName + " at column " + (mismatch + 1) + ". Expected " + headers[mismatch] + ".");
      }
    }
    return sheet;
  }

  static ensureSchema() {
    this.ensureSheet(CONFIGURATION.ai.systemConfigSheetName, AI_SYSTEM_CONFIG_HEADERS);
    this.ensureSheet(CONFIGURATION.ai.jobQueueSheetName, AI_QUEUE_HEADERS);
    this.ensureSheet(CONFIGURATION.ai.assetCatalogSheetName, AI_CATALOG_HEADERS);
    this.ensureSheet(CONFIGURATION.ai.feedbackSheetName, AI_FEEDBACK_HEADERS);
    this.ensureSheet(CONFIGURATION.ai.peopleSheetName, AI_PEOPLE_HEADERS);
    this.seedDefaultConfig();
    return { success: true, sheets: 5 };
  }

  static seedDefaultConfig() {
    const sheet = this.ensureSheet(CONFIGURATION.ai.systemConfigSheetName, AI_SYSTEM_CONFIG_HEADERS);
    const last=sheet.getLastRow();
    const keys=last>1?sheet.getRange(2,1,last-1,1).getValues().flat().map(whText).filter(Boolean):[];
    if(new Set(keys).size!==keys.length)throw Error("Duplicate SystemConfig keys.");
    const existing=new Set(keys);
    const rows=WallpaperAIService.getDefaultConfigRows().filter(row=>!existing.has(row[0]));
    if(rows.length)sheet.getRange(last+1,1,rows.length,AI_SYSTEM_CONFIG_HEADERS.length).setValues(rows);
    SettingsRepository.clearSystemConfigCache();
  }

  static getQueueSheet() {
    return this.ensureSheet(CONFIGURATION.ai.jobQueueSheetName, AI_QUEUE_HEADERS);
  }

  static getCatalogSheet() {
    return this.ensureSheet(CONFIGURATION.ai.assetCatalogSheetName, AI_CATALOG_HEADERS);
  }

  static getFeedbackSheet() {
    return this.ensureSheet(CONFIGURATION.ai.feedbackSheetName, AI_FEEDBACK_HEADERS);
  }

  static getCatalogIndex() {
    const sheet = this.getCatalogSheet();
    const lastRow = sheet.getLastRow();
    const index = {};
    if (lastRow < 2) return index;
    const values = sheet.getRange(2, 1, lastRow - 1, AI_CATALOG_HEADERS.length).getValues();
    values.forEach(row => {
      if (row[0]) index[String(row[0])] = { values: row };
    });
    return index;
  }

  static getCatalogRecord(fileId) {
    const sheet = this.getCatalogSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return null;
    const values = sheet.getRange(2, 1, lastRow - 1, AI_CATALOG_HEADERS.length).getValues();
    for (let i = 0; i < values.length; i++) {
      if (String(values[i][0]) === String(fileId)) {
        return { rowNumber: i + 2, values: values[i] };
      }
    }
    return null;
  }

  static upsertCatalog(record) {
    const sheet = this.getCatalogSheet();
    const existing = this.getCatalogRecord(record.fileId);
    const manualPeopleTags = record.manualPeopleTags !== undefined
      ? String(record.manualPeopleTags || "")
      : (existing ? String(existing.values[22] || "") : "");
    const values = [
      record.fileId, record.fileName, record.mimeType, record.categoryId,
      record.createdAt || "", record.modifiedAt || "", record.analysedAt || new Date(),
      record.provider || "", record.model || "", record.reviewStatus || "PENDING_REVIEW",
      Number(record.confidence || 0), record.description || "",
      JSON.stringify(record.tags || []), record.scene || "", record.mood || "",
      record.palette || "", record.orientation || "", record.peopleCount === null ? "" : record.peopleCount,
      JSON.stringify(record.suggestedCategories || []), JSON.stringify(record.suitableMoments || []),
      record.qualityNotes || "", JSON.stringify(record.metadata || {}), manualPeopleTags
    ];
    if (existing) sheet.getRange(existing.rowNumber, 1, 1, values.length).setValues([values]);
    else sheet.appendRow(values);
    return { fileId: record.fileId, reviewStatus: values[9] };
  }

  static getQueuedFileIds() {
    const sheet = this.getQueueSheet();
    const lastRow = sheet.getLastRow();
    const result = {};
    if (lastRow < 2) return result;
    const values = sheet.getRange(2, 1, lastRow - 1, AI_QUEUE_HEADERS.length).getValues();
    values.forEach(row => {
      const status = String(row[5] || "").toUpperCase();
      if (row[1] && ["PENDING", "PROCESSING"].indexOf(status) >= 0) {
        result[String(row[1])] = status;
      }
    });
    return result;
  }

  static enqueue(record) {
    return this.enqueueMany([record]) > 0;
  }

  static enqueueMany(records, existingQueue) {
    const sheet = this.getQueueSheet();
    const queued = existingQueue || this.getQueuedFileIds();
    const rows = [];
    (records || []).forEach(record => {
      const fileId = String(record.fileId || "");
      if (!fileId || queued[fileId]) return;
      rows.push([
        Utilities.getUuid(), fileId, record.fileName, record.mimeType,
        record.categoryId, "PENDING", 0, new Date(), new Date(), ""
      ]);
      queued[fileId] = "PENDING";
    });
    if (rows.length) {
      const firstRow = sheet.getLastRow() + 1;
      sheet.getRange(firstRow, 1, rows.length, AI_QUEUE_HEADERS.length).setValues(rows);
    }
    return rows.length;
  }

  static recoverStaleJobs(timeoutMinutes) {
    const sheet = this.getQueueSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return 0;
    const values = sheet.getRange(2, 1, lastRow - 1, AI_QUEUE_HEADERS.length).getValues();
    const cutoff = Date.now() - Math.max(5, Number(timeoutMinutes) || 20) * 60000;
    let recovered = 0;
    values.forEach((row, index) => {
      if (String(row[5] || "").toUpperCase() !== "PROCESSING") return;
      const updatedAt = row[8] ? new Date(row[8]).getTime() : 0;
      if (updatedAt && updatedAt < cutoff) {
        const attempts = Number(row[6] || 0);
        sheet.getRange(index + 2, 6, 1, 5).setValues([[
          "PENDING", attempts, row[7], new Date(), "Recovered stale PROCESSING job after timeout."
        ]]);
        recovered++;
      }
    });
    return recovered;
  }

  static getPendingJobs(limit) {
    const sheet = this.getQueueSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    const pageSize = 1000;
    const jobs = [];
    for (let startRow = 2; startRow <= lastRow && jobs.length < limit; startRow += pageSize) {
      const count = Math.min(pageSize, lastRow - startRow + 1);
      const values = sheet.getRange(startRow, 1, count, AI_QUEUE_HEADERS.length).getValues();
      values.forEach((row, index) => {
        if (String(row[5] || "").toUpperCase() === "PENDING" && jobs.length < limit) {
          jobs.push({
            rowNumber: startRow + index, jobId: row[0], fileId: row[1], fileName: row[2],
            mimeType: row[3], categoryId: row[4], attempts: Number(row[6] || 0)
          });
        }
      });
    }
    return jobs;
  }

  static updateJob(rowNumber, status, attempts, error) {
    const sheet = this.getQueueSheet();
    sheet.getRange(rowNumber, 6, 1, 5).setValues([[
      status, attempts, sheet.getRange(rowNumber, 8).getValue(), new Date(), error || ""
    ]]);
  }

  static addFeedback(profileId, fileId, feedback, note) {
    this.getFeedbackSheet().appendRow([profileId, fileId, feedback, note || "", new Date()]);
    return { saved: true };
  }

  static searchApproved(query, limit) {
    const sheet = this.getCatalogSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    const values = sheet.getRange(2, 1, lastRow - 1, AI_CATALOG_HEADERS.length).getValues();
    const peopleDirectory = this.getPeopleDirectory();
    const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    const results = [];
    values.forEach(row => {
      if (String(row[9] || "").toUpperCase() !== "APPROVED") return;
      const peopleTags = String(row[22] || "").split(",").map(x => x.trim()).filter(Boolean);
      const peopleNames = peopleTags.map(id => peopleDirectory[id] || id);
      const haystack = [
        row[1], row[3], row[11], row[12], row[13], row[14], row[15],
        row[18], row[19], row[20], peopleTags.join(" "), peopleNames.join(" ")
      ].join(" ").toLowerCase();
      const score = terms.reduce((sum, term) => sum + (haystack.indexOf(term) >= 0 ? 1 : 0), 0);
      if (terms.length === 0 || score > 0) {
        results.push({
          fileId: row[0], fileName: row[1], mimeType: row[2], categoryId: row[3],
          confidence: Number(row[10] || 0), description: row[11],
          tags: this.parseJsonCell(row[12]), scene: row[13], mood: row[14],
          palette: row[15], orientation: row[16],
          peopleCount: row[17] === "" ? null : Number(row[17]),
          suggestedCategories: this.parseJsonCell(row[18]),
          suitableMoments: this.parseJsonCell(row[19]),
          peopleTags: peopleTags,
          peopleNames: peopleNames,
          score: score
        });
      }
    });
    results.sort((a, b) => b.score - a.score || b.confidence - a.confidence);
    return results.slice(0, Math.max(1, Math.min(50, Number(limit) || 10)));
  }

  static getPeopleDirectory() {
    const ss = this.getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIGURATION.ai.peopleSheetName);
    const directory = {};
    if (!sheet || sheet.getLastRow() < 2) return directory;
    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(v => String(v || "").trim());
    const idCol = headers.indexOf("Person ID");
    const nameCol = headers.indexOf("Display Name");
    const enabledCol = headers.indexOf("Enabled");
    if (idCol < 0 || nameCol < 0) throw new Error("People sheet requires Person ID and Display Name headers.");
    values.slice(1).forEach(row => {
      const id = String(row[idCol] || "").trim();
      const name = String(row[nameCol] || "").trim();
      const enabled = enabledCol < 0 || row[enabledCol] === true ||
        String(row[enabledCol] || "").trim().toUpperCase() === "TRUE";
      if (id && name && enabled) directory[id] = name;
    });
    return directory;
  }

  static parseJsonCell(value) {
    try { return JSON.parse(String(value || "[]")); } catch (e) { return []; }
  }
}
