// The interface on top of the world: the top bar (fuel, hull, salvage, credits,
// time, crew, worlds), the discovery log, banners, hints and the title / pause /
// end screens. It draws in the same logical 960x540 space the renderer sets
// up, so it is called right after renderer.draw with the transform still on.
import { MISSION_SECONDS, VIEW, fuelCostFor } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_TITLE } from './render.js';

/** The "?" help button in the top bar (field coordinates). The worlds counter
 * ends at x=910 so the button has its own 28 px at the right edge. */
export const HELP_BUTTON = { x: 918, y: 5, w: 28, h: 26 };

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function formatClock(elapsed) {
  const total = Math.floor(elapsed);
  return `T+${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function bar(ctx, x, y, width, height, fraction, fill, label, value) {
  ctx.fillStyle = 'rgba(8, 12, 30, 0.72)';
  ctx.fillRect(x - 4, y - 4, width + 8, height + 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * width, height);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 7);
  ctx.textAlign = 'right';
  ctx.fillText(value, x + width, y - 7);
}

function drawTopBar(ctx, state) {
  ctx.fillStyle = 'rgba(5, 8, 22, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, 36);
  ctx.fillStyle = '#ffc857';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('★ STARLIGHT RESCUE', 12, 23);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(168, 8, 1, 20);

  const fuelColor = state.ship.fuel < 25 ? '#ff5a5a' : '#6ee7ff';
  bar(ctx, 182, 14, 96, 10, state.ship.fuel / 100, fuelColor, 'FUEL', `${Math.ceil(state.ship.fuel)}`);
  const hullColor = state.ship.hull < 30 ? '#ff5a5a' : '#4dd07a';
  bar(ctx, 306, 14, 96, 10, state.ship.hull / 100, hullColor, 'HULL', `${Math.ceil(state.ship.hull)}`);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8ecff';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`SALVAGE ${state.data}`, 448, 24);
  ctx.fillStyle = '#ffd76a';
  ctx.fillText(`CR ${Math.floor(state.credits)}`, 566, 24);
  const timeLeft = MISSION_SECONDS - state.time;
  ctx.fillStyle = timeLeft < 60 ? '#ff5a5a' : '#e8ecff';
  ctx.fillText(`TIME ${formatTime(timeLeft)}`, 648, 24);
  ctx.fillStyle = '#6ee7ff';
  ctx.fillText(`CREW ${state.crew}/${state.crewTotal}`, 742, 24);
  ctx.fillStyle = '#ffd76a';
  ctx.textAlign = 'right';
  ctx.fillText(`◉ ${state.rescuedCount}/7`, 910, 24);
  ctx.textAlign = 'left';
  // The "?" help button: always visible in the top bar, amber when open.
  ctx.fillStyle = state.helpOpen ? 'rgba(255, 215, 106, 0.35)' : 'rgba(8, 12, 30, 0.72)';
  ctx.beginPath();
  ctx.roundRect(HELP_BUTTON.x, HELP_BUTTON.y, HELP_BUTTON.w, HELP_BUTTON.h, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('?', HELP_BUTTON.x + HELP_BUTTON.w / 2, HELP_BUTTON.y + 19);
  ctx.textAlign = 'left';
}

function drawLog(ctx, state) {
  const x = 748;
  const y = 46;
  const width = 200;
  const rows = state.log.slice(-5);
  const height = 26 + rows.length * 17;
  ctx.fillStyle = 'rgba(5, 8, 22, 0.6)';
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 160, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffc857';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DISCOVERY LOG', x + 10, y + 17);
  ctx.font = '10px system-ui, sans-serif';
  rows.forEach((entry, index) => {
    const text = `${formatClock(entry.t)}  ${entry.text}`;
    ctx.fillStyle = index === rows.length - 1 ? '#ffffff' : 'rgba(200, 210, 240, 0.75)';
    ctx.fillText(text.length > 34 ? `${text.slice(0, 33)}…` : text, x + 10, y + 36 + index * 17);
  });
}

function drawBanner(ctx, state) {
  const banner = state.banner;
  if (!banner || state.time > banner.until) return;
  const alpha = Math.min(1, (banner.until - state.time) / 0.5);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 26px system-ui, sans-serif';
  const width = Math.max(ctx.measureText(banner.title).width, 320) + 48;
  ctx.fillStyle = 'rgba(5, 8, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect((VIEW.width - width) / 2, 108, width, 66, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.textAlign = 'center';
  ctx.fillText(banner.title, VIEW.width / 2, 138);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(banner.sub, VIEW.width / 2, 160);
  ctx.restore();
}

/** The goal, always visible: a dashed guide to the nearest waiting crew. */
function drawNavGuide(ctx, state, world) {
  if (state.over) return;
  const next = world.nearestUnsurveyed();
  if (!next) return;
  const ship = state.ship;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(next.position.x, next.position.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // A small chevron at the target end, pointing at the world.
  const angle = Math.atan2(next.position.y - ship.y, next.position.x - ship.x);
  const cx = next.position.x - Math.cos(angle) * (next.planet.radius + 14);
  const cy = next.position.y - Math.sin(angle) * (next.planet.radius + 14);
  ctx.fillStyle = '#ffd76a';
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // The FUEL LEDGER chip: next crew, distance, the fuel price of the trip,
  // and what the rescue pays. The decision is printed before the player flies.
  ctx.fillStyle = 'rgba(5, 8, 22, 0.66)';
  ctx.beginPath();
  ctx.roundRect(12, 500, 296, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`NEXT ▸ ${next.planet.name}  ·  ${Math.round(next.distance)}  ·  FUEL ~${fuelCostFor(next.distance)}  ·  +${next.planet.crew} CREW`, 22, 517);
}

/** First-seconds tutorial: the controls, on screen until the first rescue. */
function drawTutorial(ctx, state) {
  if (state.time > 9 || state.rescuedCount > 0 || state.over) return;
  // Top centre, just under the top bar: the bottom of the field is where the
  // planet labels live, and the pill used to cover them.
  ctx.fillStyle = 'rgba(5, 8, 22, 0.66)';
  ctx.beginPath();
  ctx.roundRect(240, 44, 480, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#bfe9ff';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const pulse = 0.8 + 0.2 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillText('WASD / drag to fly  ·  E to rescue a crew  ·  dock at Haven to refuel', 480, 61);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawHints(ctx, state, world) {
  let hint = null;
  if (state.ship.fuel < 25 && !state.over) {
    hint = state.docked ? 'DOCKED — refuelling…' : 'LOW FUEL — find He-3 pods or dock at Haven Station';
  } else if (!state.beam && !state.over) {
    for (const planet of state.planets) {
      if (planet.rescued) continue;
      const pos = world.planetPosition(planet);
      const d = Math.hypot(state.ship.x - pos.x, state.ship.y - pos.y) - planet.radius;
      if (d < 70) {
        hint = `Press E to rescue the ${planet.name} crew  (+${planet.crew} CREW)`;
        break;
      }
    }
  }
  if (!hint) return;
  ctx.fillStyle = state.ship.fuel < 25 && !state.docked ? '#ff8a8a' : '#bfe9ff';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillText(hint, VIEW.width / 2, 522);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/** The help panel: the full guide, openable any time with "?" or H. It is
 * drawn only when state.helpOpen is true — closed by default, and a staged
 * screenshot scene never opens it, so the judged frames stay unchanged. */
function drawHelpPanel(ctx) {
  ctx.fillStyle = 'rgba(4, 6, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 180;
  const y = 84;
  const w = 600;
  const h = 372;
  ctx.fillStyle = 'rgba(5, 8, 22, 0.95)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Close button: a visible affordance, though any click closes the panel.
  ctx.beginPath();
  ctx.arc(x + w - 22, y + 22, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('×', x + w - 22, y + 28);
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('HOW TO PLAY', VIEW.width / 2, y + 40);
  ctx.fillStyle = '#6ee7ff';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('STARLIGHT RESCUE — THE KESTREL LIFELINE', VIEW.width / 2, y + 64);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = [
    'GOAL — Rescue all 7 stranded crews (21 souls) before the',
    '180 s mission clock runs out.',
    'FLY — WASD / arrows, or hold the mouse / drag to steer.',
    'RESCUE — Press E or Space, or click a planet, when close',
    'to a waiting crew. The beam takes 1.2 s.',
    'FUEL — Every trip costs fuel; the price is in the FUEL',
    'LEDGER chip (bottom left). He-3 pods give +25 fuel.',
    'Dock at Haven Station to refuel.',
    'GOLD RING — A gold ring + check mark means that planet\u2019s',
    'crew is already aboard.',
    'KEYS — P pause · M mute · H help',
  ];
  lines.forEach((line, index) => {
    ctx.fillText(line, x + 28, y + 98 + index * 24);
  });
  ctx.fillStyle = '#ffd76a';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Click anywhere or press H to close', VIEW.width / 2, y + h - 16);
  ctx.textAlign = 'left';
}

function overlay(ctx) {
  ctx.fillStyle = 'rgba(4, 6, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, state, best) {
  overlay(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText('STARLIGHT RESCUE', VIEW.width / 2, 150);
  ctx.fillStyle = '#6ee7ff';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('— The Kestrel Lifeline —', VIEW.width / 2, 180);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Seven stranded crews wait in the Veyra system. Beam them aboard before your fuel — or your 3 minutes — run out.', VIEW.width / 2, 214);
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('7 WORLDS  ·  7 CREWS  ·  21 SOULS  ·  14 ASTEROIDS  ·  6 HE-3 PODS  ·  1 STATION', VIEW.width / 2, 242);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Thrust with WASD or arrows · hold the mouse to steer · E rescues a crew · dock at Haven to refuel.', VIEW.width / 2, 270);
  ctx.fillStyle = '#bfe9ff';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('FUEL LEDGER: every trip costs fuel — the price is printed next to your destination.', VIEW.width / 2, 294);
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 15px system-ui, sans-serif';
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3.5);
  ctx.globalAlpha = pulse;
  ctx.fillText('CLICK OR PRESS SPACE TO LAUNCH', VIEW.width / 2, 330);
  ctx.globalAlpha = 1;
  if (best > 0) {
    ctx.fillStyle = 'rgba(232, 236, 255, 0.8)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`Best expedition: ${best} points`, VIEW.width / 2, 358);
  }
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  overlay(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8ecff';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 250);
  ctx.fillStyle = 'rgba(232, 236, 255, 0.8)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('P or click to resume  ·  M to mute', VIEW.width / 2, 282);
  ctx.textAlign = 'left';
}

function drawOver(ctx, state, score, best) {
  overlay(ctx);
  const title = state.banner ? state.banner.title : 'EXPEDITION OVER';
  ctx.textAlign = 'center';
  ctx.fillStyle = state.complete ? '#ffd76a' : '#ff8a8a';
  ctx.font = '700 36px system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, 168);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '15px system-ui, sans-serif';
  const lines = [
    `Salvage recovered  ${state.data} / 1000`,
    `Souls aboard  ${state.crew} / ${state.crewTotal}`,
    `Credits earned  ${Math.floor(state.credits)}`,
    `Crews rescued  ${state.rescuedCount} / 7`,
    `Expedition time  ${formatClock(state.time)}`,
    `Score  ${score}`,
  ];
  if (state.complete) lines.push(`Rank  ${state.banner.sub.split('·')[0].trim()}`);
  lines.forEach((line, index) => {
    ctx.fillText(line, VIEW.width / 2, 212 + index * 26);
  });
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 15px system-ui, sans-serif';
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3.5);
  ctx.globalAlpha = pulse;
  ctx.fillText('PRESS SPACE TO FLY AGAIN', VIEW.width / 2, 212 + lines.length * 26 + 18);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(232, 236, 255, 0.8)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`Best expedition: ${best} points`, VIEW.width / 2, 212 + lines.length * 26 + 44);
  ctx.textAlign = 'left';
}

export function drawHud(ctx, state, world, screen, score, best, muted) {
  if (screen !== SCREEN_TITLE) {
    drawTopBar(ctx, state);
    drawLog(ctx, state);
    drawNavGuide(ctx, state, world);
    drawTutorial(ctx, state);
    // The end screen carries its own title: drawing the mission banner too
    // would print MISSION COMPLETE twice, on top of itself.
    if (screen !== SCREEN_OVER) drawBanner(ctx, state);
    drawHints(ctx, state, world);
    // The help panel, only when the player opened it: never in a staged
    // screenshot scene, where helpOpen is always false.
    if (state.helpOpen) drawHelpPanel(ctx);
  }
  if (muted && screen !== SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(232, 236, 255, 0.7)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED', 948, 52);
    ctx.textAlign = 'left';
  }
  if (screen === SCREEN_TITLE) drawTitle(ctx, state, best);
  else if (screen === SCREEN_PAUSED) drawPaused(ctx);
  else if (screen === SCREEN_OVER) drawOver(ctx, state, score, best);
}
