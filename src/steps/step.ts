import * as THREE from 'three';
import type { App } from '../app/App';
import type { ReadoutRow, SourceLink, Step } from '../app/types';
import { placeOf, RE, toward } from '../scene/globe';
import { FOV, prefersReducedMotion } from '../scene/Scene';
import { colourBar, type BarSpec } from '../ui/colourBar';
import { h, setText } from '../ui/dom';
import type { Binding } from '../ui/widgets';

export const DEG = Math.PI / 180;
/** colours of the things drawn: the satellites and their gap, water, rock */
export const PAIR = '#e6a15c';
export const LAKE = '#5590aa';
export const ROCK = '#8a7563';
export const PALE = '#dedcd7';

export const JPL: SourceLink = { text: 'monthly gravity fields: NASA/JPL, RL06 (GRACE) and RL06.3 (GRACE-FO)', href: 'https://doi.org/10.5067/GFL20-MJ063' };
export const KIT: SourceLink = { text: 'the satellites: GRACE-FO press kit, NASA/JPL', href: 'https://www.jpl.nasa.gov/news/press_kits/grace-fo/mission/spacecraft/' };
export const ORBIT: SourceLink = { text: 'their height and the gap between them: GRACE-FO, GFZ', href: 'https://www.gfz.de/en/grace-fo' };
export const WGS: SourceLink = { text: 'the smooth Earth: WGS 84, NGA.STND.0036', href: 'https://earth-info.nga.mil/index.php?dir=wgs84&action=wgs84' };
export const WAHR: SourceLink = { text: 'from gravity to water: Wahr, Molenaar and Bryan (1998)', href: 'https://doi.org/10.1029/98JB02844' };
export const STRIPES: SourceLink = { text: 'removing stripes: Swenson and Wahr (2006)', href: 'https://doi.org/10.1029/2005GL025285' };

type Drawable = THREE.Object3D | { object: THREE.Object3D; dispose?(): void };
export type Add = <T extends Drawable>(o: T) => T;
const drawn = (o: Drawable): THREE.Object3D => (o instanceof THREE.Object3D ? o : o.object);

/** What every step shares: its objects on the stage, the note on scale, the camera and the clock. */
export abstract class StepBase implements Step {
  abstract id: string;
  abstract title: string;
  abstract body: string[];
  abstract action: string;
  abstract lead: string;
  abstract sources: SourceLink[];
  abstract limits: string;
  /** units of time per real second */
  protected pace = 60;
  /** how much light reaches the side turned from the Sun */
  protected fill = 1;
  protected app!: App;
  /** the visitor has used the control, so the step stops showing it by itself */
  protected touched = false;
  private objects: Drawable[] = [];
  private marks: [THREE.Sprite, number][] = [];
  private held = 0;
  private bar: HTMLElement | null = null;
  private readonly badge = h('div', { class: 'overlay scale-badge' });

  /** Sets up the scene; `add` puts objects on the stage and takes them away again on exit. */
  protected abstract build(app: App, add: Add): void;
  protected abstract update(app: App, dt: number): void;
  /** Points the camera at the step's own view. */
  protected abstract frameView(duration?: number): void;
  abstract deeper(app: App, b: Binding[]): HTMLElement[];
  abstract describe(app: App): string;

  resetView(): void {
    this.frameView();
  }

  /** Keeps a dot the same size on the screen, whatever the zoom; a little smaller on a phone. */
  protected sized<T extends THREE.Sprite>(sprite: T, pixels: number): T {
    this.marks.push([sprite, pixels]);
    return sprite;
  }

  protected get small(): boolean {
    return this.app.scene.width < 600;
  }

  enter(app: App): void {
    this.app = app;
    this.touched = false;
    this.held = 0;
    app.pace = this.pace;
    app.playing = !prefersReducedMotion();
    app.scene.fill = this.fill;
    const stage = app.scene.renderer.domElement.parentElement!;
    this.build(app, (o) => {
      this.objects.push(o);
      app.scene.world.add(drawn(o));
      return o;
    });
    stage.append(this.badge);
    app.scene.onResize = () => this.frameView(0);
    // on a narrow screen the note is as wide as the picture: keep the picture above it
    app.scene.setInsetBottom(app.scene.width < 600 ? this.badge.offsetHeight + 12 : 0);
    this.frameView(0);
  }

  exit(app: App): void {
    for (const o of this.objects) {
      app.scene.world.remove(drawn(o));
      if (!(o instanceof THREE.Object3D) && o.dispose) o.dispose();
      else
        drawn(o).traverse((c) => {
          if (c instanceof THREE.Mesh || c instanceof THREE.Line) (c.geometry as THREE.BufferGeometry).dispose();
        });
    }
    this.objects = [];
    this.marks = [];
    this.badge.remove();
    this.bar?.remove();
    this.bar = null;
    const s = app.scene;
    s.onResize = s.onPick = s.sunFrom = null;
    s.setInsetBottom(0);
    s.showStars(true);
    s.setFov(FOV);
    s.globe.raise(0);
    s.globe.setData(0);
    s.globe.ring();
    s.globe.dim = 0;
    s.globe.object.rotation.set(0, 0, 0);
  }

  frame(app: App, dt: number): void {
    this.update(app, dt);
    const { camera, height } = app.scene;
    const unit = (2 * Math.tan((camera.fov * DEG) / 2) * (this.small ? 0.8 : 1)) / height;
    for (const [sprite, pixels] of this.marks) sprite.scale.setScalar(pixels * unit * camera.position.distanceTo(sprite.position));
  }

  controls(_app: App, _b: Binding[]): HTMLElement[] {
    return [];
  }

  readout(_app: App): ReadoutRow[] {
    return [];
  }

  clock(_app: App): string | null {
    return null;
  }

  paceName(_app: App): string {
    return '';
  }

  /** The note on what is to scale and what is not. */
  protected note(text: string): void {
    setText(this.badge, text);
  }

  /** The colours of the globe and what they stand for. */
  protected colours(s: BarSpec): void {
    this.bar = colourBar(s);
    this.app.scene.renderer.domElement.parentElement!.append(this.bar);
  }

  /** Starts the clock again from zero after a visitor's choice. */
  protected replay(): void {
    this.touched = true;
    this.app.t = 0;
    this.app.playing = true;
    this.app.notify();
  }

  /** Holds the last picture for a moment and then starts the clock again. */
  protected repeat(end: number, dt: number, hold = 2): void {
    if (this.app.t < end - 1e-9 || !this.app.playing) this.held = 0;
    else if ((this.held += dt) > hold) {
      this.held = 0;
      this.app.t = 0;
    }
  }

  /** Looks at the whole Earth from over a place, `wide` radii filling the shorter side of what is free. */
  protected lookFrom(lat: number, lon: number, wide = 1.12, duration = 1.6): void {
    const s = this.app.scene;
    const tan = Math.tan((FOV * DEG) / 2) * Math.min(s.freeAspect, s.freeHeight);
    const d = (RE * wide) / Math.sin(Math.atan(tan));
    s.flyTo(toward(lat, lon).multiplyScalar(d), new THREE.Vector3(), duration, { fov: FOV, swing: true });
  }

  /** The place in the middle of the picture. */
  protected get overPlace(): [number, number] {
    return placeOf(this.app.scene.camera.position);
  }

  /** A label on a place of the globe, hidden while the place is on the far side. */
  protected label(text: string, get: () => THREE.Vector3 | null, cls = '', opts: Parameters<App['scene']['labels']['add']>[3] = {}): HTMLElement {
    const s = this.app.scene;
    return s.labels.add(text, () => {
      const p = get();
      return p && s.inSight(p);
    }, cls, opts);
  }
}

export const para = (html: string, cls?: string): HTMLElement => {
  const p = h('p', { class: cls });
  p.innerHTML = html;
  return p;
};

export const table = (head: string[], rows: string[][]): HTMLElement =>
  h('table', { class: 'plain' }, h('thead', {}, h('tr', {}, ...head.map((t) => h('th', {}, t)))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((t) => h('td', {}, t))))));
