/** Gravitational constant times mass (m³/s²), mean radius (m) and turning rate (rad/s) of the Earth. */
export const GM = 3.986004415e14;
export const G = 6.6743e-11;
export const R = 6371e3;
export const SPIN = 7.292115e-5;
const RAD = Math.PI / 180;

/** The satellites of this tour: height above the ground and distance between them, m. */
export const HEIGHT = 490e3;
export const APART = 220e3;

/** Gravity on the smooth, turning Earth (WGS 84) at sea level, m/s². */
export function gravity(lat: number): number {
  const s = Math.sin(lat * RAD) ** 2;
  return (9.7803253359 * (1 + 0.00193185265241 * s)) / Math.sqrt(1 - 0.00669437999013 * s);
}

/** What a kitchen scale set right at 45° shows for a bag of one kilogram, grams. */
export const bagGrams = (lat: number): number => (1000 * gravity(lat)) / gravity(45);

/** Speed (m/s) and time for a lap (s) on a round orbit at this height. */
export const roundSpeed = (height: number): number => Math.sqrt(GM / (R + height));
export const lapSeconds = (height: number): number => (2 * Math.PI * (R + height)) / roundSpeed(height);

export interface Flight {
  /** x and y in the plane of the orbit, m, one point every `every` seconds */
  points: Float64Array;
  n: number;
  every: number;
  /** it came down before it had gone round */
  landed: boolean;
  /** length of the flight, s */
  time: number;
}

/** Throws something sideways from the top of the picture (0, r) and follows it until it lands or has gone round. */
export function thrown(speed: number, height = HEIGHT, mass = 1, every = 10): Flight {
  const mu = GM * mass;
  let [x, y, u, v] = [0, R + height, speed, 0];
  const points = [x, y];
  const pull = (px: number, py: number) => -mu / (px * px + py * py) ** 1.5;
  let turned = 0;
  let landed = false;
  let time = 0;
  const h = every / 10;
  while (turned < 2 * Math.PI && time < 1e5) {
    const before = Math.atan2(x, y);
    const last = Math.hypot(x, y);
    for (let i = 0; i < 10 && !landed; i++) {
      const k1 = pull(x, y);
      const [x2, y2, u2, v2] = [x + (h / 2) * u, y + (h / 2) * v, u + (h / 2) * k1 * x, v + (h / 2) * k1 * y];
      const k2 = pull(x2, y2);
      const [x3, y3, u3, v3] = [x + (h / 2) * u2, y + (h / 2) * v2, u + (h / 2) * k2 * x2, v + (h / 2) * k2 * y2];
      const k3 = pull(x3, y3);
      const [x4, y4, u4, v4] = [x + h * u3, y + h * v3, u + h * k3 * x3, v + h * k3 * y3];
      const k4 = pull(x4, y4);
      x += (h / 6) * (u + 2 * u2 + 2 * u3 + u4);
      y += (h / 6) * (v + 2 * v2 + 2 * v3 + v4);
      u += (h / 6) * (k1 * (x4 - h * u3) + 2 * k2 * x2 + 2 * k3 * x3 + k4 * x4);
      v += (h / 6) * (k1 * (y4 - h * v3) + 2 * k2 * y2 + 2 * k3 * y3 + k4 * y4);
      time += h;
      landed = Math.hypot(x, y) <= R;
    }
    if (landed) {
      // back to the ground along the last stretch
      const r = Math.hypot(x, y);
      const f = (last - R) / Math.max(1, last - r);
      const [px, py] = [points[points.length - 2]!, points[points.length - 1]!];
      x = px + f * (x - px);
      y = py + f * (y - py);
      points.push(x, y);
      break;
    }
    points.push(x, y);
    let turn = Math.atan2(x, y) - before;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    turned += turn;
    if (speed === 0) continue;
  }
  return { points: Float64Array.from(points), n: points.length / 2, every, landed, time };
}

/** Seconds a ball let go at this height takes to reach the ground, for an Earth of `mass` times its mass. */
export function fallSeconds(height: number, mass = 1): number {
  const x = R / (R + height);
  return Math.sqrt((R + height) ** 3 / (2 * GM * mass)) * (Math.acos(Math.sqrt(x)) + Math.sqrt(x * (1 - x)));
}

/** Distance from the middle of the Earth (m) of a ball let go at `height`, after t seconds. */
export function fallRadius(height: number, t: number, mass = 1): number {
  const r0 = R + height;
  if (t >= fallSeconds(height, mass)) return R;
  // x = cos² a, and t grows with a
  let lo = 0;
  let hi = Math.PI / 2;
  const T = Math.sqrt(r0 ** 3 / (2 * GM * mass));
  for (let i = 0; i < 40; i++) {
    const a = (lo + hi) / 2;
    if (T * (a + Math.sin(a) * Math.cos(a)) < t) lo = a;
    else hi = a;
  }
  return r0 * Math.cos(lo) ** 2;
}

const TILT = 89 * RAD;
const J2 = 1.08263e-3;

/** Latitude and longitude (degrees) under a satellite on the round orbit over the poles, t seconds after it crossed the equator. */
export function under(t: number, lon0 = 0): [number, number] {
  const r = R + HEIGHT;
  const n = Math.sqrt(GM / r ** 3);
  const node = -1.5 * J2 * n * (6378137 / r) ** 2 * Math.cos(TILT);
  const u = n * t;
  const lat = Math.asin(Math.sin(TILT) * Math.sin(u)) / RAD;
  const lon = Math.atan2(Math.cos(TILT) * Math.sin(u), Math.cos(u)) + (node - SPIN) * t;
  return [lat, ((((lon / RAD + lon0 + 180) % 360) + 360) % 360) - 180];
}

/** The widest stretch of the equator, km, that no track has crossed after so many days. */
export function widestGap(days: number): number {
  const half = lapSeconds(HEIGHT) / 2;
  const at: number[] = [];
  for (let k = 0; k * half < days * 86400; k++) at.push(under(k * half)[1]);
  at.sort((a, b) => a - b);
  let widest = 360 + at[0]! - at[at.length - 1]!;
  for (let i = 1; i < at.length; i++) widest = Math.max(widest, at[i]! - at[i - 1]!);
  return (widest * RAD * 6378137) / 1000;
}
