/**
 * 2D collision helpers for circle entities against rectangular walls,
 * circular rock/pedestal obstacles, and chamber boundaries.
 */

/**
 * Resolve circle vs axis-aligned rectangle collision by pushing the circle out
 * along the shallowest penetration axis so movement slides smoothly along walls.
 * @param {{ x: number, y: number, radius: number }} entity
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @returns {boolean} True if a collision occurred
 */
export function resolveCircleVsRect(entity, rect) {
  const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));

  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= entity.radius * entity.radius) {
    return false;
  }

  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    const overlap = entity.radius - dist;
    entity.x += (dx / dist) * overlap;
    entity.y += (dy / dist) * overlap;
    return true;
  }

  // Fallback when circle center lies directly inside the rectangle.
  const leftPen = entity.x - rect.x;
  const rightPen = rect.x + rect.w - entity.x;
  const topPen = entity.y - rect.y;
  const bottomPen = rect.y + rect.h - entity.y;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

  if (minPen === leftPen) entity.x = rect.x - entity.radius;
  else if (minPen === rightPen) entity.x = rect.x + rect.w + entity.radius;
  else if (minPen === topPen) entity.y = rect.y - entity.radius;
  else entity.y = rect.y + rect.h + entity.radius;
  return true;
}

/**
 * Resolve circle vs static circle obstacle (e.g., rock pillar or pedestal).
 * @param {{ x: number, y: number, radius: number }} entity
 * @param {{ x: number, y: number, radius: number }} obstacle
 * @returns {boolean}
 */
export function resolveCircleVsCircle(entity, obstacle) {
  const dx = entity.x - obstacle.x;
  const dy = entity.y - obstacle.y;
  const minDist = entity.radius + obstacle.radius;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return false;
  }

  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    const overlap = minDist - dist;
    entity.x += (dx / dist) * overlap;
    entity.y += (dy / dist) * overlap;
  } else {
    entity.y -= minDist;
  }
  return true;
}

/**
 * Clamp a circular entity inside rectangular playable bounds.
 * @param {{ x: number, y: number, radius: number }} entity
 * @param {{ x: number, y: number, w: number, h: number }} bounds
 */
export function clampCircleToBounds(entity, bounds) {
  entity.x = Math.max(bounds.x + entity.radius, Math.min(entity.x, bounds.x + bounds.w - entity.radius));
  entity.y = Math.max(bounds.y + entity.radius, Math.min(entity.y, bounds.y + bounds.h - entity.radius));
}

/**
 * Distance between two 2D points.
 * @param {number} ax
 * @param {number} ay
 * @param {number} bx
 * @param {number} by
 * @returns {number}
 */
export function distanceBetween(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
