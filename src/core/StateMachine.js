/**
 * Complete finite state constants for Magma Astrolabe.
 */
export const GameState = Object.freeze({
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  ASTROLABE_ACTIVE: 'ASTROLABE_ACTIVE',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  DEFEAT: 'DEFEAT',
  VICTORY: 'VICTORY',
});

/**
 * Lightweight deterministic state machine with transition notifications.
 */
export class StateMachine {
  /**
   * @param {string} initialState
   */
  constructor(initialState = GameState.MENU) {
    this.current = initialState;
    this.previous = null;
    this._listeners = new Set();
  }

  /**
   * Subscribe to state transition notifications.
   * @param {(next: string, prev: string) => void} callback
   * @returns {() => void} Unsubscribe function
   */
  onChange(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  /**
   * Transition to a new state if different from current.
   * @param {string} nextState
   * @returns {boolean} True if state changed
   */
  setState(nextState) {
    if (nextState === this.current) {
      return false;
    }
    this.previous = this.current;
    this.current = nextState;
    for (const listener of this._listeners) {
      listener(this.current, this.previous);
    }
    return true;
  }

  /**
   * Convenience check for active state.
   * @param {string} state
   * @returns {boolean}
   */
  is(state) {
    return this.current === state;
  }
}
