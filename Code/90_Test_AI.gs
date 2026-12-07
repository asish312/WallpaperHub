/**
 * Offline checks for AI defaults and provider output parsing.
 * These tests do not call external providers or read personal Drive images.
 */
function testWallpaperAIConfiguration() {
  const rows = WallpaperAIService.getDefaultConfigRows();
  const config = {};
  rows.forEach(row => { config[row[0]] = SettingsRepository.parseSystemConfigValue(row[1], row[2]); });

  ["AI_ENABLED", "AI_IMAGE_ANALYSIS_ENABLED", "AI_EXTERNAL_PROCESSING_CONSENT",
   "AI_AUTO_APPROVE_METADATA", "AI_SEARCH_ENABLED", "AI_SELECTION_ENABLED",
   "AGENT_API_ENABLED", "AGENT_WRITE_ENABLED"].forEach(key => {
    if (config[key] !== false) throw new Error(key + " must default to FALSE.");
  });

  if (config.AGENT_REQUIRE_CONFIRMATION !== true) {
    throw new Error("Agent confirmation must default to TRUE.");
  }

  const providers = AIProviderFactory.supportedProviders();
  ["GEMINI", "OPENAI", "ANTHROPIC"].forEach(provider => {
    if (providers.indexOf(provider) < 0) throw new Error("Missing provider adapter: " + provider);
  });

  return { success: true, providerAdapters: providers, flags: rows.length };
}

function testWallpaperAIJsonParser() {
  const parsed = AIProviderFactory.extractJsonText(' ```json\n{"description":"misty lake","confidence":0.9}\n``` ');
  if (parsed.description !== "misty lake" || parsed.confidence !== 0.9) {
    throw new Error("AI JSON output parser did not produce expected structured data.");
  }

  let invalidRejected = false;
  try { AIProviderFactory.extractJsonText("not json"); } catch (e) { invalidRejected = true; }
  if (!invalidRejected) throw new Error("AI JSON parser accepted invalid output.");
  return { success: true };
}
