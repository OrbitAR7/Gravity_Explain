import * as THREE from 'three';
import type { App } from '../app/App';
import { HEIGHT } from '../physics/earth';
import { Flyover, LAG, TURN, groundKm, groundSeconds } from '../physics/pair';
import { M, toward } from '../scene/globe';
import { FatLine } from '../scene/lines';
import { satellite, stand } from '../scene/objects';
import { FOV } from '../scene/Scene';
import { DEG, PAIR, PALE, StepBase, type Add } from './step';

/** The place the satellites fly over, from south to north. */
const SPOT: [number, number] = [-4, -61];
/** The change of the gap is drawn so many times larger, and the satellites this long (scene units). */
export const STRETCH = 3e8;
const LONG = 0.17;
/** In these steps the Earth is turned so that the spot is on top, with north to the right and east towards the camera. */
const UP = new THREE.Vector3(0, 1, 0);
export const NORTH = new THREE.Vector3(1, 0, 0);
const EAST = new THREE.Vector3(0, 0, 1);
const TURNED = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(toward(SPOT[0] + 90, SPOT[1]), toward(...SPOT), toward(0, SPOT[1] + 90))).invert();
export const FLY = new Flyover();
/** kilometres of ground shown on either side */
export const REACH = 2000;

/** Close to the ground: one or two satellites pass over a place where something heavy lies. */
export abstract class OverLand extends StepBase {
  protected override pace = 45;
  protected readonly leader = satellite();
  protected readonly follower = satellite();
  private beam!: FatLine;
  private orbit!: FatLine;
  protected two = true;
  /** how much of the ground the view takes in, km to either side */
  protected seen = 1050;

  protected build(app: App, add: Add): void {
    app.scene.globe.object.quaternion.copy(TURNED);
    this.leader.scale.setScalar(LONG);
    this.follower.scale.setScalar(LONG);
    add(this.leader);
    this.orbit = add(new FatLine(80, { color: PALE, width: 1, opacity: 0.22 }));
    const pts = new Float32Array(240);
    for (let i = 0; i < 80; i++) this.above(groundSeconds(-REACH * 1.6 + (i * REACH * 3.2) / 79), tmp).toArray(pts, 3 * i);
    this.orbit.set(pts, 80);
    if (!this.two) return;
    add(this.follower);
    this.beam = add(new FatLine(2, { color: PAIR, width: 2.2 }));
  }

  /** The point of the orbit passed t seconds after the middle of the spot. */
  protected above(t: number, out: THREE.Vector3): THREE.Vector3 {
    return this.app.scene.globe.point(SPOT[0] + (TURN * t) / DEG, SPOT[1], HEIGHT, out);
  }

  /** Puts the pair in place: its middle passed the spot t seconds ago, and the gap has changed by so many micrometres. */
  protected putPair(t: number, micrometres: number): void {
    const extra = (micrometres * 1e-6 * STRETCH) / 2 / ((TURN * 6861e3));
    this.stand(this.leader, t + LAG / 2 + extra);
    this.stand(this.follower, t - LAG / 2 - extra);
    this.beam.set([...this.follower.position.toArray(), ...this.leader.position.toArray()], 2);
  }

  protected stand(o: THREE.Object3D, t: number): void {
    this.above(t, tmp);
    this.above(t + 5, ahead).sub(tmp);
    stand(o, tmp, ahead);
  }

  protected frameView(duration?: number): void {
    const s = this.app.scene;
    const wide = this.seen * 1000 * M;
    const tan = Math.tan((FOV * DEG) / 2);
    const d = Math.max(wide / (tan * s.freeAspect), 1.15 / (tan * s.freeHeight));
    const lift = 13 * DEG;
    // on a tall screen look higher, so that there is room for a word above the orbit
    const target = s.globe.point(...SPOT, Math.max(-60e3, HEIGHT - ((s.freeHeight - 0.46) * d * tan) / (Math.cos(lift) * M)));
    s.flyTo(target.clone().addScaledVector(EAST, d * Math.cos(lift)).addScaledVector(UP, d * Math.sin(lift)), target, duration, { fov: FOV });
  }

  /** a point on the ground, km along the track from the spot */
  protected ground(km: number, above = 0): THREE.Vector3 {
    return this.app.scene.globe.point(SPOT[0] + (TURN * groundSeconds(km)) / DEG, SPOT[1], above);
  }

  /** Time runs from one end of the view to the other, and starts again. */
  protected flying(app: App, dt: number, hold = 0.8): number {
    app.tLimit = 2 * groundSeconds(REACH);
    this.repeat(app.tLimit, dt, hold);
    return app.t - groundSeconds(REACH);
  }

  protected km(t: number): number {
    return groundKm(t);
  }

  override paceName(): string {
    return 'One second here is 45 seconds of flight';
  }
}

const tmp = new THREE.Vector3();
const ahead = new THREE.Vector3();
