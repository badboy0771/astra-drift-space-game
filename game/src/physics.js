// ASTRA DRIFT — the movement model: thrust, a gentle pull from the star,
// drag so light the ship keeps drifting, and soft bounces off anything solid.
// Nothing here knows about planets or scores; it only moves a body.
import { GRAVITY, GRAVITY_MAX, SHIP_DRAG, SHIP_MAX_SPEED, SHIP_THRUST } from './config.js';

/** Pull `body` toward the star at (0, 0). Returns the pull's strength. */
export function applyGravity(body, dt) {
  const dx = -body.x;
  const dy = -body.y;
  const distSq = dx * dx + dy * dy;
  const dist = Math.sqrt(distSq) || 1;
  const pull = Math.min(GRAVITY / distSq, GRAVITY_MAX);
  body.vx += (dx / dist) * pull * dt;
  body.vy += (dy / dist) * pull * dt;
  return pull;
}

/** Add one frame of thrust in direction (x, y); the ship's nose follows it. */
export function applyThrust(body, x, y, dt) {
  body.vx += x * SHIP_THRUST * dt;
  body.vy += y * SHIP_THRUST * dt;
  body.angle = Math.atan2(y, x);
}

/** Coast the body forward, bleed a little speed, cap the top speed. */
export function integrate(body, dt) {
  const drag = Math.exp(-SHIP_DRAG * dt);
  body.vx *= drag;
  body.vy *= drag;
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > SHIP_MAX_SPEED) {
    body.vx = (body.vx / speed) * SHIP_MAX_SPEED;
    body.vy = (body.vy / speed) * SHIP_MAX_SPEED;
  }
  body.x += body.vx * dt;
  body.y += body.vy * dt;
}

/** True when two circles overlap; `out` receives the push-apart normal. */
export function circlesOverlap(ax, ay, ar, bx, by, br) {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  return { hit: dist < ar + br, dist, nx: dist === 0 ? 1 : dx / dist, ny: dist === 0 ? 0 : dy / dist };
}

/**
 * The autopilot's steering: the thrust vector that chases a desired
 * velocity toward (tx, ty), easing off as the ship arrives so it does not
 * overshoot the planet it is trying to scan.
 */
export function steerToward(body, tx, ty, arriveRadius) {
  const dx = tx - body.x;
  const dy = ty - body.y;
  const dist = Math.hypot(dx, dy);
  // Cruise fast across the Reach, but ease to a crawl on arrival: docking
  // at Haven Station only works under 75 px/s, and a scan wants a slow pass.
  const cruise = Math.min(SHIP_MAX_SPEED, 40 + dist * 0.35);
  const wantX = dist === 0 ? 0 : (dx / dist) * cruise;
  const wantY = dist === 0 ? 0 : (dy / dist) * cruise;
  let ax = wantX - body.vx;
  let ay = wantY - body.vy;
  const mag = Math.hypot(ax, ay);
  // Coast when the velocity is already close: a ship that burns the whole
  // way drinks its tank dry chasing a moving station. Accelerate, coast,
  // then brake — the deadband is what makes the fuel gauge a decision
  // instead of a countdown.
  if (mag < 30) return { x: 0, y: 0, thrusting: false, power: 0 };
  const scale = Math.min(1, mag / SHIP_THRUST);
  void arriveRadius;
  // `power` is the fraction of full thrust: a gentle correction sips fuel,
  // a full burn drinks it.
  return { x: (ax / mag) * scale, y: (ay / mag) * scale, thrusting: true, power: scale };
}
