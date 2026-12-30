import * as THREE from 'three';
import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { fallRadius, fallSeconds, GM, R } from '../physics/earth';
import { M, RE, toward } from '../scene/globe';
import { FatLine } from '../scene/lines';
import { Arrow } from '../scene/objects';
import { num } from '../ui/format';
import { segmented, type Binding } from '../ui/widgets';
import { PAIR, PALE, para, StepBase, type Add } from './step';

const HIGH = 3e6;
const UP = toward(38, 22);
const minutes = (mass: number) => num(fallSeconds(HIGH, mass) / 60);

class Pull extends StepBase {
  id = 'pull';
  title = 'Everything with mass pulls';
  body = [
    '<b>Mass</b> is how much stuff a thing is made of. Anything with mass pulls on everything else. That pull is <b>gravity</b>.',
    'The Earth has so much mass that it wins: let go of a ball and it falls to the ground.',
    'A mountain pulls as well, and so does the water in a lake. Their pull is only much, much weaker.',
  ];
  action = '<b>Make the Earth heavier or lighter</b> without changing its size. How long does the fall take now?';
  lead = 'So more mass means a stronger pull. Is the pull the same all over the Earth?';
  sources = [];
  limits = 'The ball falls through empty space: the air is left out, and so is the turning of the Earth.';
  protected override pace = 130;
  private mass = 1;
  private readonly ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 40, 28), new THREE.MeshStandardMaterial({ color: 0xb9583f, roughness: 0.7 }));
  private arrow!: Arrow;
  private way!: FatLine;

  protected build(_app: App, add: Add): void {
    this.mass = 1;
    this.arrow = add(new Arrow(PALE, 0.055));
    this.way = add(new FatLine(2, { color: PALE, width: 1.2, opacity: 0.4 }));
    this.ball.geometry = new THREE.SphereGeometry(0.34, 40, 28);
    add(this.ball);
    this.label('the pull', () => tmp.copy(UP).multiplyScalar(this.ball.position.length() - 0.34 - 0.55 * this.length), '', { gap: 16 });
    this.note('The ball starts 3,000 km up. It is drawn about 400 km wide. The arrow is longer where the pull is stronger.');
  }

  protected frameView(duration?: number): void {
    this.lookFrom(14, -48, 1.42, duration);
  }

  private get radius(): number {
    return fallRadius(HIGH, this.app.t, this.mass);
  }

  /** the arrow, scene units: two for the pull on the real Earth's ground */
  private get length(): number {
    return (2 * this.mass * R ** 2) / this.radius ** 2;
  }

  protected update(app: App, dt: number): void {
    app.tLimit = fallSeconds(HIGH, this.mass);
    this.repeat(app.tLimit, dt, 1.6);
    const r = this.radius * M + 0.34;
    this.ball.position.copy(UP).multiplyScalar(r);
    const room = r - RE - 0.34;
    this.arrow.set(tmp.copy(UP).multiplyScalar(r - 0.34), down, Math.min(this.length, room));
    this.way.set([...tmp.copy(UP).multiplyScalar(RE).toArray(), ...tmp.copy(UP).multiplyScalar((R + HIGH) * M + 0.34).toArray()], 2);
  }

  override controls(_app: App, b: Binding[]): HTMLElement[] {
    return [
      segmented<number>('Mass of the Earth', [[0.5, 'Half'], [1, 'As it is'], [2, 'Double']], () => this.mass, (v) => {
        this.mass = v;
        this.replay();
      }, b),
    ];
  }

  override readout(app: App): ReadoutRow[] {
    const rows = [{ label: 'Falling for', value: `${num(app.t / 60)} min` }, { label: 'The whole fall takes', value: `${minutes(this.mass)} min`, color: PAIR }];
    return this.mass === 1 ? rows : [...rows, { label: 'On the real Earth', value: `${minutes(1)} min` }];
  }

  override clock(app: App): string {
    return `${num(Math.floor(app.t / 60))} min`;
  }

  override paceName(): string {
    return 'One second here is about two minutes';
  }

  deeper(): HTMLElement[] {
    return [
      para('Newton’s law: a mass <i>M</i> pulls everything at a distance <i>r</i> with the acceleration'),
      para('<i>g</i> = <i>GM</i> / <i>r</i>²', 'formula'),
      para(`For the Earth <i>GM</i> is ${num(GM / 1e9)} km³/s². Twice the mass gives twice the pull, and twice the distance a quarter of it. The mass of the ball does not matter.`),
      para(`From a height <i>h</i> the fall takes √(<i>r</i>₀³ / 2<i>GM</i>) · (arccos √<i>x</i> + √(<i>x</i>(1 − <i>x</i>))), with <i>r</i>₀ = <i>R</i> + <i>h</i> and <i>x</i> = <i>R</i> / <i>r</i>₀. Double the mass and it is √2 times shorter: ${minutes(1)} minutes become ${minutes(2)}.`),
    ];
  }

  describe(app: App): string {
    return `A ball falls towards the Earth from 3,000 km up. It has been falling for ${num(app.t / 60)} minutes and reaches the ground after ${minutes(this.mass)}.`;
  }
}

const down = UP.clone().negate();
const tmp = new THREE.Vector3();
export const pullStep = () => new Pull();
