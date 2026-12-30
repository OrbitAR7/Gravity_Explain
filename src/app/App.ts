import type { Data } from '../data';
import { prefersReducedMotion, Scene } from '../scene/Scene';
import type { Step } from './types';

type Listener = () => void;

/** Application state: the clock, the current step and the scene. */
export class App {
  readonly scene: Scene;
  readonly steps: Step[] = [];
  index = -1;
  /** time in the step's own unit (seconds of flight, days or years) */
  t = 0;
  /** units of t that pass in one real second */
  pace = 1;
  playing = true;
  /** t stops here */
  tLimit = Infinity;
  private readonly listeners: Listener[] = [];
  private last = 0;
  private uiTimer = 0;

  constructor(
    stage: HTMLElement,
    readonly data: Data,
  ) {
    this.scene = new Scene(stage);
    if (prefersReducedMotion()) this.playing = false;
  }

  get step(): Step | null {
    return this.steps[this.index] ?? null;
  }

  subscribe(fn: Listener): void {
    this.listeners.push(fn);
  }

  /** Refreshes the UI now (controls call this after a change). */
  notify(): void {
    for (const f of this.listeners) f();
  }

  togglePlay(): void {
    this.playing = !this.playing;
    this.notify();
  }

  goTo(index: number): void {
    const step = this.steps[index];
    if (!step) return;
    this.step?.exit(this);
    this.scene.labels.clear();
    this.index = index;
    this.t = 0;
    this.tLimit = Infinity;
    step.enter(this);
    this.notify();
  }

  start(): void {
    const loop = (now: number) => {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      if (this.playing && dt > 0) this.t = Math.min(this.tLimit, this.t + this.pace * dt);
      this.step?.frame(this, dt);
      this.scene.render();
      this.uiTimer += dt;
      if (this.uiTimer > 0.15) {
        this.uiTimer = 0;
        this.notify();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
