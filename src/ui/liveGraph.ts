import { h, setText } from './dom';
import { num } from './format';

const NS = 'http://www.w3.org/2000/svg';
const L = 64;
const R = 24;
const T = 12;
const B = 36;
let made = 0;

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, text = ''): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  return e;
}

export interface Curve {
  x: readonly number[];
  y: readonly number[];
  /** leave a hole where two neighbours are farther apart than this */
  hole?: number;
}
/** A height worth a line across the graph. */
export interface Level {
  y: number;
  label: string;
}

export interface GraphSpec {
  title: string;
  aria: string;
  xName: string;
  yName: string;
  x: readonly [number, number];
  y: readonly [number, number];
  xTicks: readonly number[];
  yTicks: readonly number[];
  /** how the ticks along the bottom read */
  xTick?: (v: number) => string;
  /** the curve is all there from the start, and only the dot moves */
  whole?: boolean;
}

/** One curve that is drawn while the scene moves, with a dot at its end. */
export class LiveGraph {
  readonly root: HTMLElement;
  private readonly box = h('div', { class: 'map-box' });
  private readonly caption = h('p', { class: 'map-caption' });
  private readonly svg: SVGSVGElement;
  private readonly back = el('g');
  private readonly marksAt = el('g');
  private readonly ghost = el('path', { class: 'ghost' });
  private readonly line = el('path', { class: 'curve' });
  private readonly dot = el('circle', { class: 'dot', r: 5.5 });
  private readonly clip = el('rect', { x: 0, y: 0, width: 0, height: 0 });
  private w = 0;
  private t = 0;
  private curve: Curve = { x: [], y: [] };
  private before: Curve | null = null;
  private levels: readonly Level[] = [];
  private now = 0;

  constructor(private spec: GraphSpec) {
    this.svg = el('svg', { class: 'live-graph', role: 'img', 'aria-label': spec.aria });
    const id = `graph-${++made}`;
    const clip = el('clipPath', { id });
    clip.append(this.clip);
    this.line.setAttribute('clip-path', `url(#${id})`);
    this.svg.append(clip, this.back, this.marksAt, this.ghost, this.line, this.dot);
    this.box.append(this.svg as unknown as HTMLElement);
    this.root = h('section', { class: 'map-panel', 'aria-label': spec.title }, h('header', { class: 'map-head' }, h('span', { class: 'map-title' }, spec.title)), this.box, this.caption);
    new ResizeObserver(() => this.resize()).observe(this.box);
  }

  setCaption(text: string): void {
    setText(this.caption, text);
  }

  /** The curve to draw, and one from another choice to compare it with, in grey. */
  set(curve: Curve, o: { before?: Curve | null; levels?: readonly Level[]; y?: readonly [number, number]; yTicks?: readonly number[] } = {}): void {
    this.curve = curve;
    this.before = o.before ?? null;
    this.levels = o.levels ?? [];
    if (o.y) this.spec = { ...this.spec, y: o.y, yTicks: o.yTicks ?? this.spec.yTicks };
    this.paint();
  }

  /** Moves the dot; the curve is drawn as far as it. */
  at(x: number): void {
    this.now = x;
    if (!this.w) return;
    const [px, py] = this.px(x, this.value(x));
    this.clip.setAttribute('width', String(this.spec.whole ? this.w : Math.max(0, px)));
    this.dot.setAttribute('cx', px.toFixed(1));
    this.dot.setAttribute('cy', py.toFixed(1));
  }

  private value(x: number): number {
    const { x: xs, y: ys } = this.curve;
    if (!xs.length) return 0;
    let i = 0;
    while (i < xs.length - 2 && xs[i + 1]! <= x) i++;
    const span = xs[i + 1]! - xs[i]!;
    const f = span > 0 ? Math.max(0, Math.min(1, (x - xs[i]!) / span)) : 0;
    return ys[i]! + f * (ys[i + 1]! - ys[i]!);
  }

  private px(x: number, y: number): [number, number] {
    const { x: rx, y: ry } = this.spec;
    return [L + ((x - rx[0]) / (rx[1] - rx[0])) * (this.w - L - R), this.t - B - ((y - ry[0]) / (ry[1] - ry[0])) * (this.t - T - B)];
  }

  private path(c: Curve): string {
    return c.x.map((x, i) => `${i && !(c.hole && x - c.x[i - 1]! > c.hole) ? 'L' : 'M'}${this.px(x, c.y[i]!).map((v) => v.toFixed(1)).join(' ')}`).join('');
  }

  private resize(): void {
    const [w, t] = [this.box.clientWidth, this.box.clientHeight];
    if (!w || !t || (w === this.w && t === this.t)) return;
    this.w = w;
    this.t = t;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${t}`);
    this.clip.setAttribute('height', String(t));
    this.paint();
  }

  private paint(): void {
    if (!this.w) return;
    const s = this.spec;
    const show = (v: number) => num(v).replace('-', '−');
    const showX = s.xTick ?? show;
    const [x0, y0] = this.px(s.x[0], s.y[0]);
    const [x1, y1] = this.px(s.x[1], s.y[1]);
    const g: SVGElement[] = [];
    for (const v of s.xTicks) {
      const x = this.px(v, 0)[0];
      if (x > x0 + 1 && x < x1 - 1) g.push(el('line', { class: 'grid', x1: x, x2: x, y1: y0, y2: y1 }), el('line', { class: 'frame', x1: x, x2: x, y1: y0, y2: y0 - 5 }));
      g.push(el('text', { x, y: y0 + 14, 'text-anchor': 'middle' }, showX(v)));
    }
    for (const v of s.yTicks) {
      const y = this.px(0, v)[1];
      if (y < y0 - 1 && y > y1 + 1) g.push(el('line', { class: 'grid', x1: x0, x2: x1, y1: y, y2: y }), el('line', { class: 'frame', x1: x0, x2: x0 + 5, y1: y, y2: y }));
      g.push(el('text', { x: x0 - 6, y: y + 3.5, 'text-anchor': 'end' }, show(v)));
    }
    const mid = (y0 + y1) / 2;
    g.push(
      el('rect', { class: 'frame', x: x0, y: y1, width: x1 - x0, height: y0 - y1 }),
      el('text', { x: (x0 + x1) / 2, y: y0 + 29, 'text-anchor': 'middle' }, s.xName),
      el('text', { x: 11, y: mid, 'text-anchor': 'middle', transform: `rotate(-90 11 ${mid})` }, s.yName),
    );
    this.back.replaceChildren(...g);
    const m: SVGElement[] = [];
    for (const { y, label } of this.levels) {
      const py = this.px(0, y)[1];
      m.push(el('line', { class: 'mark', x1: x0, x2: x1, y1: py, y2: py }), el('text', { class: 'name', x: x1 - 6, y: py - 5, 'text-anchor': 'end' }, label));
    }
    this.marksAt.replaceChildren(...m);
    this.line.setAttribute('d', this.path(this.curve));
    this.ghost.setAttribute('d', this.before ? this.path(this.before) : '');
    this.at(this.now);
  }
}
