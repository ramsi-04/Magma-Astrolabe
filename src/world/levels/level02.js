import { createPerimeterWalls, STANDARD_BOUNDS } from './LevelBuilder.js';

export function createLevel02() {
  return {
    id: 2,
    name: 'The Forgotten Lava Tubes',
    subtitle: 'Wind through sunken magma conduits to gather star bearings across separated alcoves.',
    dawnDuration: 215,
    thermalIntegrity: 3,
    requireSpotlightForClues: false,
    theme: {
      bgInner: '#24171d',
      bgMid: '#150f16',
      bgOuter: '#08050a',
      tileR: 9,
      tileG: 1,
      tileB: 5,
    },
    spotlight: { enabled: false },
    vents: [],
    bounds: { ...STANDARD_BOUNDS },
    playerSpawn: { x: 165, y: 582 },
    // Winding S-curve lava tube walls + magma shelves
    walls: createPerimeterWalls([
      { x: 74, y: 392, w: 410, h: 48 },
      { x: 796, y: 248, w: 410, h: 48 },
    ]),
    lavaPools: [
      { id: 'l2_pool_south', x: 350, y: 518, w: 580, h: 48 },
      { id: 'l2_pool_north', x: 250, y: 120, w: 440, h: 46 },
    ],
    bridges: [
      { x: 930, y: 512, w: 180, h: 60 },
      { x: 205, y: 512, w: 145, h: 60 },
    ],
    rockFormations: [
      { x: 640, y: 480, radius: 24, seed: 1.8 },
      { x: 250, y: 290, radius: 26, seed: 3.1 },
      { x: 960, y: 400, radius: 24, seed: 4.4 },
      { x: 820, y: 150, radius: 22, seed: 5.9 },
    ],
    lavaCracks: [
      [{ x: 140, y: 470 }, { x: 290, y: 465 }, { x: 470, y: 472 }],
      [{ x: 560, y: 220 }, { x: 690, y: 260 }, { x: 760, y: 325 }],
      [{ x: 960, y: 130 }, { x: 1050, y: 185 }, { x: 1120, y: 225 }],
    ],
    zenithGate: { x: 1060, y: 92, width: 146, height: 28 },
    dais: { x: 610, y: 332, outerRadius: 92, innerRadius: 64 },
    interactables: [
      {
        id: 'astrolabe_tubes',
        kind: 'astrolabe',
        x: 610,
        y: 332,
        collisionRadius: 34,
        interactRadius: 96,
        tag: 'LAVA-TUBE ASTROLABE',
        title: 'Conduit Astrolabe Assembly',
        description:
          'Carved into the central gallery rock. Combine all three star-bearing records from the winding tube alcoves.',
        astrolabeConfig: {
          id: 'astrolabe_tubes',
          name: 'Conduit Astrolabe Assembly',
          toleranceDeg: 3.5,
          solution: { bearing1: 70, bearing2: 325, focusBearing: 38, focusRadius: 0.36, d1: 0.68, d2: 0.56 },
          initialAngles: { ring1: 210, ring2: 145, ring3: 300 },
        },
      },
      {
        id: 'l2_obelisk_a',
        kind: 'obelisk',
        x: 1105,
        y: 582,
        collisionRadius: 22,
        interactRadius: 80,
        tag: 'TUBE MONOLITH α',
        title: 'Eastern Vent Monolith',
        clueSummary: 'Ignis α (Ring I): 20° counter-clockwise from East (090°)',
        description: 'Warm soot obscures an ivory degree ring: "Ignis α lies 20° counter-clockwise from Due East (090°)."',
      },
      {
        id: 'l2_obelisk_b',
        kind: 'obelisk',
        x: 155,
        y: 175,
        collisionRadius: 22,
        interactRadius: 80,
        tag: 'TUBE MONOLITH β',
        title: 'Western Alcove Monolith',
        clueSummary: 'Caldera Vega β (Ring II): 35° before North (360°)',
        description: 'Etched deep within the northwest gallery: "Caldera Vega β sits 35° counter-clockwise before True North (360°)."',
      },
      {
        id: 'l2_obelisk_c',
        kind: 'obelisk',
        x: 1065,
        y: 168,
        collisionRadius: 22,
        interactRadius: 80,
        tag: 'TUBE MONOLITH γ',
        title: 'Zenith Conduit Monolith',
        clueSummary: 'Zenith Polaris γ (Ring III): Aim Sight-Vane through NE Focus P',
        description:
          'A surveyor tablet notes: "Cross α and β to reveal Focus P in the NE sky, then align Ring III through P."',
      },
    ],
  };
}
