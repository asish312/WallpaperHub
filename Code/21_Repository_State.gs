/**
 * -----------------------------------------------------------------------------
 * WallpaperHub
 * -----------------------------------------------------------------------------
 * File        : 21_Repository_State.gs
 * Description : Repository responsible for persisting and retrieving the
 *               application rotation state.
 * Version     : 1.0.0
 * -----------------------------------------------------------------------------
 */

/**
 * Repository for managing the application's persistent state.
 *
 * The state is stored as JSON inside Google Apps Script Script Properties.
 */
class StateRepository {
  /**
   * Loads the current application state.
   * If no state exists yet, a new default state is created, persisted and returned.
   * @returns {RotationState}
   */
  static load(profileId = 'default') {
    const scriptProperties = PropertiesService.getScriptProperties();

    const propertyKey = CONFIGURATION.state.propertyKey + '_' + profileId;

    const serializedState = scriptProperties.getProperty(propertyKey);

    if (!serializedState) {
      const defaultState = new RotationState(CONFIGURATION.rotation.defaultMode, '', {});
      this.save(profileId, defaultState);
      return defaultState;
    }

    const parsedState = JSON.parse(serializedState);

    const state = new RotationState(parsedState.mode, parsedState.activeCategoryId, parsedState.lastPlayed);
    if (Array.isArray(parsedState.recent)) state.recent = parsedState.recent;
    return state;
  }

  /**
   * Saves the supplied rotation state.
   * @param {RotationState} rotationState
   */
  static save(profileId = 'default', rotationState) {
    const scriptProperties = PropertiesService.getScriptProperties();

    const propertyKey = CONFIGURATION.state.propertyKey + '_' + profileId;

    scriptProperties.setProperty(propertyKey, JSON.stringify(rotationState));
  }

  /**
   * Removes the stored application state. Primarily used during development and testing.
   */
  static reset(profileId = 'default') {
    const scriptProperties = PropertiesService.getScriptProperties();

    const propertyKey = CONFIGURATION.state.propertyKey + '_' + profileId;

    scriptProperties.deleteProperty(propertyKey);
  }
}
