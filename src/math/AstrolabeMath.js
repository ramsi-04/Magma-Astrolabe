/**
 * Deterministic 2D compass-angle and ray-intersection mathematics
 * for the Magma Astrolabe triangulation system.
 *
 * Compass convention:
 *   0°   = North (0, -1)
 *   90°  = East  (1, 0)
 *   180° = South (0, 1)
 *   270° = West  (-1, 0)
 */

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

/**
 * Normalize any angle in degrees into [0, 360).
 * @param {number} deg
 * @returns {number}
 */
export function normalizeAngle(deg) {
  const wrapped = ((deg % 360) + 360) % 360;
  return wrapped === 360 ? 0 : wrapped;
}

/**
 * Signed shortest angular difference (target - current) in [-180, 180).
 * Positive means clockwise rotation is shorter; negative means counterclockwise.
 * @param {number} currentDeg
 * @param {number} targetDeg
 * @returns {number}
 */
export function signedAngleDiff(currentDeg, targetDeg) {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

/**
 * Absolute shortest angular distance between two compass bearings in [0, 180].
 * @param {number} aDeg
 * @param {number} bDeg
 * @returns {number}
 */
export function angularDistance(aDeg, bDeg) {
  return Math.abs(signedAngleDiff(aDeg, bDeg));
}

/**
 * Convert compass bearing (0° = North, clockwise) to a unit 2D direction vector
 * in screen/canvas coordinates (+x right, +y down).
 * @param {number} bearingDeg
 * @returns {{ x: number, y: number }}
 */
export function bearingToVector(bearingDeg) {
  const rad = bearingDeg * DEG_TO_RAD;
  return {
    x: Math.sin(rad),
    y: -Math.cos(rad),
  };
}

/**
 * Convert a 2D vector (dx, dy) in canvas coordinates to a compass bearing in [0, 360).
 * @param {number} dx
 * @param {number} dy
 * @returns {number}
 */
export function vectorToBearing(dx, dy) {
  const deg = Math.atan2(dx, -dy) * RAD_TO_DEG;
  return normalizeAngle(deg);
}

/**
 * Compute forward ray-ray intersection between Ray A (originA, bearingA)
 * and Ray B (originB, bearingB).
 * Returns null if rays are near-parallel or intersect behind either anchor.
 *
 * @param {{ x: number, y: number }} originA
 * @param {number} bearingA
 * @param {{ x: number, y: number }} originB
 * @param {number} bearingB
 * @param {number} [maxRadius=1.5]
 * @returns {{ x: number, y: number, tA: number, tB: number } | null}
 */
export function intersectBearingRays(originA, bearingA, originB, bearingB, maxRadius = 1.5) {
  const dirA = bearingToVector(bearingA);
  const dirB = bearingToVector(bearingB);

  const det = dirA.x * dirB.y - dirA.y * dirB.x;
  if (Math.abs(det) < 1e-4) {
    return null;
  }

  const rx = originB.x - originA.x;
  const ry = originB.y - originA.y;

  const tA = (rx * dirB.y - ry * dirB.x) / det;
  const tB = (rx * dirA.y - ry * dirA.x) / det;

  if (tA <= 0.02 || tB <= 0.02) {
    return null;
  }

  const x = originA.x + dirA.x * tA;
  const y = originA.y + dirA.y * tA;

  if (Math.hypot(x, y) > maxRadius) {
    return null;
  }

  return { x, y, tA, tB };
}

/**
 * Build a guaranteed-solvable Star Anchor placement given a target focus P,
 * target bearing from the anchor to P, and pullback distance behind P.
 *
 * @param {{ x: number, y: number }} focusPoint
 * @param {number} targetBearingDeg
 * @param {number} distance
 * @returns {{ x: number, y: number }}
 */
export function deriveAnchorPosition(focusPoint, targetBearingDeg, distance) {
  const dir = bearingToVector(targetBearingDeg);
  return {
    x: Number((focusPoint.x - dir.x * distance).toFixed(6)),
    y: Number((focusPoint.y - dir.y * distance).toFixed(6)),
  };
}
