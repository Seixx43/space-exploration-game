// Boot and the one loop: input is read every frame, the system advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, victory and game over.
// Sounds answer the system's events; the engine hum follows the throttle.
//
// ?seed=N fixes the starfield and the asteroids. ?shot=cover|scan|discovery|victory (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__game exposes the live state for testing.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createSystem, EVENT_COLLECT, EVENT_FUEL_LOW, EVENT_HIT, EVENT_OVER, EVENT_RELIC, EVENT_SCAN_DONE, EVENT_WIN } from './system.js';
import { ACTION_CONFIRM, ACTION_MAP, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const system = createSystem(createRandom(seed));
const renderer = createRenderer(canvas, seed);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, system);
  // The compass target for the staged frame, so the shot shows what a player sees.
  scene.ui.objective = system.currentObjective();
  // The staged state, for checking a scene from the console or a script.
  window.__shot = { screen: scene.screen, state: system.state };
  let painted = 0;
  function paint() {
    renderer.draw(system.state, scene.screen, scene.ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let mapMode = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    sound.unlock();
    sound.playClick();
    system.reset();
    mapMode = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart the Reach: three relics, then the Jump Gate.');
  }

  function endGame(won) {
    sound.setThrust(false);
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (system.state.ore > best) {
      best = system.state.ore;
      saveBest(best);
    }
    announce(won
      ? `The Reach is charted. ${system.state.ore} ore salvaged.`
      : `Lost in the Reach. ${system.state.cause} Ore salvaged ${system.state.ore}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN_DONE) {
      sound.playScanPing();
      const charted = system.state.charted;
      announce(`World charted. ${charted} of 5 charted.`);
    }
    if (events & EVENT_COLLECT) sound.playPickupChime();
    if (events & EVENT_RELIC) sound.playRelicFanfare();
    if (events & EVENT_HIT) {
      sound.playHitThud();
      announce(`Hull hit. ${Math.ceil(system.state.hull)} percent left.`);
    }
    if (events & EVENT_FUEL_LOW) {
      sound.playFuelAlarm();
      announce('Fuel low.');
    }
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PLAY && click) {
        const world = renderer.screenToWorld(click.x, click.y);
        if (system.scanAt(world.x, world.y)) sound.playScanPing();
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        sound.setThrust(false);
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) {
      if (system.requestScan()) sound.playScanPing();
    }
    if (actions & ACTION_MAP && screen === SCREEN_PLAY) {
      mapMode = !mapMode;
      sound.playClick();
      announce(mapMode ? 'System map.' : 'Flight view.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      system.step(STEP, { thrust: false, brake: false, turn: 0 });
      return;
    }
    const events = system.step(STEP, input.controls());
    sound.setThrust(system.state.ship.thrusting && screen === SCREEN_PLAY);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(system.state, screen, {
      best, mapMode, snapCamera: false, time: now / 1000,
      // The compass target, fresh every frame; the renderer draws it on the play screen.
      objective: screen === SCREEN_PLAY ? system.currentObjective() : null,
    });
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sound.setThrust(false);
      announce('Paused.');
    }
  });

  // The live state, for play-testing from the console or a script.
  window.__game = {
    get state() { return system.state; },
    get screen() { return screen; },
    start: startGame,
  };

  announce('Driftward. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
