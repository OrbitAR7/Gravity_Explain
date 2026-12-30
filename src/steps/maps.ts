import type { App } from '../app/App';
import { WATER } from '../scene/globe';
import type { BarSpec } from '../ui/colourBar';

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const WATER_BAR: BarSpec = { title: 'Water compared with the average, cm', palette: WATER, range: 30, ticks: [-30, -15, 0, 15, 30], less: 'less water', more: 'more water' };

/** "May 2009" */
export function monthName(year: number): string {
  const m = Math.min(11, Math.floor((year % 1) * 12));
  return `${NAMES[m]} ${Math.floor(year)}`;
}

/** The monthly water maps on the globe, running smoothly from one to the next. */
export class Maps {
  private a = -1;
  private b = -1;
  private readonly weight: Float64Array;

  constructor(private readonly app: App) {
    this.weight = new Float64Array(61).fill(app.data.months.stepCm);
    app.scene.globe.setData(1, WATER, WATER_BAR.range);
  }

  /** Shows a moment, and says whether there is a map for it. Holes shorter than `bridge` years are passed over. */
  show(year: number, bridge = 0): boolean {
    const { data, scene } = this.app;
    const { globe } = scene;
    const { i, j, mix, missing: hole } = data.around(year);
    const missing = hole && data.months.year[j]! - data.months.year[i]! > bridge;
    // even months live in one layer and odd ones in the other
    const [even, odd] = i % 2 ? [j, i] : [i, j];
    if (even % 2 === 0 && even !== this.a) globe.a.fill(data.month((this.a = even)), this.weight);
    if (odd % 2 === 1 && odd !== this.b) globe.b.fill(data.month((this.b = odd)), this.weight);
    const sharp = missing ? Math.round(mix) : mix;
    globe.mix = i === j ? i % 2 : i % 2 ? 1 - sharp : sharp;
    globe.dim = missing ? 1 : 0;
    return !missing;
  }
}
