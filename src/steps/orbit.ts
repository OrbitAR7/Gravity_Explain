import * as THREE from 'three';
import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { HEIGHT, lapSeconds, R, roundSpeed, thrown, type Flight } from '../physics/earth';
import { M, toward } from '../scene/globe';
import { FatLine } from '../scene/lines';
import { marker } from '../scene/objects';
import { num } from '../ui/format';
import { segmented, type Binding } from '../ui/widgets';
import { PAIR, PALE, para, StepBase, type Add } from './step';

const EAST = toward(0, 60);
const ROUND = roundSpeed(HEIGHT);
const SPEEDS: [number, string][] = [[5000, '5 km/s'], [7000, '7 km/s'], [ROUND, '7.6 km/s'], [8500, '8.5 km/s']];
const POINTS = 1000;

class Orbit extends StepBase {
  id = 'orbit';
  title = 'A satellite is always falling';
  body = [
    'Throw a ball and it curves down to the ground. Throw it harder and it lands farther away.',
    'Throw it hard enough and the round Earth curves away under it as fast as it falls. Then it never lands. It falls around the Earth again and again. That path is called an <b>orbit</b>.',
    'Nothing pushes a satellite along. Gravity alone bends its path, so any change in gravity shows in the way it moves.',
  ];
  action = '<b>Throw harder, until it no longer comes down.</b> How fast is that?';
  lead = 'At 7.6 km a second one lap takes 94 minutes. What does a heavy place on the ground do to such a flight?';
  sources = [];
  limits = 'The Earth is a smooth ball here, without air. Real satellites this low feel a little air and slowly sink.';
  protected override pace = 380;
  private speed = 5000;
  private flight!: Flight;
  private readonly dot = marker(PAIR);
  private path!: FatLine;
  private done!: FatLine;
  private last!: THREE.Vector3;

  protected build(_app: App, add: Add): void {
    this.path = add(new FatLine(POINTS, { color: PALE, width: 1.2, opacity: 0.35 }));
    this.done = add(new FatLine(POINTS, { color: PAIR, width: 2.2 }));
    add(this.sized(this.dot, 13));
    this.throwAt(5000);
    const top = new THREE.Vector3(0, (R + HEIGHT) * M, 0);
    this.label('thrown from here', () => top, 'small', { place: 'above', gap: 12 });
    this.label('it lands', () => (this.flight.landed && this.app.t >= this.flight.time ? this.last : null), 'craft', { gap: 12 });
    this.note('Drawn to scale. The throw starts 490 km up, over the North Pole.');
  }

  private throwAt(v: number): void {
    this.speed = v;
    const f = (this.flight = thrown(v));
    const xyz = new Float32Array(3 * f.n);
    for (let i = 0; i < f.n; i++) this.at(i, tmp).toArray(xyz, 3 * i);
    this.path.set(xyz, f.n);
    this.done.set(xyz, f.n);
    this.last = this.at(f.n - 1, new THREE.Vector3());
    this.app.tLimit = f.time;
  }

  private at(i: number, out: THREE.Vector3): THREE.Vector3 {
    const { points } = this.flight;
    return out.copy(EAST).multiplyScalar(points[2 * i]! * M).setY(points[2 * i + 1]! * M);
  }

  protected frameView(duration?: number): void {
    this.lookFrom(16, -30, 1.5, duration);
  }

  protected update(app: App, dt: number): void {
    this.repeat(app.tLimit, dt, this.flight.landed ? 2 : 0);
    const k = Math.min(this.flight.n - 1, app.t / this.flight.every);
    const i = Math.min(this.flight.n - 2, Math.floor(k));
    this.at(i, this.dot.position).lerp(this.at(i + 1, tmp), Math.min(1, app.t >= app.tLimit ? 1 : k - i));
    this.done.upTo(i + 2);
  }

  override controls(_app: App, b: Binding[]): HTMLElement[] {
    return [
      segmented<number>('Speed of the throw', SPEEDS, () => this.speed, (v) => {
        this.throwAt(v);
        this.replay();
      }, b),
    ];
  }

  override readout(app: App): ReadoutRow[] {
    const f = this.flight;
    const what = f.landed ? (app.t >= f.time ? `it landed after ${num(f.time / 60)} min` : 'falling') : 'falling, but never landing';
    return [
      { label: 'Height', value: `${num(Math.max(0, (this.dot.position.length() / M - R) / 1000))} km`, color: PAIR },
      { label: 'The ball is', value: what },
    ];
  }

  override clock(app: App): string {
    return `${num(Math.floor(app.t / 60))} min`;
  }

  override paceName(): string {
    return 'One second here is about six minutes';
  }

  deeper(): HTMLElement[] {
    return [
      para(`On a round orbit gravity is just what is needed to turn the path: <i>v</i>² / <i>r</i> = <i>GM</i> / <i>r</i>². At ${num(HEIGHT / 1000)} km this gives <i>v</i> = √(<i>GM</i> / <i>r</i>) = ${num(ROUND / 1000, 2)} km/s and a lap of ${num(lapSeconds(HEIGHT) / 60, 1)} minutes.`),
      para('Slower throws follow an ellipse too, but its low end lies inside the Earth. At 8.5 km/s the ellipse reaches higher on the far side and comes back to where it began. From 10.8 km/s on nothing returns.'),
      para('The paths are integrated in your browser with a fourth-order Runge–Kutta scheme.'),
    ];
  }

  describe(): string {
    return `A ball thrown sideways at ${num(this.speed / 1000, 1)} km/s from 490 km above the North Pole. ${this.flight.landed ? 'Its path curves down to the ground.' : 'It goes all the way round the Earth.'}`;
  }
}

const tmp = new THREE.Vector3();
export const orbitStep = () => new Orbit();
