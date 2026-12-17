import { loadLevelDefinition } from './LevelRegistry.js';

/**
 * Shared level constants and loader delegating to all 10 campaign chambers.
 * Logical coordinate space: 1280 x 720.
 */
export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;

export function getLevelData(levelId) {
  return loadLevelDefinition(levelId);
}

export function createInitialLevelData() {
  return loadLevelDefinition(1);
}
