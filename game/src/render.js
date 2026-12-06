// Drawing only: the system's state and the current screen in, pixels out. The camera
// follows the ship up close or pulls out to a system map (M), and the HUD, the discovery
// log and the panels are drawn in screen space over it. Flat canvas shapes, gradients and
// text only: no images, no fonts to load. `ui.time` drives the flame flicker and the scan
// ring, so a screenshot scene can freeze it for a repeatable frame.
import { FONT, GATE, PALETTE, SHIP, STAR, WORLD } from './config.js';
import { createRandom } from './random.js';
import { LOG_BAD, LOG_GOOD, LOG_RELIC } from './log.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const SITE_LETTER = { ore: 'O', fuel: 'F', wreck: 'W', anomaly: '?', relic: 'R' };
const SITE_COLOR = { ore: '#f2c94c', fuel: '#58d68d', wreck: '#b8c0cc', anomaly: '#c9a7ff', relic: '#e8c9ff' };

function hashName(name) {
  let h = 0;
  for (let index = 0; index < name.length; index += 1) h = (h * 31 + name.charCodeAt(index)) | 0;
  return Math.abs(h);
}

export function createRenderer(canvas, seed) {
  const context = canvas.getContext('2d');
  const random = createRandom(seed || 1);
  const view = { width: 0, height: 0, dpr: 1 };
  const camera = { x: 0, y: 0, scale: 1 };
  const fonts = new Map();

  // The starfield and the nebulae are fixed in world space, so the same seed always
  // paints the same sky.
  const stars = [];
  for (let index = 0; index < 340; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * 3100;
    stars.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      r: 0.6 + random() * 1.5,
      bright: 0.35 + random() * 0.65,
    });
  }
  const nebulae = [];
  for (let index = 0; index < 6; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 600 + random() * 2000;
    nebulae.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      r: 420 + random() * 520,
      color: ['#1c2a55', '#3a1c4d', '#123a3a', '#33241c'][index % 4],
    });
  }

  function resize() {
    view.dpr = window.devicePixelRatio || 1;
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    canvas.width = Math.round(view.width * view.dpr);
    canvas.height = Math.round(view.height * view.dpr);
  }

  function font(size) {
    if (!fonts.has(size)) fonts.set(size, `600 ${size}px ${FONT}`);
    return fonts.get(size);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = weight ? `${weight} ${size}px ${FONT}` : font(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  /** The camera target for this frame: the ship up close, or the whole system on the map. */
  function cameraTarget(state, mapMode) {
    if (mapMode) {
      return { x: 0, y: 0, scale: Math.min(view.width / 6400, view.height / 6400) };
    }
    return { x: state.ship.x, y: state.ship.y, scale: 1 };
  }

  function updateCamera(state, mapMode, snap) {
    const target = cameraTarget(state, mapMode);
    if (snap) {
      camera.x = target.x;
      camera.y = target.y;
      camera.scale = target.scale;
      return;
    }
    const rate = 1 - Math.pow(0.001, 1 / 60);
    camera.x += (target.x - camera.x) * rate;
    camera.y += (target.y - camera.y) * rate;
    camera.scale += (target.scale - camera.scale) * rate;
  }

  function worldToScreen(x, y) {
    return {
      x: (x - camera.x) * camera.scale + view.width / 2,
      y: (y - camera.y) * camera.scale + view.height / 2,
    };
  }

  function screenToWorld(x, y) {
    return {
      x: (x - view.width / 2) / camera.scale + camera.x,
      y: (y - view.height / 2) / camera.scale + camera.y,
    };
  }

  function beginWorld() {
    context.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, view.width, view.height);
    context.setTransform(
      view.dpr * camera.scale, 0, 0, view.dpr * camera.scale,
      view.dpr * (view.width / 2 - camera.x * camera.scale),
      view.dpr * (view.height / 2 - camera.y * camera.scale),
    );
  }

  function beginScreen() {
    context.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  }

  function drawNebulaeAndStars() {
    for (const nebula of nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(5, 7, 15, 0)');
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of stars) {
      context.globalAlpha = star.bright;
      context.fillStyle = '#dfe8ff';
      context.fillRect(star.x - star.r / 2, star.y - star.r / 2, star.r, star.r);
    }
    context.globalAlpha = 1;
  }

  function drawStar(mapMode) {
    const glow = context.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.radius * 3.2);
    glow.addColorStop(0, 'rgba(255, 217, 160, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 170, 80, 0.16)');
    glow.addColorStop(1, 'rgba(255, 170, 80, 0)');
    context.fillStyle = glow;
    context.fillRect(STAR.x - STAR.radius * 3.2, STAR.y - STAR.radius * 3.2, STAR.radius * 6.4, STAR.radius * 6.4);
    const body = context.createRadialGradient(
      STAR.x - STAR.radius * 0.3, STAR.y - STAR.radius * 0.3, STAR.radius * 0.1,
      STAR.x, STAR.y, STAR.radius,
    );
    body.addColorStop(0, '#fff3d0');
    body.addColorStop(0.6, '#ffd9a0');
    body.addColorStop(1, '#ff9a3c');
    context.fillStyle = body;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius, 0, Math.PI * 2);
    context.fill();
    // On the system map the label is drawn at screen size, not world size.
    text('KESTREL', STAR.x, STAR.y + STAR.radius + 26, mapMode ? 15 / camera.scale : 15, PALETTE.muted, 'center');
  }

  function drawGate(state, mapMode) {
    const gate = state.gate;
    context.strokeStyle = PALETTE.gate;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(gate.x, gate.y, GATE.radius, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(gate.x, gate.y, GATE.radius - 10, 0, Math.PI * 2);
    context.stroke();
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2);
    context.fillStyle = `rgba(125, 227, 255, ${0.25 + 0.35 * pulse})`;
    context.beginPath();
    context.arc(gate.x, gate.y, GATE.radius - 16, 0, Math.PI * 2);
    context.fill();
    text('JUMP GATE', gate.x, gate.y + GATE.radius + 24, mapMode ? 15 / camera.scale : 14, PALETTE.gate, 'center');
  }

  function drawPlanet(planet, mapMode, time) {
    // On the system map a world is drawn larger than life, with a screen-size label,
    // so the map reads as places at a glance instead of dots.
    const size = mapMode ? Math.max(planet.size, 20 / camera.scale) : planet.size;
    const labelSize = mapMode ? 15 / camera.scale : 15;
    const subSize = mapMode ? 12 / camera.scale : 12;
    const glow = context.createRadialGradient(planet.x, planet.y, size * 0.6, planet.x, planet.y, size * 2.1);
    glow.addColorStop(0, planet.atmo + '55');
    glow.addColorStop(1, planet.atmo + '00');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(planet.x, planet.y, size * 2.1, 0, Math.PI * 2);
    context.fill();

    if (planet.ring) {
      context.strokeStyle = 'rgba(255, 194, 122, 0.55)';
      context.lineWidth = mapMode ? 7 / camera.scale : 7;
      context.beginPath();
      context.ellipse(planet.x, planet.y, size * 1.7, size * 0.45, -0.35, 0, Math.PI * 2);
      context.stroke();
    }

    // Sunlight comes from the star: the lit side faces (0, 0).
    const toStar = Math.atan2(-planet.y, -planet.x);
    const lightX = planet.x + Math.cos(toStar) * size * 0.35;
    const lightY = planet.y + Math.sin(toStar) * size * 0.35;
    const body = context.createRadialGradient(lightX, lightY, size * 0.1, planet.x, planet.y, size);
    body.addColorStop(0, planet.color);
    body.addColorStop(1, planet.dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(planet.x, planet.y, size, 0, Math.PI * 2);
    context.fill();

    // Surface patches, seeded by the planet's name so they never move.
    const patchRandom = createRandom(hashName(planet.name));
    context.fillStyle = planet.dark;
    for (let index = 0; index < 4; index += 1) {
      const angle = patchRandom() * Math.PI * 2;
      const dist = patchRandom() * size * 0.55;
      context.globalAlpha = 0.5;
      context.beginPath();
      context.arc(
        planet.x + Math.cos(angle) * dist, planet.y + Math.sin(angle) * dist,
        size * (0.14 + patchRandom() * 0.16), 0, Math.PI * 2,
      );
      context.fill();
    }
    context.globalAlpha = 1;

    text(planet.name.toUpperCase(), planet.x, planet.y + size + labelSize * 0.7, labelSize, PALETTE.text, 'center');
    if (!planet.charted) {
      text('UNCHARTED — scan me', planet.x, planet.y + size + labelSize * 2.1, subSize, PALETTE.scan, 'center');
    } else {
      text('CHARTED', planet.x, planet.y + size + labelSize * 2.1, subSize, PALETTE.fuel, 'center');
    }
    void time;
  }

  function drawSite(site, time, mapMode) {
    const k = mapMode ? 1 / camera.scale : 1;
    const bob = Math.sin(time * 2 + site.x) * 2;
    const y = site.y + bob;
    context.fillStyle = SITE_COLOR[site.type];
    context.beginPath();
    context.moveTo(site.x, y - 11 * k);
    context.lineTo(site.x + 11 * k, y);
    context.lineTo(site.x, y + 11 * k);
    context.lineTo(site.x - 11 * k, y);
    context.closePath();
    context.fill();
    context.fillStyle = '#0a0e1e';
    text(SITE_LETTER[site.type], site.x, y + 4.5 * k, 12 * k, '#0a0e1e', 'center', '700');
    if (site.type === 'relic') {
      const glow = context.createRadialGradient(site.x, y, 0, site.x, y, 34 * k);
      glow.addColorStop(0, 'rgba(201, 167, 255, 0.5)');
      glow.addColorStop(1, 'rgba(201, 167, 255, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(site.x, y, 34 * k, 0, Math.PI * 2);
      context.fill();
    }
    text(site.label, site.x, y + 28 * k, 12 * k, SITE_COLOR[site.type], 'center');
  }

  function drawAsteroid(rock) {
    context.save();
    context.translate(rock.x, rock.y);
    context.rotate(rock.rot);
    context.fillStyle = PALETTE.asteroid;
    context.beginPath();
    context.moveTo(-rock.r, -rock.r * 0.4);
    context.lineTo(-rock.r * 0.3, -rock.r);
    context.lineTo(rock.r * 0.7, -rock.r * 0.6);
    context.lineTo(rock.r, rock.r * 0.3);
    context.lineTo(rock.r * 0.4, rock.r);
    context.lineTo(-rock.r * 0.6, rock.r * 0.7);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.arc(-rock.r * 0.2, -rock.r * 0.1, rock.r * 0.3, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawShip(state, time) {
    const ship = state.ship;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (state.invulnerable > 0 && Math.floor(state.invulnerable * 10) % 2 === 0) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 20 + 8 * Math.sin(time * 42) + 5 * Math.sin(time * 97);
      const flame = context.createLinearGradient(-14, 0, -14 - flicker, 0);
      flame.addColorStop(0, '#ffd166');
      flame.addColorStop(1, 'rgba(255, 123, 47, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-12, -6);
      context.lineTo(-14 - flicker, 0);
      context.lineTo(-12, 6);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-12, -11);
    context.lineTo(-7, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipDark;
    context.beginPath();
    context.arc(6, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // A soft marker so the ship reads on the system map, with a screen-size dart in it.
    if (camera.scale < 0.5) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2 / camera.scale;
      context.beginPath();
      context.arc(ship.x, ship.y, 26 / camera.scale, 0, Math.PI * 2);
      context.stroke();
      const dart = 15 / camera.scale;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(ship.x + Math.cos(ship.angle) * dart, ship.y + Math.sin(ship.angle) * dart);
      context.lineTo(ship.x + Math.cos(ship.angle + 2.5) * dart, ship.y + Math.sin(ship.angle + 2.5) * dart);
      context.lineTo(ship.x + Math.cos(ship.angle - 2.5) * dart, ship.y + Math.sin(ship.angle - 2.5) * dart);
      context.closePath();
      context.fill();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.9;
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  /** The compass: an edge arrow and a NEXT line pointing at the current objective. */
  function drawCompass(state, ui) {
    const objective = ui.objective;
    if (!objective || ui.mapMode) return;
    const sx = (objective.x - camera.x) * camera.scale + view.width / 2;
    const sy = (objective.y - camera.y) * camera.scale + view.height / 2;
    const margin = 90;
    const onScreen = sx > margin && sx < view.width - margin && sy > margin && sy < view.height - margin;
    text(`NEXT ▸ ${objective.label} — ${Math.round(objective.distance).toLocaleString('en-US')}u`, view.width / 2, 58, 13, PALETTE.scan, 'center', '700');
    if (onScreen) return;
    // Clamp the marker to the viewport edge, inset so the label stays readable.
    const cx = Math.max(48, Math.min(view.width - 48, sx));
    const cy = Math.max(96, Math.min(view.height - 48, sy));
    const angle = Math.atan2(sy - cy, sx - cx);
    const pulse = 0.6 + 0.4 * Math.sin(ui.time * 4);
    context.save();
    context.translate(cx, cy);
    context.rotate(angle);
    context.globalAlpha = pulse;
    context.fillStyle = PALETTE.scan;
    context.beginPath();
    context.moveTo(16, 0);
    context.lineTo(-10, -11);
    context.lineTo(-4, 0);
    context.lineTo(-10, 11);
    context.closePath();
    context.fill();
    context.restore();
    context.globalAlpha = 1;
    text(objective.label, cx, cy + 30, 12, PALETTE.scan, 'center', '700');
  }

  function drawScan(state, time) {
    const scanning = state.scanning;
    if (!scanning) return;
    const planet = scanning.planet;
    const ship = state.ship;
    context.strokeStyle = 'rgba(125, 227, 255, 0.7)';
    context.lineWidth = 2;
    context.setLineDash([10, 8]);
    context.lineDashOffset = -time * 30;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.size + 26, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.strokeStyle = PALETTE.scan;
    context.lineWidth = 5;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.size + 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * scanning.progress);
    context.stroke();
    context.strokeStyle = 'rgba(125, 227, 255, 0.5)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(ship.x, ship.y);
    context.lineTo(planet.x, planet.y);
    context.stroke();
  }

  /** The scan's progress line, in screen space so it never slides off the top. */
  function drawScanLabel(state) {
    const planet = state.scanning.planet;
    const x = (planet.x - camera.x) * camera.scale + view.width / 2;
    const y = (planet.y - camera.y) * camera.scale + view.height / 2;
    const percent = Math.round(state.scanning.progress * 100);
    const labelY = Math.max(108, Math.min(view.height - 24, y - (planet.size + 40) * camera.scale));
    text(`SCANNING ${planet.name.toUpperCase()} — ${percent}%`, x, labelY, 16, PALETTE.scan, 'center');
  }

  function bar(x, y, width, height, fraction, color, label, valueText) {
    context.fillStyle = 'rgba(255, 255, 255, 0.14)';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
    context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text(label, x, y - 6, 12, PALETTE.muted, 'left');
    text(valueText, x + width, y - 6, 12, PALETTE.text, 'right');
  }

  function drawHud(state, best) {
    const margin = 18;
    text('DRIFTWARD', margin, 34, 20, PALETTE.text, 'left', '700');
    text(`Relics ${state.relics}/3  ·  Charted ${state.charted}/5`, margin, 56, 14, PALETTE.muted, 'left');
    const barWidth = 190;
    const fuelColor = state.fuel <= 25 ? PALETTE.fuelLow : PALETTE.fuel;
    bar(margin, 74, barWidth, 12, state.fuel / state.maxFuel, fuelColor, 'FUEL', `${Math.ceil(state.fuel)}`);
    bar(margin + barWidth + 24, 74, barWidth, 12, state.hull / state.maxHull, PALETTE.hull, 'HULL', `${Math.ceil(state.hull)}`);
    text(`ORE  ${state.ore}`, margin + barWidth * 2 + 48, 88, 18, PALETTE.ore, 'left', '700');
    // Relic pips.
    let pipX = margin + barWidth * 2 + 48;
    text('RELICS', pipX, 112, 12, PALETTE.muted, 'left');
    for (let index = 0; index < 3; index += 1) {
      const x = pipX + 62 + index * 24;
      context.fillStyle = index < state.relics ? PALETTE.relic : 'rgba(255, 255, 255, 0.14)';
      context.beginPath();
      context.moveTo(x, 100);
      context.lineTo(x + 8, 108);
      context.lineTo(x, 116);
      context.lineTo(x - 8, 108);
      context.closePath();
      context.fill();
    }
    // Upgrades the relics bolted on, so the ship's growth is visible at a glance.
    // Kept below the RELIC RECOVERED banner (y 140), which used to strike through it.
    if (state.upgrades.length > 0) {
      text(`UPGRADES  ${state.upgrades.join(' · ').toUpperCase()}`, pipX, 158, 12, PALETTE.relic, 'left', '700');
    }
    const minutes = Math.floor(state.elapsed / 60);
    const seconds = Math.floor(state.elapsed % 60);
    text(`TIME ${minutes}:${String(seconds).padStart(2, '0')}   BEST ORE ${best}`, view.width - margin, 34, 14, PALETTE.muted, 'right');
    if (state.relics >= 3) {
      text('ALL RELICS ABOARD — REACH THE JUMP GATE', view.width / 2, 34, 15, PALETTE.banner, 'center', '700');
    } else {
      text('Find the 3 relic beacons, then reach the Jump Gate', view.width / 2, 34, 14, PALETTE.muted, 'center');
    }
    text('W thrust · A/D turn · S brake · E scan · M map · P pause', margin, view.height - 16, 13, PALETTE.dim, 'left');
  }

  function drawLog(state) {
    const entries = state.log.entries.slice(-5);
    const width = 330;
    const lineHeight = 19;
    const height = 34 + entries.length * lineHeight + 10;
    const x = view.width - width - 18;
    const y = view.height - height - 18;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text('DISCOVERY LOG', x + 12, y + 22, 13, PALETTE.text, 'left', '700');
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const color = entry.kind === LOG_RELIC ? PALETTE.relic : entry.kind === LOG_GOOD ? PALETTE.fuel : entry.kind === LOG_BAD ? PALETTE.fuelLow : PALETTE.muted;
      const minutes = Math.floor(entry.time / 60);
      const seconds = Math.floor(entry.time % 60);
      const stamp = `${minutes}:${String(seconds).padStart(2, '0')}`;
      text(stamp, x + 12, y + 44 + index * lineHeight, 12, PALETTE.dim, 'left');
      const clipped = entry.text.length > 42 ? entry.text.slice(0, 41) + '…' : entry.text;
      text(clipped, x + 52, y + 44 + index * lineHeight, 12, color, 'left');
    }
  }

  function drawBanner(state) {
    // The end panel speaks for itself once the run is won or lost.
    if (state.won || state.over) return;
    if (state.bannerTime <= 0 || !state.banner) return;
    const alpha = Math.min(1, state.bannerTime);
    context.globalAlpha = alpha;
    text(state.banner, view.width / 2, 140, 30, PALETTE.banner, 'center', '800');
    context.globalAlpha = 1;
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const lineHeight = 30;
    const height = 150 + lines.length * lineHeight + 70;
    const x = (view.width - width) / 2;
    const y = (view.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text(title, view.width / 2, y + 66, 40, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], view.width / 2, y + 116 + index * lineHeight, 18, PALETTE.muted, 'center');
    }
    text(prompt, view.width / 2, y + height - 34, 20, PALETTE.ore, 'center', '700');
  }

  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = Math.floor(totalSeconds % 60);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  /** The run's grade, from its time and its haul: a reason to fly it again, faster. */
  function winRating(state) {
    if (state.elapsed < 180 && state.ore >= 200) return 'LEGENDARY SALVAGER — under 3:00 with 200+ ore';
    if (state.elapsed < 240) return 'MASTER SALVAGER — under 4:00';
    if (state.elapsed < 360) return 'SEASONED SALVAGER — under 6:00';
    return 'REACH CHARTED — the Moth made it home';
  }

  /** Paint one frame: the Reach, then the HUD and the log, then a panel for the screen. */
  function draw(state, screen, ui) {
    const mapMode = Boolean(ui.mapMode);
    updateCamera(state, mapMode, Boolean(ui.snapCamera));
    beginWorld();
    drawNebulaeAndStars();
    drawStar(mapMode);
    drawGate(state, mapMode);
    for (const planet of state.planets) drawPlanet(planet, mapMode, ui.time);
    for (const site of state.sites) {
      if (site.revealed && !site.collected) drawSite(site, ui.time, mapMode);
    }
    for (const rock of state.asteroids) drawAsteroid(rock);
    drawParticles(state);
    drawShip(state, ui.time);
    drawScan(state, ui.time);

    beginScreen();
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'DRIFTWARD',
        [
          'Salvage of the Kestrel Reach',
          'Chart all five worlds. Recover the three relic beacons.',
          'Bring them home to the Jump Gate — and mind your fuel.',
          `Best salvage so far: ${ui.best} ore`,
        ],
        'Press Space or click to launch',
      );
      return;
    }
    drawHud(state, ui.best);
    if (screen === SCREEN_PLAY) drawCompass(state, ui);
    drawLog(state);
    if (state.scanning) drawScanLabel(state);
    drawBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel('Lost in the Reach', [state.cause, `Ore salvaged: ${state.ore}   ·   Worlds charted: ${state.charted}/5`, `Best salvage: ${ui.best} ore`], 'Press Space or click to try again');
    } else if (screen === SCREEN_WIN) {
      drawPanel('THE REACH IS CHARTED', [winRating(state), `Time ${formatTime(state.elapsed)}   ·   Ore salvaged: ${state.ore}`, `Worlds charted: ${state.charted}/5   ·   Hull ${Math.ceil(state.hull)}%   ·   Fuel ${Math.ceil(state.fuel)}%`, 'The Moth jumps home with the relics aboard.'], 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld };
}
