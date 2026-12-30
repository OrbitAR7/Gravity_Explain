import * as THREE from 'three';
import type { App } from '../app/App';
import { HEIGHT, lapSeconds, SPIN, under } from '../physics/earth';
import { LAG } from '../physics/pair';
import { FatLine } from '../scene/lines';
import { marker } from '../scene/objects';
import { Maps, monthName, WATER_BAR } from './maps';
import { DEG, JPL, KIT, PAIR, para, StepBase, WAHR, type Add } from './step';

const TAIL = 60;

class Recap extends StepBase {
  id = 'recap';
  title = 'How to weigh a river from space';
  body = [
    'Water has mass, and <a href="?step=pull">everything with mass pulls</a>. Two satellites fly over it, one behind the other. <a href="?step=pair">First one is pulled, then the other</a>, and the gap between them changes, usually by no more than the width of a few hairs.',
    '<a href="?step=month">A month of flying</a> gives one map of the Earth’s gravity. <a href="?step=change">Take the average away</a>, and what is left is the water that moved.',
    'So a river can be weighed with nothing but a distance. In <a href="?step=amazon">the Amazon</a> some 2,000 billion tonnes come and go each year. In <a href="?step=ice">Greenland</a> 260 billion go each year and do not come back.',
  ];
  action = '<b>Go back to any step</b> through the list below, or open “Go deeper” in it for the equations and sources.';
  lead = '';
  sources = [JPL, KIT, WAHR];
  limits = 'The satellites and the maps run at different speeds here: a year of maps passes in nine seconds, a lap in half a minute.';
  protected override pace = 200;
  private maps!: Maps;
  private readonly dots = [marker(PAIR), marker(PAIR)];
  private trail!: FatLine;
  private readonly buf = new Float32Array(3 * TAIL);

  protected build(app: App, add: Add): void {
    this.maps = new Maps(app);
    for (const d of this.dots) add(this.sized(d, 11));
    this.trail = add(new FatLine(TAIL, { color: PAIR, width: 1.6, opacity: 0.55 }));
    this.colours(WATER_BAR);
    this.note('The satellites’ height and gap are to scale; the dots are far too big.');
  }

  protected frameView(duration?: number): void {
    this.lookFrom(12, -30, 1.3, duration);
  }

  private get year(): number {
    const y = this.app.data.months.year;
    const [a, b] = [y[0]!, y[y.length - 1]!];
    return a + ((this.app.t / 1800) % (b - a));
  }

  private place(t: number, out: THREE.Vector3): THREE.Vector3 {
    const [lat, lon] = under(t, -45);
    return this.app.scene.globe.point(lat, lon + (SPIN * (t - this.app.t)) / DEG, HEIGHT, out);
  }

  protected update(app: App): void {
    const t = app.t;
    app.scene.globe.object.rotation.y = SPIN * t;
    this.maps.show(this.year, 0.5);
    this.dots.forEach((d, i) => this.place(t + 300 - i * LAG, d.position));
    for (let i = 0; i < TAIL; i++) this.place(t + 300 - (i * lapSeconds(HEIGHT)) / 150, tmp).toArray(this.buf, 3 * i);
    this.trail.set(this.buf, TAIL);
  }

  override clock(): string {
    return monthName(this.year);
  }

  deeper(): HTMLElement[] {
    return [
      para('The chain in the proper terms: range rate between two spacecraft → monthly spherical harmonics of the potential → anomalies against a mean → filter → equivalent water height → mass in a region.'),
      para('The other tours of this kind are <a href="https://orbitar7.github.io/GNSS_Explain/" target="_blank" rel="noopener">GNSS Explain</a>, <a href="https://orbitar7.github.io/Saturn_Explain/" target="_blank" rel="noopener">Saturn Explain</a> and <a href="https://orbitar7.github.io/Cislunar_Explain/" target="_blank" rel="noopener">Cislunar Explain</a>.'),
    ];
  }

  describe(): string {
    return `The Earth coloured by its water in ${monthName(this.year)}, with the two satellites flying over the poles.`;
  }
}

const tmp = new THREE.Vector3();
export const recapStep = () => new Recap();
