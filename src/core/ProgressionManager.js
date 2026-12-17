export const TOTAL_LEVELS = 10;
export const PROGRESS_STORAGE_KEY = 'magma_astrolabe_progress_v1';

/**
 * Manages campaign progression across all 10 levels with localStorage persistence.
 * Restarting an individual level never alters campaign unlocks or completion records.
 */
export class ProgressionManager {
  /**
   * @param {Storage | null} [storage] Optional storage adapter (defaults to window.localStorage)
   */
  constructor(storage = ProgressionManager._resolveDefaultStorage()) {
    this.storage = storage;
    this.data = this._load();
  }

  static _resolveDefaultStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch {
      // Fall back to in-memory storage if browser blocks localStorage
    }
    return null;
  }

  _defaultData() {
    return {
      highestUnlockedLevel: 1,
      completedLevels: {},
    };
  }

  _load() {
    if (!this.storage) {
      return this._defaultData();
    }
    try {
      const raw = this.storage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) return this._defaultData();
      const parsed = JSON.parse(raw);
      const highest = Number.isFinite(parsed?.highestUnlockedLevel)
        ? Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(parsed.highestUnlockedLevel)))
        : 1;
      const completed =
        parsed?.completedLevels && typeof parsed.completedLevels === 'object'
          ? parsed.completedLevels
          : {};
      return {
        highestUnlockedLevel: highest,
        completedLevels: completed,
      };
    } catch {
      return this._defaultData();
    }
  }

  _save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota / security errors gracefully
    }
  }

  /**
   * @returns {number}
   */
  getHighestUnlockedLevel() {
    return this.data.highestUnlockedLevel;
  }

  /**
   * @param {number} levelId
   * @returns {boolean}
   */
  isUnlocked(levelId) {
    return levelId >= 1 && levelId <= this.data.highestUnlockedLevel;
  }

  /**
   * @param {number} levelId
   * @returns {boolean}
   */
  isCompleted(levelId) {
    return Boolean(this.data.completedLevels[String(levelId)]);
  }

  /**
   * @param {number} levelId
   * @returns {{ completions: number, bestTimeRemaining: number, bestAccuracy: number } | null}
   */
  getRecord(levelId) {
    return this.data.completedLevels[String(levelId)] || null;
  }

  /**
   * Count total unique completed levels out of 10.
   * @returns {number}
   */
  getCompletedCount() {
    let count = 0;
    for (let id = 1; id <= TOTAL_LEVELS; id++) {
      if (this.isCompleted(id)) count++;
    }
    return count;
  }

  /**
   * Record completion of a level, preserve best records, and unlock the next level.
   * @param {number} levelId
   * @param {number} timeRemainingSec
   * @param {number} accuracyPct
   */
  recordCompletion(levelId, timeRemainingSec, accuracyPct) {
    if (levelId < 1 || levelId > TOTAL_LEVELS) return;

    const key = String(levelId);
    const prev = this.data.completedLevels[key];
    const cleanTime = Math.max(0, Number(timeRemainingSec.toFixed(1)));
    const cleanAccuracy = Math.max(0, Math.min(100, Math.round(accuracyPct)));

    this.data.completedLevels[key] = {
      completions: (prev?.completions || 0) + 1,
      bestTimeRemaining: prev ? Math.max(prev.bestTimeRemaining, cleanTime) : cleanTime,
      bestAccuracy: prev ? Math.max(prev.bestAccuracy, cleanAccuracy) : cleanAccuracy,
    };

    if (levelId < TOTAL_LEVELS && this.data.highestUnlockedLevel < levelId + 1) {
      this.data.highestUnlockedLevel = levelId + 1;
    }

    this._save();
  }

  /**
   * Explicitly clear campaign progress (never invoked by level restart).
   */
  resetProgress() {
    this.data = this._defaultData();
    this._save();
  }
}
