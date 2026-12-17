import { DEG_TO_RAD } from '../math/AstrolabeMath.js';

/**
 * Rotating spotlight cone visibility system with offscreen shadow masking,
 * soft edge transitions, and a personal player lantern aura.
 */
export class Spotlight {
  /**
   * @param {object} config
   * @param {boolean} [config.enabled=false]
   * @param {{ x: number, y: number }} [config.origin]
   * @param {number} [config.coneAngleDeg=64]
   * @param {number} [config.angularSpeed=0.38] Radians per second
   * @param {number} [config.initialAngle=0] Starting angle in radians
   * @param {number} [config.range=780]
   * @param {number} [config.ambientRadius=84]
   * @param {number} [config.darknessAlpha=0.9]
   * @param {number} [width=1280]
   * @param {number} [height=720]
   */
  constructor(config = {}, width = 1280, height = 720) {
    this.width = width;
    this.height = height;
    this._maskCanvas = null;
    this._maskCtx = null;

    this.configure(config);
  }

  /**
   * Apply level-specific spotlight parameters and reset phase.
   * @param {object} config
   */
  configure(config = {}) {
    this.enabled = Boolean(config.enabled);
    this.origin = config.origin ? { ...config.origin } : { x: 640, y: 344 };
    this.coneAngleDeg = config.coneAngleDeg ?? 64;
    this.halfConeRad = (this.coneAngleDeg * 0.5) * DEG_TO_RAD;
    this.angularSpeed = config.angularSpeed ?? 0.38;
    this.initialAngle = config.initialAngle ?? -Math.PI * 0.5;
    this.angle = this.initialAngle;
    this.range = config.range ?? 780;
    this.ambientRadius = config.ambientRadius ?? 84;
    this.darknessAlpha = config.darknessAlpha ?? 0.9;
    this.intensity = this.enabled ? 1 : 0;
  }

  reset() {
    this.angle = this.initialAngle;
    this.intensity = this.enabled ? 1 : 0;
  }

  /**
   * Advance spotlight rotation smoothly.
   * @param {number} dt
   */
  update(dt) {
    if (!this.enabled) {
      this.intensity = Math.max(0, this.intensity - dt * 2.5);
      return;
    }
    this.intensity = Math.min(1, this.intensity + dt * 2.5);
    this.angle = (this.angle + this.angularSpeed * dt) % (Math.PI * 2);
  }

  /**
   * Check whether a world point falls inside the rotating spotlight cone
   * or within the player's personal lantern aura.
   * @param {number} px
   * @param {number} py
   * @param {{ x: number, y: number }} [player]
   * @returns {boolean}
   */
  isPointIlluminated(px, py, player = null) {
    if (!this.enabled) return true;

    if (player) {
      const distPlayer = Math.hypot(px - player.x, py - player.y);
      if (distPlayer <= this.ambientRadius * 0.95) {
        return true;
      }
    }

    return this.isConeIlluminated(px, py);
  }

  /**
   * Check whether a world point falls strictly inside the rotating spotlight cone
   * (ignoring the player's small personal lantern aura).
   * @param {number} px
   * @param {number} py
   * @returns {boolean}
   */
  isConeIlluminated(px, py) {
    if (!this.enabled) return true;

    const dx = px - this.origin.x;
    const dy = py - this.origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > this.range) return false;
    if (dist < 28) return true;

    const pointAngle = Math.atan2(dy, dx);
    const diff = Math.abs(Math.atan2(Math.sin(pointAngle - this.angle), Math.cos(pointAngle - this.angle)));
    return diff <= this.halfConeRad;
  }

  _ensureMaskCanvas() {
    if (this._maskCanvas || typeof document === 'undefined') return;
    this._maskCanvas = document.createElement('canvas');
    this._maskCanvas.width = this.width;
    this._maskCanvas.height = this.height;
    this._maskCtx = this._maskCanvas.getContext('2d');
  }

  /**
   * Render darkness shroud with smooth carved spotlight cone and player lantern glow.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{ x: number, y: number }} player
   */
  render(ctx, player) {
    if (this.intensity <= 0.01) return;
    this._ensureMaskCanvas();
    if (!this._maskCtx) return;

    const mctx = this._maskCtx;
    mctx.clearRect(0, 0, this.width, this.height);

    // 1. Fill surrounding darkness layer
    mctx.globalCompositeOperation = 'source-over';
    mctx.fillStyle = `rgba(6, 5, 11, ${this.darknessAlpha * this.intensity})`;
    mctx.fillRect(0, 0, this.width, this.height);

    // 2. Carve illuminated regions smoothly using destination-out
    mctx.globalCompositeOperation = 'destination-out';

    // 2a. Rotating spotlight cone with feathered angular & radial falloff
    const featherRad = 0.16;
    const coneStart = this.angle - this.halfConeRad - featherRad;
    const coneEnd = this.angle + this.halfConeRad + featherRad;

    const coneGrad = mctx.createRadialGradient(
      this.origin.x,
      this.origin.y,
      18,
      this.origin.x,
      this.origin.y,
      this.range
    );
    coneGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    coneGrad.addColorStop(0.72, 'rgba(0, 0, 0, 0.94)');
    coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    mctx.save();
    mctx.fillStyle = coneGrad;
    mctx.beginPath();
    mctx.moveTo(this.origin.x, this.origin.y);
    mctx.arc(this.origin.x, this.origin.y, this.range, coneStart, coneEnd);
    mctx.closePath();
    mctx.fill();
    mctx.restore();

    // 2b. Personal explorer lantern aura so footing stays legible
    if (player) {
      const pGrad = mctx.createRadialGradient(
        player.x,
        player.y,
        12,
        player.x,
        player.y,
        this.ambientRadius
      );
      pGrad.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
      pGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.55)');
      pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      mctx.fillStyle = pGrad;
      mctx.beginPath();
      mctx.arc(player.x, player.y, this.ambientRadius, 0, Math.PI * 2);
      mctx.fill();
    }

    // Composite darkness mask onto main scene
    ctx.save();
    ctx.drawImage(this._maskCanvas, 0, 0);

    // Subtle volumetric celestial beam overlay inside the spotlight cone
    const beamGrad = ctx.createRadialGradient(
      this.origin.x,
      this.origin.y,
      12,
      this.origin.x,
      this.origin.y,
      this.range * 0.92
    );
    beamGrad.addColorStop(0, `rgba(243, 198, 119, ${0.14 * this.intensity})`);
    beamGrad.addColorStop(0.55, `rgba(123, 224, 255, ${0.06 * this.intensity})`);
    beamGrad.addColorStop(1, 'rgba(123, 224, 255, 0)');

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(this.origin.x, this.origin.y);
    ctx.arc(
      this.origin.x,
      this.origin.y,
      this.range,
      this.angle - this.halfConeRad,
      this.angle + this.halfConeRad
    );
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
