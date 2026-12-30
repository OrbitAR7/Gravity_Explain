import type { App } from '../app/App';
import type { ReadoutRow, SourceLink } from '../app/types';
import { slope } from '../data';
import { setText } from '../ui/dom';
import { num } from '../ui/format';
import { LiveGraph } from '../ui/liveGraph';
import { segmented, slider, snaps, type Binding } from '../ui/widgets';
import { Maps, monthName, WATER_BAR } from './maps';
import { JPL, LAKE, para, StepBase, STRIPES, WAHR } from './step';

export interface Ring {
  name: string;
  lat: number;
  lon: number;
  km: number;
}
export const AMAZON: Ring = { name: 'the Amazon', lat: -4, lon: -61, km: 1200 };
export const GREENLAND: Ring = { name: 'Greenland', lat: 73, lon: -41, km: 1300 };
const EPA: SourceLink = { text: 'Lake Ontario, 1,640 km³: US EPA', href: 'https://www.epa.gov/greatlakes/physical-features-great-lakes' };
const NASA: SourceLink = { text: 'Greenland, 264 billion tonnes a year: NASA', href: 'https://science.nasa.gov/svs/greenland-ice-mass-loss-2002-2025/' };

const signed = (v: number, to = 10) => {
  const r = Math.round(v / to) * to;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${num(Math.abs(r))}`;
};
/** longer than this between two maps, years, is a hole in the line */
const HOLE = 0.21;

/** A ring on the ground, the maps running by, and the weight of the water inside the ring on a graph. */
abstract class Weigh extends StepBase {
  protected ring: Ring = AMAZON;
  protected tonnes: number[] = [];
  protected maps!: Maps;
  abstract graph: LiveGraph;
  protected first = 0;
  protected last = 0;
  /** years without a map that are passed over without a word */
  protected bridge = 0;
  private word!: HTMLElement;

  protected build(app: App): void {
    this.maps = new Maps(app);
    this.colours(WATER_BAR);
    app.t = this.first;
    const { globe } = app.scene;
    this.word = this.label('', () => globe.point(this.ring.lat - 24, this.ring.lon), 'on-map', { place: 'below', gap: 2 });
    this.weigh();
  }

  protected weigh(): void {
    const { lat, lon, km } = this.ring;
    this.app.scene.globe.ring(lat, lon, km);
    this.tonnes = this.app.data.weigh(lat, lon, km);
    this.plot();
  }

  protected plot(): void {
    this.graph.set({ x: this.app.data.months.year, y: this.tonnes, hole: HOLE });
  }

  /** the months shown on the graph */
  protected get shown(): { x: number[]; y: number[] } {
    const { year } = this.app.data.months;
    const keep = year.map((v, i) => [v, this.tonnes[i]!] as const).filter(([v]) => v >= this.first && v <= this.last);
    return { x: keep.map((k) => k[0]), y: keep.map((k) => k[1]) };
  }

  protected value(year: number): number {
    const { i, j, mix } = this.app.data.around(year);
    return this.tonnes[i]! + mix * (this.tonnes[j]! - this.tonnes[i]!);
  }

  protected update(app: App, dt: number): void {
    app.tLimit = this.last;
    if (app.t < this.first) app.t = this.first;
    this.repeat(this.last, dt, 2.5);
    if (app.t < this.first) app.t = this.first;
    setText(this.word, this.maps.show(app.t, this.bridge) ? '' : 'no map for this month');
    this.graph.at(app.t);
  }

  protected months(app: App, b: Binding[]): HTMLElement {
    return slider('Month', this.first, this.last, 1 / 24, () => app.t, (v) => {
      app.t = v;
      app.playing = false;
      app.notify();
    }, monthName, b).root;
  }

  override readout(app: App): ReadoutRow[] {
    return [{ label: 'Water in the ring', value: `${signed(this.value(app.t))} billion tonnes`, color: LAKE }];
  }

  override clock(app: App): string {
    return monthName(app.t);
  }

  describe(app: App): string {
    return `A ring around ${this.ring.name} on the map of water. In ${monthName(app.t)} the water inside weighs ${num(this.value(app.t))} billion tonnes compared with the average.`;
  }
}

class Amazon extends Weigh {
  id = 'amazon';
  title = 'Weighing the Amazon';
  body = [
    'Draw a ring around the Amazon and add up all the water inside it, compared with the average. That gives one number a month: the weight of the water that came or went.',
    'From the wettest month of a year to the driest it changes by about 2,000 billion tonnes. That is more than all the water in Lake Ontario, and it happens every year.',
  ];
  action = '<b>Follow the dot through the years.</b> In which month is the water heaviest?';
  lead = 'Mostly in May, after the rains. By October the water has run off to the sea. Does it come back everywhere?';
  sources = [JPL, WAHR, EPA, { text: 'an earlier figure for the basin: Crowley et al. (2008)', href: 'https://doi.org/10.1007/s00190-007-0153-1' }];
  limits = 'The ring is a circle 1,200 km in radius, not the outline of the river’s basin. The zero line is the average of 2004 to 2009.';
  protected override pace = 0.2;
  protected override first = 2019.04;
  protected override last = 2023.0;
  graph = new LiveGraph({ title: 'Water inside the ring', aria: 'Weight of the water inside the ring around the Amazon against time', xName: 'year', yName: 'billion tonnes, against the average', x: [2019, 2023], y: [-1500, 1500], xTicks: [2019, 2020, 2021, 2022, 2023], yTicks: [-1500, -1000, -500, 0, 500, 1000, 1500], xTick: String });

  protected override build(app: App): void {
    this.ring = AMAZON;
    super.build(app);
    this.note('The ring is 2,400 km across.');
  }

  protected override plot(): void {
    this.graph.set({ ...this.shown, hole: HOLE });
  }

  protected frameView(duration?: number): void {
    this.lookFrom(-2, -55, 1.12, duration);
  }

  override controls(app: App, b: Binding[]): HTMLElement[] {
    return [this.months(app, b)];
  }

  override paceName(): string {
    return 'A year here takes five seconds';
  }

  /** Mean over the years of the difference between the heaviest and the lightest month. */
  private get swing(): number {
    const { year } = this.app.data.months;
    const swings: number[] = [];
    for (let y = 2003; y < 2026; y++) {
      const v = this.tonnes.filter((_, i) => Math.floor(year[i]!) === y);
      if (v.length >= 9) swings.push(Math.max(...v) - Math.min(...v));
    }
    return swings.reduce((a, b) => a + b, 0) / swings.length;
  }

  deeper(): HTMLElement[] {
    return [
      para(`Averaged over all years with at least nine maps, the difference between the heaviest and the lightest month is ${num(Math.round(this.swing / 10) * 10)} billion tonnes. For the basin itself, an early study of the GRACE data found about 1,800 cubic kilometres.`),
      para('The sum over a circle does not need a grid. Each degree of the field is multiplied by one weight (Pellinen’s smoothing factor), and the field is read at the middle of the circle.'),
      para('Part of this water is in plain sight: the river and the forest it floods. The rest is in the soil and in the ground below. Other satellites see the water’s surface; gravity counts all of it together.'),
    ];
  }
}

class Ice extends Weigh {
  id = 'ice';
  title = 'Some water does not come back';
  body = [
    'Now the same with Greenland, over 24 years. The line has small steps: snow falls in winter, ice melts in summer. But it never climbs back.',
    'About 260 billion tonnes of ice are lost every year. All that water ends up in the sea and raises it by about 0.7 millimetres a year on average.',
  ];
  action = '<b>Compare Greenland with the Amazon.</b> Which line returns to where it began?';
  lead = 'The Amazon breathes in and out. Greenland only loses. Now choose a place yourself.';
  sources = [JPL, NASA, WAHR, { text: 'mascons: Watkins et al. (2015)', href: 'https://doi.org/10.1002/2014JB011547' }];
  limits = 'The ring also takes in some ice of Arctic Canada and Iceland, and the blur carries some of Greenland’s loss out of it. The two nearly cancel. NASA’s own figure for Greenland alone is 264 billion tonnes a year (2002 to 2025).';
  protected override pace = 1.3;
  protected override bridge = 0.5;
  protected override first = 2002.3;
  protected override last = 2026.7;
  graph = new LiveGraph({ title: 'Water and ice inside the ring', aria: 'Weight of the ice inside the ring against time', xName: 'year', yName: 'billion tonnes, against the average', x: [2002, 2027], y: [-6000, 2000], xTicks: [2005, 2010, 2015, 2020, 2025], yTicks: [-6000, -4000, -2000, 0, 2000], xTick: String });

  protected override build(app: App): void {
    this.ring = GREENLAND;
    super.build(app);
    this.note('The colours stop at 30 cm. Over Greenland the loss reaches about two metres of water by 2026.');
  }

  protected frameView(duration?: number): void {
    if (this.ring === GREENLAND) this.lookFrom(58, -44, 1.12, duration);
    else this.lookFrom(-2, -55, 1.12, duration);
  }

  override controls(_app: App, b: Binding[]): HTMLElement[] {
    return [
      segmented<string>('Put the ring around', [[GREENLAND.name, 'Greenland'], [AMAZON.name, 'the Amazon']], () => this.ring.name, (v) => {
        this.ring = v === GREENLAND.name ? GREENLAND : AMAZON;
        this.weigh();
        this.frameView();
        this.replay();
      }, b),
    ];
  }

  private get rate(): number {
    return slope(this.app.data.months.year, this.tonnes);
  }

  override readout(app: App): ReadoutRow[] {
    return [...super.readout(app), { label: 'On average each year', value: `${signed(this.rate)} billion tonnes` }];
  }

  override paceName(): string {
    return 'One second here is a bit more than a year';
  }

  deeper(): HTMLElement[] {
    return [
      para(`A straight line through all ${num(this.app.data.count)} months in the ring falls by ${num(Math.abs(this.rate))} billion tonnes a year. 360 billion tonnes of water raise the sea by one millimetre.`),
      para('Land under and around old ice sheets is still rising after the last ice age, and that looks like added mass. It is taken out with a model (ICE-6G_D). For Greenland this is a small correction; for Antarctica it is large and one of the main uncertainties.'),
      para('Near a coast the blur mixes land and sea (<b>leakage</b>). Published figures correct for it with care; here the ring is simply made wide enough to catch most of it. Another way is to leave out the harmonics and solve directly for the mass of many blocks on the ground (<b>mascons</b>), which helps to keep land and sea apart.'),
      para('The hole in the line in 2017 and 2018 lies between the end of GRACE and the start of GRACE-FO. Short holes from 2011 on are months in which the ageing batteries of GRACE were spared.'),
    ];
  }
}

const PRESETS: [string, Ring][] = [
  ['Caspian Sea', { name: 'the Caspian Sea', lat: 42, lon: 50.5, km: 800 }],
  ['North India', { name: 'North India', lat: 29, lon: 76, km: 800 }],
  ['West Antarctica', { name: 'West Antarctica', lat: -76, lon: -108, km: 800 }],
  ['Sahara', { name: 'the Sahara', lat: 23, lon: 10, km: 800 }],
];

class Try extends Weigh {
  id = 'try';
  title = 'Weigh any place yourself';
  body = [
    'The ring is yours now. Put it anywhere and see what the water there has done since 2002.',
    'Some lines go up and down with the seasons. Some fall for years, where ice melts, a lake shrinks or people pump water out of the ground.',
    'Over the Sahara there is hardly any water to weigh. The small wiggles you see there are mostly errors of the measurement.',
  ];
  action = '<b>Click any place on the Earth</b>, or choose one below. Does its line come back?';
  lead = '';
  sources = [JPL, WAHR, STRIPES, { text: 'the Caspian Sea in detail: caspian-sea-two-ways', href: 'https://github.com/OrbitAR7/caspian-sea-two-ways' }];
  limits = 'The ring adds up everything inside it: lakes, soil, ice and part of the sea, plus some of what lies just outside. A line tells you how much water came or went, not why.';
  protected override pace = 1.3;
  protected override bridge = 0.5;
  protected override first = 2002.3;
  protected override last = 2026.7;
  graph = new LiveGraph({ title: 'Water inside the ring', aria: 'Weight of the water inside the ring you placed against time', xName: 'year', yName: 'billion tonnes, against the average', x: [2002, 2027], y: [-1000, 1000], xTicks: [2005, 2010, 2015, 2020, 2025], yTicks: [-1000, 0, 1000], xTick: String });
  private km = 800;

  protected override build(app: App): void {
    this.km = 800;
    this.ring = PRESETS[0]![1];
    super.build(app);
    app.scene.onPick = (lat, lon) => {
      const ns = `${num(Math.abs(lat))}° ${lat < 0 ? 'south' : 'north'}`;
      const ew = `${num(Math.abs(lon))}° ${lon < 0 ? 'west' : 'east'}`;
      this.move({ name: `${ns}, ${ew}`, lat, lon, km: this.km }, false);
    };
    this.write();
  }

  private write(): void {
    this.note(`The ring is ${num(2 * this.km)} km across. Smaller places blur into their surroundings.`);
  }

  private move(r: Ring, fly: boolean): void {
    this.ring = { ...r, km: this.km };
    this.weigh();
    if (fly) this.frameView();
    this.replay();
  }

  protected override plot(): void {
    // round limits that hold the whole line
    const [low, high] = [Math.min(...this.tonnes), Math.max(...this.tonnes)];
    const span = Math.max(high - low, 300);
    const step = [100, 200, 250, 500, 1000, 2000].find((s) => span / s <= 5) ?? 5000;
    const [a, b] = [Math.floor(low / step), Math.ceil(high / step)];
    const ticks = Array.from({ length: b - a + 1 }, (_, i) => (a + i) * step);
    this.graph.set({ x: this.app.data.months.year, y: this.tonnes, hole: HOLE }, { y: [a * step, b * step], yTicks: ticks });
  }

  protected frameView(duration?: number): void {
    this.lookFrom(this.ring.lat * 0.85, this.ring.lon + 6, 1.12, duration);
  }

  override controls(_app: App, b: Binding[]): HTMLElement[] {
    const row = snaps(PRESETS.map(([text, r]) => [text, () => this.move(r, true)]), 'Places');
    const buttons = [...row.querySelectorAll('button')];
    b.push(() => buttons.forEach((e, i) => e.setAttribute('aria-pressed', String(PRESETS[i]![1].name === this.ring.name))));
    return [row];
  }

  override readout(app: App): ReadoutRow[] {
    return [{ label: 'The ring lies at', value: this.ring.name.replace(/^the /, '') }, ...super.readout(app)];
  }

  override paceName(): string {
    return 'One second here is a bit more than a year';
  }

  deeper(app: App, b: Binding[]): HTMLElement[] {
    return [
      slider('Radius of the ring', 400, 2000, 50, () => this.km, (v) => {
        this.km = v;
        this.ring = { ...this.ring, km: v };
        this.weigh();
        this.write();
        app.notify();
      }, (v) => `${num(v)} km`, b).root,
      para('Rings under about 500 km in radius mostly show their surroundings, because the maps are smoothed over 300 km. Large rings are more certain: the errors of single places average out.'),
      para('A single month is uncertain by one to two centimetres of water over a ring of this size, about 20 to 40 billion tonnes. That is roughly the size of the wiggles over the Sahara.'),
    ];
  }
}

export const amazonStep = () => new Amazon();
export const iceStep = () => new Ice();
export const tryStep = () => new Try();
