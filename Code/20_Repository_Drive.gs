/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * File        : 20_Repository_Drive.gs
 * Description : Repository for reading categories and wallpaper assets.
 * -----------------------------------------------------------------------------
 */
class DriveRepository {
  static getRootFolder() {
    return DriveApp.getFolderById(CONFIGURATION.drive.rootFolderId);
  }

  static getCategoriesFolder() {
    const folders = this.getRootFolder().getFoldersByName(
      CONFIGURATION.drive.categoriesFolderName
    );

    if (!folders.hasNext()) throw new Error('Categories folder not found.');
    return folders.next();
  }

  static getCategories() {
    const iterator = this.getCategoriesFolder().getFolders();
    const categories = [];

    while (iterator.hasNext()) {
      const folder = iterator.next();

      categories.push(
        new Category(
          DriveRepository.createCategoryId(folder.getName()),
          folder.getName(),
          folder.getName(),
          folder.getId()
        )
      );
    }

    categories.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return categories;
  }

  static getCategory(categoryId) {
    const categories = this.getCategories();

    for (const category of categories) {
      if (category.id === categoryId) return category;
    }

    return null;
  }

  static getWallpaperAssets(category) {
    const systemConfig = SettingsRepository.getSystemConfig();
    const cacheEnabled = systemConfig.DRIVE_ASSET_CACHE_ENABLED !== false;
    const cacheKey = "WH_DRIVE_ASSETS_" + category.id;
    const cache = CacheService.getScriptCache();
    if (cacheEnabled) {
      const cached = cache.get(cacheKey);
      if (cached) {
        try { return JSON.parse(cached); } catch (e) {}
      }
    }

    const folders = this.getCategoriesFolder().getFoldersByName(
      category.folderName
    );

    if (!folders.hasNext()) {
      throw new Error('Category folder not found: ' + category.folderName);
    }

    const files = this.getWallpaperFiles(folders.next());
    const assets = [];

    for (const file of files) {
      assets.push(
        new WallpaperAsset(
          file.getId(),
          file.getName(),
          category.id,
          'https://drive.google.com/uc?export=download&id=' + file.getId(),
          file.getDateCreated(),
          file.getLastUpdated()
        )
      );
    }

    assets.sort((a, b) => a.fileName.localeCompare(b.fileName));
    if (cacheEnabled) {
      const ttl = Math.max(60, Math.min(21600, Number(systemConfig.DRIVE_ASSET_CACHE_TTL_SECONDS) || 300));
      try { cache.put(cacheKey, JSON.stringify(assets), ttl); } catch (e) {
        // Oversized category indexes are returned uncached; rotation still works.
      }
    }
    return assets;
  }

  static clearAssetCache(categoryId) {
    const cache = CacheService.getScriptCache();
    if (categoryId) cache.remove("WH_DRIVE_ASSETS_" + categoryId);
    else {
      this.getCategories().forEach(category => cache.remove("WH_DRIVE_ASSETS_" + category.id));
    }
  }

  static getWallpaperFiles(categoryFolder) {
    const pendingFolders = [categoryFolder];
    const imageFiles = [];

    while (pendingFolders.length > 0) {
      const folder = pendingFolders.pop();
      const files = folder.getFiles();

      while (files.hasNext()) {
        const file = files.next();

        if (
          file
            .getMimeType()
            .toLowerCase()
            .startsWith('image/')
        ) {
          imageFiles.push(file);
        }
      }

      const childFolders = folder.getFolders();

      while (childFolders.hasNext()) {
        pendingFolders.push(childFolders.next());
      }
    }

    return imageFiles;
  }

  static createCategoryId(folderName) {
    return folderName.trim().toLowerCase().replace(/\s+/g, '_');
  }
}
