import * as THREE from 'three';
import type { App } from '../app/App';
import { HEIGHT, lapSeconds, SPIN, under } from '../physics/earth';
import { LAG } from '../physics/pair';
import { FatLine } from '../scene/lines';
import { marker } from '../scene/objects';
import { DEG, KIT, ORBIT, PAIR, para, StepBase, type Add } from './step';

const TAIL = 60;

class Start extends StepBase {
  id = 'start';
  title = 'Can you weigh a river from space?';
  body = [
    'Every year the land around the Amazon fills with rain and drains again. The water that comes and goes weighs about 2,000 billion tonnes. No scale could hold it.',
    'Two satellites weigh it all the same. They do not look at the water, and they never touch it. They only measure the distance between each other.',
    'This tour shows how that can work, one small idea at a time.',
  ];
  action = '<b>Drag the Earth</b> to look around. The two dots are the satellites, one behind the other.';
  lead = 'It begins with something you feel every day.';
  sources = [KIT, ORBIT];
  limits = 'The turning of the Earth and the flight of the satellites are to scale in time. The sunlight comes from no particular date.';
  protected override pace = 200;
  protected override fill = 0.45;
  private readonly dots = [marker(PAIR), marker(PAIR)];
  private trail!: FatLine;
  private readonly buf = new Float32Array(3 * TAIL);

  protected build(app: App, add: Add): void {
    for (const d of this.dots) add(this.sized(d, 11));
    this.trail = add(new FatLine(TAIL, { color: PAIR, width: 1.6, opacity: 0.55 }));
    app.scene.sunFrom = new THREE.Vector3(-0.55, 0.35, 0.9);
    this.label('the two satellites', () => this.dots[0]!.position, 'craft', { gap: 12 });
    this.note('The Earth, the height of the satellites and the gap between them are to scale. The dots are far too big: each satellite is three metres long.');
  }

  protected frameView(duration?: number): void {
    this.lookFrom(12, -30, 1.35, duration);
  }

  private place(t: number, out: THREE.Vector3): THREE.Vector3 {
    const [lat, lon] = under(t, -45);
    return this.app.scene.globe.point(lat, lon + (SPIN * (t - this.app.t)) / DEG, HEIGHT, out);
  }

  protected update(app: App): void {
    const t = app.t;
    app.scene.globe.object.rotation.y = SPIN * t;
    this.dots.forEach((d, i) => this.place(t + 300 - i * LAG, d.position));
    for (let i = 0; i < TAIL; i++) this.place(t + 300 - (i * lapSeconds(HEIGHT)) / 150, tmp).toArray(this.buf, 3 * i);
    this.trail.set(this.buf, TAIL);
  }

  override clock(app: App): string {
    const m = Math.floor(app.t / 60);
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
  }

  override paceName(): string {
    return 'One second here is about three minutes';
  }

  deeper(): HTMLElement[] {
    return [
      para('The two satellites are the pair of the <b>GRACE-FO</b> mission (Gravity Recovery and Climate Experiment Follow-On) of NASA and the German research centre GFZ, launched in May 2018. They carry on the work of <b>GRACE</b>, which NASA and the German Aerospace Center flew from 2002 to 2017.'),
      para('They fly 220 km apart, about 490 km up, on an orbit that passes within one degree of the poles (inclination 89°). The method is called <b>satellite-to-satellite tracking</b>.'),
    ];
  }

  describe(): string {
    return 'The Earth turning slowly in sunlight. Two dots, close together, fly over the poles one behind the other.';
  }
}

const tmp = new THREE.Vector3();
export const startStep = () => new Start();
