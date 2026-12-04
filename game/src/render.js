// ASTRA DRIFT — the painter. A camera follows the ship through the system;
// behind it, three parallax star layers and a nebula wash; ahead of it, the
// sun, eight distinct planets, the belt, the station, and the little survey
// ship with its engine flame and drifting exhaust trail.
import { STAR_RADIUS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { planetPosition, stationPosition, surveyedCount } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TILE_W = 1600;
const TILE_H = 1000;

function makeStars(count, seed) {
  let s = seed;
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = (s / 4294967296) * TILE_W;
    s = (s * 1664525 + 1013904223) >>> 0;
    const y = (s / 4294967296) * TILE_H;
    s = (s * 1664525 + 1013904223) >>> 0;
    const r = 0.6 + (s / 4294967296) * 1.5;
    s = (s * 1664525 + 1013904223) >>> 0;
    const tint = s % 3;
    stars.push({ x, y, r, tint });
  }
  return stars;
}

function makeNebula() {
  const off = document.createElement('canvas');
  off.width = VIEW_WIDTH;
  off.height = VIEW_HEIGHT;
  const ctx = off.getContext('2d');
  const blobs = [
    [220, 180, 420, 'rgba(88, 60, 160, 0.20)'],
    [1050, 140, 380, 'rgba(30, 110, 150, 0.18)'],
    [900, 700, 460, 'rgba(150, 60, 90, 0.15)'],
    [180, 680, 360, 'rgba(40, 90, 140, 0.16)'],
    [640, 420, 520, 'rgba(70, 40, 120, 0.10)'],
  ];
  for (const [x, y, r, color] of blobs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  }
  return off;
}

const STAR_COLORS = ['#ffffff', '#cfe4ff', '#ffe9c4'];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const nebula = makeNebula();
  const layers = [
    { stars: makeStars(150, 12345), factor: 0.15, alpha: 0.55 },
    { stars: makeStars(110, 67890), factor: 0.35, alpha: 0.8 },
    { stars: makeStars(70, 24680), factor: 0.6, alpha: 1 },
  ];

  function drawStarfield(camX, camY) {
    for (const layer of layers) {
      const ox = ((-camX * layer.factor) % TILE_W + TILE_W) % TILE_W;
      const oy = ((-camY * layer.factor) % TILE_H + TILE_H) % TILE_H;
      ctx.globalAlpha = layer.alpha;
      for (const star of layer.stars) {
        let x = star.x - ox;
        let y = star.y - oy;
        if (x < -4) x += TILE_W;
        if (y < -4) y += TILE_H;
        if (x > VIEW_WIDTH || y > VIEW_HEIGHT) continue;
        ctx.fillStyle = STAR_COLORS[star.tint];
        ctx.beginPath();
        ctx.arc(x, y, star.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(planet, time) {
    const pos = planetPosition(planet);
    const [c1, c2] = planet.colors;
    if (planet.ring) {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(232, 200, 130, 0.75)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, planet.size * 1.9, planet.size * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 200, 130, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, planet.size * 2.2, planet.size * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const g = ctx.createRadialGradient(
      pos.x - planet.size * 0.35, pos.y - planet.size * 0.35, planet.size * 0.1,
      pos.x, pos.y, planet.size,
    );
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.size, 0, Math.PI * 2);
    ctx.fill();
    // Surface marks: a few darker patches, fixed per planet.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 4; i += 1) {
      const a = planet.spin + i * 1.7;
      const r = planet.size * (0.3 + (i % 3) * 0.18);
      ctx.beginPath();
      ctx.arc(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r * 0.8, planet.size * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    if (planet.moon) {
      const mx = pos.x + Math.cos(time * 0.5) * (planet.size + 26);
      const my = pos.y + Math.sin(time * 0.5) * (planet.size + 26);
      ctx.fillStyle = '#cfc8b8';
      ctx.beginPath();
      ctx.arc(mx, my, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9a9280';
      ctx.beginPath();
      ctx.arc(mx - 2, my - 1, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return pos;
  }

  function drawShip(ship, thrusting) {
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    if (thrusting) {
      const flick = 14 + Math.random() * 8;
      ctx.fillStyle = '#ff9a2f';
      ctx.beginPath();
      ctx.moveTo(-12, 5);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-12, -5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.moveTo(-12, 3);
      ctx.lineTo(-12 - flick * 0.6, 0);
      ctx.lineTo(-12, -3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#f2f5f7';
    ctx.strokeStyle = '#ff8c2f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 10);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#57c8ff';
    ctx.beginPath();
    ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStation(state) {
    const pos = stationPosition(state);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(state.time * 0.25);
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#2a4a66';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cfe8ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-34, 0);
    ctx.lineTo(-14, 0);
    ctx.moveTo(14, 0);
    ctx.lineTo(34, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-34, -6, 12, 12);
    ctx.fillRect(22, -6, 12, 12);
    ctx.restore();
    ctx.fillStyle = '#bfe3ff';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HAVEN STATION', pos.x, pos.y + 44);
  }

  return {
    draw(state, screen, fx) {
      // Camera: the title pulls back to show the whole Reach; play rides the ship.
      let camX = state.ship.x;
      let camY = state.ship.y;
      let scale = 1;
      if (screen === SCREEN_TITLE) {
        camX = 0;
        camY = 0;
        scale = 0.22;
      }
      ctx.fillStyle = '#05070f';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      const nebOx = ((-camX * 0.05) % 200 + 200) % 200 - 100;
      const nebOy = ((-camY * 0.05) % 200 + 200) % 200 - 100;
      ctx.drawImage(nebula, nebOx - 100, nebOy - 100, VIEW_WIDTH + 200, VIEW_HEIGHT + 200);
      drawStarfield(camX, camY);
      ctx.save();
      ctx.translate(VIEW_WIDTH / 2 - camX * scale, VIEW_HEIGHT / 2 - camY * scale);
      ctx.scale(scale, scale);
      // Faint orbit rings, so the map reads at a glance.
      ctx.strokeStyle = 'rgba(160, 200, 255, 0.12)';
      ctx.lineWidth = 1 / scale;
      for (const planet of state.planets) {
        ctx.beginPath();
        ctx.arc(0, 0, planet.orbit, 0, Math.PI * 2);
        ctx.stroke();
      }
      // The sun.
      const sun = ctx.createRadialGradient(0, 0, 10, 0, 0, STAR_RADIUS * 2.4);
      sun.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
      sun.addColorStop(0.35, 'rgba(255, 180, 80, 0.55)');
      sun.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(0, 0, STAR_RADIUS * 2.4, 0, Math.PI * 2);
      ctx.fill();
      const core = ctx.createRadialGradient(-20, -20, 5, 0, 0, 92);
      core.addColorStop(0, '#fff6c8');
      core.addColorStop(0.6, '#ffb347');
      core.addColorStop(1, '#e86a1e');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, 92, 0, Math.PI * 2);
      ctx.fill();
      // Anomalies: pulsing markers worth flying to.
      for (const anomaly of state.anomalies) {
        if (anomaly.scanned) continue;
        const pulse = 1 + Math.sin(state.time * 3) * 0.25;
        ctx.strokeStyle = '#e8a7ff';
        ctx.lineWidth = 2 / scale;
        ctx.beginPath();
        ctx.arc(anomaly.x, anomaly.y, 16 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#e8a7ff';
        ctx.beginPath();
        ctx.arc(anomaly.x, anomaly.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `${12 / scale}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText('?', anomaly.x, anomaly.y - 24);
      }
      // The asteroid belt.
      for (const rock of state.asteroids) {
        const rx = Math.cos(rock.angle) * rock.orbitR;
        const ry = Math.sin(rock.angle) * rock.orbitR;
        ctx.fillStyle = `rgba(${140 * rock.shade | 0}, ${130 * rock.shade | 0}, ${120 * rock.shade | 0}, 0.9)`;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rock.spin + rock.angle);
        ctx.fillRect(-rock.size / 2, -rock.size / 2, rock.size, rock.size * 0.8);
        ctx.restore();
      }
      // Planets, with name tags and a marker on the surveyed ones.
      for (let i = 0; i < state.planets.length; i += 1) {
        const planet = state.planets[i];
        const pos = drawPlanet(planet, state.time);
        ctx.font = `${13 / scale}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = state.surveyed[i] ? '#8fe3a0' : '#dfe9ff';
        ctx.fillText(planet.name, pos.x, pos.y - planet.size - 10);
        if (state.surveyed[i]) {
          ctx.fillStyle = '#8fe3a0';
          ctx.font = `bold ${14 / scale}px monospace`;
          ctx.fillText('✓', pos.x + planet.size + 12, pos.y - planet.size + 4);
        }
      }
      // Resource nodes bobbing near their planets.
      for (const node of state.nodes) {
        if (node.taken) continue;
        const planet = state.planets[node.planet];
        const pos = planetPosition(planet);
        const nx = pos.x + Math.cos(node.angle) * node.orbitR;
        const ny = pos.y + Math.sin(node.angle) * node.orbitR;
        const color = node.resource === 'ore' ? '#ffb347' : node.resource === 'ice' ? '#9fdcff' : node.resource === 'crystal' ? '#8affc1' : '#e8a7ff';
        const bob = Math.sin(state.time * 2 + node.angle) * 2;
        ctx.fillStyle = color;
        ctx.save();
        ctx.translate(nx, ny + bob);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-5, -5, 10, 10);
        ctx.restore();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(nx, ny + bob, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      drawStation(state);
      // Exhaust particles.
      for (const p of state.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Scan range, faint, so the player knows when E will answer.
      if (screen === SCREEN_PLAY) {
        ctx.strokeStyle = 'rgba(127, 212, 255, 0.18)';
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(state.ship.x, state.ship.y, 300, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      drawShip(state.ship, fx.thrusting && screen === SCREEN_PLAY);
      ctx.restore();
      void surveyedCount;
    },
  };
}
