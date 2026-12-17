/**
 * Official 10-level campaign metadata catalog for Magma Astrolabe.
 * Individual level geometry, clues, spotlight, and vent configurations are
 * wired through the shared level loader.
 */
export const LEVEL_CATALOG = Object.freeze([
  { id: 1, name: 'The Sleeping Observatory', mechanicTag: 'Tutorial · Basic Alignment' },
  { id: 2, name: 'The Forgotten Lava Tubes', mechanicTag: 'Lava Tubes · 3-Star Triangulation' },
  { id: 3, name: 'The Basalt Labyrinth', mechanicTag: 'Labyrinth · Drift Offsets' },
  { id: 4, name: 'The Rotating Shadows', mechanicTag: 'Rotating Spotlight Cone' },
  { id: 5, name: 'The Awakening Vents', mechanicTag: 'Crusting Basalt Vents' },
  { id: 6, name: 'The Crumbling Passage', mechanicTag: 'Moving Vents · Inverse Clues' },
  { id: 7, name: 'The Celestial Chamber', mechanicTag: '4-Star Triangulation · Dual Relay' },
  { id: 8, name: 'The Inferno Observatory', mechanicTag: 'Restricted Cone · Dense Hazards' },
  { id: 9, name: 'The Last Star Alignment', mechanicTag: 'Multi-Stage Gauntlet' },
  { id: 10, name: 'The Final Dawn', mechanicTag: 'Ultimate Volcanic Finale' },
]);
