/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 01_Configuration.gs
 * Description : Centralized application configuration.
 * Version     : 1.0.0
 * -----------------------------------------------------------------------------
 */

/**
 * Global application configuration.
 *
 * Every configurable value used by the application must live here.
 * No other file should hardcode folder names, property names or
 * application metadata.
 */
const CONFIGURATION = Object.freeze({
  application: {
    name: 'WallpaperHub',
    version: '1.0.0'
  },

  settings: {
    configurationSpreadsheetId: 'XXXXXXXX',
    profilesSheetName: 'Profiles',
    categoriesSheetName: 'Categories'
  },

  drive: {
    rootFolderId: 'XXX',
    categoriesFolderName: 'Categories',
    inboxFolderName: 'Inbox',
    archiveFolderName: 'Archive',
    rootFolderName: 'Wallpaper Library'
  },

  rotation: {
    defaultMode: 'MANUAL',
    sortStrategy: 'NAME',
    wrapAround: true
  },

  state: {
    propertyKey: 'ROTATION_STATE'
  },

  api: {
    defaultAction: 'next'
  },
  ai: {
    systemConfigSheetName: 'SystemConfig',
    jobQueueSheetName: 'AI_Job_Queue',
    assetCatalogSheetName: 'AI_Asset_Catalog',
    feedbackSheetName: 'AI_Feedback',
    peopleSheetName: 'People'
  }
});
