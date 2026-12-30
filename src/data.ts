import { COUNT, dot, pointRow, ringWeights } from './physics/harmonics';

interface Months {
  stepCm: number;
  filterKm: number;
  /** middle of each month, in years */
  year: number[];
  from: string[];
  to: string[];
}

/** Height of the geoid (metres) and the monthly water maps (steps of a hundredth of a millimetre), as spherical harmonics. */
export class Data {
  constructor(
    readonly geoid: Float32Array,
    private readonly water: Int16Array,
    readonly months: Months,
  ) {}

  get count(): number {
    return this.months.year.length;
  }

  month(i: number): Int16Array {
    return this.water.subarray(i * COUNT, (i + 1) * COUNT);
  }

  /** The two maps around a moment, and how far it is from the first to the second; `missing` where no map was made. */
  around(year: number): { i: number; j: number; mix: number; missing: boolean } {
    const y = this.months.year;
    let i = 0;
    while (i < y.length - 1 && y[i + 1]! <= year) i++;
    if (year <= y[0]! || i === y.length - 1) return { i, j: i, mix: 0, missing: false };
    const wide = y[i + 1]! - y[i]!;
    const near = Math.min(year - y[i]!, y[i + 1]! - year);
    return { i, j: i + 1, mix: (year - y[i]!) / wide, missing: near > 0.07 };
  }

  /** Billions of tonnes of water inside a ring, more or less than the average, month by month. */
  weigh(lat: number, lon: number, radiusKm: number): number[] {
    const w = ringWeights(radiusKm);
    const row = pointRow(lat, lon, (n) => w[n]!);
    // a centimetre of water on a square kilometre weighs 10⁴ tonnes
    const tonnes = this.months.stepCm * 1e-5 * 2 * Math.PI * 6371 ** 2 * (1 - Math.cos(radiusKm / 6371));
    return this.months.year.map((_, i) => dot(row, this.month(i)) * tonnes);
  }
}

export async function load(): Promise<Data> {
  const get = async (name: string) => {
    const r = await fetch(`./data/${name}`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r;
  };
  const [geoid, water, months] = await Promise.all([get('geoid.bin').then((r) => r.arrayBuffer()), get('water.bin').then((r) => r.arrayBuffer()), get('months.json').then((r) => r.json() as Promise<Months>)]);
  return new Data(new Float32Array(geoid), new Int16Array(water), months);
}

/** The slope of a straight line through the points, per unit of x. */
export function slope(x: readonly number[], y: readonly number[]): number {
  const mx = x.reduce((a, b) => a + b, 0) / x.length;
  const my = y.reduce((a, b) => a + b, 0) / y.length;
  let [top, bottom] = [0, 0];
  x.forEach((v, i) => {
    top += (v - mx) * (y[i]! - my);
    bottom += (v - mx) ** 2;
  });
  return top / bottom;
}
