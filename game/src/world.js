// The Lantern Coast: one analytic heightfield shared by rendering, physics
// and the minimap, so the ground you see is the ground you can hit.
// World units are metres. x runs east, z runs north, y is up.
// The home runway lies along z at x = 0, from z = -420 to z = 420.

export const RUNWAY = { halfWidth: 26, halfLength: 420, heading: 0 };

function ridge(x, z) {
  return Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.0013 - 0.6);
}

// Coast falls away to the sea in the west (negative x); hills rise inland.
export function terrainHeight(x, z) {
  const coast = smoothstep(-2600, -900, x);            // 0 at sea, 1 inland
  const hills = 150 + 190 * ridge(x, z)
    + 90 * Math.sin(x * 0.0042 + z * 0.0021)
    + 46 * Math.cos(z * 0.006 - x * 0.0018)
    + 18 * Math.sin(x * 0.017) * Math.cos(z * 0.013);
  const airfield = smoothstep(1500, 520, Math.hypot(x, z * 0.72));
  let h = hills * coast - 14 * (1 - coast);
  h = h * (1 - airfield) + 6 * airfield;               // flat apron by the strip
  const river = riverDistance(x, z);
  if (river < 130 && coast > 0.25) h -= (1 - river / 130) * 26 * (1 - airfield);
  return h;
}

// The Sora River winds north through the valley east of the airfield.
export function riverCenterX(z) {
  return 950 + 420 * Math.sin(z * 0.00085 + 0.8) + 150 * Math.sin(z * 0.0026);
}
function riverDistance(x, z) { return Math.abs(x - riverCenterX(z)); }
export function isWater(x, z) {
  return terrainHeight(x, z) < 1.5 || riverDistance(x, z) < 62;
}

export function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }

// Deterministic scatter: the same tree, house and lantern every visit.
export function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// Courier rings per sortie. Each ring: centre, radius, and the heading the
// course expects you to cross it on (radians, 0 = north).
export const SORTIES = [
  {
    id: 'rings', name: 'Ring Run', time: 'morning',
    blurb: 'Eight courier rings over river and hill, then land home.',
    rings: ringCourse([
      [0, 240, 1500], [700, 330, 2600], [1500, 300, 3400], [2100, 430, 2300],
      [1900, 520, 900], [900, 430, 100], [150, 330, -1100], [-500, 260, -2100],
    ]),
  },
  {
    id: 'canyon', name: 'Canyon Courier', time: 'noon',
    blurb: 'Low gates hugging the river bends. Slow is smooth.',
    rings: ringCourse([
      [420, 150, 1300], [980, 120, 2200], [1420, 140, 3300], [1150, 170, 4400],
      [300, 210, 4700], [-650, 240, 3600], [-900, 200, 2100], [-420, 170, 700],
    ]),
  },
  {
    id: 'sunset', name: 'Sunset Post', time: 'sunset',
    blurb: 'A dusk delivery along the coast; land before dark.',
    rings: ringCourse([
      [-700, 300, 1400], [-1500, 380, 2600], [-1900, 330, 900], [-1400, 300, -700],
      [-500, 280, -1700], [600, 320, -2300], [1300, 380, -1300], [700, 300, -200],
    ]),
  },
];

function ringCourse(points) {
  return points.map(([x, y, z], i) => {
    const next = points[Math.min(i + 1, points.length - 1)];
    const prev = points[Math.max(i - 1, 0)];
    return { x, y, z, r: 85, heading: Math.atan2(next[0] - prev[0], next[2] - prev[2]) };
  });
}

// Sky palettes: [zenith, horizon, sun tint, fog] per time of day.
export const SKIES = {
  morning: ['#3d7ac2', '#cfe8f7', '#fff3cf', '#dceef8'],
  noon: ['#2f6fd0', '#d8f1fb', '#ffffff', '#e2f2fa'],
  sunset: ['#3a3f7d', '#ffb36b', '#ffd9a0', '#f7c9a0'],
};
