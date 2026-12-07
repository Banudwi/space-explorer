// A small seeded random generator (mulberry32). The starfield, the pods and the
// asteroid belt come from it, so ?seed=N always deals the same sky and the
// screenshots are reproducible frame for frame. mulberry32 was chosen over
// Math.random because the simulation must be deterministic in Node tests and
// in the browser alike, and because it is twelve lines with no dependencies.
export function createRandom(seed) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}

// A generator seeded from a string (a shot name, a date): the same word
// always deals the same sky, which is how the four screenshots stay stable
// across machines without passing numbers around.
export function createRandomFromString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return createRandom(hash >>> 0);
}
