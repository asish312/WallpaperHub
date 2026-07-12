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
  static getSpreadsheet() {
    return SpreadsheetApp.openById(CONFIGURATION.settings.configurationSpreadsheetId);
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
    const rows = this.getProfilesSheet().getDataRange().getValues();

    if (rows.length <= 1) {
      throw new Error('Profiles sheet is empty.');
    }

    const headers = rows[0];

    for (let row = 1; row < rows.length; row++) {
      const profile = {};

      headers.forEach((header, index) => {
        profile[header] = rows[row][index];
      });

      if (profile['Profile'] === profileId) {
        if (!profile['Enabled']) {
          throw new Error("Profile '" + profileId + "' is disabled.");
        }

        return profile;
      }
    }

    throw new Error("Profile '" + profileId + "' not found.");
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
    if (String(category).toUpperCase() === "OFF") {
    return "OFF";
}

    const profile =
      this.getProfile(profileId);

    const weekdays = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday"
    ];

    const today =
      weekdays[new Date().getDay()];

    let category =
      profile[today];

    if (
      !category ||
      String(category).trim() === "" ||
      String(category).toUpperCase() === "DEFAULT"
    ) {

      category =
        profile["Default Category"];

    }

    return String(category).trim();
  }

  /**
   * Returns TRUE if the category exists and is enabled.
   *
   * @param {string} categoryId
   * @returns {boolean}
   */
  static isCategoryEnabled(categoryId) {
    const rows = this.getCategoriesSheet().getDataRange().getValues();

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
        return Boolean(category['Enabled']);
      }
    }

    return false;
  }

}