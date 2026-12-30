import * as THREE from 'three';
import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { HEIGHT } from '../physics/earth';
import { groundSeconds } from '../physics/pair';
import { Arrow, Heap } from '../scene/objects';
import { h, setText } from '../ui/dom';
import { num, sig } from '../ui/format';
import { LiveGraph } from '../ui/liveGraph';
import { slider, type Binding } from '../ui/widgets';
import { FLY, NORTH, OverLand, REACH } from './overLand';
import { KIT, ORBIT, LAKE, PAIR, PALE, para, ROCK, WAHR, type Add } from './step';

/** the heavy place, billions of tonnes */
const HEAVY = 500;
/** the width of a human hair, micrometres */
export const HAIR = 70;
const SIDE = 150;
/** kilometres of the slider that carries satellites past the heavy place */
const FAR = 1000;

const past = (km: number) => (Math.abs(km) < 25 ? 'right over the heavy place' : `${num(Math.abs(Math.round(km / 10) * 10))} km ${km < 0 ? 'before' : 'past'} it`);

/** Steps where the visitor can move the satellites along by hand. */
abstract class ByHand extends OverLand {
  protected t = 0;

  protected move(app: App, dt: number): void {
    if (!this.touched) this.t = this.flying(app, dt);
  }

  protected bySlider(what: string, app: App, b: Binding[]): HTMLElement {
    return slider(what, -FAR, FAR, 10, () => Math.max(-FAR, Math.min(FAR, this.km(this.t))), (v) => {
      this.touched = true;
      this.t = groundSeconds(v);
      app.playing = false;
      app.notify();
    }, past, b).root;
  }

  override clock(app: App): string | null {
    // pressing play lets it fly by itself again
    if (this.touched && app.playing) {
      this.touched = false;
      app.t = this.t + groundSeconds(REACH);
    }
    return `${num(Math.abs(this.km(this.t)))} km ${this.t < 0 ? 'to go' : 'past'}`;
  }
}

class Tug extends ByHand {
  id = 'tug';
  title = 'A heavy place changes its speed';
  body = [
    'Suppose something heavy lies ahead: ore in the ground, or a mountain range. As the satellite comes nearer, the heavy place pulls it forwards, and it speeds up a little. Once it is past, the same pull holds it back, and it slows down again.',
    `The change is tiny. A heavy place of ${HEAVY} billion tonnes adds seven millionths of a metre a second. A snail is more than a hundred times faster.`,
  ];
  action = '<b>Move the satellite along.</b> Where does the pull stop helping and start holding back?';
  lead = 'Right above the heavy place. But how could anyone notice such a small change of speed?';
  sources = [];
  limits = 'Only the extra pull of the heavy place is drawn, not that of the whole Earth, which is millions of times stronger.';
  protected override two = false;
  private pull!: Arrow;
  private part!: Arrow;
  private word!: HTMLElement;

  protected override build(app: App, add: Add): void {
    super.build(app, add);
    const heap = add(new Heap(SIDE, ROCK));
    heap.put(this.ground(0).normalize());
    heap.tall(70e3);
    this.pull = add(new Arrow(PALE, 0.016));
    this.part = add(new Arrow(PAIR, 0.024));
    this.label('the heavy place', () => this.ground(0, 20e3), '', { place: 'below', gap: 38 });
    this.word = this.label('', () => this.leader.position, 'craft', { place: 'above', gap: 16, free: true });
    this.note('The satellite is drawn 100 km long, the heavy place far too high. The pale arrow is its pull; the orange one is the part along the flight.');
  }

  /** the pull along the flight, compared with the pull straight below */
  private get along(): number {
    const d = this.away.length();
    return (this.away.dot(NORTH) / d) * (0.077 / (d / 10)) ** 2;
  }

  private get away(): THREE.Vector3 {
    return this.ground(0).sub(this.leader.position);
  }

  protected update(app: App, dt: number): void {
    this.move(app, dt);
    this.stand(this.leader, this.t);
    const to = this.away;
    const strength = 0.62 * (0.0769 / (to.length() / 10)) ** 2;
    this.pull.set(this.leader.position, to, Math.min(strength, to.length() * 0.8));
    const a = this.along;
    ahead.copy(NORTH).multiplyScalar(Math.sign(a) || 1);
    this.part.set(this.leader.position.clone().addScaledVector(ahead, 0.09), ahead, 1.25 * Math.abs(a));
    setText(this.word, Math.abs(a) < 0.03 ? '' : a > 0 ? 'pulled forwards' : 'held back');
  }

  override controls(app: App, b: Binding[]): HTMLElement[] {
    return [this.bySlider('The satellite is', app, b)];
  }

  override readout(): ReadoutRow[] {
    const a = this.along;
    return [
      { label: 'The pull', value: Math.abs(this.km(this.t)) < 25 ? 'neither helps nor holds back' : a > 0 ? 'helps it along' : 'holds it back' },
      { label: 'Extra speed', value: `${num(FLY.speed(this.t) * HEAVY, 1).replace('-', '−')} millionths of a m/s`, color: PAIR },
    ];
  }

  deeper(): HTMLElement[] {
    return [
      para('Over a short stretch the satellite keeps its energy: where the potential <i>U</i> of the heavy place is higher, it moves faster by about'),
      para('Δ<i>v</i> ≈ <i>U</i> / <i>v</i> = <i>G m</i> / (<i>d v</i>)', 'formula'),
      para(`With <i>m</i> = ${HEAVY} billion tonnes, <i>d</i> = 490 km and <i>v</i> = 7.6 km/s this is 9 µm/s. The full calculation gives 7, because the mass is taken from the rest of the Earth and the ground gives way a little under the load.`),
      para('The changes of place and speed follow <b>Hill’s equations</b>, the equations of motion seen from a point on the undisturbed orbit.'),
    ];
  }

  describe(): string {
    return `Close to the ground, a satellite flies ${num(HEIGHT / 1000)} km above a heavy place. It is ${past(this.km(this.t))} and the pull ${this.along > 0 ? 'helps it along' : 'holds it back'}.`;
  }
}

const curve = (tonnes: number) => {
  const x: number[] = [];
  const y: number[] = [];
  for (let km = -REACH; km <= REACH; km += 20) {
    x.push(km);
    y.push(FLY.gap(groundSeconds(km)) * tonnes);
  }
  return { x, y };
};

const GRAPH = {
  xName: 'kilometres past the middle of it',
  yName: 'change of the gap, micrometres',
  x: [-REACH, REACH] as const,
  xTicks: [-2000, -1000, 0, 1000, 2000],
};

class Two extends ByHand {
  id = 'pair';
  title = 'So fly two';
  body = [
    'One satellite cannot tell that it has sped up. So a second one follows, 220 km behind.',
    'The leader feels the heavy place first and is pulled ahead: the gap grows. Then the leader is held back while the follower is pulled forwards: the gap shrinks.',
    'The satellites measure the gap all the time with microwaves, to about a millionth of a metre. That is one <b>micrometre</b>. A hair is about 70 wide. The first pair was called <b>GRACE</b>; today’s is <b>GRACE-FO</b>.',
  ];
  action = '<b>Move the pair to where the gap is widest.</b> Where is the heavy place then?';
  lead = 'Halfway between them. The hump on the graph is the mark of a heavy place. Now let us use water.';
  sources = [KIT, ORBIT, WAHR];
  limits = 'After the pass the gap does not quite return: both orbits have been bent a little, which leaves a slow swing that lasts whole laps. The turning of the Earth during the ten minutes is left out.';
  graph = new LiveGraph({ ...GRAPH, title: 'How the gap changes', aria: 'Change of the gap between the satellites against their place along the track', y: [0, 250], yTicks: [0, 50, 100, 150, 200, 250] });

  protected override build(app: App, add: Add): void {
    super.build(app, add);
    const heap = add(new Heap(SIDE, ROCK));
    heap.put(this.ground(0).normalize());
    heap.tall(70e3);
    this.label('the heavy place', () => this.ground(0, 20e3), '', { place: 'below', gap: 24 });
    this.label('leader', () => this.leader.position, 'craft', { place: 'above', gap: 10, free: true });
    this.label('follower', () => this.follower.position, 'craft', { place: 'below', gap: 10, free: true });
    this.note('The change of the gap is drawn 300 million times too large, and the satellites 100 km long.');
    this.graph.set(curve(HEAVY), { levels: [{ y: HAIR, label: 'the width of a hair' }] });
  }

  protected update(app: App, dt: number): void {
    this.move(app, dt);
    this.putPair(this.t, this.change);
    this.graph.at(this.km(this.t));
  }

  private get change(): number {
    return FLY.gap(this.t) * HEAVY;
  }

  override controls(app: App, b: Binding[]): HTMLElement[] {
    return [this.bySlider('The middle of the pair is', app, b)];
  }

  override readout(): ReadoutRow[] {
    return [{ label: 'The gap', value: `220 km + ${num(this.change)} micrometres`, color: PAIR }];
  }

  deeper(): HTMLElement[] {
    return [
      para('For short stretches the gap ρ opens at the rate at which the leader’s extra speed runs ahead of the follower’s, ρ̇ ≈ (<i>U</i><sub>1</sub> − <i>U</i><sub>2</sub>) / <i>v</i>. The two pass the same point 29 seconds apart, so the gap follows the potential along the track, smoothed over 220 km.'),
      para(`A billion tonnes changes the gap by at most ${num(FLY.gap(0), 2)} µm. The K- and Ka-band microwave link resolves about 1 µm. GRACE-FO also carries a laser link, a first trial between two spacecraft, that is more than ten times finer.`),
      para('The mission teams work with the rate of the change, ρ̇, and solve for all the numbers of a month’s field at once, together with the orbits. Accelerometers on board measure the push of air and sunlight, so that it can be taken away.'),
    ];
  }

  describe(): string {
    return `Two satellites, one behind the other. The middle of the pair is ${past(this.km(this.t))}. The gap has grown by ${num(this.change)} micrometres.`;
  }
}

/** the slider: 1 to 1,000 cubic kilometres, even steps on a logarithmic scale */
const volume = (x: number) => 10 ** (3 * x);

class Water extends OverLand {
  id = 'water';
  title = 'Now pour water';
  body = [
    'The satellites cannot tell what is pulling them. Rock or water, only the mass counts. A cubic kilometre of water weighs a billion tonnes.',
    'So fill a lake under their path. The more water, the higher the hump. It works the other way round too: measure the hump, and you know how much water there is.',
    'That is how you weigh a river from space.',
  ];
  action = '<b>Fill the lake</b> until the gap changes by the width of a hair. How much water does it take?';
  lead = 'About 175 cubic kilometres. One alone moves the gap by less than the satellites can notice.';
  sources = [WAHR, ORBIT];
  limits = 'The lake is 300 km wide. Its depth is drawn 5,000 times too large. Its water is taken from the rest of the Earth, and the ground sinks a little under the weight, as it really does.';
  graph = new LiveGraph({ ...GRAPH, title: 'How the gap changes', aria: 'Change of the gap between the satellites against their place along the track, for the lake chosen', xName: 'kilometres past the middle of the lake', y: [0, 400], yTicks: [0, 100, 200, 300, 400], whole: true });
  private x = 0.5;
  private lake!: Heap;

  protected override build(app: App, add: Add): void {
    super.build(app, add);
    this.x = 0.5;
    this.lake = add(new Heap(SIDE, LAKE, { roughness: 0.25, metalness: 0.1, level: true }));
    this.lake.put(this.ground(0).normalize());
    this.label('the lake', () => this.ground(0, 10e3), '', { place: 'below', gap: 20 });
    this.note('The change of the gap is drawn 300 million times too large, the depth of the lake 5,000 times.');
    this.pour();
  }

  private get tonnes(): number {
    return volume(this.x);
  }

  private pour(): void {
    // depth in metres of so many km³ on a round patch
    const depth = (this.tonnes / (Math.PI * SIDE ** 2)) * 1000;
    this.lake.tall(depth * 5000);
    this.graph.set(curve(this.tonnes), { levels: [{ y: HAIR, label: 'the width of a hair' }] });
  }

  protected update(app: App, dt: number): void {
    const t = this.flying(app, dt);
    this.putPair(t, FLY.gap(t) * this.tonnes);
    this.graph.at(this.km(t));
  }

  override controls(app: App, b: Binding[]): HTMLElement[] {
    return [
      slider('Water in the lake', 0, 1, 0.005, () => this.x, (v) => {
        this.x = v;
        this.pour();
        app.notify();
      }, () => `${sig(this.tonnes, 2)} km³`, b).root,
    ];
  }

  override readout(): ReadoutRow[] {
    const most = FLY.gap(0) * this.tonnes;
    return [
      { label: 'The water weighs', value: `${sig(this.tonnes, 2)} billion tonnes`, color: LAKE },
      { label: 'The gap grows by up to', value: `${most < 10 ? num(most, 1) : sig(most, 2)} micrometres`, color: PAIR },
      { label: 'In hairs', value: most / HAIR < 0.095 ? 'less than a tenth' : num(most / HAIR, 1) },
    ];
  }

  override clock(app: App): string {
    const km = this.km(app.t - groundSeconds(REACH));
    return `${num(Math.abs(km))} km ${km < 0 ? 'to go' : 'past'}`;
  }

  deeper(): HTMLElement[] {
    const rows = [1, 3, 175, 500].map((v) => [`${v} km³`, `${num(FLY.gap(0) * v, v < 10 ? 1 : 0)} µm`]);
    return [
      h('table', { class: 'plain' }, h('tbody', {}, ...rows.map(([a, c]) => h('tr', {}, h('td', {}, a!), h('td', {}, c!))))),
      para('The change of the gap is proportional to the mass, so this is a balance with one arm: calibrate it once and read off any weight.'),
      para('The solid Earth gives way under a load, which hides a few per cent of its pull. For each degree of the field the pull is multiplied by (1 + <i>k</i><sub>n</sub>), with the <b>load Love numbers</b> <i>k</i><sub>n</sub> between −0.3 (degree 2) and −0.02 (degree 70).'),
      para('Checked against Newton’s equations for both satellites, solved in a separate program: the two agree to better than one per cent.'),
    ];
  }

  describe(): string {
    return `Two satellites fly over a lake with ${sig(this.tonnes, 2)} cubic kilometres of water. The gap between them grows by up to ${sig(FLY.gap(0) * this.tonnes, 2)} micrometres.`;
  }
}

const ahead = new THREE.Vector3();
export const tugStep = () => new Tug();
export const pairStep = () => new Two();
export const waterStep = () => new Water();
