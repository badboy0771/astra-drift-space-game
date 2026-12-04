// ASTRA DRIFT — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer plus HUD paint what is
// there. The game moves between title, play, paused, mission complete and
// stranded.
//
// ?seed=N fixes the star system. ?shot=start|play|play2|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, DEFAULT_SEED, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COLLECT, EVENT_DOCK, EVENT_LOST, EVENT_SCAN, EVENT_WON } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { drawHud } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const hudCtx = canvas.getContext('2d');

// Tiny WebAudio blips, no files: a scan chirps, a scoop pings, a dock
// thunks, a win arpeggiates. Audio starts only after the player interacts.
let audioCtx = null;
function blip(freq, dur, type, gainValue) {
  try {
    audioCtx = audioCtx ?? new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainValue, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch {
    // No audio device, or the browser said no: the game plays silent.
  }
}
function playEventSound(events) {
  if (events & EVENT_SCAN) blip(880, 0.18, 'sine', 0.12);
  if (events & EVENT_COLLECT) blip(1320, 0.1, 'triangle', 0.1);
  if (events & EVENT_DOCK) blip(220, 0.25, 'square', 0.08);
  if (events & EVENT_WON) {
    blip(523, 0.15, 'sine', 0.12);
    setTimeout(() => blip(659, 0.15, 'sine', 0.12), 140);
    setTimeout(() => blip(784, 0.3, 'sine', 0.12), 280);
  }
  if (events & EVENT_LOST) blip(110, 0.6, 'sawtooth', 0.08);
}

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Readable from the outside (screenshots, smoke tests): what the staged
  // scene actually contains. Not part of play.
  window.__shotState = {
    screen: scene.screen,
    status: world.state.status,
    surveyed: world.state.surveyed.filter(Boolean).length,
    credits: world.state.credits,
    cargo: world.state.cargo,
    fuel: Math.round(world.state.ship.fuel),
    ship: { x: Math.round(world.state.ship.x), y: Math.round(world.state.ship.y) },
    log: world.state.log.map((e) => `${e.t} ${e.text}`),
    time: Math.round(world.state.time),
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { thrusting: false });
    drawHud(hudCtx, world.state, scene.screen, 0);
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
  let accumulator = 0;
  let last = performance.now();
  let lastThrust = { x: 0, y: 0, thrusting: false };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.state.status = 'playing';
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey all 8 planets. Watch your fuel.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_OVER;
    if (won && world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won
      ? `Mission complete. Score ${world.state.score}. Best ${best}.`
      : `Stranded. Surveyed ${world.state.surveyed.filter(Boolean).length} of 8 planets.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const clicked = input.takeClick();
    const starting = (actions & ACTION_CONFIRM || clicked)
      && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON);
    if (starting) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    // A click that just launched the game is not also a scan: the ship
    // starts docked at Haven Station, where there is nothing to scan.
    if (!starting && screen === SCREEN_PLAY && (actions & ACTION_SCAN || clicked)) {
      const events = world.step(0, { x: 0, y: 0, thrusting: false }, true, false);
      playEventSound(events);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0, thrusting: false }, false, true);
      return;
    }
    const thrust = input.direction();
    lastThrust = thrust;
    const events = world.step(STEP, thrust, false, false);
    playEventSound(events);
    if (world.state.status === 'won') endGame(true);
    else if (world.state.status === 'lost') endGame(false);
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
    renderer.draw(world.state, screen, lastThrust);
    drawHud(hudCtx, world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('ASTRA DRIFT. Press Enter or click to launch. Survey all 8 planets.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
