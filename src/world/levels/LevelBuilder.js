/**
 * Shared boundary & structural builders for all 10 volcanic observatory chambers.
 */
export const STANDARD_BOUNDS = Object.freeze({ x: 74, y: 82, w: 1132, h: 564 });

export function createPerimeterWalls(extraWalls = []) {
  return [
    { x: 0, y: 0, w: 1280, h: 82 },
    { x: 0, y: 646, w: 1280, h: 74 },
    { x: 0, y: 82, w: 74, h: 564 },
    { x: 1206, y: 82, w: 74, h: 564 },
    ...extraWalls,
  ];
}
