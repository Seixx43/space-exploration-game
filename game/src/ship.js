// The salvage ship: position, velocity and heading, and nothing else. Thrust pushes
// along the nose and the ship keeps drifting after the burn ends; the brake fights the
// drift. No drawing and no browser in here: the system owns the rules, this owns motion.
import { SHIP } from './config.js';

/** A ship at the jump gate, nose pointing away from the star, tanks full. */
export function createShip(startX, startY, startAngle) {
  const ship = {
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    angle: startAngle,
    thrusting: false,
    braking: false,
  };

  function reset(x, y, angle) {
    ship.x = x;
    ship.y = y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = angle;
    ship.thrusting = false;
    ship.braking = false;
  }

  /**
   * One fixed step. `controls` is { thrust, brake, turn } with turn -1, 0 or 1.
   * `mods` optionally overrides thrust and top speed (relic upgrades): without it
   * the ship flies on its base numbers. Returns true while the engine is burning,
   * so the caller can drain fuel and hum.
   */
  function step(dt, controls, mods) {
    const thrust = mods?.thrust ?? SHIP.thrust;
    const maxSpeed = mods?.maxSpeed ?? SHIP.maxSpeed;
    ship.angle += controls.turn * SHIP.turn * dt;
    ship.thrusting = controls.thrust;
    ship.braking = controls.brake;
    if (controls.thrust) {
      ship.vx += Math.cos(ship.angle) * thrust * dt;
      ship.vy += Math.sin(ship.angle) * thrust * dt;
    }
    if (controls.brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 0) {
        const cut = Math.min(speed, SHIP.brake * dt);
        ship.vx -= (ship.vx / speed) * cut;
        ship.vy -= (ship.vy / speed) * cut;
      }
    }
    // A whisper of drag keeps a runaway drift in check without ever stopping the ship.
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > maxSpeed) {
      ship.vx = (ship.vx / speed) * maxSpeed;
      ship.vy = (ship.vy / speed) * maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    return ship.thrusting;
  }

  return { ship, reset, step };
}
