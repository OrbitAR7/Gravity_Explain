/** Spherical harmonics up to this degree, fully normalised as in the gravity files. */
export const DEGREE = 60;
/** Numbers in one field. */
export const COUNT = (DEGREE + 1) ** 2;
const RAD = Math.PI / 180;

/** Where C(n, m) stands in a field's row of numbers; S(n, m) follows it. */
export const place = (n: number, m: number): number => n * n + (m ? 2 * m - 1 : 0);
const tri = (n: number, m: number): number => (n * (n + 1)) / 2 + m;

/** Normalised Legendre functions at a latitude (degrees), at n(n + 1)/2 + m. */
export function legendre(lat: number): Float64Array {
  const s = Math.sin(lat * RAD);
  const c = Math.cos(lat * RAD);
  const P = new Float64Array(tri(DEGREE, DEGREE) + 1);
  P[0] = 1;
  for (let m = 1; m <= DEGREE; m++) P[tri(m, m)] = (m === 1 ? Math.sqrt(3) : Math.sqrt((2 * m + 1) / (2 * m))) * c * P[tri(m - 1, m - 1)]!;
  for (let m = 0; m < DEGREE; m++) {
    P[tri(m + 1, m)] = Math.sqrt(2 * m + 3) * s * P[tri(m, m)]!;
    for (let n = m + 2; n <= DEGREE; n++) {
      const d = n * n - m * m;
      P[tri(n, m)] = Math.sqrt((4 * n * n - 1) / d) * s * P[tri(n - 1, m)]! - Math.sqrt(((2 * n + 1) * ((n - 1) ** 2 - m * m)) / ((2 * n - 3) * d)) * P[tri(n - 2, m)]!;
    }
  }
  return P;
}

/** The numbers to multiply a field's row with to get its value at one place, with a weight per degree. */
export function pointRow(lat: number, lon: number, weight: (n: number) => number = () => 1): Float64Array {
  const P = legendre(lat);
  const row = new Float64Array(COUNT);
  for (let n = 0; n <= DEGREE; n++) {
    const w = weight(n);
    row[place(n, 0)] = w * P[tri(n, 0)]!;
    for (let m = 1; m <= n; m++) {
      row[place(n, m)] = w * P[tri(n, m)]! * Math.cos(m * lon * RAD);
      row[place(n, m) + 1] = w * P[tri(n, m)]! * Math.sin(m * lon * RAD);
    }
  }
  return row;
}

export function dot(row: Float64Array, field: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < row.length; i++) sum += row[i]! * field[i]!;
  return sum;
}

/** Per degree, the mean over a circle of this radius over the value at its middle. */
export function ringWeights(radiusKm: number, top = DEGREE): Float64Array {
  const x = Math.cos(radiusKm / 6371);
  const p = new Float64Array(top + 2);
  p[0] = 1;
  p[1] = x;
  for (let k = 1; k <= top; k++) p[k + 1] = ((2 * k + 1) * x * p[k]! - k * p[k - 1]!) / (k + 1);
  const b = new Float64Array(top + 1);
  b[0] = 1;
  for (let k = 1; k <= top; k++) b[k] = (p[k - 1]! - p[k + 1]!) / ((2 * k + 1) * (1 - x));
  return b;
}

/** Values of a field on a grid over the whole Earth: rows from pole to pole, columns from 180° W. */
export class Grid {
  /** Legendre functions, for each row, order by order */
  private readonly P: Float32Array;
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly size = tri(DEGREE, DEGREE) + 1;

  constructor(
    readonly rows = 121,
    readonly cols = 240,
  ) {
    this.P = new Float32Array(rows * this.size);
    for (let i = 0; i < rows; i++) {
      const P = legendre(90 - (180 * i) / (rows - 1));
      let k = i * this.size;
      for (let m = 0; m <= DEGREE; m++) for (let n = m; n <= DEGREE; n++) this.P[k++] = P[tri(n, m)]!;
    }
    this.cos = new Float32Array((DEGREE + 1) * cols);
    this.sin = new Float32Array((DEGREE + 1) * cols);
    for (let m = 0; m <= DEGREE; m++)
      for (let j = 0; j < cols; j++) {
        const a = m * (-180 + (360 * j) / cols) * RAD;
        this.cos[m * cols + j] = Math.cos(a);
        this.sin[m * cols + j] = Math.sin(a);
      }
  }

  /** Adds the field up, each degree n times weight[n], into `out`. */
  fill(field: ArrayLike<number>, weight: ArrayLike<number>, out: Float32Array): Float32Array {
    const { rows, cols, P, cos, sin } = this;
    let top = DEGREE;
    while (top > 0 && !weight[top]) top--;
    for (let i = 0; i < rows; i++) {
      const at = i * cols;
      out.fill(0, at, at + cols);
      let k = i * this.size;
      for (let m = 0; m <= DEGREE; m++) {
        if (m > top) break;
        let a = 0;
        let b = 0;
        for (let n = m; n <= top; n++) {
          const p = P[k + n - m]! * weight[n]!;
          const q = n * n + (m ? 2 * m - 1 : 0);
          a += p * field[q]!;
          if (m) b += p * field[q + 1]!;
        }
        k += DEGREE + 1 - m;
        const row = m * cols;
        for (let j = 0; j < cols; j++) out[at + j]! += a * cos[row + j]! + b * sin[row + j]!;
      }
    }
    return out;
  }
}
