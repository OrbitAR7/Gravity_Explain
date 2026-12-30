import type { App } from '../app/App';
import type { ReadoutRow } from '../app/types';
import { DEGREE } from '../physics/harmonics';
import { HEIGHTS } from '../scene/globe';
import type { BarSpec } from '../ui/colourBar';
import { num, sig } from '../ui/format';
import { slider, type Binding } from '../ui/widgets';
import { JPL, para, StepBase, WGS } from './step';

export const SEA_BAR: BarSpec = { title: 'Height of the calm sea, metres', palette: HEIGHTS, range: 100, ticks: [-100, -50, 0, 50, 100], less: 'lower', more: 'higher' };
/** the lumps are drawn so many times too tall */
export const TALL = 10000;
export const LOW: [number, number] = [3, 79];
export const HIGH: [number, number] = [-4, 149];

/** 1 for the true shape, 10,000 at the end of the slider, even steps between on a logarithmic scale */
const times = (x: number) => 10 ** (4 * x);

class Sea extends StepBase {
  id = 'sea';
  title = 'The calm sea is not smooth';
  body = [
    'The rock inside the Earth is denser in some places than in others. Where there is more mass, it pulls the sea towards it and the water stands higher. Where there is less, the sea dips.',
    'South of India the sea lies 105 metres lower than it would on a smooth Earth. A ship crossing it notices nothing, because nowhere does the water run downhill.',
    'The shape a calm sea would take, carried on under the land too, is called the <b>geoid</b>.',
  ];
  action = '<b>Bring the lumps down to their true size.</b> What does the Earth look like then?';
  lead = 'The lumps are real, but tiny beside the Earth. How do you write such a shape down?';
  sources = [JPL, WGS];
  limits = 'The satellites see lumps down to about 330 km. Maps that add measurements from ships and land are sharper; in them the dip reaches about −106 m. Wind and currents move the real sea by another metre or two.';
  private x = 1;

  protected build(app: App): void {
    this.x = 1;
    const { globe } = app.scene;
    globe.a.fill(app.data.geoid);
    globe.mix = 0;
    globe.setData(1, HEIGHTS, SEA_BAR.range);
    globe.raise(TALL);
    this.colours(SEA_BAR);
    this.label('105 m lower', () => globe.point(...LOW, 0), 'on-map', { place: 'below', gap: 2 });
    this.label('80 m higher', () => globe.point(...HIGH, 0), 'on-map', { place: 'above', gap: 2 });
    this.write();
  }

  private write(): void {
    this.note(this.x === 0 ? 'The true shape. The lumps are there, thinner than the lines of the coast.' : `The lumps are drawn ${sig(times(this.x), 2)} times too tall.`);
  }

  protected frameView(duration?: number): void {
    this.lookFrom(8, 108, 1.32, duration);
  }

  protected update(): void {}

  override controls(app: App, b: Binding[]): HTMLElement[] {
    return [
      slider('How much too tall', 0, 1, 0.01, () => this.x, (v) => {
        this.x = v;
        app.scene.globe.raise(times(v));
        this.write();
        app.notify();
      }, (v) => (v === 0 ? 'true shape' : `${sig(times(v), 2)} times`), b).root,
    ];
  }

  override readout(): ReadoutRow[] {
    return [];
  }

  deeper(): HTMLElement[] {
    return [
      para('The geoid is a surface on which the <b>potential</b> of gravity is the same everywhere, so nothing on it runs downhill. Heights on maps are counted from it. Its height <i>N</i> above the smooth WGS 84 ellipsoid follows from the gravity field:'),
      para('<i>N</i>(φ, λ) = <i>R</i> Σ<sub>n</sub> Σ<sub>m</sub> <i>P̄</i><sub>nm</sub>(sin φ) (Δ<i>C̄</i><sub>nm</sub> cos <i>m</i>λ + <i>S̄</i><sub>nm</sub> sin <i>m</i>λ)', 'formula'),
      para(`Here it is the mean of all 261 monthly fields to degree ${DEGREE}. The dip is the <b>Indian Ocean Geoid Low</b>, at ${LOW[0]}° N, ${LOW[1]}° E; its cause deep in the mantle is still being studied.`),
      para('“More mass, higher sea” is the simple case. How deep the mass lies counts too, and mountains float on light roots, so high ground does not always mean a high geoid.'),
    ];
  }

  describe(): string {
    return `The Earth coloured by the height of the calm sea, drawn ${num(times(this.x))} times too tall. It is lowest south of India, 105 metres down, and highest near New Guinea, 80 metres up.`;
  }
}

export const seaStep = () => new Sea();
