/**
 * Lightweight pooled-style particle system for floating volcanic embers,
 * lava sparks, footstep dust, and interaction pulse bursts.
 */
export class ParticleSystem {
  /**
   * @param {number} width
   * @param {number} height
   */
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.embers = [];
    this.fx = [];
    this._seedAmbientEmbers(52);
  }

  _seedAmbientEmbers(count) {
    this.embers = [];
    for (let i = 0; i < count; i++) {
      this.embers.push(this._createEmber(Math.random() * this.height));
    }
  }

  _createEmber(y = this.height + 12) {
    const depth = 0.4 + Math.random() * 0.9;
    return {
      x: Math.random() * this.width,
      y,
      vy: -(16 + Math.random() * 28) * depth,
      vxDrift: (Math.random() - 0.5) * 14,
      phase: Math.random() * Math.PI * 2,
      size: (1.1 + Math.random() * 2.1) * depth,
      alpha: 0.28 + Math.random() * 0.55,
      hue: Math.random() < 0.72 ? '#ff8b38' : '#ffd27a',
    };
  }

  /**
   * Spawn subtle basalt dust / warm spark behind player feet while walking.
   * @param {number} x
   * @param {number} y
   */
  spawnFootstep(x, y) {
    if (this.fx.length > 140) return;
    this.fx.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 18,
      vy: -8 - Math.random() * 14,
      life: 0.42,
      maxLife: 0.42,
      size: 2.2 + Math.random() * 1.8,
      color: '#a89486',
    });
  }

  /**
   * Spawn celestial/ember ring burst when inspecting an obelisk or astrolabe.
   * @param {number} x
   * @param {number} y
   * @param {string} color
   */
  spawnInspectBurst(x, y, color = '#7be0ff') {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.2;
      const speed = 34 + Math.random() * 52;
      this.fx.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.65,
        maxLife: 0.65,
        size: 2.4 + Math.random() * 2,
        color,
      });
    }
  }

  /**
   * Spawn rising sparks or steam puffs from volcanic basalt vents.
   * @param {number} x
   * @param {number} y
   * @param {string} color
   * @param {number} [count=1]
   */
  spawnVentSpark(x, y, color = '#ff9c38', count = 1) {
    if (this.fx.length > 170) return;
    for (let i = 0; i < count; i++) {
      this.fx.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 34,
        vy: -36 - Math.random() * 44,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 2.2 + Math.random() * 2.2,
        color,
      });
    }
  }

  /**
   * Spawn radial burst when the player takes thermal hazard damage.
   * @param {number} x
   * @param {number} y
   */
  spawnDamageBurst(x, y) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const speed = 60 + Math.random() * 65;
      this.fx.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0.5,
        maxLife: 0.5,
        size: 2.8 + Math.random() * 1.8,
        color: i % 2 === 0 ? '#ff5a1f' : '#ffd27a',
      });
    }
  }

  /**
   * Spawn an occasional rising spark from molten lava pools.
   * @param {{ x: number, y: number, w: number, h: number }[]} lavaPools
   */
  maybeSpawnLavaSpark(lavaPools) {
    if (!lavaPools.length || this.fx.length > 140 || Math.random() > 0.25) return;
    const pool = lavaPools[Math.floor(Math.random() * lavaPools.length)];
    this.fx.push({
      x: pool.x + 12 + Math.random() * Math.max(8, pool.w - 24),
      y: pool.y + 8 + Math.random() * Math.max(8, pool.h - 16),
      vx: (Math.random() - 0.5) * 16,
      vy: -22 - Math.random() * 26,
      life: 0.8 + Math.random() * 0.5,
      maxLife: 1.3,
      size: 1.6 + Math.random() * 1.8,
      color: Math.random() < 0.5 ? '#ffaa44' : '#ff5e1f',
    });
  }

  /**
   * Advance all active particles.
   * @param {number} dt
   * @param {{ x: number, y: number, w: number, h: number }[]} lavaPools
   */
  update(dt, lavaPools) {
    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      e.phase += dt * 1.8;
      e.x += (e.vxDrift + Math.sin(e.phase) * 14) * dt;
      e.y += e.vy * dt;
      if (e.y < -14 || e.x < -20 || e.x > this.width + 20) {
        this.embers[i] = this._createEmber();
      }
    }

    this.maybeSpawnLavaSpark(lavaPools);

    for (let i = this.fx.length - 1; i >= 0; i--) {
      const p = this.fx[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fx.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
  }

  /**
   * Draw particles onto the game canvas.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();
    for (const p of this.fx) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const e of this.embers) {
      ctx.globalAlpha = e.alpha;
      ctx.fillStyle = e.hue;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
