import * as THREE from 'three';
import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { HEIGHT, lapSeconds, under, widestGap } from '../physics/earth';
import { FatLine } from '../scene/lines';
import { marker } from '../scene/objects';
import { num } from '../ui/format';
import { segmented, type Binding } from '../ui/widgets';
import { ORBIT, PAIR, para, StepBase, type Add } from './step';

const EVERY = 90;
const POINTS = (30 * 86400) / EVERY + 1;
/** real seconds a choice takes */
const RUN = 16;
const WEST = -75;

class Month extends StepBase {
  id = 'month';
  title = 'A month to see it all';
  body = [
    'The pair flies over both poles, always around the same way, while the Earth turns underneath. So every lap crosses new ground: about 15 laps a day.',
    'After a month their tracks lie so close together that no large place has been missed. All the small changes of the gap then go into one map of the gravity of the whole Earth.',
    'There has been about one map a month since April 2002.',
  ];
  action = '<b>Let a month go by.</b> How wide are the gaps between the tracks at the end?';
  lead = 'Around 80 km at the equator. What can one do with a new map every month?';
  sources = [ORBIT];
  limits = 'The tracks are worked out for a round orbit 490 km up. The real one sinks slowly and is oval by a few kilometres, so its tracks differ from month to month. Between the two missions, from the middle of 2017 to the middle of 2018, there are no maps.';
  private days = 1;
  private thin!: FatLine;
  private bold!: FatLine;
  private readonly dot = marker(PAIR);

  protected build(app: App, add: Add): void {
    this.days = 1;
    const xyz = new Float32Array(3 * POINTS);
    for (let i = 0; i < POINTS; i++) app.scene.globe.point(...under(i * EVERY, WEST), 30e3, tmp).toArray(xyz, 3 * i);
    this.bold = add(new FatLine(POINTS, { color: PAIR, width: 1.7, opacity: 0.9 }));
    this.thin = add(new FatLine(POINTS, { color: PAIR, width: 0.9, opacity: 0.6 }));
    this.bold.set(xyz, POINTS);
    this.thin.set(xyz, POINTS);
    add(this.sized(this.dot, 11));
    this.note('The lines mark the ground under the satellites. You turn with the Earth here, so it seems to stand still.');
    this.start();
  }

  private start(): void {
    this.app.pace = this.days / RUN;
    this.app.tLimit = this.days;
    this.bold.visible = this.days === 1;
    this.thin.visible = this.days > 1;
    this.dot.visible = this.days === 1;
  }

  protected frameView(duration?: number): void {
    this.lookFrom(22, -60, 1.18, duration);
  }

  protected update(app: App): void {
    const s = app.t * 86400;
    const n = s / EVERY + 1;
    this.bold.upTo(n);
    this.thin.upTo(n);
    app.scene.globe.point(...under(s, WEST), 30e3, this.dot.position);
  }

  override controls(_app: App, b: Binding[]): HTMLElement[] {
    return [
      segmented<number>('Let it run for', [[1, '1 day'], [5, '5 days'], [30, '30 days']], () => this.days, (v) => {
        this.days = v;
        this.start();
        this.replay();
      }, b),
    ];
  }

  override readout(app: App): ReadoutRow[] {
    return [
      { label: 'Laps flown', value: num(Math.floor((app.t * 86400) / lapSeconds(HEIGHT))), color: PAIR },
      { label: 'Widest gap at the equator', value: app.t < 0.05 ? '…' : `${num(Math.round(widestGap(app.t) / 10) * 10)} km` },
    ];
  }

  override clock(app: App): string {
    return this.days === 1 ? `${num(Math.floor(app.t * 24))} h` : `Day ${num(Math.min(this.days, Math.floor(app.t) + 1))}`;
  }

  override paceName(): string {
    return this.days === 1 ? 'One second here is an hour and a half' : this.days === 5 ? 'One second here is about 8 hours' : 'One second here is about 2 days';
  }

  deeper(): HTMLElement[] {
    return [
      para(`A lap takes ${num(lapSeconds(HEIGHT) / 60, 1)} minutes. Meanwhile the Earth turns by 24°, so the next track crosses the equator 2,600 km farther west. The plane of the orbit itself turns only 0.13° a day, because the orbit runs almost exactly over the poles.`),
      para('How well a month is covered depends on the height: when the laps fit a whole number of days too well, the tracks repeat and leave wide gaps, and that month’s map is poorer.'),
      para('Each month’s field here is a <b>Level-2</b> product: 3,721 numbers to degree and order 60, solved for from about half a million measurements of the gap (one every five seconds).'),
    ];
  }

  describe(app: App): string {
    return `The tracks of the satellites on the ground after ${num(app.t, 1)} days. The widest gap between them at the equator is ${num(widestGap(Math.max(0.1, app.t)))} km.`;
  }
}

const tmp = new THREE.Vector3();
export const monthStep = () => new Month();
