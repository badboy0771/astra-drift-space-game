// ASTRA DRIFT — the interface on top of the canvas: the fuel bar and credits
// a surveyor actually watches, the cargo hold, the survey count, the
// discovery log with mission timestamps, a minimap of the whole Reach, and
// the title / pause / win / stranded screens.
import { VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { planetPosition, stationPosition, surveyedCount } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_TITLE, SCREEN_WON } from './render.js';

const FONT = '13px monospace';
const FONT_BIG = 'bold 15px monospace';

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#1c2733';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = FONT;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h - 4);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(4, 10, 20, 0.62)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(140, 190, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawMinimap(ctx, state) {
  const size = 168;
  const x0 = VIEW_WIDTH - size - 16;
  const y0 = VIEW_HEIGHT - size - 16;
  const scale = size / 3600;
  const cx = x0 + size / 2;
  const cy = y0 + size / 2;
  panel(ctx, x0, y0, size, size);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  for (const planet of state.planets) {
    const pos = planetPosition(planet);
    ctx.fillStyle = '#dfe9ff';
    ctx.beginPath();
    ctx.arc(cx + pos.x * scale, cy + pos.y * scale, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const station = stationPosition(state);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillRect(cx + station.x * scale - 2, cy + station.y * scale - 2, 4, 4);
  for (const anomaly of state.anomalies) {
    if (anomaly.scanned) continue;
    ctx.fillStyle = '#e8a7ff';
    ctx.beginPath();
    ctx.arc(cx + anomaly.x * scale, cy + anomaly.y * scale, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx + state.ship.x * scale, cy + state.ship.y * scale, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx + state.ship.x * scale, cy + state.ship.y * scale, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9fb6d8';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MAP — THE AUREL REACH', x0 + 4, y0 + 13);
}

export function drawHud(ctx, state, screen, best) {
  // Top bar: fuel, credits, cargo, survey count.
  panel(ctx, 0, 0, VIEW_WIDTH, 46);
  const fuelFrac = state.ship.fuel / 100;
  const fuelColor = fuelFrac > 0.35 ? '#57c8ff' : fuelFrac > 0.15 ? '#ffb347' : '#ff5a4e';
  bar(ctx, 16, 13, 220, 20, fuelFrac, fuelColor, `FUEL ${Math.round(state.ship.fuel)}`);
  ctx.fillStyle = '#ffffff';
  ctx.font = FONT_BIG;
  ctx.textAlign = 'left';
  ctx.fillText(`◈ ${state.credits} cr`, 260, 28);
  ctx.font = FONT;
  ctx.fillStyle = '#ffe08a';
  ctx.fillText(`CARGO  ore ${state.cargo.ore} · ice ${state.cargo.ice} · crystal ${state.cargo.crystal} · relic ${state.cargo.relic}`, 380, 28);
  ctx.fillStyle = surveyedCount(state) === 8 ? '#8fe3a0' : '#ffffff';
  ctx.font = FONT_BIG;
  ctx.textAlign = 'right';
  ctx.fillText(`SURVEYED ${surveyedCount(state)}/8`, VIEW_WIDTH - 16, 28);
  ctx.textAlign = 'left';

  // Discovery log, bottom left, newest last, each with its mission time.
  const logH = 24 + state.log.length * 17;
  panel(ctx, 16, VIEW_HEIGHT - logH - 16, 520, logH);
  ctx.fillStyle = '#9fb6d8';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('DISCOVERY LOG', 28, VIEW_HEIGHT - logH + 2);
  ctx.font = FONT;
  state.log.forEach((entry, i) => {
    ctx.fillStyle = i === state.log.length - 1 ? '#ffffff' : '#c8d8ee';
    ctx.fillText(`${entry.t}  ${entry.text}`, 28, VIEW_HEIGHT - logH + 20 + i * 17);
  });

  drawMinimap(ctx, state);

  // A short toast for the thing that just happened.
  if (state.toast && state.time < state.toast.until) {
    ctx.font = FONT_BIG;
    const w = ctx.measureText(state.toast.text).width + 24;
    panel(ctx, (VIEW_WIDTH - w) / 2, 58, w, 30);
    ctx.fillStyle = '#8fe3a0';
    ctx.textAlign = 'center';
    ctx.fillText(state.toast.text, VIEW_WIDTH / 2, 78);
    ctx.textAlign = 'left';
  }

  // Low-fuel warning, hard to miss.
  if (screen !== SCREEN_TITLE && state.ship.fuel <= 15 && state.status === 'playing') {
    ctx.fillStyle = Math.floor(state.time * 3) % 2 === 0 ? '#ff5a4e' : '#ffb347';
    ctx.font = FONT_BIG;
    ctx.textAlign = 'center';
    ctx.fillText('⚠ LOW FUEL — DOCK AT HAVEN STATION TO REFUEL', VIEW_WIDTH / 2, 100);
    ctx.textAlign = 'left';
  }

  if (screen === SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ASTRA DRIFT', VIEW_WIDTH / 2, 250);
    ctx.fillStyle = '#7fd4ff';
    ctx.font = '20px monospace';
    ctx.fillText('A survey run through the Aurel Reach', VIEW_WIDTH / 2, 292);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = '16px monospace';
    ctx.fillText('Survey all 8 planets. Scoop ore, ice, crystal and relics.', VIEW_WIDTH / 2, 350);
    ctx.fillText('Dock at Haven Station to refuel — fuel costs credits.', VIEW_WIDTH / 2, 378);
    ctx.fillStyle = '#9fb6d8';
    ctx.font = '15px monospace';
    ctx.fillText('WASD / arrows — thrust      E or click — scan      P — pause', VIEW_WIDTH / 2, 440);
    ctx.fillStyle = '#ffe08a';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('Press ENTER or click to launch', VIEW_WIDTH / 2, 500);
    if (best > 0) {
      ctx.fillStyle = '#8fe3a0';
      ctx.font = '15px monospace';
      ctx.fillText(`Best score: ${best}`, VIEW_WIDTH / 2, 540);
    }
    ctx.textAlign = 'left';
  }

  if (screen === SCREEN_PAUSED) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.6)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, 380);
    ctx.fillStyle = '#9fb6d8';
    ctx.font = '16px monospace';
    ctx.fillText('Press P or Enter to keep flying', VIEW_WIDTH / 2, 420);
    ctx.textAlign = 'left';
  }

  if (screen === SCREEN_WON) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.fillStyle = '#8fe3a0';
    ctx.font = 'bold 52px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MISSION COMPLETE', VIEW_WIDTH / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px monospace';
    ctx.fillText('All 8 planets surveyed. The Reach is mapped.', VIEW_WIDTH / 2, 348);
    ctx.fillStyle = '#ffe08a';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`SCORE ${state.score}`, VIEW_WIDTH / 2, 400);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = '16px monospace';
    ctx.fillText(`Credits ${state.credits}   ·   Cargo ore ${state.cargo.ore} ice ${state.cargo.ice} crystal ${state.cargo.crystal} relic ${state.cargo.relic}`, VIEW_WIDTH / 2, 444);
    ctx.fillStyle = '#9fb6d8';
    ctx.fillText('Press ENTER to fly again', VIEW_WIDTH / 2, 500);
    ctx.textAlign = 'left';
  }

  if (screen === SCREEN_OVER) {
    ctx.fillStyle = 'rgba(20, 4, 6, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 52px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STRANDED', VIEW_WIDTH / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px monospace';
    ctx.fillText('Fuel empty. The ship drifts cold between the stars.', VIEW_WIDTH / 2, 348);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = '16px monospace';
    ctx.fillText(`Surveyed ${surveyedCount(state)}/8 planets · ${state.credits} credits banked`, VIEW_WIDTH / 2, 392);
    ctx.fillStyle = '#9fb6d8';
    ctx.fillText('Press ENTER to try again — mind the fuel gauge this time', VIEW_WIDTH / 2, 448);
    ctx.textAlign = 'left';
  }
}
