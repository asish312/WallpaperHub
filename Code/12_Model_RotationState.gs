/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 12_Model_RotationState.gs
 * Description : Represents the runtime rotation state.
 * Version     : 1.0.0
 * -----------------------------------------------------------------------------
 */

/**
 * Represents the persistent runtime state of WallpaperHub.
 *
 * The state is stored in Google Apps Script PropertiesService.
 */
class RotationState {
  /**
   * Creates a RotationState instance.
   * @param {string} mode Current rotation mode.
   * @param {string} activeCategoryId Currently selected category.
   * @param {Object<string, string>} lastPlayed Maps categoryId -> last file ID.
   */
  constructor(mode, activeCategoryId, lastPlayed) {
    this.mode = mode;
    this.activeCategoryId = activeCategoryId;
    this.lastPlayed = lastPlayed || {};
  }
}
