// Every tuning number, colour and place name in one place. The Reach is a star system
// 5,900 units across; the camera follows the ship up close or pulls out to a system map.
// Nothing here depends on the screen size: the renderer scales the view to the window.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The star system itself: everything orbits the star Kestrel at (0, 0). */
export const WORLD = { radius: 2950 };
export const STAR = { name: 'Kestrel', x: 0, y: 0, radius: 120 };

/** The salvage ship: a triangle with real drift. Thrust pushes along the nose; nothing stops it. */
export const SHIP = {
  radius: 14,
  thrust: 260,
  turn: 3.4,
  brake: 220,
  drag: 0.1,
  maxSpeed: 430,
};

/** Fuel: every burn is a decision. Thrust drains it; only caches and wrecks refill it. */
export const FUEL = { max: 100, start: 100, thrustDrain: 6, brakeDrain: 3, lowWarn: 25 };

/** Hull: asteroids and hard planetfalls hurt. A hit buys a short grace period. */
export const HULL = { max: 100, asteroidHit: 18, planetHit: 10, invulnerable: 1.2 };

/** Scanning: hold near a planet and scan it to reveal what it hides. */
export const SCAN = { range: 340, seconds: 1.2 };

/** How close the ship must fly to a revealed site to collect it. */
export const COLLECT_RADIUS = 54;

/** The jump gate home: reach it with all three relics and the Reach is charted. */
export const GATE = { angle: 3.6, orbit: 380, radius: 34 };
export const RELICS_TO_WIN = 3;

/** Drifting rocks in the belt between Vireo and Karg. */
export const ASTEROID_COUNT = 26;

/**
 * The five worlds of the Reach, near to far. Outer worlds are richer: the map rewards
 * going further, and the three relics wait on the three outer worlds.
 */
export const PLANETS = [
  {
    name: 'Ember', orbit: 480, angle: 0.6, size: 46,
    color: '#e5534b', dark: '#8f2f28', atmo: '#ff8a5c', ring: false,
    blurb: 'A scorched iron world, close to the star.',
    sites: [
      { type: 'ore', angle: 2.1, dist: 120, value: 20, label: 'Iron ridge' },
      { type: 'fuel', angle: 4.4, dist: 110, value: 40, label: 'Fuel cache' },
    ],
  },
  {
    name: 'Vireo', orbit: 880, angle: 2.4, size: 58,
    color: '#58b368', dark: '#2f6b3a', atmo: '#9fe8a8', ring: false,
    blurb: 'Green seas under a thin sky. Something fell here once.',
    sites: [
      { type: 'ore', angle: 0.9, dist: 140, value: 30, label: 'Copper flats' },
      { type: 'ore', angle: 3.5, dist: 130, value: 30, label: 'Old mine tailings' },
      { type: 'anomaly', angle: 5.2, dist: 150, value: 30, label: 'Strange signal' },
    ],
  },
  {
    name: 'Tethys', orbit: 1350, angle: 4.2, size: 66,
    color: '#4fa3e5', dark: '#245a8f', atmo: '#a8d8ff', ring: false,
    blurb: 'An ocean world. The first relic beacon sleeps in its shallows.',
    sites: [
      { type: 'ore', angle: 1.6, dist: 150, value: 45, label: 'Titanium reef' },
      { type: 'ore', angle: 4.0, dist: 140, value: 45, label: 'Sunken freighter' },
      { type: 'fuel', angle: 5.6, dist: 130, value: 40, label: 'Fuel cache' },
      { type: 'relic', angle: 0.2, dist: 160, value: 0, label: 'Relic beacon I' },
    ],
  },
  {
    name: 'Karg', orbit: 1950, angle: 1.2, size: 74,
    color: '#e08a3c', dark: '#8a4d1c', atmo: '#ffc27a', ring: true,
    blurb: 'A ringed desert. A derelict hauler broke apart above it.',
    sites: [
      { type: 'ore', angle: 2.6, dist: 160, value: 60, label: 'Gold dunes' },
      { type: 'ore', angle: 5.0, dist: 150, value: 60, label: 'Crashed probe field' },
      { type: 'wreck', angle: 3.8, dist: 170, value: 0, label: 'Derelict hauler' },
      { type: 'relic', angle: 0.7, dist: 180, value: 0, label: 'Relic beacon II' },
    ],
  },
  {
    name: 'Nyx', orbit: 2600, angle: 5.1, size: 62,
    color: '#9b7ede', dark: '#4d3678', atmo: '#cdb4ff', ring: false,
    blurb: 'The far ice world. The last relic waits in the dark.',
    sites: [
      { type: 'ore', angle: 1.1, dist: 150, value: 90, label: 'Platinum glacier' },
      { type: 'ore', angle: 2.9, dist: 160, value: 90, label: 'Frozen vault' },
      { type: 'ore', angle: 4.6, dist: 140, value: 90, label: 'Comet tailings' },
      { type: 'anomaly', angle: 5.8, dist: 170, value: 40, label: 'The whispering dark' },
      { type: 'relic', angle: 0.4, dist: 180, value: 0, label: 'Relic beacon III' },
    ],
  },
];

/** What a site gives when collected, by kind. */
export const SITE_REWARD = {
  ore: (site) => ({ ore: site.value, fuel: 0, text: `Salvaged ${site.value} ore — ${site.label}` }),
  fuel: () => ({ ore: 0, fuel: 40, text: 'Fuel cache tapped: +40 fuel' }),
  wreck: () => ({ ore: 15, fuel: 25, text: 'Derelict hauler stripped: +15 ore, +25 fuel' }),
  relic: (site) => ({ ore: 0, fuel: 0, text: `RELIC RECOVERED — ${site.label}` }),
};

/**
 * What each recovered relic bolts onto the Moth, in the order the relics are
 * found. A relic is not just a key for the gate: it changes how the ship flies.
 */
export const RELIC_UPGRADES = [
  { key: 'tanks', name: 'Fuel Tanks', maxFuel: 140, fuelNow: 25 },
  { key: 'ion', name: 'Ion Engines', thrustMul: 1.18, speedMul: 1.18 },
  { key: 'plate', name: 'Ablative Plating', hullNow: 50, damageMul: 0.75 },
];

/**
 * What an anomaly hides: one of four finds, fixed per site by its name, so the
 * same run always finds the same thing in the same place. An anomaly is a small
 * story now, not just another ore node.
 */
export const ANOMALY_OUTCOMES = ['cache', 'supply', 'patch', 'chart'];

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e1e',
  star: '#ffd9a0',
  ship: '#e8f1ff',
  shipDark: '#7d8fb0',
  flame: '#ffb347',
  thrust: '#ff7b2f',
  text: '#eef1f5',
  muted: '#8b93a3',
  dim: '#5a6274',
  fuel: '#58d68d',
  fuelLow: '#e5534b',
  hull: '#4fa3e5',
  ore: '#f2c94c',
  relic: '#c9a7ff',
  panel: 'rgba(10, 14, 30, 0.82)',
  panelEdge: '#2a3450',
  scan: '#7de3ff',
  gate: '#7de3ff',
  asteroid: '#8a7f74',
  banner: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best salvage run is kept between visits (this browser only). */
export const BEST_KEY = 'driftward.best-ore';
