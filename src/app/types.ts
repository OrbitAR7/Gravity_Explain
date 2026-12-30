import type { Binding } from '../ui/widgets';
import type { App } from './App';

export interface ReadoutRow {
  label: string;
  value: string;
  color?: string;
}

export interface SourceLink {
  text: string;
  href: string;
}

/** One of the short guided steps. */
export interface Step {
  /** also its name in the address: ?step=id */
  id: string;
  title: string;
  /** paragraphs; only <b>, <i>, <sub>, <sup>, <a> markup */
  body: string[];
  /** the one thing to do, and what to notice */
  action: string;
  /** the sentence that leads on to the next step */
  lead: string;
  enter(app: App): void;
  exit(app: App): void;
  /** called every animation frame with the elapsed real time in seconds */
  frame(app: App, dtReal: number): void;
  controls(app: App, bindings: Binding[]): HTMLElement[];
  readout(app: App): ReadoutRow[];
  /** what the closed "Go deeper" section holds, above the limits and sources */
  deeper(app: App, bindings: Binding[]): HTMLElement[];
  /** the graph, for the steps that show one */
  graph?: { root: HTMLElement } | null;
  /** a text equivalent of what the scene shows now */
  describe(app: App): string;
  /** what the clock in the top bar says, or null where nothing runs */
  clock(app: App): string | null;
  /** how fast time runs, for the top bar */
  paceName(app: App): string;
  resetView(): void;
  sources: SourceLink[];
  limits: string;
}
