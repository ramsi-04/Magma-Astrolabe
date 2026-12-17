import {
  clampCircleToBounds,
  distanceBetween,
  resolveCircleVsCircle,
  resolveCircleVsRect,
} from '../core/Collision.js';

/**
 * Controllable 2D explorer ("Cinder Navigator") with smooth inertial movement,
 * obstacle sliding collision, thermal integrity (3 HP + invulnerability window),
 * procedural walk/lantern animation, and nearby interaction detection.
 */
export class Player {
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} [maxIntegrity=3]
   */
  constructor(x, y, maxIntegrity = 3) {
    this.spawnX = x;
    this.spawnY = y;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 17;

    this.maxSpeed = 235;
    this.accel = 1950;
    this.friction = 1650;

    this.maxIntegrity = maxIntegrity;
    this.integrity = maxIntegrity;
    this.invulnDuration = 1.4;
    this.invulnTimer = 0;

    this.facingAngle = -Math.PI / 2;
    this.walkCycle = 0;
    this.moveSpeedRatio = 0;
    this.stepDustTimer = 0;

    this.nearbyInteractable = null;
  }

  /**
   * Reset player position, velocity, and integrity cleanly.
   * @param {number} [x]
   * @param {number} [y]
   * @param {number} [maxIntegrity]
   */
  reset(x = this.spawnX, y = this.spawnY, maxIntegrity = this.maxIntegrity) {
    this.spawnX = x;
    this.spawnY = y;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.maxIntegrity = maxIntegrity;
    this.integrity = maxIntegrity;
    this.invulnTimer = 0;
    this.facingAngle = -Math.PI / 2;
    this.walkCycle = 0;
    this.moveSpeedRatio = 0;
    this.stepDustTimer = 0;
    this.nearbyInteractable = null;
  }

  /**
   * Apply hazard damage if not currently invulnerable.
   * Applies directional knockback impulse and temporary invulnerability frames.
   * @param {number} [amount=1]
   * @param {number} [nx=0]
   * @param {number} [ny=1]
   * @returns {boolean} True if damage was applied
   */
  takeDamage(amount = 1, nx = 0, ny = 1) {
    if (this.invulnTimer > 0 || this.integrity <= 0) {
      return false;
    }
    this.integrity = Math.max(0, this.integrity - amount);
    this.invulnTimer = this.invulnDuration;
    this.vx = nx * 260;
    this.vy = ny * 260;
    return true;
  }

  /**
   * @returns {boolean}
   */
  isInvulnerable() {
    return this.invulnTimer > 0;
  }

  /**
   * Update movement, invulnerability timer, collisions, animation, and nearest interactable.
   * @param {number} dt
   * @param {{ x: number, y: number }} moveVec
   * @param {object} level
   * @param {import('./ParticleSystem.js').ParticleSystem} particles
   */
  update(dt, moveVec, level, particles) {
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    const hasInput = moveVec.x !== 0 || moveVec.y !== 0;
    if (hasInput) {
      this.vx += moveVec.x * this.accel * dt;
      this.vy += moveVec.y * this.accel * dt;
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > this.maxSpeed) {
        this.vx = (this.vx / speed) * this.maxSpeed;
        this.vy = (this.vy / speed) * this.maxSpeed;
      }
    } else {
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 0) {
        const drop = this.friction * dt;
        const nextSpeed = Math.max(0, speed - drop);
        const scale = nextSpeed / speed;
        this.vx *= scale;
        this.vy *= scale;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this._resolveWorldCollisions(level);

    const actualSpeed = Math.hypot(this.vx, this.vy);
    this.moveSpeedRatio = Math.min(1, actualSpeed / this.maxSpeed);

    if (actualSpeed > 14) {
      const targetAngle = Math.atan2(this.vy, this.vx);
      this.facingAngle = this._lerpAngle(this.facingAngle, targetAngle, Math.min(1, dt * 14));
      this.walkCycle += dt * (6.5 + this.moveSpeedRatio * 5.5);

      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        this.stepDustTimer = 0.16;
        particles.spawnFootstep(this.x, this.y + 8);
      }
    } else {
      this.walkCycle += dt * 1.8;
    }

    this.nearbyInteractable = this._findNearestInteractable(level.interactables);
  }

  _resolveWorldCollisions(level) {
    clampCircleToBounds(this, level.bounds);

    for (const wall of level.walls) {
      resolveCircleVsRect(this, wall);
    }
    for (const pool of level.lavaPools) {
      resolveCircleVsRect(this, pool);
    }
    for (const rock of level.rockFormations) {
      resolveCircleVsCircle(this, rock);
    }
    for (const item of level.interactables) {
      if (item.collisionRadius > 0) {
        resolveCircleVsCircle(this, {
          x: item.x,
          y: item.y,
          radius: item.collisionRadius,
        });
      }
    }
  }

  _findNearestInteractable(interactables) {
    let best = null;
    let bestDist = Infinity;
    for (const item of interactables) {
      const dist = distanceBetween(this.x, this.y, item.x, item.y);
      if (dist <= item.interactRadius && dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    }
    return best;
  }

  _lerpAngle(current, target, t) {
    const diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return current + diff * t;
  }

  /**
   * Render top-down explorer with articulated cloak, invulnerability shimmer, and glowing lantern.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} elapsedTime
   */
  render(ctx, elapsedTime) {
    const stride = Math.sin(this.walkCycle) * 3.5 * this.moveSpeedRatio;
    const bob = Math.cos(this.walkCycle * 2) * 1.4 * this.moveSpeedRatio;

    ctx.save();
    ctx.translate(this.x, this.y);

    // Invulnerability flicker & thermal shield halo
    if (this.invulnTimer > 0) {
      const blink = 0.45 + 0.55 * Math.abs(Math.sin(elapsedTime * 22));
      ctx.globalAlpha = blink;
      ctx.strokeStyle = 'rgba(255, 130, 70, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Warm floor light cast by the explorer's astrolabe lantern
    const lanternPulse = 0.92 + Math.sin(elapsedTime * 5.2) * 0.08;
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 96 * lanternPulse);
    aura.addColorStop(0, 'rgba(255, 178, 92, 0.24)');
    aura.addColorStop(0.55, 'rgba(255, 108, 42, 0.09)');
    aura.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 96 * lanternPulse, 0, Math.PI * 2);
    ctx.fill();

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(this.facingAngle);

    // Animated boots / stride
    ctx.fillStyle = '#2c2220';
    ctx.beginPath();
    ctx.ellipse(4 + stride, -7, 5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(4 - stride, 7, 5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Explorer cloak & shoulders
    ctx.fillStyle = '#2d2332';
    ctx.strokeStyle = '#c88e46';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-2, bob * 0.4, 13, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mantle trim
    ctx.fillStyle = '#5c342b';
    ctx.beginPath();
    ctx.ellipse(1, bob * 0.4, 9, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Explorer hood / helm
    ctx.fillStyle = '#1b1622';
    ctx.strokeStyle = '#e7b96b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(3, bob * 0.3, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brass goggles / visor glint
    ctx.fillStyle = '#7be0ff';
    ctx.beginPath();
    ctx.arc(8.5, -2.5 + bob * 0.3, 1.7, 0, Math.PI * 2);
    ctx.arc(8.5, 2.5 + bob * 0.3, 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Extended lantern arm & glowing astrolabe lantern
    const lx = 15;
    const ly = 9 + bob * 0.5;
    ctx.strokeStyle = '#b9823c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, 8);
    ctx.lineTo(lx, ly);
    ctx.stroke();

    const bulbGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 14);
    bulbGlow.addColorStop(0, '#fff4cf');
    bulbGlow.addColorStop(0.45, '#ffaa44');
    bulbGlow.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = bulbGlow;
    ctx.beginPath();
    ctx.arc(lx, ly, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffe9b3';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
