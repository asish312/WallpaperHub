/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 40_ResponseBuilder.gs
 * Description : Builds standardized JSON responses using a global expression
 *               to bypass Apps Script's V8 ghost-cache bug.
 * Version     : 1.0.1
 * -----------------------------------------------------------------------------
 */

// Using a standard object literal to bypass the class declaration collision
this.ResponseBuilder = {
  /**
   * Returns a successful JSON response.
   * @param {Object} data
   * @returns {TextOutput}
   */
  success: function (data) {
    return ContentService.createTextOutput(
      JSON.stringify({
        success: true,
        application: CONFIGURATION.application.name,
        version: CONFIGURATION.application.version,
        timestamp: new Date().toISOString(),
        data: data,
        errors: []
      })
    ).setMimeType(ContentService.MimeType.JSON);
  },

  /**
   * Returns an error JSON response.
   * @param {string} message
   * @returns {TextOutput}
   */
  error: function (message) {
    return ContentService.createTextOutput(
      JSON.stringify({
        success: false,
        application: CONFIGURATION.application.name,
        version: CONFIGURATION.application.version,
        timestamp: new Date().toISOString(),
        data: null,
        errors: [
          {
            message: message
          }
        ]
      })
    ).setMimeType(ContentService.MimeType.JSON);
  }
};
