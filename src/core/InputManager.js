/**
 * Unified keyboard and canvas-scaled pointer input manager.
 * Maps browser pointer events directly into the logical 1280x720 coordinate space.
 */
export class InputManager {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {number} logicalWidth
   * @param {number} logicalHeight
   */
  constructor(canvas, logicalWidth = 1280, logicalHeight = 720) {
    this.canvas = canvas;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;

    this.keysDown = new Set();
    this.keysPressed = new Set();

    this.mouse = {
      x: logicalWidth * 0.5,
      y: logicalHeight * 0.5,
      isDown: false,
      justPressed: false,
      justReleased: false,
      wheelDelta: 0,
      inside: false,
    };

    this._bindEvents();
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keysDown.has(code)) {
        this.keysPressed.add(code);
      }
      this.keysDown.add(code);
    };

    this._onKeyUp = (e) => {
      this.keysDown.delete(e.code);
    };

    this._onBlur = () => {
      this.keysDown.clear();
      this.keysPressed.clear();
      this.mouse.isDown = false;
    };

    this._onPointerMove = (e) => {
      this._updateMousePosition(e);
      this.mouse.inside = true;
    };

    this._onPointerDown = (e) => {
      if (e.button !== 0) return;
      this._updateMousePosition(e);
      this.mouse.isDown = true;
      this.mouse.justPressed = true;
    };

    this._onPointerUp = (e) => {
      if (e.button !== 0) return;
      this._updateMousePosition(e);
      this.mouse.isDown = false;
      this.mouse.justReleased = true;
    };

    this._onPointerLeave = () => {
      this.mouse.inside = false;
    };

    this._onWheel = (e) => {
      e.preventDefault();
      this.mouse.wheelDelta += Math.sign(e.deltaY);
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);

    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _updateMousePosition(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * this.logicalWidth;
    this.mouse.y = ((e.clientY - rect.top) / rect.height) * this.logicalHeight;
  }

  /**
   * True while any listed key code is held down.
   * @param {...string} codes
   * @returns {boolean}
   */
  isAnyDown(...codes) {
    return codes.some((code) => this.keysDown.has(code));
  }

  /**
   * True only on the frame a listed key code was initially pressed.
   * @param {...string} codes
   * @returns {boolean}
   */
  wasAnyPressed(...codes) {
    return codes.some((code) => this.keysPressed.has(code));
  }

  /**
   * Normalized 2D directional vector from WASD / Arrow keys.
   * @returns {{ x: number, y: number }}
   */
  getMovementVector() {
    let x = 0;
    let y = 0;
    if (this.isAnyDown('KeyA', 'ArrowLeft')) x -= 1;
    if (this.isAnyDown('KeyD', 'ArrowRight')) x += 1;
    if (this.isAnyDown('KeyW', 'ArrowUp')) y -= 1;
    if (this.isAnyDown('KeyS', 'ArrowDown')) y += 1;

    if (x !== 0 && y !== 0) {
      const invLen = 1 / Math.SQRT2;
      x *= invLen;
      y *= invLen;
    }
    return { x, y };
  }

  /**
   * Clear single-frame edge triggers at the end of each update tick.
   */
  endFrame() {
    this.keysPressed.clear();
    this.mouse.justPressed = false;
    this.mouse.justReleased = false;
    this.mouse.wheelDelta = 0;
  }
}
