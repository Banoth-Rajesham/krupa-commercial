// The story on the Home banner, in seconds and metres. Two technicians fix the units to the wall and leave, then come
// back, shake hands, service the units and leave again. This file says who is where and when; scene3d.js draws it.
export const LOOP = 42;
export const START = 1.3; // the first visitor does not wait for the technicians to walk in
export const STILL = 32.8; // shown to people who switched animations off

// The middle of each unit on the wall
export const PLACES = { indoor: [1.28, 1.98, 0.13], outdoor: [2.62, 0.33, 0.26], purifier: [4.4, 1.4, 0.15] };
export const STEP = 0.25; // half a step

const WALK_Z = 0.78; // how far from the wall they walk
const BACK = Math.PI;
// [from, to, what they do, x at the start, x at the end, distance to the wall, turned to, unit]
const right = 1.44, left = -1.44; // sideways, turned a little to the viewer
const AC = [
  [0, 2.8, 'carry', -0.9, 1.28, WALK_Z, right, 'indoor'], [2.8, 4.4, 'lift', 1.28, 1.28, 0.5, BACK, 'indoor'], [4.4, 6.6, 'drill', 1.28, 1.28, 0.5, BACK, 'indoor'],
  [6.6, 9, 'walk', 1.28, -0.9, WALK_Z, left],
  [9.2, 12.6, 'carry', -0.9, 2.5, WALK_Z, right, 'outdoor'], [12.6, 13.9, 'lower', 2.5, 2.5, 0.86, BACK, 'outdoor'], [13.9, 15.8, 'connect', 2.5, 2.5, 0.86, BACK, 'outdoor'],
  [15.8, 16.6, 'rise', 2.5, 2.5, 0.86, BACK, 'outdoor'], [16.6, 19.6, 'walk', 2.5, -0.9, WALK_Z, left],
  [19.8, 23, 'tools', -0.9, 2.22, WALK_Z, right], [23, 26, 'shake', 2.22, 2.22, WALK_Z, 1.22], [26, 27.4, 'tools', 2.22, 1.28, WALK_Z, left],
  [27.4, 34, 'service', 1.28, 1.28, 0.5, BACK, 'indoor'], [34, 36.4, 'tools', 1.28, -0.9, WALK_Z, left],
];
// He has his tools in a bag on his back: he takes it off, finds the tool, does the work and puts the bag on again.
const WATER = [
  [0.6, 3.2, 'carry', 6.1, 3.92, WALK_Z, left, 'purifier'], [3.2, 4.9, 'lift', 3.92, 3.92, 0.66, -BACK + 0.45, 'purifier'],
  [4.9, 6.9, 'unpack', 3.92, 3.92, 0.74, left], [6.9, 9.1, 'search', 3.92, 3.92, 0.74, left], [9.1, 12, 'drill', 3.92, 3.92, 0.66, -BACK - 0.35, 'purifier'],
  [12, 14.4, 'pack', 3.92, 3.92, 0.74, left], [14.4, 16.6, 'walk', 3.92, 6.1, WALK_Z, right],
  [19.8, 23, 'walk', 6.1, 3, WALK_Z, left], [23, 26, 'shake', 3, 3, WALK_Z, -1.22], [26, 27.4, 'walk', 3, 3.92, WALK_Z, right],
  [27.4, 29.4, 'unpack', 3.92, 3.92, 0.74, left], [29.4, 31.4, 'search', 3.92, 3.92, 0.74, left], [31.4, 34.6, 'service', 3.92, 3.92, 0.66, BACK - 0.35, 'purifier'],
  [34.6, 37, 'pack', 3.92, 3.92, 0.74, left], [37, 39.2, 'walk', 3.92, 6.1, WALK_Z, right],
];
export const BAG_SPOT = [3.44, 0.225, 0.86]; // where he puts the bag down
// Where the hands meet
export const HANDSHAKE = [2.61, 1.08, WALK_Z + 0.06];

export const clamp = v => Math.max(0, Math.min(1, v));
export const smooth = v => { const c = clamp(v); return c * c * (3 - 2 * c); };
export const mix = (a, b, p) => a + (b - a) * p;
const shortTurn = (a, b) => ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

function person(track, t) {
  const i = track.findIndex(([from, to]) => t >= from && t < to);
  if (i < 0) return null;
  const [from, to, act, x0, x1, z, yaw, unit] = track[i];
  const before = track[i - 1]?.[1] === from ? track[i - 1] : track[i];
  const p = (t - from) / (to - from);
  const turn = smooth((t - from) / 0.55);
  // Starts and stops gently
  const along = mix(p, smooth(p), 0.6);
  const moved = Math.abs(x1 - x0) * along;
  return {
    act, unit, p, since: t - from, left: to - t, next: track[i + 1]?.[2], turn, previous: before[2],
    x: mix(x0, x1, along), z: mix(before[5], z, turn), yaw: before[6] + shortTurn(before[6], yaw) * turn,
    stride: x0 === x1 ? 0 : Math.min(1, moved / 0.2, (Math.abs(x1 - x0) - moved) / 0.2),
    phase: moved / (STEP * 4) + 0.25,
    shuffle: before === track[i] || x0 !== x1 ? 0 : Math.sin(turn * Math.PI * 2) * 0.05,
  };
}

export function sceneAt(t) {
  return {
    ac: person(AC, t), water: person(WATER, t),
    mounted: { indoor: t >= 2.8, outdoor: t >= 12.6, purifier: t >= 3.2 },
    running: { indoor: t >= 6.6, outdoor: t >= 15.8, purifier: t >= 12 },
    pipe: smooth((t - 14) / 1.7),
    opacity: smooth(t / 0.4) * (1 - smooth((t - 40.6) / 1.1)),
  };
}
