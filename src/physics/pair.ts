import { APART, G, GM, HEIGHT, R } from './earth';
import { ringWeights } from './harmonics';

/** Load numbers k: how the solid Earth gives way under a weight (Wahr, Molenaar and Bryan 1998, Table 1). */
const LOVE: [number, number][] = [[0, 0], [1, 0.027], [2, -0.303], [3, -0.194], [4, -0.132], [5, -0.104], [6, -0.089], [7, -0.081], [8, -0.076], [9, -0.072], [10, -0.069], [12, -0.064], [15, -0.058], [20, -0.051], [30, -0.04], [40, -0.033], [50, -0.027], [70, -0.02]];
export function love(n: number): number {
  for (let i = 1; i < LOVE.length; i++) {
    const [a, x] = LOVE[i - 1]!;
    const [b, y] = LOVE[i]!;
    if (n <= b) return x + ((y - x) * (n - a)) / (b - a);
  }
  return LOVE[LOVE.length - 1]![1];
}

const TOP = 180;
/** One billion tonnes, kg: a cubic kilometre of water. */
const UNIT = 1e12;
const STEP = 2;
const FROM = -600;
const LAST = 600;

/** The orbit's turning rate, rad/s, and the angle and time between the two satellites. */
const orbit = Math.sqrt(GM / (R + HEIGHT) ** 3);
const half = Math.asin(APART / 2 / (R + HEIGHT));
export const TURN = orbit;
/** Seconds the follower is behind the leader. */
export const LAG = (2 * half) / orbit;

/**
 * What one billion tonnes on the ground, spread over a round patch, does to a satellite that flies over it.
 *
 * The mass is taken from the rest of the Earth evenly, so the Earth's total mass and its middle stay the same
 * (degrees 0 and 1 are left out). The small changes in place and speed follow Hill's equations around a round orbit.
 */
export class Flyover {
  /** up, ahead, and their rates, every STEP seconds */
  private readonly y: Float64Array;

  constructor(radiusKm = 150, yields = true) {
    const n = (LAST - FROM) / STEP;
    const up = new Float64Array(2 * n + 1);
    const ahead = new Float64Array(2 * n + 1);
    const b = ringWeights(radiusKm, TOP);
    const q = R / (R + HEIGHT);
    const k = Array.from({ length: TOP + 1 }, (_, d) => ((G * UNIT) / R ** 2) * b[d]! * (1 + (yields ? love(d) : 0)) * q ** (d + 2));
    for (let i = 0; i <= 2 * n; i++) {
      const angle = orbit * (FROM + (i * STEP) / 2);
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      let [p0, p1, d0, d1] = [1, c, 0, 1];
      for (let d = 2; d <= TOP; d++) {
        const p = ((2 * d - 1) * c * p1 - (d - 1) * p0) / d;
        const e = d0 + (2 * d - 1) * p1;
        up[i]! -= k[d]! * (d + 1) * p;
        ahead[i]! -= k[d]! * e * s;
        [p0, p1, d0, d1] = [p1, p, d1, e];
      }
    }
    this.y = new Float64Array(4 * (n + 1));
    const rate = (z: number[], i: number) => [z[2]!, z[3]!, 3 * orbit ** 2 * z[0]! + 2 * orbit * z[3]! + up[i]!, -2 * orbit * z[2]! + ahead[i]!];
    const step = (z: number[], d: number[], h: number) => z.map((v, j) => v + h * d[j]!);
    let z = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = rate(z, 2 * i);
      const e = rate(step(z, a, STEP / 2), 2 * i + 1);
      const f = rate(step(z, e, STEP / 2), 2 * i + 1);
      const g = rate(step(z, f, STEP), 2 * i + 2);
      z = z.map((v, j) => v + (STEP / 6) * (a[j]! + 2 * e[j]! + 2 * f[j]! + g[j]!));
      this.y.set(z, 4 * (i + 1));
    }
  }

  private at(t: number, j: number): number {
    const x = Math.max(0, Math.min((LAST - FROM) / STEP - 1e-9, (t - FROM) / STEP));
    const i = Math.floor(x);
    return this.y[4 * i + j]! + (x - i) * (this.y[4 * i + 4 + j]! - this.y[4 * i + j]!);
  }

  /** Extra speed along the path, micrometres a second, t seconds after passing over the middle of the patch. */
  speed(t: number): number {
    return (this.at(t, 3) + orbit * this.at(t, 0)) * 1e6;
  }

  /** Change of the distance between the two, micrometres, when the point midway between them passed t seconds ago. */
  gap(t: number): number {
    const lead = t + LAG / 2;
    const tail = t - LAG / 2;
    return ((this.at(lead, 1) - this.at(tail, 1)) * Math.cos(half) + (this.at(lead, 0) + this.at(tail, 0)) * Math.sin(half)) * 1e6;
  }
}

/** Kilometres over the ground for t seconds of flight, and back. */
export const groundKm = (t: number): number => (orbit * t * R) / 1000;
export const groundSeconds = (km: number): number => (km * 1000) / R / orbit;
