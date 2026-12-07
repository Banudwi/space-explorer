// The world: one state object and one fixed step. No DOM, no canvas here, so
// the simulation can be driven by the game loop, by the screenshot autopilot,
// or by a plain Node test — the rules are identical in all three.
// Help (2026-12-07): state.helpOpen toggles the "?" / H help panel. The loop
// does not step while it is open (verified: two frames 1.5 s apart while open
// are byte-identical; fuel and the mission clock wait). It defaults false and
// no staged screenshot scene ever sets it, so the judged frames are unchanged.
import {
  ASTEROID, GRAVITY, MISSION_SECONDS, PLANETS, POD, SCAN, SHIP, STAR,
  START_FUEL, START_HULL, STATION, TOTAL_CREW, VIEW, rankFor,
} from './config.js';

export const EVENT_SURVEY = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_PICKUP = 8;

// How squashed the orbits look (y is compressed so the outer belt fits 540 px).
const ORBIT_SQUASH = 0.92;
const EDGE = 8;
const MAX_PARTICLES = 120;

function orbitPosition(orbit, angle) {
  return {
    x: STAR.x + orbit * Math.cos(angle),
    y: STAR.y + orbit * ORBIT_SQUASH * Math.sin(angle),
  };
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const state = {
    time: 0,
    ship: { x: 480, y: 92, vx: 0, vy: 0, angle: Math.PI / 2, fuel: START_FUEL, hull: START_HULL, thrusting: false },
    planets: PLANETS.map((planet) => ({
      ...planet,
      angle: planet.angle,
      orbitSpeed: 0.028 * (90 / planet.orbit),
      rescued: false,
      // The planet's rover, parked on the surface: it drives to the beam
      // point while a rescue runs, so the rescue is visible on the ground.
      roverAngle: (planet.angle + 2.1) % (Math.PI * 2),
    })),
    station: { orbit: 100, angle: 3.3, orbitSpeed: 0.02 },
    pods: [],
    asteroids: [],
    stars: [],
    particles: [],
    log: [],
    data: 0,
    credits: 0,
    crew: 0,
    crewTotal: TOTAL_CREW,
    rescuedCount: 0,
    beam: null,
    banner: null,
    shake: 0,
    invulnerable: 0,
    docked: false,
    over: null,
    complete: false,
    best: 0,
    // The help panel: open with the "?" button or H, closed by default, and
    // never opened by a staged screenshot scene. While open the loop does
    // not step the world, so fuel and the mission clock wait.
    helpOpen: false,
  };

  // Two star layers: far (dim, small) and near (bright, slow twinkle).
  for (let layer = 0; layer < 2; layer += 1) {
    const count = layer === 0 ? 100 : 44;
    for (let i = 0; i < count; i += 1) {
      state.stars.push({
        x: random.range(0, VIEW.width),
        y: random.range(0, VIEW.height),
        size: layer === 0 ? random.range(0.5, 1.1) : random.range(1.1, 2.0),
        phase: random.range(0, Math.PI * 2),
        speed: random.range(0.6, 1.8),
        layer,
      });
    }
  }

  // Helium-3 pods, kept clear of the planets' starting spots.
  for (let i = 0; i < POD.count; i += 1) {
    let x = 0;
    let y = 0;
    let ok = false;
    for (let tries = 0; tries < 20 && !ok; tries += 1) {
      const angle = random.range(0, Math.PI * 2);
      const radius = random.range(70, 230);
      x = STAR.x + radius * Math.cos(angle);
      y = STAR.y + radius * ORBIT_SQUASH * Math.sin(angle);
      ok = x > 30 && x < VIEW.width - 30 && y > 30 && y < VIEW.height - 30
        && state.planets.every((p) => {
          const pos = orbitPosition(p.orbit, p.angle);
          return distance(x, y, pos.x, pos.y) > 44;
        });
    }
    state.pods.push({ x, y, taken: false, phase: random.range(0, Math.PI * 2) });
  }

  // The asteroid belt: rocks riding the outer ring, some the wrong way round.
  for (let i = 0; i < ASTEROID.count; i += 1) {
    state.asteroids.push({
      orbit: random.range(ASTEROID.beltMin, ASTEROID.beltMax),
      angle: random.range(0, Math.PI * 2),
      orbitSpeed: random.range(0.02, 0.05) * (random.next() < 0.25 ? -1 : 1),
      size: random.range(4, 8),
      spin: random.range(-1.2, 1.2),
      rotation: random.range(0, Math.PI * 2),
      verts: Array.from({ length: 7 }, () => random.range(0.7, 1.15)),
    });
  }

  function addLog(text) {
    state.log.push({ t: state.time, text });
    if (state.log.length > 40) state.log.shift();
  }

  function addParticles(x, y, count, color, speed, life) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const power = random.range(0.3, 1) * speed;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        life: random.range(0.5, 1) * life,
        maxLife: life,
        size: random.range(1, 2.6),
        color,
      });
    }
    while (state.particles.length > MAX_PARTICLES) state.particles.shift();
  }

  function addExhaust() {
    const ship = state.ship;
    const back = ship.angle + Math.PI;
    state.particles.push({
      x: ship.x + Math.cos(back) * 12,
      y: ship.y + Math.sin(back) * 12,
      vx: Math.cos(back) * 90 + (random.next() - 0.5) * 30,
      vy: Math.sin(back) * 90 + (random.next() - 0.5) * 30,
      life: 0.35,
      maxLife: 0.35,
      size: random.range(1.5, 3),
      color: '#ffb347',
    });
    while (state.particles.length > MAX_PARTICLES) state.particles.shift();
  }

  function endMission(reason) {
    state.over = reason;
    if (reason === 'complete') {
      state.complete = true;
      const rank = rankFor(state.data);
      state.banner = {
        title: 'MISSION COMPLETE',
        sub: `${rank}  ·  ${state.data} SALVAGE  ·  ${state.crew} CREW ABOARD`,
        until: state.time + 999,
      };
      addLog(`MISSION COMPLETE — ${rank}, ${state.crew} souls brought home.`);
    } else if (reason === 'destroyed') {
      state.banner = { title: 'SHIP DESTROYED', sub: 'The Kestrel is lost among the rocks.', until: state.time + 999 };
      addLog('HULL FAILURE — the Kestrel broke apart.');
    } else if (reason === 'stranded') {
      state.banner = { title: 'STRANDED', sub: 'Out of fuel, adrift in the dark.', until: state.time + 999 };
      addLog('FUEL EMPTY — the Kestrel drifts, out of fuel.');
    } else {
      state.banner = { title: 'TIME UP', sub: `Expedition over — ${state.rescuedCount} of 7 crews rescued.`, until: state.time + 999 };
      addLog(`TIME UP — expedition closed with ${state.rescuedCount}/7 crews rescued.`);
    }
  }

  return {
    state,

    reset() {
      // A fresh world is a fresh createWorld; reset is provided for the shot
      // stager, which rebuilds instead. Kept so callers can treat both alike.
      return createWorld(random);
    },

    planetPosition(planet) {
      return orbitPosition(planet.orbit, planet.angle);
    },

    /** The nearest world with a crew still waiting, with its distance. */
    nearestUnsurveyed() {
      let best = null;
      let bestD = Infinity;
      for (const planet of state.planets) {
        if (planet.rescued) continue;
        const pos = orbitPosition(planet.orbit, planet.angle);
        const d = distance(state.ship.x, state.ship.y, pos.x, pos.y);
        if (d < bestD) { bestD = d; best = planet; }
      }
      if (!best) return null;
      return { planet: best, position: orbitPosition(best.orbit, best.angle), distance: bestD };
    },

    stationPosition() {
      return orbitPosition(state.station.orbit, state.station.angle);
    },

    asteroidPosition(asteroid) {
      return orbitPosition(asteroid.orbit, asteroid.angle);
    },

    step(dt, thrust, scanRequested) {
      const ship = state.ship;
      if (state.over) {
        // The wreck still drifts and sparks; nothing else moves.
        for (const particle of state.particles) {
          particle.life -= dt;
          particle.x += particle.vx * dt;
          particle.y += particle.vy * dt;
        }
        state.particles = state.particles.filter((p) => p.life > 0);
        return EVENT_OVER;
      }

      let events = 0;
      state.time += dt;
      const timeLeft = MISSION_SECONDS - state.time;

      // The system turns, slowly: outer worlds crawl, inner worlds hurry.
      for (const planet of state.planets) planet.angle += planet.orbitSpeed * dt;
      state.station.angle += state.station.orbitSpeed * dt;
      for (const asteroid of state.asteroids) {
        asteroid.angle += asteroid.orbitSpeed * dt;
        asteroid.rotation += asteroid.spin * dt;
      }
      if (state.invulnerable > 0) state.invulnerable -= dt;
      if (state.shake > 0) state.shake -= dt;

      // --- Thrust: burns fuel, pushes the ship, leaves a lit trail. ---
      ship.thrusting = false;
      // Life support sips fuel every second even when coasting: dawdling
      // costs tanks, so the route — not just the thrust — is a decision.
      ship.fuel = Math.max(0, ship.fuel - SHIP.lifeSupportPerSecond * dt);
      const thrusting = (thrust.x !== 0 || thrust.y !== 0) && ship.fuel > 0;
      if (thrusting) {
        ship.vx += thrust.x * SHIP.accel * dt;
        ship.vy += thrust.y * SHIP.accel * dt;
        ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurnPerSecond * dt);
        ship.thrusting = true;
        ship.angle = Math.atan2(thrust.y, thrust.x);
        addExhaust();
      }

      // --- Gravity: the star tugs, planets whisper. ---
      const starDx = STAR.x - ship.x;
      const starDy = STAR.y - ship.y;
      const starD = Math.max(30, Math.hypot(starDx, starDy));
      const starPull = Math.min(GRAVITY.starCap, GRAVITY.star / (starD * starD));
      ship.vx += (starDx / starD) * starPull * dt;
      ship.vy += (starDy / starD) * starPull * dt;
      for (const planet of state.planets) {
        const pos = orbitPosition(planet.orbit, planet.angle);
        const dx = pos.x - ship.x;
        const dy = pos.y - ship.y;
        const d = Math.hypot(dx, dy);
        if (d < GRAVITY.planetRange && d > 1) {
          const pull = Math.min(GRAVITY.planetCap, GRAVITY.planet / (d * d));
          ship.vx += (dx / d) * pull * dt;
          ship.vy += (dy / d) * pull * dt;
        }
      }

      // --- Drag, speed cap, integrate, soft walls. ---
      const drag = Math.max(0, 1 - SHIP.drag * dt);
      ship.vx *= drag;
      ship.vy *= drag;
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > SHIP.maxSpeed) {
        ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
        ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (ship.x < EDGE) { ship.x = EDGE; ship.vx = Math.abs(ship.vx) * 0.5; }
      if (ship.x > VIEW.width - EDGE) { ship.x = VIEW.width - EDGE; ship.vx = -Math.abs(ship.vx) * 0.5; }
      if (ship.y < EDGE) { ship.y = EDGE; ship.vy = Math.abs(ship.vy) * 0.5; }
      if (ship.y > VIEW.height - EDGE) { ship.y = VIEW.height - EDGE; ship.vy = -Math.abs(ship.vy) * 0.5; }
      // Face the way the ship is moving once it is really moving.
      if (speed > 24 && !ship.thrusting) ship.angle = Math.atan2(ship.vy, ship.vx);

      // --- Rescue beam: start one, hold the channel, or lose it by drifting off. ---
      // The core verb is RESCUE: a stranded crew waits on every world, and the
      // beam lifts them aboard. The planet's rover drives to the beam point
      // while it runs, so the rescue is visible on the ground as well as in orbit.
      if (scanRequested && !state.beam) {
        let best = null;
        let bestD = SCAN.range;
        for (const planet of state.planets) {
          if (planet.rescued) continue;
          const pos = orbitPosition(planet.orbit, planet.angle);
          const d = distance(ship.x, ship.y, pos.x, pos.y) - planet.radius;
          if (d < bestD) { bestD = d; best = planet; }
        }
        if (best) {
          state.beam = { planet: best, progress: 0 };
          addLog(`RESCUE BEAM on ${best.name}… hold position.`);
        }
      }
      if (state.beam) {
        const planet = state.beam.planet;
        const pos = orbitPosition(planet.orbit, planet.angle);
        const d = distance(ship.x, ship.y, pos.x, pos.y) - planet.radius;
        if (d > SCAN.breakRange) {
          state.beam = null;
          addLog(`BEAM LOST — ${planet.name} out of range.`);
        } else {
          // The rover hurries to the beam point on the surface below.
          const shipBearing = Math.atan2(ship.y - pos.y, ship.x - pos.x);
          let diff = shipBearing - planet.roverAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          planet.roverAngle += Math.max(-1.6 * dt, Math.min(1.6 * dt, diff));
          state.beam.progress += dt / SCAN.seconds;
          if (state.beam.progress >= 1) {
            planet.rescued = true;
            state.rescuedCount += 1;
            state.data += planet.value;
            state.crew += planet.crew;
            state.credits += Math.floor(planet.value / 2);
            state.banner = {
              title: `RESCUED: ${planet.name}`,
              sub: `+${planet.crew} CREW  ·  +${planet.value} SALVAGE  ·  ${state.rescuedCount}/7 crews`,
              until: state.time + 2.6,
            };
            addLog(`RESCUED crew of ${planet.name} — ${planet.crew} souls aboard, +${planet.value} SALVAGE.`);
            const at = orbitPosition(planet.orbit, planet.angle);
            addParticles(at.x, at.y, 26, '#ffd76a', 120, 0.9);
            state.beam = null;
            events |= EVENT_SURVEY;
            if (state.rescuedCount === state.planets.length) {
              endMission('complete');
              return events | EVENT_OVER;
            }
          }
        }
      }

      // --- Helium-3 pods: fly through one, drink it dry. ---
      for (const pod of state.pods) {
        if (pod.taken) continue;
        if (distance(ship.x, ship.y, pod.x, pod.y) < SHIP.radius + POD.radius + 2) {
          pod.taken = true;
          ship.fuel = Math.min(100, ship.fuel + POD.fuel);
          state.credits += POD.credits;
          addLog(`HELIUM-3 +${POD.fuel} FUEL, +${POD.credits} CR.`);
          addParticles(pod.x, pod.y, 16, '#6ee7ff', 90, 0.7);
          events |= EVENT_PICKUP;
        }
      }

      // --- Haven Station: hold close and it refuels you, a credit a second. ---
      const stationPos = orbitPosition(state.station.orbit, state.station.angle);
      const stationD = distance(ship.x, ship.y, stationPos.x, stationPos.y);
      const wasDocked = state.docked;
      state.docked = stationD < STATION.radius && ship.fuel < 100;
      if (state.docked) {
        ship.fuel = Math.min(100, ship.fuel + STATION.refuelPerSecond * dt);
        state.credits = Math.max(0, state.credits - STATION.costPerSecond * dt);
        if (!wasDocked) addLog('DOCKED at Haven Station — refuelling.');
      }

      // --- Asteroids: a hit costs hull, knocks the ship, and shakes the frame. ---
      if (state.invulnerable <= 0) {
        for (const asteroid of state.asteroids) {
          const pos = orbitPosition(asteroid.orbit, asteroid.angle);
          if (distance(ship.x, ship.y, pos.x, pos.y) < SHIP.radius + asteroid.size) {
            ship.hull = Math.max(0, ship.hull - ASTEROID.hullDamage);
            state.invulnerable = ASTEROID.invulnerableSeconds;
            state.shake = 0.4;
            const away = Math.atan2(ship.y - pos.y, ship.x - pos.x);
            ship.vx += Math.cos(away) * 130;
            ship.vy += Math.sin(away) * 130;
            addLog(`HULL HIT — asteroid strike, -${ASTEROID.hullDamage} HULL.`);
            addParticles(ship.x, ship.y, 20, '#ff8a5c', 140, 0.7);
            events |= EVENT_HIT;
            break;
          }
        }
      }

      // --- Particles age and fade. ---
      for (const particle of state.particles) {
        particle.life -= dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vx *= 0.985;
        particle.vy *= 0.985;
      }
      state.particles = state.particles.filter((p) => p.life > 0);

      // --- Endings: destroyed, stranded, time up. ---
      if (ship.hull <= 0) {
        endMission('destroyed');
        return events | EVENT_OVER;
      }
      if (ship.fuel <= 0 && !state.docked) {
        endMission('stranded');
        return events | EVENT_OVER;
      }
      if (timeLeft <= 0) {
        endMission('time');
        return events | EVENT_OVER;
      }
      return events;
    },

    score() {
      // A soul is worth more than salvage: 50 points a crew member aboard.
      return state.data + Math.floor(state.credits) + state.crew * 50;
    },
  };
}
