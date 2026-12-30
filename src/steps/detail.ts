import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { COUNT, DEGREE, place } from '../physics/harmonics';
import { HEIGHTS } from '../scene/globe';
import { num } from '../ui/format';
import { segmented, slider, type Binding } from '../ui/widgets';
import { JPL, para, StepBase, table } from './step';
import { LOW, SEA_BAR, TALL } from './sea';

/** the stops of the slider: bumps up to this degree */
const STOPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45, 60];
/** single patterns to look at: degree, order and a plain name */
const ONE = { bands: [6, 0], wedges: [6, 6], patches: [6, 3] } as const;
type One = keyof typeof ONE;
const ONE_TALL = 60;
const width = (n: number) => 20000 / n;
const round = (km: number) => num(km >= 1000 ? Math.round(km / 100) * 100 : Math.round(km / 10) * 10);

class Detail extends StepBase {
  id = 'detail';
  title = 'Built from simple bumps';
  body = [
    'Start with a smooth Earth. Add a few very wide bumps and dips. Then add narrower ones, and narrower ones still. Bit by bit the true shape appears, like a photo that loads from blurred to sharp.',
    'So the whole gravity of the Earth can be kept as a list of numbers: how much of each bump to add. The satellites deliver a new list every month.',
  ];
  action = '<b>Add the bumps one size at a time.</b> When does the dip south of India first show?';
  lead = 'Now you know what is being measured. Next: how a satellite feels it.';
  sources = [JPL, { text: 'the pear: O’Keefe, Eckels and Squires (1959)', href: 'https://doi.org/10.1126/science.129.3348.565' }];
  limits = 'The list stops at bumps about 330 km wide, because narrower ones are too weak to feel from 490 km up. The lumps are drawn 10,000 times too tall.';
  /** place on the slider, moving smoothly to the stop chosen */
  private at = 0;
  private to = 0;
  private wait = 0;
  /** the pattern shown by itself, if any */
  private one: One | 'all' = 'all';
  private readonly weight = new Float64Array(DEGREE + 1);

  protected build(app: App): void {
    this.at = this.to = 0;
    this.one = 'all';
    this.wait = 1;
    const { globe } = app.scene;
    globe.mix = 0;
    globe.setData(1, HEIGHTS, SEA_BAR.range);
    this.colours(SEA_BAR);
    this.label('south of India', () => (this.one === 'all' && this.at > 0.5 ? globe.point(...LOW) : null), 'on-map', { place: 'below', gap: 2 });
    this.paint();
  }

  protected frameView(duration?: number): void {
    this.lookFrom(8, 98, 1.32, duration);
  }

  /** Degree by degree, fading each new size in. */
  private paint(): void {
    if (this.one !== 'all') return this.paintOne(ONE[this.one]);
    this.note('The lumps are drawn 10,000 times too tall.');
    const i = Math.floor(this.at);
    const f = this.at - i;
    const [a, b] = [STOPS[i]!, STOPS[Math.min(STOPS.length - 1, i + 1)]!];
    for (let n = 0; n <= DEGREE; n++) this.weight[n] = n < 2 ? 0 : n <= a ? 1 : n <= b ? f : 0;
    const { globe } = this.app.scene;
    globe.a.fill(this.app.data.geoid, this.weight);
    globe.raise(TALL);
  }

  /** One harmonic alone, its highest point at a height made up for the purpose. */
  private paintOne([n, m]: readonly [number, number]): void {
    const { globe } = this.app.scene;
    const field = new Float64Array(COUNT);
    field[place(n, m)] = 1;
    globe.a.fill(field);
    field[place(n, m)] = ONE_TALL / globe.a.values.reduce((a, z) => Math.max(a, Math.abs(z)), 0);
    globe.a.fill(field);
    globe.raise(TALL);
    this.note(`One pattern by itself: degree ${n}, order ${m}. Its height of ${ONE_TALL} metres is made up, and drawn 10,000 times too tall.`);
  }

  protected update(app: App, dt: number): void {
    if (this.one !== 'all') return;
    if (!this.touched && app.playing && (this.wait -= dt) < 0) {
      this.to = this.to === STOPS.length - 1 ? 0 : this.to + 1;
      this.wait = this.to === STOPS.length - 1 ? 5 : 1.5;
    }
    if (this.at === this.to) return;
    const step = 2.4 * dt * Math.max(1, Math.abs(this.to - this.at));
    this.at = Math.abs(this.to - this.at) <= step ? this.to : this.at + Math.sign(this.to - this.at) * step;
    this.paint();
  }

  private get top(): number {
    return STOPS[this.to]!;
  }

  override controls(app: App, b: Binding[]): HTMLElement[] {
    return [
      slider('Narrowest bumps so far', 0, STOPS.length - 1, 1, () => this.to, (v) => {
        this.to = v;
        if (this.one !== 'all') this.show('all');
        this.touched = true;
        app.notify();
      }, (v) => (v === 0 ? 'none' : `${round(width(STOPS[v]!))} km`), b).root,
    ];
  }

  override readout(): ReadoutRow[] {
    return [{ label: 'Numbers in the list', value: num(this.top < 2 ? 1 : (this.top + 1) ** 2) }];
  }

  private show(one: One | 'all'): void {
    this.one = one;
    this.paint();
    this.app.notify();
  }

  deeper(app: App, b: Binding[]): HTMLElement[] {
    const c = (n: number, m: number) => `${num(app.data.geoid[place(n, m)]!, 1)} m`.replace('-', '−');
    return [
      para('The bumps are <b>spherical harmonics</b>, the sphere’s version of the notes in a sound. The <b>degree</b> <i>n</i> says how fine they are: half a wave is about 20,000 km / <i>n</i> wide. The <b>order</b> <i>m</i> ≤ <i>n</i> counts the waves around the equator.'),
      segmented<One | 'all'>('Look at one pattern by itself', [['all', 'the Earth'], ['bands', 'bands'], ['wedges', 'wedges'], ['patches', 'patches']], () => this.one, (v) => this.show(v), b),
      para('With order 0 the pattern lies in bands (<b>zonal</b>). With order equal to the degree it stands in wedges from pole to pole (<b>sectoral</b>). Everything between gives patches (<b>tesseral</b>). The Earth is the sum of more than 3,700 such patterns, each with its own strength.'),
      para(`Degree 2 on the slider is what is left of it once the flattening of the smooth Earth is taken out. A field to degree ${DEGREE} has 61² = ${num((DEGREE + 1) ** 2)} numbers.`),
      table(['Number', 'As height of the geoid'], [['C̄ (2, 2)', c(2, 2)], ['C̄ (3, 0), the “pear”', c(3, 0)], ['C̄ (3, 1)', c(3, 1)], ['C̄ (10, 0)', c(10, 0)]]),
      para('The “pear” was found in 1959 from the orbit of one satellite, Vanguard 1, followed from the ground.'),
      para('At a height <i>h</i> each degree is weaker by (<i>R</i> / (<i>R</i> + <i>h</i>))<sup>n+1</sup>. From 490 km, degree 10 keeps 44% of its strength and degree 60 only 1%.'),
    ];
  }

  describe(): string {
    if (this.one !== 'all') return `A single pattern of ${this.one} on the globe, degree ${ONE[this.one][0]} and order ${ONE[this.one][1]}.`;
    return this.top < 2 ? 'A smooth Earth without any bumps.' : `The lumpy Earth built from bumps no narrower than ${round(width(this.top))} km.`;
  }
}

export const detailStep = () => new Detail();
