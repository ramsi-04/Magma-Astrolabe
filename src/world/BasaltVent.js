/**
 * Four deterministic lifecycle states for basalt volcanic vents.
 */
export const VentState = Object.freeze({
  INACTIVE: 'INACTIVE',
  WARNING: 'WARNING',
  ACTIVE: 'ACTIVE',
  COOLING: 'COOLING',
});

const STATE_ORDER = [
  VentState.INACTIVE,
  VentState.WARNING,
  VentState.ACTIVE,
  VentState.COOLING,
];

/**
 * Volcanic basalt vent hazard supporting stationary craters and moving fissure vents.
 * Cycles deterministically through INACTIVE -> WARNING -> ACTIVE -> COOLING.
 */
export class BasaltVent {
  /**
   * @param {object} config
   * @param {string} config.id
   * @param {number} config.x
   * @param {number} config.y
   * @param {number} [config.radius=26]
   * @param {{ inactive: number, warning: number, active: number, cooling: number }} [config.durations]
   * @param {number} [config.initialPhase=0] Offset in seconds into the full cycle
   * @param {{ waypoints: { x: number, y: number }[], speed: number, pingPong?: boolean } | null} [config.moving]
   */
  constructor(config) {
    this.id = config.id;
    this.spawnX = config.x;
    this.spawnY = config.y;
    this.x = config.x;
    this.y = config.y;
    this.radius = config.radius ?? 26;

    this.durations = {
      inactive: config.durations?.inactive ?? 3.0,
      warning: config.durations?.warning ?? 1.5,
      active: config.durations?.active ?? 1.8,
      cooling: config.durations?.cooling ?? 1.2,
    };
    this.initialPhase = config.initialPhase ?? 0;

    this.moving = config.moving
      ? {
          waypoints: config.moving.waypoints.map((pt) => ({ ...pt })),
          speed: config.moving.speed ?? 68,
          pingPong: config.moving.pingPong !== false,
        }
      : null;

    this.reset();
  }

  reset() {
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.waypointIndex = 1;
    this.moveDir = 1;
    this.sparkTimer = 0;

    this._applyInitialPhase(this.initialPhase);
  }

  _getStateDuration(state) {
    if (state === VentState.INACTIVE) return this.durations.inactive;
    if (state === VentState.WARNING) return this.durations.warning;
    if (state === VentState.ACTIVE) return this.durations.active;
    return this.durations.cooling;
  }

  _applyInitialPhase(phaseSec) {
    const cycleTotal =
      this.durations.inactive +
      this.durations.warning +
      this.durations.active +
      this.durations.cooling;

    let rem = ((phaseSec % cycleTotal) + cycleTotal) % cycleTotal;
    for (const st of STATE_ORDER) {
      const dur = this._getStateDuration(st);
      if (rem < dur) {
        this.state = st;
        this.stateElapsed = rem;
        return;
      }
      rem -= dur;
    }
    this.state = VentState.INACTIVE;
    this.stateElapsed = 0;
  }

  /**
   * Normalized [0..1] progress within the current vent state.
   * @returns {number}
   */
  getStateProgress() {
    const dur = this._getStateDuration(this.state);
    return dur > 0 ? Math.min(1, this.stateElapsed / dur) : 1;
  }

  /**
   * True only during active eruption when contact harms the player.
   * @returns {boolean}
   */
  isHazardous() {
    return this.state === VentState.ACTIVE;
  }

  /**
   * Advance vent state cycle, movement along fissure track, and optional particle cues.
   * @param {number} dt
   * @param {import('./ParticleSystem.js').ParticleSystem | null} [particles]
   */
  update(dt, particles = null) {
    const prevState = this.state;
    this._advanceState(dt);
    this.justEnteredState = this.state !== prevState ? this.state : null;

    if (this.moving && this.moving.waypoints.length >= 2) {
      this._advanceMovement(dt);
    }

    if (particles) {
      this._emitParticles(dt, particles);
    }
  }

  _advanceState(dt) {
    this.stateElapsed += dt;
    let curDur = this._getStateDuration(this.state);
    while (curDur > 0 && this.stateElapsed >= curDur) {
      this.stateElapsed -= curDur;
      const nextIdx = (STATE_ORDER.indexOf(this.state) + 1) % STATE_ORDER.length;
      this.state = STATE_ORDER[nextIdx];
      curDur = this._getStateDuration(this.state);
    }
  }

  _advanceMovement(dt) {
    const { waypoints, speed, pingPong } = this.moving;
    let remainingMove = speed * dt;

    while (remainingMove > 0.001) {
      const target = waypoints[this.waypointIndex];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= remainingMove) {
        this.x = target.x;
        this.y = target.y;
        remainingMove -= dist;

        if (pingPong) {
          if (this.waypointIndex === waypoints.length - 1) this.moveDir = -1;
          else if (this.waypointIndex === 0) this.moveDir = 1;
          this.waypointIndex += this.moveDir;
        } else {
          this.waypointIndex = (this.waypointIndex + 1) % waypoints.length;
        }
      } else {
        this.x += (dx / dist) * remainingMove;
        this.y += (dy / dist) * remainingMove;
        remainingMove = 0;
      }
    }
  }

  _emitParticles(dt, particles) {
    this.sparkTimer -= dt;
    if (this.sparkTimer > 0) return;

    if (this.state === VentState.WARNING) {
      this.sparkTimer = 0.16;
      particles.spawnVentSpark?.(this.x, this.y, '#ff9c38', 1);
    } else if (this.state === VentState.ACTIVE) {
      this.sparkTimer = 0.07;
      particles.spawnVentSpark?.(this.x, this.y, '#ff4d1a', 2);
    } else if (this.state === VentState.COOLING) {
      this.sparkTimer = 0.22;
      particles.spawnVentSpark?.(this.x, this.y, '#9f948e', 1);
    }
  }

  /**
   * Check whether an active vent overlaps the player's collision circle.
   * @param {{ x: number, y: number, radius: number }} player
   * @returns {{ hit: boolean, nx: number, ny: number }}
   */
  checkPlayerCollision(player) {
    if (!this.isHazardous()) {
      return { hit: false, nx: 0, ny: 0 };
    }
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const hitRadius = this.radius * 0.88 + player.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= hitRadius * hitRadius) {
      return { hit: false, nx: 0, ny: 0 };
    }
    const dist = Math.sqrt(distSq);
    if (dist > 1e-4) {
      return { hit: true, nx: dx / dist, ny: dy / dist };
    }
    return { hit: true, nx: 0, ny: 1 };
  }

  /**
   * Render optional movement fissure rail + state-coded volcanic vent crater.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} elapsedTime
   */
  render(ctx, elapsedTime) {
    ctx.save();

    // Etched fissure rail beneath moving vents
    if (this.moving && this.moving.waypoints.length >= 2) {
      const pts = this.moving.waypoints;
      ctx.strokeStyle = 'rgba(255, 118, 48, 0.22)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();

      ctx.strokeStyle = '#3c2b35';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const prog = this.getStateProgress();
    const shakeX = this.state === VentState.WARNING ? Math.sin(elapsedTime * 48) * 2.2 * prog : 0;
    const shakeY = this.state === VentState.WARNING ? Math.cos(elapsedTime * 42) * 1.6 * prog : 0;

    ctx.translate(this.x + shakeX, this.y + shakeY);

    // Outer basalt crater rim
    ctx.fillStyle = '#1b1520';
    ctx.strokeStyle =
      this.state === VentState.ACTIVE
        ? '#ff5a1f'
        : this.state === VentState.WARNING
          ? '#ffaa3b'
          : this.state === VentState.COOLING
            ? '#7e6a64'
            : '#4a3d49';
    ctx.lineWidth = this.state === VentState.ACTIVE ? 3 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (this.state === VentState.INACTIVE) {
      // Dark cooled basalt crust pattern
      ctx.strokeStyle = 'rgba(255, 115, 50, 0.2)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (this.radius - 5), Math.sin(a) * (this.radius - 5));
        ctx.stroke();
      }
    } else if (this.state === VentState.WARNING) {
      // Expanding telegraph ring + radial eruption countdown arc
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 16);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, this.radius * 1.55);
      glow.addColorStop(0, `rgba(255, 165, 56, ${0.55 + 0.35 * prog})`);
      glow.addColorStop(1, 'rgba(255, 90, 20, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 1.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 208, 102, ${0.65 + 0.35 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * (0.28 + 0.65 * prog), 0, Math.PI * 2);
      ctx.stroke();

      // Countdown progress arc around rim
      ctx.strokeStyle = '#ffcb6b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 4, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
      ctx.stroke();
    } else if (this.state === VentState.ACTIVE) {
      // Incandescent erupting magma plume + bright inner core
      const flare = 1 + Math.sin(elapsedTime * 22) * 0.1;
      const plume = ctx.createRadialGradient(0, 0, 3, 0, 0, this.radius * 1.65 * flare);
      plume.addColorStop(0, '#fff9d9');
      plume.addColorStop(0.32, '#ff942e');
      plume.addColorStop(0.7, 'rgba(255, 62, 18, 0.85)');
      plume.addColorStop(1, 'rgba(255, 45, 10, 0)');
      ctx.fillStyle = plume;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 1.65 * flare, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 245, 200, 0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.38 * flare, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // COOLING: fading ember core
      const fade = 1 - prog;
      const cool = ctx.createRadialGradient(0, 0, 2, 0, 0, this.radius * 0.9);
      cool.addColorStop(0, `rgba(255, 128, 56, ${0.48 * fade})`);
      cool.addColorStop(1, 'rgba(90, 72, 74, 0)');
      ctx.fillStyle = cool;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
