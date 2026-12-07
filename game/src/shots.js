// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the
// real rules forward from a fresh seeded world, steered by a simple autopilot
// (fly at the nearest waiting crew, brake when close, rescue in range, grab
// a Helium-3 pod or dock when the tanks run low), so every frame is what a
// real game looks like and the same seed always gives the same frame.
import { SCAN, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
// The cover must be mid-play, never finished: the autopilot rescues the whole
// system in ~16 s, so ten seconds leaves 5 crews rescued and fuel to burn.
// (Measured: 10 s in, 5/7 rescued, 730 SALVAGE, 52.8 fuel, hull 100.)
const PLAY_SECONDS = 10;
const END_LIMIT_SECONDS = 600;

/** Thrust toward `target` with a brake when close and fast. */
function steer(world, target) {
  const ship = world.state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < 46 && speed > 60) {
    return { x: -ship.vx / speed, y: -ship.vy / speed };
  }
  if (dist < 8) return { x: 0, y: 0 };
  return { x: dx / dist, y: dy / dist };
}

/** The autopilot's next target: the nearest waiting crew, or fuel first. */
function pickTarget(world) {
  const ship = world.state.ship;
  const state = world.state;
  if (ship.fuel < 38) {
    // Thirsty: the nearest pod, else Haven Station.
    let pod = null;
    let podD = Infinity;
    for (const p of state.pods) {
      if (p.taken) continue;
      const d = Math.hypot(p.x - ship.x, p.y - ship.y);
      if (d < podD) { podD = d; pod = p; }
    }
    if (pod && podD < 260) return { x: pod.x, y: pod.y };
    return world.stationPosition();
  }
  let planet = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.rescued) continue;
    // Aim where the planet will be in two seconds, not where it is now.
    const pos = world.planetPosition({ ...p, angle: p.angle + p.orbitSpeed * 2 });
    const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
    if (d < bestD) { bestD = d; planet = p; }
  }
  if (!planet) return { x: ship.x, y: ship.y };
  return world.planetPosition({ ...planet, angle: planet.angle + planet.orbitSpeed * 2 });
}

function nearestUnsurveyedInRange(world) {
  const ship = world.state.ship;
  for (const planet of world.state.planets) {
    if (planet.rescued) continue;
    const pos = world.planetPosition(planet);
    if (Math.hypot(pos.x - ship.x, pos.y - ship.y) - planet.radius < SCAN.range) return true;
  }
  return false;
}

function runAutopilot(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.over) break;
    const target = pickTarget(world);
    const thrust = steer(world, target);
    world.step(STEP, thrust, nearestUnsurveyedInRange(world));
  }
}

/**
 * Stage `world` to the named scene and return the screen to draw over it.
 * start: the title over a living system. play: mid-game with rescues done.
 * rescue: a rescue beam landing on a planet. end: the mission complete screen.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    runAutopilot(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'rescue') {
    // Fly until a rescue beam is halfway through, then freeze the frame on it.
    for (let i = 0; i < 120 / STEP; i += 1) {
      if (world.state.over) break;
      if (world.state.beam && world.state.beam.progress >= 0.45) break;
      const target = pickTarget(world);
      world.step(STEP, steer(world, target), nearestUnsurveyedInRange(world));
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    runAutopilot(world, END_LIMIT_SECONDS);
    return { screen: SCREEN_OVER };
  }
  // Any other name is the title scene: five seconds of the system turning.
  for (let i = 0; i < START_SECONDS / STEP; i += 1) {
    world.step(STEP, { x: 0, y: 0 }, false);
  }
  return { screen: SCREEN_TITLE };
}
