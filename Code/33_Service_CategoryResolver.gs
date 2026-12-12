/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 33_Service_CategoryResolver.gs
 * Description : Resolves the wallpaper category for a request.
 *
 * Resolution Order
 * ----------------
 * 1. API category override (must exist and contain wallpapers)
 * 2. Today's configured category
 * 3. Default category
 * 4. First enabled category containing wallpapers
 * -----------------------------------------------------------------------------
 */

class CategoryResolver {

  static resolve(profileId, requestedCategoryId = null) {

    //---------------------------------------------------------
    // Manual Override
    //---------------------------------------------------------

    SettingsRepository.getProfile(profileId);
    if (requestedCategoryId) {

      const category = this.getValidCategory(requestedCategoryId, profileId);

      if (!this.hasWallpapers(category)) {
        throw new Error(
          "Category '" +
          requestedCategoryId +
          "' does not contain any wallpapers."
        );
      }

      return category;

    }

    //---------------------------------------------------------
    // Configuration
    //---------------------------------------------------------

    const profile =
      SettingsRepository.getProfile(profileId);

    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const today = weekdays[new Date().getDay()];

    //---------------------------------------------------------
    // Today's Category
    //---------------------------------------------------------

    //---------------------------------------------------------
    // Today's Category
    //---------------------------------------------------------

    const rawCategoryId = String(profile[today] || '').trim();
    const categoryId = rawCategoryId.toUpperCase();

    if (categoryId === "OFF") {
      return null;
    }

    if (
      categoryId &&
      categoryId !== "DEFAULT"
    ) {

      const category =
        this.tryCategory(rawCategoryId, profileId);

      if (category) {
        return category;
      }

    }

    //---------------------------------------------------------
    // Default Category
    //---------------------------------------------------------

    const defaultCategory = this.tryCategory(profile['Default Category'], profileId);
    if (defaultCategory) return defaultCategory;

    //---------------------------------------------------------
    // First Available Category
    //---------------------------------------------------------

    const fallback = this.findFirstAvailableCategory(profileId);
    if (fallback) return fallback;

    throw new Error(
      "No wallpapers available in any enabled category."
    );

  }

  /**
   * Returns category if valid and contains wallpapers.
   */
  static tryCategory(categoryId, profileId) {

    if (!categoryId) {
      return null;
    }

    if (!(profileId ? WallpaperSmart.categoryAllowed(categoryId, profileId) : SettingsRepository.isCategoryEnabled(categoryId))) {
      return null;
    }

    const category =
      DriveRepository.getCategory(categoryId);

    if (!category) {
      return null;
    }

    if (!this.hasWallpapers(category)) {
      return null;
    }

    return category;

  }

  /**
   * Returns first enabled category containing wallpapers.
   */
  static findFirstAvailableCategory(profileId) {

    const categories =
      CategoryService.getCategories();

    for (const category of categories) {

      if (!(profileId ? WallpaperSmart.categoryAllowed(category.id, profileId) : SettingsRepository.isCategoryEnabled(category.id))) {
        continue;
      }

      if (this.hasWallpapers(category)) {
        return category;
      }

    }

    return null;

  }

  /**
   * Returns TRUE if category has at least one wallpaper.
   */
  static hasWallpapers(category) {

    return (
      DriveRepository.getWallpaperAssets(category).length > 0
    );

  }

  /**
   * Validates category exists and is enabled.
   */
  static getValidCategory(categoryId, profileId) {

    if (!(profileId ? WallpaperSmart.categoryAllowed(categoryId, profileId) : SettingsRepository.isCategoryEnabled(categoryId))) {
      throw new Error(
        "Category '" +
        categoryId +
        "' is disabled."
      );
    }

    const category =
      DriveRepository.getCategory(categoryId);

    if (!category) {
      throw new Error(
        "Category '" +
        categoryId +
        "' does not exist."
      );
    }

    return category;

  }

}