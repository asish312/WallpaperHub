/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 10_Model_Category.gs
 * Description : Represents a wallpaper category.
 * Version     : 1.0.0
 * -----------------------------------------------------------------------------
 */

/**
 * Represents a wallpaper category.
 *
 * A category corresponds to one folder inside:
 *
 * Wallpaper Library/
 *     Categories/
 *
 * Example:
 *
 * id           : nature
 * displayName  : Nature Photography
 * folderName   : Nature Photography
 */
class Category {
  constructor(id, displayName, folderName, folderId = null) {
    this.id = id;
    this.displayName = displayName;
    this.folderName = folderName;
    this.folderId = folderId;
  }
}
