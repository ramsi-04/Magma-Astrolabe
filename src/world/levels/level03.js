import { createPerimeterWalls, STANDARD_BOUNDS } from './LevelBuilder.js';

export function createLevel03() {
  return {
    id: 3,
    name: 'The Basalt Labyrinth',
    subtitle: 'Solve magma-drift bearing offsets hidden within branched obsidian corridors.',
    dawnDuration: 200,
    thermalIntegrity: 3,
    requireSpotlightForClues: false,
    theme: {
      bgInner: '#171b28',
      bgMid: '#10121c',
      bgOuter: '#07080e',
      tileR: 0,
      tileG: 3,
      tileB: 12,
    },
    spotlight: { enabled: false },
    vents: [],
    bounds: { ...STANDARD_BOUNDS },
    playerSpawn: { x: 145, y: 580 },
    walls: createPerimeterWalls([
      { x: 280, y: 230, w: 36, h: 270 },
      { x: 490, y: 82, w: 36, h: 195 },
      { x: 754, y: 82, w: 36, h: 195 },
      { x: 964, y: 230, w: 36, h: 270 },
      { x: 430, y: 472, w: 420, h: 36 },
    ]),
    lavaPools: [
      { id: 'l3_lava_w', x: 108, y: 290, w: 120, h: 74 },
      { id: 'l3_lava_e', x: 1052, y: 290, w: 120, h: 74 },
    ],
    bridges: [
      { x: 560, y: 468, w: 160, h: 44 },
    ],
    rockFormations: [
      { x: 400, y: 360, radius: 24, seed: 2.1 },
      { x: 880, y: 360, radius: 24, seed: 3.4 },
      { x: 640, y: 170, radius: 22, seed: 5.7 },
    ],
    lavaCracks: [
      [{ x: 330, y: 120 }, { x: 410, y: 175 }, { x: 470, y: 250 }],
      [{ x: 950, y: 120 }, { x: 870, y: 175 }, { x: 810, y: 250 }],
    ],
    zenithGate: { x: 640, y: 92, width: 150, height: 28 },
    dais: { x: 640, y: 344, outerRadius: 94, innerRadius: 66 },
    interactables: [
      {
        id: 'astrolabe_labyrinth',
        kind: 'astrolabe',
        x: 640,
        y: 344,
        collisionRadius: 34,
        interactRadius: 96,
        tag: 'LABYRINTH ASTROLABE',
        title: 'Sanctum Drift Astrolabe',
        description: 'Apply the recorded magma-drift offsets to calibrate all three bronze rings.',
        astrolabeConfig: {
          id: 'astrolabe_labyrinth',
          name: 'Sanctum Drift Astrolabe',
          toleranceDeg: 3.0,
          solution: { bearing1: 120, bearing2: 225, focusBearing: 172, focusRadius: 0.36, d1: 0.66, d2: 0.66 },
          initialAngles: { ring1: 10, ring2: 95, ring3: 320 },
        },
      },
      {
        id: 'l3_obelisk_a',
        kind: 'obelisk',
        x: 165,
        y: 155,
        collisionRadius: 22,
        interactRadius: 78,
        tag: 'DRIFT MONOLITH α',
        title: 'Northwest Drift Tablet',
        clueSummary: 'Ignis α (Ring I): Observed 105° + 15° Magma Drift',
        description:
          'Magnetic basalt skews the needle: "Observed Ignis α = 105°. Add +15° Magma Drift for Ring I."',
      },
      {
        id: 'l3_obelisk_b',
        kind: 'obelisk',
        x: 1115,
        y: 155,
        collisionRadius: 22,
        interactRadius: 78,
        tag: 'DRIFT MONOLITH β',
        title: 'Northeast Drift Tablet',
        clueSummary: 'Vega β (Ring II): Observed 245° − 20° Basalt Skew',
        description:
          'Basalt survey notes read: "Observed Vega β = 245°. Subtract 20° Basalt Skew for Ring II."',
      },
      {
        id: 'l3_obelisk_c',
        kind: 'obelisk',
        x: 1110,
        y: 575,
        collisionRadius: 22,
        interactRadius: 78,
        tag: 'DRIFT MONOLITH γ',
        title: 'Southward Convergence Pillar',
        clueSummary: 'Polaris γ (Ring III): Align Sight-Vane through Southern Focus P',
        description:
          'Southern meridian marker: "Intersect Ring I and Ring II in the southern sector, then aim Ring III through Focus P."',
      },
    ],
  };
}
