// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. Screens: title, play, paused, game over.
//
// ?seed=N fixes the sky. ?shot=start|play|rescue|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot. ?fps=1 turns on the frame-rate meter (window.__fps).
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_SURVEY } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { drawHud, HELP_BUTTON } from './hud.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const showFps = params.get('fps') === '1';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

// Frame-rate meter: a rolling window of frame times, exposed for QA.
const fpsSamples = [];
let lastFpsTime = 0;
function noteFrame(now) {
  if (lastFpsTime > 0) fpsSamples.push(now - lastFpsTime);
  lastFpsTime = now;
  if (fpsSamples.length > 600) fpsSamples.shift();
  if (fpsSamples.length > 0) {
    const avg = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
    window.__fps = Math.round(1000 / avg);
  }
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
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // A staged end scene is a finished expedition: record its score as the
  // best, exactly as endGame does in live play — otherwise the end shot
  // prints "Best expedition: 0 points" under a 2589-point run.
  if (scene.screen === SCREEN_OVER) {
    const score = world.score();
    if (score > readBest()) saveBest(score);
  }
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen);
    drawHud(canvas.getContext('2d'), world.state, world, scene.screen, world.score(), readBest(), audio.isMuted());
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

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    // A fresh seeded world per expedition would erase the sky; instead reset
    // by rebuilding from the same seed so the layout stays familiar.
    const fresh = createWorld(createRandom(seed));
    Object.keys(world.state).forEach((key) => { world.state[key] = fresh.state[key]; });
    world.state.best = best;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Rescue all 7 crews of the Veyra system.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = world.score();
    if (score > best) {
      best = score;
      saveBest(best);
    }
    if (world.state.complete) audio.complete();
    else audio.fail();
    announce(`Expedition over. Score ${score}. Best ${best}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      audio.toggleMute();
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    // Consume the one-shot down position on every confirm action, so a click
    // from an earlier screen can never leak into a later button hit-test.
    const down = (actions & ACTION_CONFIRM) ? input.takeDownPosition() : null;
    // While the help panel is open, any of H / P / Esc / Space / click closes
    // it — the game underneath stays paused. Mute above still works.
    if (world.state.helpOpen) {
      if (actions & (ACTION_HELP | ACTION_PAUSE | ACTION_CONFIRM)) {
        world.state.helpOpen = false;
        audio.setThrust(false);
        announce('Help closed.');
      }
      return;
    }
    // A click on the "?" button opens help instead of steering or rescuing.
    // The down position is one-shot: a fast click is already up again by
    // the time this frame runs, so the held pointer cannot be trusted here.
    // (Keyboard Space also sets ACTION_CONFIRM, but then there is no down
    // position, so it can never hit the button by accident.)
    if (screen === SCREEN_PLAY && (actions & ACTION_CONFIRM)) {
      const target = down ? toField(down) : null;
      if (target && target.x >= HELP_BUTTON.x && target.x <= HELP_BUTTON.x + HELP_BUTTON.w
        && target.y >= HELP_BUTTON.y && target.y <= HELP_BUTTON.y + HELP_BUTTON.h) {
        world.state.helpOpen = true;
        audio.setThrust(false);
        announce('Help open. Press H or click to close.');
        return;
      }
    }
    if ((actions & ACTION_HELP) && screen === SCREEN_PLAY) {
      world.state.helpOpen = true;
      audio.setThrust(false);
      announce('Help open. Press H or click to close.');
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  // Pointer position in the 960x540 field, or null while the pointer is up.
  // The renderer maps the field onto the canvas, so convert before aiming.
  function toField(pos) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 960, rect.height / 540);
    const offsetX = (rect.width - 960 * scale) / 2;
    const offsetY = (rect.height - 540 * scale) / 2;
    return { x: (pos.x - offsetX) / scale, y: (pos.y - offsetY) / scale };
  }

  function pointerWorld() {
    const target = input.pointerTarget();
    if (!target) return null;
    return toField(target);
  }

  function pointerOnHelpButton() {
    // A held pointer on the "?" button must never steer the ship toward the
    // top bar while the player holds the button down.
    const target = pointerWorld();
    return target !== null
      && target.x >= HELP_BUTTON.x && target.x <= HELP_BUTTON.x + HELP_BUTTON.w
      && target.y >= HELP_BUTTON.y && target.y <= HELP_BUTTON.y + HELP_BUTTON.h;
  }

  function thrustVector() {
    const keys = input.keysVector();
    if (keys.x !== 0 || keys.y !== 0) return keys;
    const target = pointerWorld();
    if (!target || pointerOnHelpButton()) return { x: 0, y: 0 };
    const dx = target.x - world.state.ship.x;
    const dy = target.y - world.state.ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 12) return { x: 0, y: 0 };
    return { x: dx / dist, y: dy / dist };
  }

  function pointerWantsRescue() {
    // Clicking (or tapping) on a waiting crew in range rescues it, so the
    // mouse alone can fly the whole game: steer with the pointer, rescue by
    // pointing at the world. Keys E / Space do the same.
    const target = pointerWorld();
    if (!target || pointerOnHelpButton()) return false;
    for (const planet of world.state.planets) {
      if (planet.rescued) continue;
      const pos = world.planetPosition(planet);
      if (Math.hypot(target.x - pos.x, target.y - pos.y) - planet.radius < 70) return true;
    }
    return false;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, false);
      return;
    }
    const scan = Boolean(actions & ACTION_SCAN) || pointerWantsRescue();
    const events = world.step(STEP, thrustVector(), scan);
    audio.setThrust(world.state.ship.thrusting && screen === SCREEN_PLAY);
    if (events & EVENT_SURVEY) audio.rescue();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_SURVEY) announce(`Rescued. ${world.state.rescuedCount} of 7 crews.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    noteFrame(now);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are read once per frame and handed to both handlers: reading
    // them twice would eat the rescue key before the world ever saw it.
    const actions = input.takeActions();
    handleActions(actions);
    // While the help panel is open the world does not advance at all: fuel
    // and the mission clock wait, and the accumulator is zeroed so the game
    // does not jump forward when the panel closes.
    if (world.state.helpOpen) {
      accumulator = 0;
    } else if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, world, screen);
    drawHud(canvas.getContext('2d'), world.state, world, screen, world.score(), best, audio.isMuted());
    if (showFps && window.__fps !== undefined) {
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(8, canvas.height - 28, 92, 20);
      ctx.fillStyle = '#7dff9a';
      ctx.font = '12px monospace';
      ctx.fillText(`FPS ${window.__fps}`, 14, canvas.height - 14);
      ctx.restore();
    }
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Starlight Rescue. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
