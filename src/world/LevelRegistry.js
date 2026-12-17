import { createLevel01 } from './levels/level01.js';
import { createLevel02 } from './levels/level02.js';
import { createLevel03 } from './levels/level03.js';
import { createLevel04 } from './levels/level04.js';
import { createLevel05 } from './levels/level05.js';
import { createLevel06 } from './levels/level06.js';
import { createLevel07 } from './levels/level07.js';
import { createLevel08 } from './levels/level08.js';
import { createLevel09 } from './levels/level09.js';
import { createLevel10 } from './levels/level10.js';

const LEVEL_FACTORIES = [
  createLevel01,
  createLevel02,
  createLevel03,
  createLevel04,
  createLevel05,
  createLevel06,
  createLevel07,
  createLevel08,
  createLevel09,
  createLevel10,
];

/**
 * Retrieve a fresh deterministic level configuration for levels 1..10.
 * @param {number} levelId
 * @returns {object | null}
 */
export function loadLevelDefinition(levelId) {
  const index = Math.floor(levelId) - 1;
  if (index < 0 || index >= LEVEL_FACTORIES.length) {
    return null;
  }
  return LEVEL_FACTORIES[index]();
}
