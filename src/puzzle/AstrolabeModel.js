import {
  angularDistance,
  bearingToVector,
  deriveAnchorPosition,
  intersectBearingRays,
  normalizeAngle,
  signedAngleDiff,
  vectorToBearing,
} from '../math/AstrolabeMath.js';

/**
 * Stateful interactive puzzle model for an ancient basalt-crust astrolabe.
 * Manages 3 concentric independently rotating rings, 3 star-bearing references,
 * live ray triangulation, combined validation, and feedback telemetry.
 */
export class AstrolabeModel {
  /**
   * @param {object} config
   * @param {string} config.id
   * @param {string} config.name
   * @param {number} config.toleranceDeg
   * @param {{ bearing1: number, bearing2: number, focusBearing: number, focusRadius: number, d1: number, d2: number }} config.solution
   * @param {{ ring1: number, ring2: number, ring3: number }} [config.initialAngles]
   */
  constructor(config) {
    this.id = config.id;
    this.name = config.name;
    this.toleranceDeg = config.toleranceDeg ?? 3.5;

    const focusDir = bearingToVector(config.solution.focusBearing);
    this.targetFocus = {
      x: Number((focusDir.x * config.solution.focusRadius).toFixed(6)),
      y: Number((focusDir.y * config.solution.focusRadius).toFixed(6)),
    };

    const anchor1Pos = deriveAnchorPosition(
      this.targetFocus,
      config.solution.bearing1,
      config.solution.d1
    );
    const anchor2Pos = deriveAnchorPosition(
      this.targetFocus,
      config.solution.bearing2,
      config.solution.d2
    );
    const polarisPos = {
      x: Number((focusDir.x * 0.84).toFixed(6)),
      y: Number((focusDir.y * 0.84).toFixed(6)),
    };

    this.starMarkers = [
      {
        id: 'ignis',
        label: 'Ignis Alpha',
        symbol: 'α',
        color: '#ffbe55',
        x: anchor1Pos.x,
        y: anchor1Pos.y,
        targetBearing: normalizeAngle(config.solution.bearing1),
        ringIndex: 0,
      },
      {
        id: 'vega',
        label: 'Caldera Vega',
        symbol: 'β',
        color: '#7be0ff',
        x: anchor2Pos.x,
        y: anchor2Pos.y,
        targetBearing: normalizeAngle(config.solution.bearing2),
        ringIndex: 1,
      },
      {
        id: 'polaris',
        label: 'Zenith Polaris',
        symbol: 'γ',
        color: '#6ff7b2',
        x: polarisPos.x,
        y: polarisPos.y,
        targetBearing: normalizeAngle(config.solution.focusBearing),
        ringIndex: 2,
      },
    ];

    this.initialAngles = {
      ring1: normalizeAngle(config.initialAngles?.ring1 ?? 160),
      ring2: normalizeAngle(config.initialAngles?.ring2 ?? 65),
      ring3: normalizeAngle(config.initialAngles?.ring3 ?? 220),
    };

    this.rings = [
      {
        index: 0,
        id: 'outer',
        name: 'Outer Altitude Ring',
        shortLabel: 'RING I · IGNIS α',
        angle: this.initialAngles.ring1,
        targetAngle: this.starMarkers[0].targetBearing,
        color: '#f2b857',
        innerR: 158,
        outerR: 204,
      },
      {
        index: 1,
        id: 'middle',
        name: 'Middle Altitude Ring',
        shortLabel: 'RING II · VEGA β',
        angle: this.initialAngles.ring2,
        targetAngle: this.starMarkers[1].targetBearing,
        color: '#7be0ff',
        innerR: 112,
        outerR: 154,
      },
      {
        index: 2,
        id: 'inner',
        name: 'Inner Sight-Vane Ring',
        shortLabel: 'RING III · POLARIS γ',
        angle: this.initialAngles.ring3,
        targetAngle: this.starMarkers[2].targetBearing,
        color: '#6ff7b2',
        innerR: 66,
        outerR: 108,
      },
    ];

    this.selectedRingIndex = 0;
    this.solved = false;
    this.lastLockAccuracy = 0;

    this.feedback = {
      status: 'IDLE', // 'IDLE' | 'SUCCESS' | 'ERROR'
      message: 'Align all three rings to converge Ignis & Vega upon Polaris.',
      timer: 0,
      shakeTimer: 0,
    };
  }

  /**
   * Restore initial unsolved puzzle state cleanly on level restart.
   */
  reset() {
    this.rings[0].angle = this.initialAngles.ring1;
    this.rings[1].angle = this.initialAngles.ring2;
    this.rings[2].angle = this.initialAngles.ring3;
    this.selectedRingIndex = 0;
    this.solved = false;
    this.lastLockAccuracy = 0;
    this.feedback = {
      status: 'IDLE',
      message: 'Align all three rings to converge Ignis & Vega upon Polaris.',
      timer: 0,
      shakeTimer: 0,
    };
  }

  /**
   * @param {number} index
   */
  selectRing(index) {
    if (index >= 0 && index < this.rings.length) {
      this.selectedRingIndex = index;
    }
  }

  /**
   * Cycle active ring selection (+1 or -1).
   * @param {number} step
   */
  cycleRing(step) {
    const count = this.rings.length;
    this.selectedRingIndex = (this.selectedRingIndex + step + count) % count;
  }

  /**
   * Rotate a specific ring by deltaDeg (clockwise positive, counterclockwise negative).
   * Returns true if integer degree value changed.
   * @param {number} index
   * @param {number} deltaDeg
   * @returns {boolean}
   */
  rotateRing(index, deltaDeg) {
    if (this.solved || index < 0 || index >= this.rings.length) {
      return false;
    }
    const ring = this.rings[index];
    const prevRounded = Math.round(ring.angle) % 360;
    ring.angle = normalizeAngle(ring.angle + deltaDeg);
    const nextRounded = Math.round(ring.angle) % 360;
    if (this.feedback.status === 'ERROR') {
      this.feedback.status = 'IDLE';
    }
    return prevRounded !== nextRounded;
  }

  /**
   * Set ring angle directly (used for pointer drag tracking).
   * @param {number} index
   * @param {number} angleDeg
   * @returns {boolean}
   */
  setRingAngle(index, angleDeg) {
    if (this.solved || index < 0 || index >= this.rings.length) {
      return false;
    }
    const ring = this.rings[index];
    const prevRounded = Math.round(ring.angle) % 360;
    ring.angle = normalizeAngle(angleDeg);
    const nextRounded = Math.round(ring.angle) % 360;
    if (this.feedback.status === 'ERROR') {
      this.feedback.status = 'IDLE';
    }
    return prevRounded !== nextRounded;
  }

  /**
   * Compute full mathematical evaluation of current ring bearings,
   * ray intersection P, individual errors, and overall triangulation progress.
   */
  evaluate() {
    const r0 = this.rings[0];
    const r1 = this.rings[1];
    const r2 = this.rings[2];

    const m0 = this.starMarkers[0];
    const m1 = this.starMarkers[1];

    const intersection = intersectBearingRays(m0, r0.angle, m1, r1.angle, 1.05);
    const focusErrorDist = intersection
      ? Math.hypot(intersection.x - this.targetFocus.x, intersection.y - this.targetFocus.y)
      : Infinity;

    const err0 = angularDistance(r0.angle, r0.targetAngle);
    const err1 = angularDistance(r1.angle, r1.targetAngle);

    // Inner sight-vane must point through the live intersection P AND match the true Polaris bearing.
    const err2Target = angularDistance(r2.angle, r2.targetAngle);
    let err2LiveFocus = 180;
    if (intersection) {
      const liveFocusBearing = vectorToBearing(intersection.x, intersection.y);
      err2LiveFocus = angularDistance(r2.angle, liveFocusBearing);
    }

    const aligned0 = err0 <= this.toleranceDeg;
    const aligned1 = err1 <= this.toleranceDeg;
    const raysConverged = intersection !== null && focusErrorDist <= 0.12;
    const aligned2 = raysConverged && err2Target <= this.toleranceDeg && err2LiveFocus <= this.toleranceDeg;

    const ringStates = [
      {
        index: 0,
        label: 'Ignis Alpha (Ring I)',
        angle: r0.angle,
        target: r0.targetAngle,
        error: err0,
        signedError: signedAngleDiff(r0.angle, r0.targetAngle),
        aligned: aligned0,
        near: err0 <= this.toleranceDeg * 2.5,
      },
      {
        index: 1,
        label: 'Caldera Vega (Ring II)',
        angle: r1.angle,
        target: r1.targetAngle,
        error: err1,
        signedError: signedAngleDiff(r1.angle, r1.targetAngle),
        aligned: aligned1,
        near: err1 <= this.toleranceDeg * 2.5,
      },
      {
        index: 2,
        label: 'Zenith Polaris (Ring III)',
        angle: r2.angle,
        target: r2.targetAngle,
        error: err2Target,
        signedError: signedAngleDiff(r2.angle, r2.targetAngle),
        aligned: aligned2,
        near: raysConverged && err2Target <= this.toleranceDeg * 2.5,
        blockedByConvergence: !raysConverged,
      },
    ];

    // Smooth continuous triangulation progress [0..100]
    const score0 = Math.max(0, 1 - err0 / 45);
    const score1 = Math.max(0, 1 - err1 / 45);
    const score2 = raysConverged ? Math.max(0, 1 - err2Target / 45) : 0;
    const alignedCount = (aligned0 ? 1 : 0) + (aligned1 ? 1 : 0) + (aligned2 ? 1 : 0);
    const progressPct = Math.round(((score0 + score1 + score2) / 3) * 100);

    const allAligned = aligned0 && aligned1 && aligned2;

    return {
      intersection,
      focusErrorDist,
      raysConverged,
      ringStates,
      alignedCount,
      progressPct,
      allAligned,
    };
  }

  /**
   * Attempt to engage and lock the complete 3-ring combination.
   * Rejects incomplete or partial alignments with explicit diagnostic feedback.
   * @returns {{ success: boolean, evaluation: object }}
   */
  attemptEngage() {
    const evalResult = this.evaluate();
    if (this.solved) {
      return { success: false, alreadySolved: true, evaluation: evalResult };
    }

    if (evalResult.allAligned) {
      const avgErr =
        evalResult.ringStates.reduce((acc, s) => acc + s.error, 0) / evalResult.ringStates.length;
      this.lastLockAccuracy = Math.max(0, Math.min(100, Math.round(100 - avgErr * 2)));
      this.solved = true;
      // Snap cleanly to exact solution degrees on lock
      this.rings[0].angle = this.rings[0].targetAngle;
      this.rings[1].angle = this.rings[1].targetAngle;
      this.rings[2].angle = this.rings[2].targetAngle;
      this.feedback = {
        status: 'SUCCESS',
        message: 'TRIANGULATION LOCKED — Celestial bearings aligned!',
        timer: 3.0,
        shakeTimer: 0,
      };
      return { success: true, alreadySolved: false, evaluation: this.evaluate() };
    }

    const misaligned = evalResult.ringStates
      .filter((s) => !s.aligned)
      .map((s) => {
        if (s.blockedByConvergence) {
          return 'Ring III (Converge Rings I & II first)';
        }
        return `${s.label.split(' ')[0]} (${Math.round(s.error)}° off)`;
      });

    this.feedback = {
      status: 'ERROR',
      message: `Alignment rejected — ${misaligned.join(' · ')}`,
      timer: 2.6,
      shakeTimer: 0.35,
    };
    return { success: false, evaluation: evalResult };
  }

  /**
   * Advance feedback timers.
   * @param {number} dt
   */
  update(dt) {
    if (this.feedback.timer > 0) {
      this.feedback.timer = Math.max(0, this.feedback.timer - dt);
      if (this.feedback.timer === 0 && this.feedback.status === 'ERROR') {
        this.feedback.status = 'IDLE';
        this.feedback.message = 'Adjust rings until all 3 star bearings align.';
      }
    }
    if (this.feedback.shakeTimer > 0) {
      this.feedback.shakeTimer = Math.max(0, this.feedback.shakeTimer - dt);
    }
  }
}
