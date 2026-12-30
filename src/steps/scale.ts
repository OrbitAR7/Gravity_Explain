import * as THREE from 'three';
import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { bagGrams, gravity } from '../physics/earth';
import { RE, toward } from '../scene/globe';
import { kitchenScale, stand } from '../scene/objects';
import { setText } from '../ui/dom';
import { num } from '../ui/format';
import { slider, type Binding } from '../ui/widgets';
import { para, StepBase, table, WGS, type Add } from './step';

const LON = 31;
const PLACES: [number, string][] = [[0, 'Kampala, by the equator'], [30, 'Cairo'], [50.5, 'Kyiv'], [60, 'Saint Petersburg'], [90, 'the North Pole']];
const GAIN = bagGrams(90) - bagGrams(0);

class KitchenScale extends StepBase {
  id = 'scale';
  title = 'The pull depends on where you are';
  body = [
    'Take a bag of sugar and a very good kitchen scale from Africa to the North Pole. The bag does not change, but the number on the scale does.',
    'There are two reasons. The Earth is a little wider around the equator, so there you stand farther from its middle, and the pull is weaker. And the Earth spins, which lifts you a tiny bit.',
  ];
  action = '<b>Carry the scale north.</b> How many grams does the bag gain on the way?';
  lead = 'About five grams. That is the smooth part of the story. The Earth is also lumpy.';
  sources = [WGS];
  limits = 'The numbers are for a smooth Earth at sea level. The lumps of the next step change them by about a tenth of a gram. On top of a very high mountain the bag would lose another gram or two.';
  private lat = 0;
  private scale!: THREE.Group;
  private sign!: HTMLElement;

  protected build(_app: App, add: Add): void {
    this.lat = 0;
    this.scale = add(kitchenScale());
    this.scale.scale.setScalar(2.1);
    this.sign = this.label('', () => this.scale.position.clone().multiplyScalar(1.25), 'reading', { gap: 6 });
    this.note('The scale is drawn 1,300 km wide. It was set to show 1,000 grams at 45° north.');
  }

  protected frameView(duration?: number): void {
    this.lookFrom(26, -22, 1.42, duration);
  }

  protected update(app: App, dt: number): void {
    // shows the way once by itself
    if (!this.touched && app.playing && this.lat < 90) this.lat = Math.min(90, this.lat + 11 * dt * Math.min(1, (this.lat + 3) / 12));
    const up = toward(this.lat, LON);
    front.copy(app.scene.camera.position).normalize();
    stand(this.scale, up.multiplyScalar(RE), front.cross(up).negate());
    setText(this.sign, `${num(bagGrams(this.lat), 1)} g`);
  }

  private get place(): string {
    const near = PLACES.find(([lat]) => Math.abs(lat - this.lat) < 3);
    return near ? near[1] : `${num(this.lat)}° north`;
  }

  override controls(_app: App, b: Binding[]): HTMLElement[] {
    return [
      slider('How far north', 0, 90, 1, () => this.lat, (v) => {
        this.lat = v;
        this.touched = true;
        this.app.notify();
      }, () => this.place, b).root,
    ];
  }

  override readout(): ReadoutRow[] {
    return [
      { label: 'The scale shows', value: `${num(bagGrams(this.lat), 1)} g` },
      { label: 'More than at the equator', value: `${num(bagGrams(this.lat) - bagGrams(0), 1)} g` },
    ];
  }

  deeper(): HTMLElement[] {
    return [
      para('A kitchen scale measures force and shows it as mass, so it follows <i>g</i>, the acceleration of gravity. On the smooth Earth (WGS 84) at sea level:'),
      table(['Latitude', 'g', 'The bag'], [0, 30, 45, 60, 90].map((l) => [`${l}°`, `${num(gravity(l), 4)} m/s²`, `${num(bagGrams(l), 1)} g`])),
      para(`From equator to pole it gains ${num(GAIN, 1)} g, about half a percent. Roughly two thirds of that is the spin, 0.034 m/s² at the equator. The rest is the shape: the Earth’s radius is 21 km larger at the equator, and the extra mass there takes part of the loss back.`),
      para('Geodesists measure such small differences in <b>milligals</b>: 1 mGal is 0.00001 m/s², about one millionth of <i>g</i>.'),
    ];
  }

  describe(): string {
    return `A kitchen scale with a one-kilogram bag of sugar stands on the globe at ${this.place}. It shows ${num(bagGrams(this.lat), 1)} grams.`;
  }
}

const front = new THREE.Vector3();
export const scaleStep = () => new KitchenScale();
