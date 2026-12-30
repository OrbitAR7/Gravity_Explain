import type { Palette } from '../scene/globe';
import { h } from './dom';

export interface BarSpec {
  title: string;
  palette: Palette;
  /** the values at the two ends are minus and plus this */
  range: number;
  ticks: readonly number[];
  /** words for the two ends */
  less: string;
  more: string;
}

/** The colours of the globe with their numbers. */
export function colourBar(s: BarSpec): HTMLElement {
  const strip = h('div', { class: 'bar-strip', style: `background: linear-gradient(90deg, ${s.palette.stops.join(', ')})` });
  const ticks = s.ticks.map((v) => h('span', { style: `left: ${50 + (50 * v) / s.range}%` }, (v > 0 ? '+' : '') + String(v).replace('-', '−')));
  return h('div', { class: 'overlay colour-bar', role: 'img', 'aria-label': `Colours: ${s.title}, from minus ${s.range} (${s.less}) to plus ${s.range} (${s.more})` }, h('div', { class: 'bar-title' }, s.title), strip, h('div', { class: 'bar-ticks' }, ...ticks), h('div', { class: 'bar-ends' }, h('span', {}, s.less), h('span', {}, s.more)));
}
