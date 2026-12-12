/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 22_Repository_Settings.gs
 * Description : Reads WallpaperHub configuration from Google Sheets.
 *
 * Responsibilities
 * ----------------
 * - Open the configuration spreadsheet.
 * - Read profile configuration.
 * - Read category configuration.
 * - Resolve today's configured category.
 *
 * This repository NEVER performs business logic.
 * -----------------------------------------------------------------------------
 */

class SettingsRepository {

  /**
   * Returns the WallpaperHub configuration spreadsheet.
   *
   * @returns {Spreadsheet}
   */
  static getSpreadsheetId() {
    return String(PropertiesService.getScriptProperties().getProperty("WH_CONFIG_SPREADSHEET_ID") || CONFIGURATION.settings.configurationSpreadsheetId || "").trim();
  }

  static getSpreadsheet() {
    return SpreadsheetApp.openById(this.getSpreadsheetId());
  }

  /**
   * Returns the Profiles worksheet.
   *
   * @returns {Sheet}
   */
  static getProfilesSheet() {
    return this.getSpreadsheet().getSheetByName(CONFIGURATION.settings.profilesSheetName);
  }

  /**
   * Returns the Categories worksheet.
   *
   * @returns {Sheet}
   */
  static getCategoriesSheet() {
    return this.getSpreadsheet().getSheetByName(CONFIGURATION.settings.categoriesSheetName);
  }

  /**
   * Returns a profile configuration.
   *
   * @param {string} profileId
   * @returns {Object}
   */
  static getProfile(profileId) {
    const profilesSheet = this.getProfilesSheet();
    if (!profilesSheet) throw new Error('Profiles sheet not found.');
    const rows = profilesSheet.getDataRange().getValues();

    if (rows.length <= 1) {
      throw new Error('Profiles sheet is empty.');
    }

    const headers = rows[0].map(whText);
    const key = headers.indexOf("Profile");
    if (key < 0 || !headers.includes("Enabled") || new Set(headers).size !== headers.length) throw Error("Invalid Profiles headers.");
    const matches = rows.slice(1).filter(row => whText(row[key]) === profileId);
    if (matches.length !== 1) throw Error(matches.length ? "Duplicate profile ID." : "Profile not found.");
    const profile = Object.fromEntries(headers.map((h,i)=>[h,matches[0][i]]));
    if (!whBool(profile.Enabled)) throw Error("Profile is disabled.");
    return profile;
  }

  /**
   * Returns today's configured category.
   *
   * Resolution order:
   *
   * 1. Monday...Sunday column
   * 2. DEFAULT keyword
   * 3. Default Category
   *
   * @param {string} profileId
   * @returns {string}
   */
  static getTodayCategory(profileId) {
    const profile = this.getProfile(profileId);
    const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const today = weekdays[new Date().getDay()];
    const configuredCategory = String(profile[today] || "").trim();
    if (configuredCategory.toUpperCase() === "OFF") return "OFF";
    if (!configuredCategory || configuredCategory.toUpperCase() === "DEFAULT") {
      return String(profile["Default Category"] || "").trim();
    }
    return configuredCategory;
  }

  /**
   * Returns TRUE if the category exists and is enabled.
   *
   * @param {string} categoryId
   * @returns {boolean}
   */
  static isCategoryEnabled(categoryId) {
    const categoriesSheet = this.getCategoriesSheet();
    if (!categoriesSheet) throw new Error('Categories sheet not found.');
    const rows = categoriesSheet.getDataRange().getValues();

    if (rows.length <= 1) {
      return false;
    }

    const headers = rows[0];

    for (let row = 1; row < rows.length; row++) {
      const category = {};

      headers.forEach((header, index) => {
        category[header] = rows[row][index];
      });

      if (category['Category ID'] === categoryId) {
        return category['Enabled'] === true || String(category['Enabled'] || '').trim().toUpperCase() === 'TRUE';
      }
    }

    return false;
  }


  /**
   * Read dynamic feature flags from SystemConfig, merging safe defaults.
   * The one-minute cache limits Spreadsheet reads but allows flag changes to
   * propagate quickly. Secrets are never read from this sheet.
   */
  static getSystemConfig(fresh = false) {
    const cache = CacheService.getScriptCache();
    const cacheKey = "WH_SYSTEM_CONFIG_V2_" + this.getSpreadsheetId();
    const cached = fresh ? null : cache.get(cacheKey);
    if (cached) {
      try { return JSON.parse(cached); } catch (e) {}
    }

    const config = Object.create(null), types = Object.create(null);
    WallpaperAIService.getDefaultConfigRows().forEach(row => {
      types[String(row[0])] = row[2];
      config[String(row[0])] = this.parseSystemConfigValue(row[1], row[2]);
    });

    const sheet = this.getSpreadsheet().getSheetByName(CONFIGURATION.ai.systemConfigSheetName);
    if (sheet && sheet.getLastRow() > 1) {
      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(v => String(v || "").trim());
      const keyCol = headers.indexOf("Key");
      const valueCol = headers.indexOf("Value");
      const typeCol = headers.indexOf("Type");
      if (keyCol < 0 || valueCol < 0) throw new Error("SystemConfig requires Key and Value headers.");

      const seen = new Set();
      for (let r = 1; r < values.length; r++) {
        const key = String(values[r][keyCol] || "").trim();
        if (!key) continue;
        if (seen.has(key)) throw Error("Duplicate SystemConfig key: " + key);
        seen.add(key);
        const type = typeCol >= 0 ? whText(values[r][typeCol]).toUpperCase() : "";
        if (!Object.prototype.hasOwnProperty.call(types,key)) continue; // Unknown settings have no runtime effect.
        if (type && type !== types[key]) throw Error("Invalid SystemConfig type: " + key);
        const raw = values[r][valueCol];
        if (raw === "" || raw === null) continue; // Blank means use documented default.
        if (types[key] === "BOOLEAN" && !["TRUE","FALSE"].includes(String(raw).trim().toUpperCase())) throw Error("Invalid Boolean setting: " + key);
        if (types[key] === "NUMBER" && !Number.isFinite(Number(raw))) throw Error("Invalid numeric setting: " + key);
        config[key] = this.parseSystemConfigValue(raw, types[key]);
      }
    }

    cache.put(cacheKey, JSON.stringify(config), 60);
    return config;
  }

  static parseSystemConfigValue(value, type) {
    const kind = String(type || "STRING").toUpperCase();
    if (kind === "BOOLEAN") {
      return value === true || String(value || "").trim().toUpperCase() === "TRUE";
    }
    if (kind === "NUMBER") {
      const parsed = Number(value);
      return isFinite(parsed) ? parsed : 0;
    }
    return String(value === null || value === undefined ? "" : value).trim();
  }

  static clearSystemConfigCache() {
    CacheService.getScriptCache().remove("WH_SYSTEM_CONFIG_V2_" + this.getSpreadsheetId());
  }

}