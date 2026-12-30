import type { App } from '../app/App';
import { slider, type Binding } from '../ui/widgets';
import { Maps, monthName, WATER_BAR } from './maps';
import { JPL, para, StepBase, STRIPES, WAHR } from './step';
import { setText } from '../ui/dom';

const FIRST = 2004.04;

class Change extends StepBase {
  id = 'change';
  title = 'What moves is water';
  body = [
    'Mountains and rock pull the same every month. So take the average map away from each month’s map, and only what has moved is left.',
    'Over a few months, what moves in large amounts is nearly always water: rain, snow, rivers, ice, and water in the soil and deep in the ground. Blue means more water than on average, brown means less.',
  ];
  action = '<b>Let a year go by.</b> Which places change from blue to brown and back again?';
  lead = 'The Amazon stands out. Let us put it on the scale.';
  sources = [JPL, WAHR, STRIPES, { text: 'one answer only for a thin layer: Chao (2023)', href: 'https://doi.org/10.1093/gji/ggad261' }];
  limits = 'Air moves too; its weight has been taken out beforehand with weather data. So has the slow rise of land that is still recovering from the ice age. After a very large earthquake a little of the change is rock.';
  protected override pace = 0.22;
  private maps!: Maps;
  private word!: HTMLElement;

  protected build(app: App): void {
    this.maps = new Maps(app);
    app.t = FIRST;
    this.colours(WATER_BAR);
    const { globe } = app.scene;
    this.label('Amazon', () => globe.point(-3, -61), 'on-map', { place: 'below', gap: -8 });
    this.word = this.label('', () => globe.point(-52, -20), 'on-map', { place: 'below', gap: 2 });
    this.note('The colours show a layer of water, as if it all lay on the ground. Faint stripes from north to south are errors of the measurement.');
  }

  protected frameView(duration?: number): void {
    this.lookFrom(4, -32, 1.18, duration);
  }

  protected update(app: App): void {
    const end = app.data.months.year[app.data.count - 1]!;
    if (app.t < FIRST - 2 || app.t >= end) app.t = app.data.months.year[0]!;
    setText(this.word, this.maps.show(app.t) ? '' : 'no map for this month');
  }

  override controls(app: App, b: Binding[]): HTMLElement[] {
    const y = app.data.months.year;
    return [
      slider('Month', y[0]!, y[y.length - 1]!, 1 / 24, () => app.t, (v) => {
        app.t = v;
        app.playing = false;
        app.notify();
      }, monthName, b).root,
    ];
  }

  override clock(app: App): string {
    return monthName(app.t);
  }

  override paceName(): string {
    return 'A year here takes four and a half seconds';
  }

  deeper(app: App): HTMLElement[] {
    return [
      para('From outside, gravity cannot tell how deep a mass lies: many arrangements inside the Earth give exactly the same field. But water moves in a thin layer at the surface, and for a thin layer there is only one answer. That is why these maps can be given in centimetres of water.'),
      para('A thin layer of water of thickness <i>h</i> changes the numbers of the field in a known way. Turned round, the change of the field gives the layer (<b>equivalent water height</b>):'),
      para('Δ<i>h</i><sub>nm</sub> = (<i>R ρ</i><sub>Earth</sub> / 3 <i>ρ</i><sub>water</sub>) · (2<i>n</i> + 1) / (1 + <i>k</i><sub>n</sub>) · <i>W</i><sub>n</sub> · Δ<i>C</i><sub>nm</sub>', 'formula'),
      para(`<i>W</i><sub>n</sub> is the Gaussian filter (${app.data.months.filterKm} km), <i>k</i><sub>n</sub> the load Love number. The average taken away is that of 2004 to 2009, the usual choice. Your browser adds up the 3,721 numbers of each month as you watch.`),
      para('Three things come from elsewhere, as is standard: C<sub>20</sub> and, for GRACE-FO, C<sub>30</sub> from laser ranging to satellites (TN-14), the shift of the Earth’s middle (degree 1) from TN-13, and the ice age rebound from the model ICE-6G_D.'),
      para(`There are ${app.data.count} maps from April 2002 to September 2026.`),
    ];
  }

  describe(app: App): string {
    return `A map of water compared with the average, ${monthName(app.t)}. Blue places hold more water than on average, brown places less.`;
  }
}

export const changeStep = () => new Change();
