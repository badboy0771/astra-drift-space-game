// ASTRA DRIFT — the screenshot scenes behind ?shot=start|play|play2|end.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot (fly to the next unsurveyed
// planet, scan it, scoop what is near, refuel at Haven Station when the
// gauge runs low), so the frame is what a real game looks like and the same
// seed always gives the same frame.
import { STEP } from './config.js';
import { planetPosition, stationPosition } from './world.js';
import { steerToward } from './physics.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const SCAN_AT = 280;

/** The autopilot's current destination: the station when fuel runs low, else the next unsurveyed planet in `order`. */
function pickTarget(state, order) {
  if (state.ship.fuel < 45 && state.status === 'playing') return { kind: 'station' };
  for (const index of order) {
    if (!state.surveyed[index]) return { kind: 'planet', index };
  }
  return null;
}

/**
 * One autopilot step: steer, and scan only when there is something new to
 * learn — the target planet while it is still unsurveyed, or an unscanned
 * anomaly drifting past. Scanning every step would spam the log with
 * "already surveyed".
 */
function autopilotStep(world, order) {
  const state = world.state;
  const target = pickTarget(state, order);
  if (!target) return { x: 0, y: 0, thrusting: false, power: 0 };
  let tx;
  let ty;
  if (target.kind === 'station') {
    const pos = stationPosition(state);
    tx = pos.x;
    ty = pos.y;
  } else {
    const pos = planetPosition(state.planets[target.index]);
    tx = pos.x;
    ty = pos.y;
  }
  const thrust = steerToward(state.ship, tx, ty, 0);
  const dist = Math.hypot(tx - state.ship.x, ty - state.ship.y);
  let scan = false;
  if (target.kind === 'planet' && !state.surveyed[target.index]) {
    scan = dist < SCAN_AT + state.planets[target.index].size;
  }
  if (!scan) {
    for (const anomaly of state.anomalies) {
      if (!anomaly.scanned && Math.hypot(anomaly.x - state.ship.x, anomaly.y - state.ship.y) < SCAN_AT) {
        scan = true;
        break;
      }
    }
  }
  const events = world.step(STEP, thrust, scan, false);
  void events;
  return thrust;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over the whole system. play: the ship at ringed Kessar
 * with a full log. play2: deep space past the belt. end: all eight planets
 * surveyed, the mission-complete screen.
 */
export function stageShot(name, world) {
  world.reset();
  world.state.status = 'playing';
  if (name === 'start') {
    world.state.status = 'title';
    for (let i = 0; i < 6 / STEP; i += 1) world.step(STEP, { x: 0, y: 0, thrusting: false }, false, true);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    // Fly straight to ringed Kessar and stop the moment it is surveyed
    // with a few log entries behind it: a mid-game frame, not a finished one.
    const order = [4, 3, 2, 1, 0, 5, 6, 7];
    for (let i = 0; i < 90 / STEP; i += 1) {
      if (world.state.status !== 'playing') break;
      autopilotStep(world, order);
      if (world.state.surveyed[4] && world.state.log.length >= 3) break;
    }
    return { screen: world.state.status === 'won' ? SCREEN_WON : SCREEN_PLAY };
  }
  if (name === 'play2') {
    // Head for the far side and stop out in the belt the first time the
    // ship is among the rocks with a survey and a few log entries behind
    // it: deep space, not a finished game.
    const order = [7, 6, 5, 4, 3, 2, 1, 0];
    for (let i = 0; i < 120 / STEP; i += 1) {
      if (world.state.status !== 'playing') break;
      autopilotStep(world, order);
      const r = Math.hypot(world.state.ship.x, world.state.ship.y);
      const surveyed = world.state.surveyed.filter(Boolean).length;
      if (surveyed >= 1 && r > 1050 && r < 1300 && world.state.ship.fuel > 30 && world.state.log.length >= 3) break;
    }
    return { screen: world.state.status === 'won' ? SCREEN_WON : SCREEN_PLAY };
  }
  // end: fly the whole survey until the mission completes (or the cap).
  const order = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 900 / STEP; i += 1) {
    if (world.state.status !== 'playing') break;
    autopilotStep(world, order);
  }
  return { screen: world.state.status === 'won' ? SCREEN_WON : world.state.status === 'lost' ? SCREEN_OVER : SCREEN_PLAY };
}
