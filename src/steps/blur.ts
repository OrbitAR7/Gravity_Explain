import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { groundSeconds } from '../physics/pair';
import { Heap } from '../scene/objects';
import { num } from '../ui/format';
import { LiveGraph } from '../ui/liveGraph';
import { slider, type Binding } from '../ui/widgets';
import { FLY, OverLand, REACH } from './overLand';
import { LAKE, para, WAHR, type Add } from './step';

const EACH = 250;
const LAKES = 100;

class Blur extends OverLand {
  id = 'blur';
  title = 'From up there the picture is blurred';
  body = [
    'Here are two lakes with the same amount of water. When they lie close together, the satellites feel one pull, and the graph shows one hump. They cannot tell that there are two.',
    'That is the price of flying high. The farther you are from something, the more its pull blends with the pull of what lies around it.',
  ];
  action = '<b>Move the lakes apart.</b> When do you first see two humps?';
  lead = 'Only when they are more than 1,100 km apart. That is one pass. A whole month of passes shows much more.';
  sources = [WAHR, { text: 'GOCE: facts and figures, ESA', href: 'https://www.esa.int/Applications/Observing_the_Earth/FutureEO/GOCE/Facts_and_figures' }];
  limits = 'One pass, along the line of the two lakes. The monthly maps combine thousands of passes and show differences over about 300 km, but nothing as small as a town.';
  protected override seen = 1500;
  graph = new LiveGraph({ title: 'How the gap changes', aria: 'Change of the gap between the satellites against their place along the track, for two lakes', xName: 'kilometres past the point between the lakes', yName: 'change of the gap, micrometres', x: [-REACH, REACH], xTicks: [-2000, -1000, 0, 1000, 2000], y: [0, 250], yTicks: [0, 50, 100, 150, 200, 250], whole: true });
  private apart = 300;
  private lakes: Heap[] = [];

  protected override build(app: App, add: Add): void {
    super.build(app, add);
    this.apart = 300;
    this.lakes = [0, 1].map(() => add(new Heap(LAKES, LAKE, { roughness: 0.25, metalness: 0.1, level: true })));
    for (const l of this.lakes) l.tall(25e3);
    this.label('lake', () => this.ground(-this.apart / 2, 10e3), '', { place: 'below', gap: 12 });
    this.label('lake', () => this.ground(this.apart / 2, 10e3), '', { place: 'below', gap: 12 });
    this.note('Each lake holds 250 km³ of water. The change of the gap is drawn 300 million times too large.');
    this.spread();
  }

  private gap(t: number): number {
    const l = groundSeconds(this.apart / 2);
    return EACH * (FLY.gap(t - l) + FLY.gap(t + l));
  }

  private spread(): void {
    [-1, 1].forEach((s, i) => this.lakes[i]!.put(this.ground((s * this.apart) / 2).normalize()));
    const x: number[] = [];
    const y: number[] = [];
    for (let km = -REACH; km <= REACH; km += 20) {
      x.push(km);
      y.push(this.gap(groundSeconds(km)));
    }
    this.graph.set({ x, y });
  }

  /** Two humps, if the curve dips between them by more than a line's width. */
  private get humps(): number {
    let [first, dip, second] = [0, 0, 0];
    let top = -1;
    for (let km = -1500; km <= 1500; km += 10) {
      const g = this.gap(groundSeconds(km));
      if (second === 0 && top < 0) {
        if (g > first) first = g;
        else if (g < first - 1.5) [top, dip] = [km, g];
      } else if (g < dip) dip = g;
      else if (g > dip + 1.5) second = Math.max(second, g);
      if (km > this.apart / 2 + 400) break;
    }
    return second ? 2 : 1;
  }

  protected update(app: App, dt: number): void {
    const t = this.flying(app, dt);
    this.putPair(t, this.gap(t));
    this.graph.at(this.km(t));
  }

  override controls(app: App, b: Binding[]): HTMLElement[] {
    return [
      slider('Distance between the lakes', 200, 2000, 20, () => this.apart, (v) => {
        this.apart = v;
        this.spread();
        app.notify();
      }, (v) => `${num(v)} km`, b).root,
    ];
  }

  override readout(): ReadoutRow[] {
    return [{ label: 'Humps on the graph', value: this.humps === 2 ? 'two' : 'one' }];
  }

  override clock(app: App): string {
    const km = this.km(app.t - groundSeconds(REACH));
    return `${num(Math.abs(km))} km ${km < 0 ? 'to go' : 'past'}`;
  }

  deeper(): HTMLElement[] {
    return [
      para('Going up to a height <i>h</i> is a filter: a bump of degree <i>n</i> loses the factor (<i>R</i> / (<i>R</i> + <i>h</i>))<sup>n+1</sup>. At 490 km this is 0.44 for bumps 2,000 km wide and 0.01 for bumps 330 km wide. Undoing it on the way down makes the errors of the measurement a hundred times larger too.'),
      para('The errors also line up along the tracks and show as north–south stripes. The maps in this tour have had the stripes removed (Swenson and Wahr, 2006) and are smoothed with a <b>Gaussian filter</b> of 300 km radius.'),
      para('Lower orbits would see more, but the air there brings satellites down within weeks or months without engines. ESA’s GOCE (2009 to 2013) had one and flew only 260 km up. It carried pairs of accelerometers half a metre apart and measured how the pull differs between them (<b>gradiometry</b>). That shows lasting lumps down to about 100 km; two satellites far apart are better at the changes from month to month.'),
    ];
  }

  describe(): string {
    return `Two satellites fly over two lakes ${num(this.apart)} km apart. The graph of the gap shows ${this.humps === 2 ? 'two humps' : 'one hump'}.`;
  }
}

export const blurStep = () => new Blur();
