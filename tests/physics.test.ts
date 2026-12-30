import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bagGrams, fallRadius, fallSeconds, gravity, HEIGHT, lapSeconds, R, roundSpeed, thrown, under, widestGap } from '../src/physics/earth';
import { COUNT, DEGREE, dot, Grid, pointRow, ringWeights } from '../src/physics/harmonics';
import { Flyover, groundKm, groundSeconds } from '../src/physics/pair';
import pair from './pair.json';
import reference from './reference.json';

const file = (name: string) => {
  const b = readFileSync(new URL(`../public/data/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const geoid = new Float32Array(file('geoid.bin'));
const water = new Int16Array(file('water.bin'));
const months = JSON.parse(readFileSync(new URL('../public/data/months.json', import.meta.url), 'utf8')) as { stepCm: number; year: number[]; from: string[] };
const month = (i: number) => water.subarray(i * COUNT, (i + 1) * COUNT);

describe('gravity fields', () => {
  it('gives the heights of the geoid the export script gives', () => {
    for (const [lat, lon, metres] of reference.geoid) expect(dot(pointRow(lat!, lon!), geoid)).toBeCloseTo(metres!, 3);
    for (const [lat, lon, metres] of reference.geoid10) expect(dot(pointRow(lat!, lon!, (n) => (n <= 10 ? 1 : 0)), geoid)).toBeCloseTo(metres!, 3);
  });

  it('gives the water of the monthly maps', () => {
    expect(water.length).toBe(COUNT * months.year.length);
    for (const [i, lat, lon, cm] of reference.water) expect(Math.abs(dot(pointRow(lat!, lon!), month(i!)) * months.stepCm - cm!)).toBeLessThan(0.1);
  });

  it('weighs what is inside a ring', () => {
    for (const [i, lat, lon, radius, tonnes] of reference.rings) {
      const w = ringWeights(radius!);
      const area = 2 * Math.PI * 6371 ** 2 * (1 - Math.cos(radius! / 6371));
      expect(Math.abs(dot(pointRow(lat!, lon!, (n) => w[n]!), month(i!)) * months.stepCm * 1e-5 * area - tonnes!)).toBeLessThan(1);
    }
  });

  it('puts the lowest and highest places where they are known to be', () => {
    const g = new Grid();
    const z = g.fill(geoid, new Float64Array(DEGREE + 1).fill(1), new Float32Array(g.rows * g.cols));
    const where = (k: number) => [90 - 1.5 * Math.floor(k / g.cols), -180 + 1.5 * (k % g.cols)];
    const [low, high] = [z.indexOf(z.reduce((a, b) => Math.min(a, b))), z.indexOf(z.reduce((a, b) => Math.max(a, b)))];
    expect(z[low]).toBeCloseTo(-105, 0);
    expect(z[high]).toBeGreaterThan(75);
    expect(z[high]).toBeLessThan(86);
    const [lat, lon] = where(low);
    expect(Math.abs(lat! - 4)).toBeLessThan(3);
    expect(Math.abs(lon! - 79)).toBeLessThan(3);
    // north of New Guinea
    expect(where(high)[1]).toBeGreaterThan(135);
    expect(where(high)[1]).toBeLessThan(155);
    // the grid and a single place agree
    expect(z[40 * g.cols + 100]).toBeCloseTo(dot(pointRow(30, -30), geoid), 3);
  });
});

describe('two satellites over a patch of water', () => {
  it('agrees with Newton’s equations solved in another program', () => {
    const f = new Flyover(150, false);
    const top = Math.max(...pair.map(([, x]) => x!));
    for (const [t, micrometres] of pair) expect(Math.abs(f.gap(t!) - micrometres!) / top).toBeLessThan(0.01);
  });

  it('opens the gap by about 0.4 micrometres for a cubic kilometre', () => {
    const f = new Flyover();
    let top = 0;
    let at = 0;
    for (let t = -200; t <= 200; t++) if (f.gap(t) > top) [top, at] = [f.gap(t), t];
    expect(top).toBeCloseTo(0.4, 2);
    expect(Math.abs(at)).toBeLessThan(6);
  });

  it('turns time into distance and back', () => expect(groundSeconds(groundKm(123))).toBeCloseTo(123, 9));
});

describe('the smooth Earth', () => {
  it('has the known gravity at the equator and the poles', () => {
    expect(gravity(0)).toBeCloseTo(9.7803, 4);
    expect(gravity(90)).toBeCloseTo(9.8322, 4);
    expect(bagGrams(90) - bagGrams(0)).toBeCloseTo(5.3, 1);
  });

  it('lets a ball fall as Newton says', () => {
    // from close to the ground: t = sqrt(2 h / g)
    expect(fallSeconds(100)).toBeCloseTo(Math.sqrt((2 * 100) / 9.82), 2);
    expect(fallSeconds(3e6) / fallSeconds(3e6, 4)).toBeCloseTo(2, 9);
    expect(fallRadius(3e6, 0)).toBeCloseTo(R + 3e6, 0);
    expect(fallRadius(3e6, fallSeconds(3e6) - 1e-6)).toBeCloseTo(R, 0);
  });

  it('keeps a satellite up at the right speed only', () => {
    expect(roundSpeed(HEIGHT)).toBeCloseTo(7622, 0);
    expect(lapSeconds(HEIGHT) / 60).toBeCloseTo(94.3, 1);
    expect(thrown(5000).landed).toBe(true);
    expect(thrown(7000).landed).toBe(true);
    const round = thrown(roundSpeed(HEIGHT));
    expect(round.landed).toBe(false);
    for (let i = 0; i < round.n; i++) expect(Math.hypot(round.points[2 * i]!, round.points[2 * i + 1]!)).toBeCloseTo(R + HEIGHT, -1);
    const oval = thrown(8500);
    let far = 0;
    for (let i = 0; i < oval.n; i++) far = Math.max(far, Math.hypot(oval.points[2 * i]!, oval.points[2 * i + 1]!));
    const a = 1 / (2 / (R + HEIGHT) - 8500 ** 2 / 3.986004415e14);
    expect(far / (2 * a - R - HEIGHT)).toBeCloseTo(1, 5);
  });

  it('crosses new ground with every lap', () => {
    expect(under(0)).toEqual([0, 0]);
    expect(widestGap(1)).toBeGreaterThan(1000);
    expect(widestGap(30)).toBeLessThan(widestGap(5));
  });
});
