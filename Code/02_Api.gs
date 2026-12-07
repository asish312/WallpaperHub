function doGet(e) {
  try {
    const action =
      (e && e.parameter && e.parameter.action) ||
      CONFIGURATION.api.defaultAction;

    const profileId =
      (e && e.parameter && e.parameter.profileId) ||
      'default';

    const categoryId =
      (e && e.parameter && e.parameter.categoryId) ||
      null;

    switch (action) {
      case 'next': {
        const category = CategoryResolver.resolve(profileId, categoryId);

        // Skip today's wallpaper rotation
        if (category === null) {
          return ResponseBuilder.success({
            skip: true,
            reason: 'Wallpaper rotation disabled for today.'
          });
        }

        return ResponseBuilder.success(
          RotationService.getNextWallpaper(profileId, category)
        );
      }

      case 'categories':
        return ResponseBuilder.success(CategoryService.getCategories());

      case 'status':
        return ResponseBuilder.success(StateRepository.load(profileId));

      default:
        return ResponseBuilder.error('Unknown action.');
    }
  } catch (exception) {
    return ResponseBuilder.error(exception.message);
  }
}

function doPost(e) {
  const rawBody = e && e.postData && e.postData.contents;
  if (!rawBody) return doGet(e);

  const contentType = String(e.postData.type || "").toLowerCase();
  if (contentType && contentType.indexOf("application/json") !== 0) return doGet(e);

  try {
    const payload = JSON.parse(rawBody);
    const agentActions = [
      "capabilities", "aiStatus", "searchWallpapers", "previewWallpaper",
      "reserveWallpaper", "confirmWallpaperApplied", "recordFeedback",
      "indexLibrary", "processAiQueue"
    ];
    if (agentActions.indexOf(String(payload.action || "")) < 0) {
      const parameters = Object.assign({}, (e && e.parameter) || {}, payload);
      return doGet({ parameter: parameters });
    }
    const result = WallpaperAgentApi.dispatch(payload);
    return ResponseBuilder.success(result);
  } catch (exception) {
    return ResponseBuilder.error(exception.message);
  }
}
