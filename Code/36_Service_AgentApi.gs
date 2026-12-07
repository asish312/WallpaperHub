/**
 * Authenticated agent-facing API facade.
 * This is a transport-neutral capability layer suitable for REST clients and
 * a separately hosted MCP adapter. Existing iOS Shortcut endpoints stay intact.
 */
class WallpaperAgentApi {
  static getCapabilities() {
    return {
      application: CONFIGURATION.application.name,
      apiVersion: "1",
      transports: ["REST"],
      legacyActions: ["next", "categories", "status"],
      agentActions: [
        "capabilities", "aiStatus", "searchWallpapers", "previewWallpaper",
        "reserveWallpaper", "confirmWallpaperApplied",
        "indexLibrary", "processAiQueue", "recordFeedback"
      ],
      features: WallpaperAIService.getStatus()
    };
  }

  static authorize(payload) {
    const config = WallpaperAIService.getConfig();
    if (config.AGENT_API_ENABLED !== true) throw new Error("Agent API is disabled in SystemConfig.");
    const expected = PropertiesService.getScriptProperties().getProperty("WALLPAPERHUB_AGENT_API_TOKEN");
    if (!expected) throw new Error("Set WALLPAPERHUB_AGENT_API_TOKEN in Script Properties before enabling agent access.");
    const supplied = String(payload.apiToken || "");
    if (!supplied || supplied !== expected) throw new Error("Unauthorized agent request.");
  }

  static dispatch(payload) {
    const request = payload || {};
    this.authorize(request);
    const action = String(request.action || "").trim();

    switch (action) {
      case "aiStatus":
        return WallpaperAIService.getStatus();

      case "capabilities":
        return this.getCapabilities();

      case "searchWallpapers": {
        const results = WallpaperAIService.search(request.query, request.limit);
        return { results: results, count: results.length };
      }

      case "previewWallpaper":
        return WallpaperAIService.getPreview(String(request.fileId || ""));

      case "reserveWallpaper":
        return WallpaperAIService.reserveWallpaper(request);

      case "confirmWallpaperApplied":
        return WallpaperAIService.confirmWallpaperApplied(request);

      case "indexLibrary": {
        const config = WallpaperAIService.getConfig();
        if (config.AGENT_WRITE_ENABLED !== true) throw new Error("Agent write operations are disabled.");
        return WallpaperAIService.enqueueLibraryIndex();
      }

      case "processAiQueue": {
        const config = WallpaperAIService.getConfig();
        if (config.AGENT_WRITE_ENABLED !== true) throw new Error("Agent write operations are disabled.");
        return WallpaperAIService.processQueue();
      }

      case "recordFeedback":
        return WallpaperAIService.recordFeedback(request);

      default:
        throw new Error("Unknown agent action: " + action);
    }
  }
}
