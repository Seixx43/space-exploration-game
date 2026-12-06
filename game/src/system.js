// The game's rules and state, with no drawing and no browser in it: the star system,
// the ship, scanning, salvage, asteroids, fuel and hull, the win and the two ways to lose.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react (sounds, announcements) without the system knowing about screens or sound.
import {
  ANOMALY_OUTCOMES, ASTEROID_COUNT, COLLECT_RADIUS, FUEL, GATE, HULL, PLANETS, RELIC_UPGRADES,
  RELICS_TO_WIN, SCAN, SHIP, SITE_REWARD, STAR, WORLD,
} from './config.js';
import { createShip } from './ship.js';
import { createLog, LOG_BAD, LOG_GOOD, LOG_INFO, LOG_RELIC } from './log.js';

export const EVENT_SCAN_DONE = 1;
export const EVENT_COLLECT = 2;
export const EVENT_RELIC = 4;
export const EVENT_HIT = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_FUEL_LOW = 64;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createSystem(random) {
  const log = createLog(40);
  const shipApi = createShip(0, 0, 0);
  const ship = shipApi.ship;
  const state = {
    ship,
    planets: [],
    sites: [],
    asteroids: [],
    gate: { x: 0, y: 0 },
    fuel: FUEL.max,
    maxFuel: FUEL.max,
    hull: HULL.max,
    maxHull: HULL.max,
    thrustMul: 1,
    speedMul: 1,
    damageMul: 1,
    upgrades: [],
    particles: [],
    ore: 0,
    relics: 0,
    charted: 0,
    log,
    elapsed: 0,
    scanning: null,
    invulnerable: 0,
    over: false,
    won: false,
    cause: '',
    banner: '',
    bannerTime: 0,
    fuelWarned: false,
  };

  /** A small hash so an anomaly's find is fixed by its name, run after run. */
  function hashLabel(label) {
    let h = 0;
    for (let index = 0; index < label.length; index += 1) h = (h * 31 + label.charCodeAt(index)) | 0;
    return Math.abs(h);
  }

  /** Throw sparks, exhaust or salvage glints into the world; the renderer draws them. */
  function spawnParticles(x, y, count, color, speed, life, size) {
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: life * (0.6 + Math.random() * 0.4),
        maxLife: life,
        color,
        size: size * (0.6 + Math.random() * 0.8),
      });
    }
    if (state.particles.length > 400) state.particles.splice(0, state.particles.length - 400);
  }

  function updateParticles(dt) {
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
  }

  function placePlanets() {
    state.planets = PLANETS.map((def) => ({
      ...def,
      x: STAR.x + Math.cos(def.angle) * def.orbit,
      y: STAR.y + Math.sin(def.angle) * def.orbit,
      charted: false,
    }));
    state.sites = [];
    for (const planet of state.planets) {
      for (const site of planet.sites) {
        state.sites.push({
          type: site.type,
          label: site.label,
          value: site.value,
          planet: planet.name,
          x: planet.x + Math.cos(site.angle) * site.dist,
          y: planet.y + Math.sin(site.angle) * site.dist,
          revealed: false,
          collected: false,
        });
      }
    }
  }

  function placeAsteroids() {
    state.asteroids = [];
    for (let index = 0; index < ASTEROID_COUNT; index += 1) {
      const angle = random() * Math.PI * 2;
      const orbit = 1050 + random() * 1400;
      const speed = 8 + random() * 14;
      const tangent = angle + Math.PI / 2;
      state.asteroids.push({
        x: Math.cos(angle) * orbit,
        y: Math.sin(angle) * orbit,
        vx: Math.cos(tangent) * speed * (random() < 0.5 ? 1 : -1),
        vy: Math.sin(tangent) * speed * (random() < 0.5 ? 1 : -1),
        r: 10 + random() * 16,
        spin: (random() - 0.5) * 1.2,
        rot: random() * Math.PI * 2,
      });
    }
  }

  function reset() {
    placePlanets();
    placeAsteroids();
    state.gate.x = STAR.x + Math.cos(GATE.angle) * GATE.orbit;
    state.gate.y = STAR.y + Math.sin(GATE.angle) * GATE.orbit;
    shipApi.reset(state.gate.x + 60, state.gate.y, GATE.angle + Math.PI / 2);
    state.fuel = FUEL.start;
    state.maxFuel = FUEL.max;
    state.hull = HULL.max;
    state.maxHull = HULL.max;
    state.thrustMul = 1;
    state.speedMul = 1;
    state.damageMul = 1;
    state.upgrades = [];
    state.particles = [];
    state.ore = 0;
    state.relics = 0;
    state.charted = 0;
    state.elapsed = 0;
    state.scanning = null;
    state.invulnerable = 0;
    state.over = false;
    state.won = false;
    state.cause = '';
    state.banner = '';
    state.bannerTime = 0;
    state.fuelWarned = false;
    log.clear();
    log.add('Salvage run 7 — the Moth enters the Kestrel Reach.', LOG_INFO, 0);
    log.add('Chart all five worlds. Three relic beacons wait out there.', LOG_INFO, 0);
    log.add('Fuel is life: burn it on routes that pay.', LOG_INFO, 0);
  }

  /**
   * Where the pilot should fly next: the nearest uncharted world, then the
   * nearest relic still out there, then the Jump Gate once all three are aboard.
   * The compass in the HUD points at it.
   */
  function currentObjective() {
    let best = null;
    let bestDistance = Infinity;
    for (const planet of state.planets) {
      if (planet.charted) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = { x: planet.x, y: planet.y, label: `SCAN ${planet.name.toUpperCase()}`, distance: d };
      }
    }
    if (best) return best;
    for (const site of state.sites) {
      if (site.type !== 'relic' || site.collected) continue;
      const d = distance(ship.x, ship.y, site.x, site.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = { x: site.x, y: site.y, label: `RELIC — ${site.label.toUpperCase()}`, distance: d };
      }
    }
    if (best) return best;
    return {
      x: state.gate.x, y: state.gate.y,
      label: 'JUMP GATE',
      distance: distance(ship.x, ship.y, state.gate.x, state.gate.y),
    };
  }

  function nearestPlanet(x, y) {
    let best = null;
    let bestDistance = Infinity;
    for (const planet of state.planets) {
      const d = distance(x, y, planet.x, planet.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = planet;
      }
    }
    return { planet: best, distance: bestDistance };
  }

  /**
   * Start scanning a world within range. With `onlyPlanet` given, that world; otherwise
   * the nearest uncharted one. False when nothing is in range.
   */
  function requestScan(onlyPlanet) {
    if (state.scanning || state.over || state.won) return false;
    const target = onlyPlanet || nearestPlanet(ship.x, ship.y).planet;
    if (!target) return false;
    const d = distance(ship.x, ship.y, target.x, target.y);
    if (d > SCAN.range + target.size) return false;
    if (target.charted) {
      log.add(`${target.name} is already charted.`, LOG_INFO, state.elapsed);
      return false;
    }
    state.scanning = { planet: target, progress: 0 };
    return true;
  }

  /** A click on the map: scan the world clicked, when the ship is close enough to read it. */
  function scanAt(x, y) {
    if (state.scanning || state.over || state.won) return false;
    const { planet, distance: d } = nearestPlanet(x, y);
    if (!planet || d > planet.size + 110) return false;
    if (distance(ship.x, ship.y, planet.x, planet.y) > SCAN.range + planet.size) {
      log.add(`Too far to scan ${planet.name} — close to ${Math.round(SCAN.range)} units.`, LOG_BAD, state.elapsed);
      return false;
    }
    if (planet.charted) {
      log.add(`${planet.name} is already charted.`, LOG_INFO, state.elapsed);
      return false;
    }
    state.scanning = { planet, progress: 0 };
    return true;
  }

  function completeScan(planet) {
    planet.charted = true;
    state.charted += 1;
    const found = state.sites.filter((site) => site.planet === planet.name);
    for (const site of found) site.revealed = true;
    const names = found.map((site) => site.label).join(', ');
    log.add(`Charted ${planet.name} — ${planet.blurb}`, LOG_GOOD, state.elapsed);
    log.add(`  ${planet.name} hides: ${names}.`, LOG_INFO, state.elapsed);
  }

  /** An anomaly is a find, not an ore node: a cache, a supply pod, a hull patch, or a star chart. */
  function collectAnomaly(site) {
    const outcome = ANOMALY_OUTCOMES[hashLabel(site.label) % ANOMALY_OUTCOMES.length];
    if (outcome === 'supply') {
      state.fuel = Math.min(state.maxFuel, state.fuel + 40);
      log.add(`Frozen supply pod: +40 fuel — ${site.label}`, LOG_GOOD, state.elapsed);
    } else if (outcome === 'patch') {
      state.hull = Math.min(state.maxHull, state.hull + 30);
      log.add(`Hull patch kit found: +30 hull — ${site.label}`, LOG_GOOD, state.elapsed);
    } else if (outcome === 'chart') {
      // A star chart jumps the queue: it reveals the next uncharted world's sites
      // before the ship ever scans it. When the Reach is already charted it is ore.
      const target = state.planets.find((planet) => !planet.charted);
      if (target) {
        for (const other of state.sites) {
          if (other.planet === target.name) other.revealed = true;
        }
        log.add(`Star chart decoded: ${target.name}'s sites revealed — ${site.label}`, LOG_GOOD, state.elapsed);
      } else {
        state.ore += 40;
        log.add(`Star chart decoded: the Reach is already charted — +40 ore — ${site.label}`, LOG_GOOD, state.elapsed);
      }
    } else {
      state.ore += 40;
      log.add(`Signal cache cracked: +40 ore — ${site.label}`, LOG_GOOD, state.elapsed);
    }
    spawnParticles(site.x, site.y, 14, '#c9a7ff', 90, 0.7, 3);
    return EVENT_COLLECT;
  }

  /** A relic bolts an upgrade onto the Moth, in the order the relics are found. */
  function applyRelicUpgrade() {
    const upgrade = RELIC_UPGRADES[state.relics - 1];
    if (!upgrade) return;
    state.upgrades.push(upgrade.name);
    if (upgrade.maxFuel) {
      state.maxFuel = upgrade.maxFuel;
      state.fuel = Math.min(state.maxFuel, state.fuel + upgrade.fuelNow);
      log.add(`RELIC I — Fuel Tanks fitted: max fuel ${upgrade.maxFuel}, +${upgrade.fuelNow} fuel`, LOG_RELIC, state.elapsed);
    } else if (upgrade.thrustMul) {
      state.thrustMul = upgrade.thrustMul;
      state.speedMul = upgrade.speedMul;
      log.add('RELIC II — Ion Engines fitted: +18% thrust and top speed', LOG_RELIC, state.elapsed);
    } else if (upgrade.hullNow) {
      state.hull = Math.min(state.maxHull, state.hull + upgrade.hullNow);
      state.damageMul = upgrade.damageMul;
      log.add('RELIC III — Ablative Plating fitted: hull +50, damage taken -25%', LOG_RELIC, state.elapsed);
    }
  }

  function collectSite(site) {
    site.collected = true;
    if (site.type === 'anomaly') return collectAnomaly(site);
    const reward = SITE_REWARD[site.type](site);
    state.ore += reward.ore;
    state.fuel = Math.min(state.maxFuel, state.fuel + reward.fuel);
    log.add(reward.text, site.type === 'relic' ? LOG_RELIC : LOG_GOOD, state.elapsed);
    spawnParticles(site.x, site.y, 14, site.type === 'relic' ? '#c9a7ff' : '#f2c94c', 90, 0.7, 3);
    if (site.type === 'relic') {
      state.relics += 1;
      state.banner = 'RELIC RECOVERED';
      state.bannerTime = 2.5;
      spawnParticles(site.x, site.y, 30, '#e8c9ff', 160, 1.1, 4);
      applyRelicUpgrade();
      if (state.relics >= RELICS_TO_WIN) {
        log.add('All three relics aboard — reach the Jump Gate to go home!', LOG_RELIC, state.elapsed);
      }
      return EVENT_COLLECT | EVENT_RELIC;
    }
    return EVENT_COLLECT;
  }

  function damageHull(amount, cause) {
    if (state.invulnerable > 0 || state.over) return 0;
    state.hull = Math.max(0, state.hull - Math.round(amount * state.damageMul));
    state.invulnerable = HULL.invulnerable;
    spawnParticles(ship.x, ship.y, 18, '#ffb347', 170, 0.6, 3);
    log.add(cause, LOG_BAD, state.elapsed);
    if (state.hull <= 0) {
      state.over = true;
      state.cause = 'Hull breached — the Moth came apart in the Reach.';
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  /** One fixed step. `controls` is { thrust, brake, turn }. Returns EVENT_* bit flags. */
  function step(dt, controls) {
    if (state.over || state.won) return 0;
    let events = 0;
    state.elapsed += dt;
    if (state.bannerTime > 0) state.bannerTime = Math.max(0, state.bannerTime - dt);
    if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - dt);

    const burning = shipApi.step(dt, controls, {
      thrust: SHIP.thrust * state.thrustMul,
      maxSpeed: SHIP.maxSpeed * state.speedMul,
    });
    if (burning) {
      state.fuel -= FUEL.thrustDrain * dt;
      // Exhaust glints trail the engine while it burns.
      spawnParticles(
        ship.x - Math.cos(ship.angle) * 16, ship.y - Math.sin(ship.angle) * 16,
        2, '#ffb347', 40, 0.45, 2.5,
      );
    }
    updateParticles(dt);
    if (controls.brake) state.fuel -= FUEL.brakeDrain * dt;
    if (state.fuel <= FUEL.lowWarn && !state.fuelWarned) {
      state.fuelWarned = true;
      events |= EVENT_FUEL_LOW;
      log.add('Fuel low — find a cache or a wreck, or this run ends here.', LOG_BAD, state.elapsed);
    }
    if (state.fuel <= 0) {
      state.fuel = 0;
      state.over = true;
      state.cause = 'Out of fuel — the Moth drifts dark in the Reach.';
      return events | EVENT_OVER;
    }

    // Scanning: the beam holds only while the ship stays in range.
    if (state.scanning) {
      const { planet } = state.scanning;
      if (distance(ship.x, ship.y, planet.x, planet.y) > SCAN.range + planet.size + 60) {
        state.scanning = null;
        log.add(`Scan of ${planet.name} interrupted — drifted out of range.`, LOG_BAD, state.elapsed);
      } else {
        state.scanning.progress += dt / SCAN.seconds;
        if (state.scanning.progress >= 1) {
          completeScan(planet);
          state.scanning = null;
          events |= EVENT_SCAN_DONE;
        }
      }
    }

    // Asteroids drift; the belt keeps them inside the Reach.
    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.spin * dt;
      const r = Math.hypot(rock.x, rock.y);
      if (r > WORLD.radius) {
        const nx = rock.x / r;
        const ny = rock.y / r;
        const dot = rock.vx * nx + rock.vy * ny;
        rock.vx -= 2 * dot * nx;
        rock.vy -= 2 * dot * ny;
        rock.x = nx * (WORLD.radius - 1);
        rock.y = ny * (WORLD.radius - 1);
      }
    }

    // The ship against the rocks.
    for (const rock of state.asteroids) {
      if (distance(ship.x, ship.y, rock.x, rock.y) < rock.r + SHIP.radius) {
        const nx = (ship.x - rock.x) / Math.max(1, distance(ship.x, ship.y, rock.x, rock.y));
        const ny = (ship.y - rock.y) / Math.max(1, distance(ship.x, ship.y, rock.x, rock.y));
        ship.vx += nx * 140;
        ship.vy += ny * 140;
        events |= damageHull(HULL.asteroidHit, 'Asteroid strike — hull down.');
        if (events & EVENT_OVER) return events;
        break;
      }
    }

    // The ship against the worlds: a hard graze scrapes the hull and bounces off.
    for (const planet of state.planets) {
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < planet.size + SHIP.radius - 2) {
        const nx = (ship.x - planet.x) / Math.max(1, d);
        const ny = (ship.y - planet.y) / Math.max(1, d);
        ship.x = planet.x + nx * (planet.size + SHIP.radius - 2);
        ship.y = planet.y + ny * (planet.size + SHIP.radius - 2);
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= 1.6 * into * nx;
          ship.vy -= 1.6 * into * ny;
        }
        events |= damageHull(HULL.planetHit, `Scraped ${planet.name} — hull down.`);
        if (events & EVENT_OVER) return events;
        break;
      }
    }

    // Salvage: fly over a revealed site to take it.
    for (const site of state.sites) {
      if (!site.revealed || site.collected) continue;
      if (distance(ship.x, ship.y, site.x, site.y) < COLLECT_RADIUS) {
        events |= collectSite(site);
      }
    }

    // Home: all three relics aboard and the ship at the Jump Gate.
    if (state.relics >= RELICS_TO_WIN && distance(ship.x, ship.y, state.gate.x, state.gate.y) < GATE.radius + 60) {
      state.won = true;
      state.banner = 'THE REACH IS CHARTED';
      state.bannerTime = 4;
      log.add('Jump Gate reached — the Moth is going home.', LOG_RELIC, state.elapsed);
      return events | EVENT_WIN;
    }

    // The edge of the Reach: a soft wall that turns the ship back.
    const fromStar = Math.hypot(ship.x, ship.y);
    if (fromStar > WORLD.radius) {
      const nx = ship.x / fromStar;
      const ny = ship.y / fromStar;
      ship.x = nx * WORLD.radius;
      ship.y = ny * WORLD.radius;
      const into = ship.vx * nx + ship.vy * ny;
      if (into > 0) {
        ship.vx -= 2 * into * nx;
        ship.vy -= 2 * into * ny;
      }
    }

    return events;
  }

  reset();
  return { state, reset, step, requestScan, scanAt, nearestPlanet, currentObjective };
}
