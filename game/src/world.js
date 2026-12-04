// ASTRA DRIFT — the star system and the rules. One fixed seed builds the
// same eight planets, the same belt, the same three anomalies every time;
// step() moves the ship, spends fuel, scans, scoops and docks.
import { createRandom } from './random.js';
import {
  ANOMALY_VALUE, COLLECT_RADIUS, DOCK_MAX_SPEED, DOCK_RADIUS, FUEL_DRAIN,
  FUEL_MAX, PLANET_COUNT, REFUEL_AMOUNT, REFUEL_COST, RESOURCE_VALUE,
  SCAN_RANGE, SHIP_RADIUS, STAR_RADIUS,
} from './config.js';
import { applyGravity, applyThrust, circlesOverlap, integrate } from './physics.js';

export const EVENT_SCAN = 1;
export const EVENT_COLLECT = 2;
export const EVENT_DOCK = 4;
export const EVENT_WON = 8;
export const EVENT_LOST = 16;
export const EVENT_HIT = 32;

// The eight worlds of the Aurel Reach, near to far from the star.
const PLANET_DEFS = [
  { name: 'Cinder', orbit: 330, size: 26, colors: ['#e07840', '#8a3d1e'], resource: 'ore', blurb: 'Scorched iron world. Surface 410 C.' },
  { name: 'Tethra', orbit: 480, size: 34, colors: ['#3a9bd5', '#1d5f8a'], resource: 'ice', blurb: 'Shallow teal seas under thin cloud.' },
  { name: 'Marn', orbit: 630, size: 30, colors: ['#d8a24a', '#8a5f22'], resource: 'ore', blurb: 'Red dunes. Its moon Pip keeps it company.', moon: true },
  { name: 'Vell', orbit: 790, size: 38, colors: ['#4fae5a', '#1f6b2e'], resource: 'crystal', blurb: 'Canopy world, green from orbit.' },
  { name: 'Kessar', orbit: 990, size: 62, colors: ['#d8b06a', '#9a7433'], resource: 'crystal', blurb: 'Ringed giant. Its bands hide old wreckage.', ring: true },
  { name: 'Ithil', orbit: 1190, size: 48, colors: ['#7fd4e8', '#3d8fa8'], resource: 'ice', blurb: 'Pale ice giant, winds at 900 km/h.' },
  { name: 'Nocturne', orbit: 1410, size: 36, colors: ['#8a4a6b', '#4d2438'], resource: 'relic', blurb: 'Volcanic dark side, glowing cracks.' },
  { name: 'Aurel', orbit: 1630, size: 30, colors: ['#e8c85a', '#a8852a'], resource: 'relic', blurb: 'Far golden world, last light of the Reach.' },
];

const ANOMALY_DEFS = [
  { name: 'Whisper Signal', x: -720, y: 520, blurb: 'A repeating prime-number pulse. Nobody sent it.' },
  { name: 'Derelict Ark', x: 920, y: -780, blurb: 'A generation ship, dark for two centuries.' },
  { name: 'Void Bloom', x: -1280, y: -980, blurb: 'A flower of frozen light, growing in vacuum.' },
];

/** Where a planet is right now on its orbit around the star. */
export function planetPosition(planet) {
  return { x: Math.cos(planet.angle) * planet.orbit, y: Math.sin(planet.angle) * planet.orbit };
}

/** Where Haven Station is right now on its slow orbit. */
export function stationPosition(state) {
  return { x: Math.cos(state.station.angle) * state.station.orbit, y: Math.sin(state.station.angle) * state.station.orbit };
}

export function surveyedCount(state) {
  return state.surveyed.filter(Boolean).length;
}

function buildWorld(seed) {
  const rng = createRandom(seed);
  const planets = PLANET_DEFS.map((def) => ({
    ...def,
    angle: rng.range(0, Math.PI * 2),
    angleSpeed: rng.range(0.008, 0.02) * (rng.next() < 0.5 ? 1 : -1),
    spin: rng.range(0, Math.PI * 2),
  }));
  const nodes = [];
  for (let p = 0; p < planets.length; p += 1) {
    for (let n = 0; n < 3; n += 1) {
      nodes.push({
        planet: p, orbitR: planets[p].size + 55 + n * 34,
        angle: rng.range(0, Math.PI * 2), angleSpeed: rng.range(0.15, 0.4),
        resource: planets[p].resource, taken: false,
      });
    }
  }
  const asteroids = [];
  for (let i = 0; i < 130; i += 1) {
    asteroids.push({
      orbitR: rng.range(1052, 1140), angle: rng.range(0, Math.PI * 2),
      angleSpeed: rng.range(0.01, 0.03), size: rng.range(4, 14),
      spin: rng.range(0, Math.PI * 2), shade: rng.range(0.5, 1),
    });
  }
  const station = { name: 'Haven Station', orbit: 250, angle: rng.range(0, Math.PI * 2), angleSpeed: 0.03 };
  const start = { x: Math.cos(station.angle) * station.orbit, y: Math.sin(station.angle) * station.orbit };
  return {
    seed,
    time: 0,
    status: 'title',
    planets,
    nodes,
    asteroids,
    anomalies: ANOMALY_DEFS.map((a) => ({ ...a, scanned: false })),
    station,
    ship: { x: start.x + 40, y: start.y + 30, vx: 0, vy: 0, angle: -Math.PI / 2, fuel: FUEL_MAX },
    credits: 40,
    cargo: { ore: 0, ice: 0, crystal: 0, relic: 0 },
    surveyed: new Array(PLANET_COUNT).fill(false),
    particles: [],
    log: [],
    toast: null,
    strandedTimer: 0,
    score: 0,
    dockCooldown: 0,
    nothingCooldown: 0,
  };
}

export function createWorld(seed) {
  let state = buildWorld(seed);
  function addLog(text) {
    const mm = String(Math.floor(state.time / 60)).padStart(2, '0');
    const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
    state.log.push({ t: `T+${mm}:${ss}`, text });
    if (state.log.length > 7) state.log.shift();
  }
  function addParticles(x, y, count, color, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = Math.random() * speed;
      state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, maxLife: 0.6, color, size: 2 + Math.random() * 2 });
    }
    if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
  }
  function nearestScannable() {
    const ship = state.ship;
    // Unsurveyed planets and fresh anomalies first: those are the scans
    // that pay. Only when nothing new is in range does a scan re-report
    // a world already mapped (so a manual E still answers).
    for (let pass = 0; pass < 2; pass += 1) {
      let best = null;
      let bestDist = SCAN_RANGE;
      for (let i = 0; i < state.planets.length; i += 1) {
        if (pass === 0 && state.surveyed[i]) continue;
        if (pass === 1 && !state.surveyed[i]) continue;
        const pos = planetPosition(state.planets[i]);
        const d = Math.hypot(pos.x - ship.x, pos.y - ship.y) - state.planets[i].size;
        if (d < bestDist) { bestDist = d; best = { kind: 'planet', index: i }; }
      }
      for (let i = 0; i < state.anomalies.length; i += 1) {
        if (state.anomalies[i].scanned) continue;
        const a = state.anomalies[i];
        const d = Math.hypot(a.x - ship.x, a.y - ship.y);
        if (d < bestDist) { bestDist = d; best = { kind: 'anomaly', index: i }; }
      }
      if (best) return best;
    }
    return null;
  }

  function scan() {
    const target = nearestScannable();
    if (!target) {
      if (state.nothingCooldown <= 0) {
        addLog('Scan: no body in range. Fly closer.');
        state.nothingCooldown = 4;
      }
      return 0;
    }
    if (target.kind === 'planet') {
      const planet = state.planets[target.index];
      if (state.surveyed[target.index]) {
        if (state.nothingCooldown <= 0) {
          addLog(`${planet.name} already surveyed. ${planet.blurb}`);
          state.nothingCooldown = 4;
        }
        return EVENT_SCAN;
      }
      state.surveyed[target.index] = true;
      state.credits += 20;
      addLog(`SURVEYED ${planet.name} (+20 cr). ${planet.blurb}`);
      addParticles(state.ship.x, state.ship.y, 14, '#7fd4ff', 90);
      state.toast = { text: `${planet.name} surveyed — ${surveyedCount(state)}/8`, until: state.time + 2.5 };
      if (surveyedCount(state) === PLANET_COUNT) {
        state.status = 'won';
        state.score = state.credits + 200 + Math.max(0, 900 - Math.floor(state.time));
        addLog(`MISSION COMPLETE. Score ${state.score}.`);
        return EVENT_SCAN | EVENT_WON;
      }
      return EVENT_SCAN;
    }
    const anomaly = state.anomalies[target.index];
    anomaly.scanned = true;
    state.credits += ANOMALY_VALUE;
    addLog(`ANOMALY ${anomaly.name} (+${ANOMALY_VALUE} cr). ${anomaly.blurb}`);
    addParticles(state.ship.x, state.ship.y, 18, '#e8a7ff', 110);
    state.toast = { text: `${anomaly.name} logged (+${ANOMALY_VALUE} cr)`, until: state.time + 2.5 };
    return EVENT_SCAN;
  }

  return {
    get state() {
      return state;
    },
    reset() {
      state = buildWorld(seed);
    },
    /** Advance the world one fixed step. `attract` drifts the system behind the title screen. */
    step(dt, thrust, scanRequested, attract) {
      state.time += dt;
      state.dockCooldown = Math.max(0, state.dockCooldown - dt);
      state.nothingCooldown = Math.max(0, state.nothingCooldown - dt);
      for (const planet of state.planets) {
        planet.angle += planet.angleSpeed * dt;
        planet.spin += dt * 0.2;
      }
      state.station.angle += state.station.angleSpeed * dt;
      for (const rock of state.asteroids) rock.angle += rock.angleSpeed * dt;
      for (const node of state.nodes) node.angle += node.angleSpeed * dt;
      for (let i = state.particles.length - 1; i >= 0; i -= 1) {
        const p = state.particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) state.particles.splice(i, 1);
      }
      if (attract || state.status !== 'playing') return 0;
      const ship = state.ship;
      let events = 0;
      applyGravity(ship, dt);
      if (thrust.thrusting && ship.fuel > 0) {
        applyThrust(ship, thrust.x, thrust.y, dt);
        ship.fuel = Math.max(0, ship.fuel - FUEL_DRAIN * (thrust.power ?? 1) * dt);
        const backX = ship.x - Math.cos(ship.angle) * 16;
        const backY = ship.y - Math.sin(ship.angle) * 16;
        state.particles.push({
          x: backX, y: backY,
          vx: -Math.cos(ship.angle) * 120 + (Math.random() - 0.5) * 30,
          vy: -Math.sin(ship.angle) * 120 + (Math.random() - 0.5) * 30,
          life: 0.45, maxLife: 0.45, color: Math.random() < 0.5 ? '#ffb347' : '#ff7b2f', size: 2.5,
        });
      }
      integrate(ship, dt);
      // The star itself is a wall of fire: bounce off, do not enter.
      const starHit = circlesOverlap(0, 0, STAR_RADIUS, ship.x, ship.y, SHIP_RADIUS);
      if (starHit.hit) {
        ship.x = starHit.nx * (STAR_RADIUS + SHIP_RADIUS + 1);
        ship.y = starHit.ny * (STAR_RADIUS + SHIP_RADIUS + 1);
        ship.vx = starHit.nx * 120;
        ship.vy = starHit.ny * 120;
        events |= EVENT_HIT;
      }
      // Planets are solid: a soft bounce, no damage, just a scrape in the log.
      for (const planet of state.planets) {
        const pos = planetPosition(planet);
        const hit = circlesOverlap(pos.x, pos.y, planet.size, ship.x, ship.y, SHIP_RADIUS);
        if (hit.hit) {
          ship.x = pos.x + hit.nx * (planet.size + SHIP_RADIUS + 1);
          ship.y = pos.y + hit.ny * (planet.size + SHIP_RADIUS + 1);
          const into = ship.vx * hit.nx + ship.vy * hit.ny;
          if (into < 0) {
            ship.vx -= 1.6 * into * hit.nx;
            ship.vy -= 1.6 * into * hit.ny;
          }
          if (state.nothingCooldown <= 0) {
            addLog(`Hull scrape on ${planet.name}. Ease off the thrust.`);
            state.nothingCooldown = 4;
          }
          events |= EVENT_HIT;
        }
      }
      // Asteroids knock the ship around.
      for (const rock of state.asteroids) {
        const rx = Math.cos(rock.angle) * rock.orbitR;
        const ry = Math.sin(rock.angle) * rock.orbitR;
        if (Math.abs(rx - ship.x) > 60 || Math.abs(ry - ship.y) > 60) continue;
        const hit = circlesOverlap(rx, ry, rock.size, ship.x, ship.y, SHIP_RADIUS);
        if (hit.hit) {
          ship.x = rx + hit.nx * (rock.size + SHIP_RADIUS + 1);
          ship.y = ry + hit.ny * (rock.size + SHIP_RADIUS + 1);
          const into = ship.vx * hit.nx + ship.vy * hit.ny;
          if (into < 0) {
            ship.vx -= 1.7 * into * hit.nx;
            ship.vy -= 1.7 * into * hit.ny;
          }
          events |= EVENT_HIT;
        }
      }
      // Scoop resource nodes by flying over them.
      for (const node of state.nodes) {
        if (node.taken) continue;
        const planet = state.planets[node.planet];
        const pos = planetPosition(planet);
        const nx = pos.x + Math.cos(node.angle) * node.orbitR;
        const ny = pos.y + Math.sin(node.angle) * node.orbitR;
        if (Math.hypot(nx - ship.x, ny - ship.y) < COLLECT_RADIUS) {
          node.taken = true;
          state.cargo[node.resource] += 1;
          state.credits += RESOURCE_VALUE[node.resource];
          addLog(`Scooped 1 ${node.resource} near ${planet.name} (+${RESOURCE_VALUE[node.resource]} cr).`);
          addParticles(nx, ny, 10, '#ffe08a', 80);
          events |= EVENT_COLLECT;
        }
      }
      // Dock slow at Haven Station: fuel costs credits.
      const station = stationPosition(state);
      const dockDist = Math.hypot(station.x - ship.x, station.y - ship.y);
      const speed = Math.hypot(ship.vx, ship.vy);
      if (dockDist < DOCK_RADIUS && speed < DOCK_MAX_SPEED && ship.fuel <= 85
        && state.credits > 0 && state.dockCooldown <= 0) {
        const spend = Math.min(REFUEL_COST, state.credits);
        const gained = (spend / REFUEL_COST) * REFUEL_AMOUNT;
        state.credits -= spend;
        ship.fuel = Math.min(FUEL_MAX, ship.fuel + gained);
        ship.vx *= 0.2;
        ship.vy *= 0.2;
        state.dockCooldown = 1.5;
        addLog(`Refuelled at Haven Station (−${spend} cr, fuel ${Math.round(ship.fuel)}).`);
        state.toast = { text: `Refuelled — fuel ${Math.round(ship.fuel)}`, until: state.time + 2 };
        events |= EVENT_DOCK;
      }
      if (scanRequested) events |= scan();
      // Out of fuel and barely moving: stranded.
      if (ship.fuel <= 0 && speed < 8) {
        state.strandedTimer += dt;
        if (state.strandedTimer > 2.5) {
          state.status = 'lost';
          addLog('STRANDED. Fuel empty, drifting cold.');
          events |= EVENT_LOST;
        }
      } else {
        state.strandedTimer = 0;
      }
      return events;
    },
  };
}
