/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * File        : 20_Repository_Drive.gs
 * Description : Repository for reading categories and wallpaper assets.
 * -----------------------------------------------------------------------------
 */
class DriveRepository {
  static getRootFolder() {
    const id = PropertiesService.getScriptProperties().getProperty("WH_DRIVE_ROOT_FOLDER_ID") || CONFIGURATION.drive.rootFolderId;
    return DriveApp.getFolderById(String(id).trim());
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
    const configured = WallpaperSmart.categoryRows();
    const mapped = configured.filter(r => whText(r["Drive Folder ID"]));
    const ids = mapped.map(r => whText(r["Category ID"]));
    const folderIds = mapped.map(r => whText(r["Drive Folder ID"]));
    if (ids.some(id=>!id)||new Set(ids).size!==ids.length||new Set(folderIds).size!==folderIds.length) throw Error("Duplicate or invalid configured category mappings.");

    while (iterator.hasNext()) {
      const folder = iterator.next();

      const row=mapped.find(r=>whText(r["Drive Folder ID"])===folder.getId());
      const id=row?whText(row["Category ID"]):DriveRepository.createCategoryId(folder.getName());
      if(!row&&ids.includes(id))continue;
      categories.push(
        new Category(
          id,
          row&&whText(row["Display Name"])?whText(row["Display Name"]):folder.getName(),
          folder.getName(),
          folder.getId()
        )
      );
    }

    if(new Set(categories.map(c=>c.id)).size!==categories.length)throw Error("Duplicate discovered category IDs.");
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

  static getWallpaperAssets(category, fresh = false) {
    const systemConfig = SettingsRepository.getSystemConfig();
    const cacheEnabled = systemConfig.DRIVE_ASSET_CACHE_ENABLED !== false;
    const cacheKey = "WH_DRIVE_ASSETS_V2_" + category.folderId + "_" + category.id;
    const cache = CacheService.getScriptCache();
    if (cacheEnabled && !fresh) {
      const cached = cache.get(cacheKey);
      if (cached) {
        try { return JSON.parse(cached); } catch (e) {}
      }
    }

    const folders = this.getCategoriesFolder().getFolders();
    let folder=null;
    while(folders.hasNext()){const candidate=folders.next();if(candidate.getId()===category.folderId){folder=candidate;break;}}
    if(!folder)throw Error("Category folder is not in the configured library.");
    const files = this.getWallpaperFiles(folder);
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
    this.getCategories().filter(c=>!categoryId||c.id===categoryId).forEach(c=>cache.remove("WH_DRIVE_ASSETS_V2_"+c.folderId+"_"+c.id));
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
