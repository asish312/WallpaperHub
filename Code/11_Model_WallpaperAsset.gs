/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 11_Model_WallpaperAsset.gs
 * Description : Represents a wallpaper asset stored in Google Drive.
 * Version     : 1.0.0
 * -----------------------------------------------------------------------------
 */

/**
 * Represents a wallpaper asset.
 *
 * A wallpaper asset corresponds to one image file inside a category folder.
 */
class WallpaperAsset {
  /**
   * Creates a WallpaperAsset instance.
   * @param {string} id Google Drive File ID.
   * @param {string} fileName Original file name.
   * @param {string} categoryId Internal category identifier.
   * @param {string} downloadUrl Direct download URL.
   * @param {Date} createdDate File creation date.
   * @param {Date} modifiedDate File last modified date.
   */
  constructor(id, fileName, categoryId, downloadUrl, createdDate, modifiedDate) {
    this.id = id;
    this.fileName = fileName;
    this.categoryId = categoryId;
    this.downloadUrl = downloadUrl;
    this.createdDate = createdDate;
    this.modifiedDate = modifiedDate;
  }
}
