/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 00_Bootstrap.gs
 * Description : Bootstrap and development test entry points.
 * Version     : 1.0.0
 * -----------------------------------------------------------------------------
 */

/**
 * Tests whether the configuration has been loaded correctly.
 */
/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * End-to-End Backend Test
 * -----------------------------------------------------------------------------
 *
 * This validates the complete backend without using the Web API.
 *
 * Expected Flow
 *
 * Reset State
 *      ↓
 * Discover Categories
 *      ↓
 * Select Nature Photography
 *      ↓
 * Save State
 *      ↓
 * Get Next Wallpaper
 *      ↓
 * Save State
 *      ↓
 * Get Next Wallpaper Again
 *      ↓
 * Verify Rotation
 *
 */
/**
 * End-to-end backend validation for WallpaperHub.
 * This function runs a sequence of operations against the services
 * to ensure end-to-end functionality without using the web API.
 */
function testBackend() {
  const profileId = 'baba_iphone';

  Logger.log('==================================================');
  Logger.log('WallpaperHub Backend Validation');
  Logger.log('==================================================');

  //----------------------------------------------------------
  // STEP 1 : Load Profile
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 1 : Load Profile');

  const profile = SettingsRepository.getProfile(profileId);
  Logger.log(profile);

  //----------------------------------------------------------
  // STEP 2 : Resolve Category
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 2 : Resolve Category');

  const category = CategoryResolver.resolve(profileId);
  Logger.log(category);

  //----------------------------------------------------------
  // STEP 3 : First Wallpaper
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 3 : First Wallpaper');

  let wallpaper = RotationService.getNextWallpaper(profileId, category);

  Logger.log('Category : ' + category.displayName);
  Logger.log('Name     : ' + wallpaper.fileName);
  Logger.log('Id       : ' + wallpaper.id);

  //----------------------------------------------------------
  // STEP 4 : Second Wallpaper
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 4 : Second Wallpaper');

  wallpaper = RotationService.getNextWallpaper(profileId, category);

  Logger.log('Category : ' + category.displayName);
  Logger.log('Name     : ' + wallpaper.fileName);
  Logger.log('Id       : ' + wallpaper.id);

  //----------------------------------------------------------
  // STEP 5 : Temporary Override
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 5 : Temporary Override');

  const overrideCategory = CategoryResolver.resolve(profileId, 'travel');

  wallpaper = RotationService.getNextWallpaper(profileId, overrideCategory);

  Logger.log('Category : ' + overrideCategory.displayName);
  Logger.log('Name     : ' + wallpaper.fileName);

  //----------------------------------------------------------
  // STEP 6 : Configuration Restored
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 6 : Configuration Restored');

  const restoredCategory = CategoryResolver.resolve(profileId);
  Logger.log('Resolved Category : ' + restoredCategory.displayName);

  //----------------------------------------------------------
  // STEP 7 : Rotation State
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 7 : Rotation State');

  Logger.log(JSON.stringify(StateRepository.load(profileId), null, 2));

  //----------------------------------------------------------
  // STEP 8 : Enabled Categories
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 8 : Enabled Categories');

  CategoryService.getCategories().forEach((category) => {
    Logger.log(
      category.displayName + ' : ' + SettingsRepository.isCategoryEnabled(category.id)
    );
  });

  //----------------------------------------------------------
  // STEP 9 : API URL
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('STEP 9 : API URL');

  Logger.log('GET /exec?action=next&profileId=' + profileId);

  //----------------------------------------------------------
  // COMPLETE
  //----------------------------------------------------------
  Logger.log('');
  Logger.log('==================================================');
  Logger.log('Backend Validation Successful');
  Logger.log('==================================================');
}

/**
 * Quick tests for the SettingsRepository methods.
 */
function testSettingsRepository() {
  Logger.log('===== PROFILE =====');
  Logger.log(SettingsRepository.getProfile('rocky_iphone'));

  Logger.log('===== TODAY CATEGORY =====');
  Logger.log(SettingsRepository.getTodayCategory('rocky_iphone'));

  Logger.log('===== ENABLED =====');
  Logger.log(SettingsRepository.isCategoryEnabled('nature_photography'));
}

/**
 * Tests for CategoryResolver behavior (default and override cases).
 */
function testCategoryResolver() {
  Logger.log('===== Sheet =====');
  Logger.log(CategoryResolver.resolve('rocky_iphone'));

  Logger.log('===== Override =====');
  Logger.log(CategoryResolver.resolve('rocky_iphone', 'travel'));
}

/**
 * Tests Drive repository wallpaper discovery, including nested category folders.
 */
function testDriveRepository() {
  const categories = DriveRepository.getCategories();

  Logger.log('===== Drive Repository Categories =====');
  categories.forEach((category) => {
    Logger.log(category.displayName + ' (' + category.folderName + ')');
  });

  const category =
    DriveRepository.getCategory('spiritual') ||
    (categories.length > 0 ? categories[0] : null);

  if (!category) {
    Logger.log('No categories available to test.');
    return;
  }

  Logger.log('===== Wallpaper Assets for ' + category.displayName + ' =====');
  const assets = DriveRepository.getWallpaperAssets(category);
  Logger.log('Asset count: ' + assets.length);

  assets.forEach((asset) => {
    Logger.log(asset.fileName + ' | ' + asset.downloadUrl);
  });
}





/** One-time AI schema setup. All AI and agent flags are seeded disabled. */
function WALLPAPERHUB_INITIALIZE_AI() {
  return WallpaperAIService.initialize();
}

/** Scan Drive and enqueue eligible images. Does not call an AI provider. */
function WALLPAPERHUB_ENQUEUE_AI_INDEX() {
  return WallpaperAIService.enqueueLibraryIndex();
}

/** Process one bounded, configurable image-analysis batch. */
function WALLPAPERHUB_PROCESS_AI_QUEUE() {
  return WallpaperAIService.processQueue();
}


/** Clear cached Drive asset listings after a large library reorganisation. */
function WALLPAPERHUB_CLEAR_DRIVE_ASSET_CACHE() {
  DriveRepository.clearAssetCache();
  return { success: true };
}
