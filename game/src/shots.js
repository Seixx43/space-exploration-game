// The screenshot scenes behind ?shot=cover|scan|discovery|victory. Each one plays the real
// rules forward from a fresh system for a fixed number of steps, steered by a simple
// autopilot (point at the target, burn, coast, brake, scan, collect), so the frame is what
// a real run looks like and the same seed always gives the same frame. The autopilot never
// cheats: it only presses the same controls a player has, and it burns fuel like one too —
// it coasts at speed and tops up at fuel caches on the long legs.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN } from './render.js';

const COVER_SECONDS = 14;
const SCAN_SECONDS = 90;
const DISCOVERY_SECONDS = 150;
const LEG_SECONDS = 260;
const VICTORY_LIMIT_SECONDS = 600;

/** Steer toward a point: turn to face it, burn while far and slow, brake early on approach. */
function flyToward(state, targetX, targetY) {
  const ship = state.ship;
  let want = Math.atan2(targetY - ship.y, targetX - ship.x);
  // Dodge the nearest rock dead ahead: steer away from it until it is past. Near a
  // world the pilot flies slow and deliberate, so no dodging there.
  const speed = Math.hypot(ship.vx, ship.vy);
  let nearPlanet = false;
  for (const planet of state.planets) {
    if (Math.hypot(ship.x - planet.x, ship.y - planet.y) < 350 + planet.size) {
      nearPlanet = true;
      break;
    }
  }
  let nearestRock = null;
  let nearestD = 130;
  if (!nearPlanet) {
    for (const rock of state.asteroids) {
      const dx = rock.x - ship.x;
      const dy = rock.y - ship.y;
      const d = Math.hypot(dx, dy);
      if (d >= nearestD) continue;
      const ahead = speed < 40 || (dx * ship.vx + dy * ship.vy) / (speed * d) > 0.6;
      if (ahead) {
        nearestRock = rock;
        nearestD = d;
      }
    }
  }
  if (nearestRock) want = Math.atan2(ship.y - nearestRock.y, ship.x - nearestRock.x);
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const distance = Math.hypot(dx, dy);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  // One approach law, no dead zone: the speed the ship wants falls as it nears the
  // point, so it coasts in slow instead of parking just out of reach. Cruise 150 —
  // drag steals speed in proportion to it, so a slower cruise is cheaper per mile —
  // with a dead band around the wanted speed so the pilot is not forever tapping
  // the thruster to hold an exact number.
  const desired = Math.min(150, Math.max(40, distance * 0.9));
  const thrust = distance > 40 && Math.abs(diff) < 0.6 && speed < desired * 0.85;
  const brake = speed > desired * 1.25 && speed > 40;
  return { thrust, brake, turn };
}

/** Hold still: brake to a stop, no thrust. Used while the scan beam is on a world. */
function holdStill(state) {
  return { thrust: false, brake: Math.hypot(state.ship.vx, state.ship.vy) > 30, turn: 0 };
}

/** A standoff point on the ship's own side of a world, so the approach never crosses it. */
function approachPoint(state, planet, standoff) {
  const dx = state.ship.x - planet.x;
  const dy = state.ship.y - planet.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  return { x: planet.x + (dx / d) * standoff, y: planet.y + (dy / d) * standoff };
}

/**
 * Collect a site the safe way: first fly to a staging point on the far side of the
 * site, on the radial line out from its world, then slide straight in along that line.
 * A direct flight at a site can cut across its world; the radial run never does.
 */
function collectSiteSafely(system, state, site, seconds) {
  const planet = state.planets.find((p) => p.name === site.planet);
  const dx = site.x - planet.x;
  const dy = site.y - planet.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  const staging = { x: planet.x + (dx / d) * (d + 90), y: planet.y + (dy / d) * (d + 90) };
  for (let index = 0; index < seconds / STEP; index += 1) {
    const controls = state.scanning ? holdStill(state) : flyToward(state, staging.x, staging.y);
    system.step(STEP, controls);
    if (Math.hypot(state.ship.x - staging.x, state.ship.y - staging.y) < 70) break;
    if (site.collected || state.over || state.won) return;
  }
  for (let index = 0; index < seconds / STEP; index += 1) {
    system.step(STEP, flyToward(state, site.x, site.y));
    if (site.collected || state.over || state.won) return;
  }
}

function planetByName(state, name) {
  return state.planets.find((planet) => planet.name === name);
}

function siteByLabel(state, label) {
  return state.sites.find((site) => site.label === label);
}

function near(state, x, y, radius) {
  return Math.hypot(state.ship.x - x, state.ship.y - y) < radius;
}

/** Fly to a world, scan it, and take its fuel caches and wrecks on the way out. */
function chartPlanet(system, state, planet, seconds) {
  const point = approachPoint(state, planet, 230);
  for (let index = 0; index < seconds / STEP; index += 1) {
    const d = Math.hypot(state.ship.x - planet.x, state.ship.y - planet.y);
    const controls = state.scanning ? holdStill(state) : flyToward(state, point.x, point.y);
    system.step(STEP, controls);
    if (!state.scanning && !planet.charted && d < 380) system.requestScan(planet);
    if (planet.charted) break;
    if (state.over || state.won) return;
  }
  // Top up at every fuel cache and wreck the scan revealed.
  for (const site of state.sites) {
    if (site.planet !== planet.name || !site.revealed || site.collected) continue;
    if (site.type !== 'fuel' && site.type !== 'wreck') continue;
    collectSiteSafely(system, state, site, 60);
    if (state.over || state.won) return;
  }
}

/**
 * Set `system` to the named scene and return the screen to draw, the camera mode and
 * the best score to show. Any other name is the cover.
 */
export function stageShot(name, system) {
  const state = system.state;
  system.reset();
  const ui = { mapMode: false, snapCamera: true, time: 1.23, best: 240 };

  if (name === 'scan') {
    // Chart Ember and take its fuel cache, then fly out to Tethys and hold the scan
    // beam on it: the ring, the percentage and the log are all in frame.
    const ember = planetByName(state, 'Ember');
    const tethys = planetByName(state, 'Tethys');
    chartPlanet(system, state, ember, 90);
    const point = approachPoint(state, tethys, 230);
    for (let index = 0; index < SCAN_SECONDS / STEP; index += 1) {
      const controls = state.scanning ? holdStill(state) : flyToward(state, point.x, point.y);
      system.step(STEP, controls);
      if (!state.scanning && state.charted === 1 && near(state, tethys.x, tethys.y, 380)) system.requestScan(tethys);
      if (state.scanning && state.scanning.progress > 0.55) break;
      if (state.over) break;
    }
    return { screen: SCREEN_PLAY, ui };
  }

  if (name === 'discovery') {
    // Chart Nyx by the honest route (Ember, then Tethys for fuel, then Karg's wreck),
    // fly to its third relic and take it: the banner and the log entry land in the
    // same frame as the ship at the relic site.
    const ember = planetByName(state, 'Ember');
    const tethys = planetByName(state, 'Tethys');
    const karg = planetByName(state, 'Karg');
    const nyx = planetByName(state, 'Nyx');
    const relic = siteByLabel(state, 'Relic beacon III');
    chartPlanet(system, state, ember, 90);
    chartPlanet(system, state, tethys, 120);
    chartPlanet(system, state, karg, 120);
    const point = approachPoint(state, nyx, 230);
    for (let index = 0; index < 60 / STEP; index += 1) {
      const controls = state.scanning ? holdStill(state) : flyToward(state, point.x, point.y);
      system.step(STEP, controls);
      if (!state.scanning && !nyx.charted && near(state, nyx.x, nyx.y, 380)) system.requestScan(nyx);
      if (nyx.charted) break;
      if (state.over) break;
    }
    collectSiteSafely(system, state, relic, DISCOVERY_SECONDS);
    state.bannerTime = 2.5;
    return { screen: SCREEN_PLAY, ui };
  }

  if (name === 'victory') {
    // Play a full winning run on autopilot: chart, take all three relics, reach the
    // gate. The victory panel shows the real totals of that run.
    const legs = [
      { planet: 'Ember', relic: null },
      { planet: 'Tethys', relic: 'Relic beacon I' },
      { planet: 'Karg', relic: 'Relic beacon II' },
      { planet: 'Nyx', relic: 'Relic beacon III' },
    ];
    for (let leg = 0; leg < legs.length; leg += 1) {
      const planet = planetByName(state, legs[leg].planet);
      chartPlanet(system, state, planet, 150);
      if (legs[leg].relic) {
        const relic = siteByLabel(state, legs[leg].relic);
        collectSiteSafely(system, state, relic, LEG_SECONDS);
      }
      if (state.over || state.won) break;
    }
    if (!state.won && !state.over) {
      for (let index = 0; index < VICTORY_LIMIT_SECONDS / STEP; index += 1) {
        system.step(STEP, flyToward(state, state.gate.x, state.gate.y));
        if (state.won || state.over) break;
      }
    }
    return { screen: state.won ? SCREEN_WIN : SCREEN_OVER, ui };
  }

  // Cover: the system map, the ship mid-flight between worlds, two worlds charted,
  // ore in the hold and the log already telling the story.
  ui.mapMode = true;
  const ember = planetByName(state, 'Ember');
  const vireo = planetByName(state, 'Vireo');
  chartPlanet(system, state, ember, 90);
  chartPlanet(system, state, vireo, 120);
  const tethys = planetByName(state, 'Tethys');
  for (let index = 0; index < COVER_SECONDS / STEP; index += 1) {
    system.step(STEP, flyToward(state, tethys.x - 500, tethys.y - 200));
    if (state.over) break;
  }
  return { screen: SCREEN_PLAY, ui };
}
