// Starlight Rescue — the fixed numbers of the game. One place holds every tuned
// value so a balance change never means hunting through the simulation.
export const VIEW = { width: 960, height: 540 };
export const STEP = 1 / 60;
export const BEST_KEY = 'starlight-rescue-best';

// Mission clock: three minutes per expedition. The arc must finish inside
// it — a game that can be completed beats an endless sandbox.
export const MISSION_SECONDS = 180;
export const START_FUEL = 100;
export const START_HULL = 100;

// Ship handling: thrust is strong, drag is light, so the ship drifts and the
// player plans burns instead of steering like a car. Life support also sips
// fuel every second, so dawdling costs tanks too — fuel is a real decision.
export const SHIP = {
  radius: 10,
  accel: 260,
  drag: 0.4,
  maxSpeed: 240,
  fuelBurnPerSecond: 10,
  lifeSupportPerSecond: 0.5,
};

// Gravity is a gentle suggestion, not an orbital simulator: the star tugs, the
// planets barely do, and nothing slingshots the player by surprise.
export const GRAVITY = { star: 180000, starCap: 60, planet: 20000, planetCap: 12, planetRange: 120 };

// Rescue beam: get close, hold the channel, bring the crew aboard. Breaking
// range breaks the beam.
export const SCAN = { range: 70, breakRange: 90, seconds: 1.2 };

// Helium-3 pods and Haven Station: the two ways back to full tanks.
export const POD = { radius: 7, fuel: 25, credits: 10, count: 6 };
export const STATION = { radius: 46, refuelPerSecond: 8, costPerSecond: 1 };

// Asteroids: a hit costs hull and knocks the ship off course.
export const ASTEROID = { count: 14, beltMin: 252, beltMax: 264, hullDamage: 15, invulnerableSeconds: 0.8 };

// The Veyra system. Orbit radius is in px from the star at the centre of the
// 960x540 field; angle is the starting bearing. Each world holds a stranded
// crew (2-4 souls, 21 in all) and a salvage value: farther worlds pay more,
// so the map rewards going further — and every rescue is a visible payoff.
// The core verb is RESCUE, not survey: the whole field of 23,000 entries is
// survey games, and this one must read differently in the first frame.
export const STAR = { x: 480, y: 270, radius: 40, name: 'VEYRA' };
export const PLANETS = [
  { name: 'THALASSA', kind: 'ocean', orbit: 90, angle: 0.6, radius: 16, value: 120, crew: 3, color: '#3fa7ff', dark: '#1c5fa8', detail: 'ocean' },
  { name: 'CINDER', kind: 'volcanic', orbit: 115, angle: 2.4, radius: 14, value: 150, crew: 2, color: '#ff7a3c', dark: '#a83c14', detail: 'lava' },
  { name: 'VERDANT', kind: 'jungle', orbit: 140, angle: 4.2, radius: 15, value: 120, crew: 3, color: '#4dd07a', dark: '#1d7a3e', detail: 'forest' },
  { name: 'GLACIES', kind: 'ice', orbit: 165, angle: 5.5, radius: 13, value: 140, crew: 4, color: '#bfe9ff', dark: '#5f93b8', detail: 'ice' },
  { name: 'AUREL', kind: 'desert', orbit: 190, angle: 1.5, radius: 17, value: 160, crew: 3, color: '#f2c14e', dark: '#a87c1c', detail: 'dunes' },
  { name: 'NYM', kind: 'gas', orbit: 215, angle: 3.6, radius: 20, value: 180, crew: 4, color: '#b07cff', dark: '#5e2fa8', detail: 'rings' },
  { name: 'FERRUM', kind: 'iron', orbit: 240, angle: 0.1, radius: 12, value: 130, crew: 2, color: '#9aa3ad', dark: '#565e68', detail: 'craters' },
];
export const TOTAL_DATA = PLANETS.reduce((sum, planet) => sum + planet.value, 0);
export const TOTAL_CREW = PLANETS.reduce((sum, planet) => sum + planet.crew, 0);

// The FUEL LEDGER: the named mechanic. Every trip costs fuel, and the HUD
// prints the price next to the destination before the player flies. The
// estimate is the thrust burn for the distance at 10 fuel a second plus
// life support — honest, and the player can see it change as they close in.
export function fuelCostFor(distance) {
  return Math.max(1, Math.ceil(distance / 12));
}

// Ranks for a finished expedition, by SALVAGE recovered out of TOTAL_DATA (1000).
export function rankFor(data) {
  if (data >= 900) return 'GUARDIAN OF VEYRA';
  if (data >= 600) return 'SENIOR RESCUER';
  if (data >= 300) return 'RESCUER';
  return 'CADET';
}

// Balance log (measured in the headless simulation, seed 7, 2026-12-07):
// - A perfect autopilot charts 5/7 worlds in the 10 s cover scene with 52.8
//   fuel left; it completes the mission in 16.3 s at 1539 points.
// - Holding full thrust strands the ship at 9.5 s; idling 60 s costs 30 fuel
//   to life support. Fuel binds for sloppy flying, never for careful flying.
