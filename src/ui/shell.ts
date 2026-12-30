import type { App } from '../app/App';
import type { Step } from '../app/types';
import { h, icon, ICONS, setText } from './dom';
import type { Binding } from './widgets';

export interface Part {
  name: string;
  steps: Step[];
}

/** The left panel: one step at a time, with Previous and Next always at the bottom. */
export class BriefingPanel {
  readonly root: HTMLElement;
  /** on a phone the title stands above the picture */
  readonly head: HTMLElement;
  private readonly counters = [h('div', { class: 'chapter-counter' }), h('div', { class: 'chapter-counter' })];
  private readonly titles = [h('h2', { class: 'chapter-title', tabindex: -1 }), h('h2', { class: 'chapter-title' })];
  private readonly body = h('div', { class: 'chapter-body' });
  private readonly action = h('p', { class: 'action' });
  private readonly controls = h('div', { class: 'chapter-controls' });
  private readonly readoutHead = h('div', { class: 'readout-head' }, 'Right now');
  private readonly readout = h('dl', { class: 'readout' });
  private readonly lead = h('p', { class: 'lead' });
  private readonly deeperBody = h('div', { class: 'deeper-body' });
  private readonly deeper = h('details', { class: 'deeper' }, h('summary', {}, 'Go deeper'), this.deeperBody);
  private readonly prev = h('button', { type: 'button', class: 'btn', onclick: () => this.go(this.app.index - 1) }, icon(ICONS.chevronLeft), 'Previous');
  private readonly next = h('button', { type: 'button', class: 'btn btn-next', onclick: () => this.go(this.app.index + 1) }, 'Next', icon(ICONS.chevronRight));
  private readonly count = h('span', { class: 'nav-count' });
  private readonly list: HTMLButtonElement[] = [];
  private readonly toc: HTMLDetailsElement;
  private readonly scroll: HTMLElement;
  private readonly wide = window.matchMedia('(min-width: 961px)');
  private bindings: Binding[] = [];
  private rows: { dd: HTMLElement; key: string }[] = [];

  constructor(
    private readonly app: App,
    parts: readonly Part[],
    private readonly graphSlot: HTMLElement,
    private readonly announce: (text: string) => void,
    /** called when the step changes, or its "Go deeper" opens or closes */
    private readonly moved: (index: number, deeper: boolean, push: boolean) => void,
  ) {
    this.toc = h(
      'details',
      { class: 'toc' },
      h('summary', {}, 'All steps'),
      ...parts.flatMap((p) => [
        h('div', { class: 'toc-part' }, p.name),
        h(
          'ol',
          {},
          ...p.steps.map((c) => {
            const i = this.list.length;
            const b = h('button', { type: 'button', onclick: () => this.go(i) }, h('span', {}, String(i + 1)), c.title);
            this.list.push(b);
            return h('li', {}, b);
          }),
        ),
      ]),
    );
    this.head = h('div', { class: 'step-head' }, this.counters[1], this.titles[1]);
    this.scroll = h(
      'div',
      { class: 'briefing-scroll' },
      h('div', { class: 'step-title' }, this.counters[0], this.titles[0]),
      this.body,
      this.action,
      this.controls,
      this.readoutHead,
      this.readout,
      this.lead,
      this.deeper,
      this.toc,
    );
    this.root = h(
      'section',
      { class: 'briefing', role: 'tabpanel', id: 'panel-briefing', 'aria-labelledby': 'tab-briefing' },
      this.scroll,
      h('nav', { class: 'step-nav', 'aria-label': 'Steps' }, this.prev, this.count, this.next),
    );
    this.deeper.addEventListener('toggle', () => this.app.step && this.moved(this.app.index, this.deeper.open, false));
    this.wide.addEventListener('change', () => this.place());
    app.subscribe(() => this.refresh());
  }

  /** Moves to step i. */
  go(i: number, deeper = false, push = true): void {
    const c = this.app.steps[i];
    if (!c) return;
    this.app.goTo(i);
    this.show(deeper);
    this.moved(i, deeper, push);
    this.announce(`Step ${i + 1} of ${this.app.steps.length}: ${c.title}`);
    this.scroll.scrollTop = 0;
    // on a phone the whole page scrolls
    window.scrollTo(0, 0);
    if (deeper) this.deeper.scrollIntoView({ block: 'start' });
  }

  /** Starts the current step again. */
  restart(): void {
    this.app.goTo(this.app.index);
    this.show(this.deeper.open);
  }

  /** Builds the panel for the current step. */
  private show(deeper: boolean): void {
    const c = this.app.step!;
    const i = this.app.index;
    const n = this.app.steps.length;
    for (const e of this.counters) setText(e, `Step ${i + 1} of ${n}`);
    for (const e of this.titles) setText(e, c.title);
    setText(this.count, `${i + 1} of ${n}`);
    this.prev.disabled = i === 0;
    this.next.disabled = i === n - 1;
    this.body.replaceChildren(...paragraphs(c.body));
    this.bindings = [];
    this.action.innerHTML = c.action;
    this.lead.innerHTML = c.lead;
    this.lead.hidden = !c.lead;
    this.controls.replaceChildren(...c.controls(this.app, this.bindings));
    this.graphSlot.hidden = !c.graph;
    this.graphSlot.replaceChildren(...(c.graph ? [c.graph.root] : []));
    this.place();
    this.deeper.open = deeper;
    this.readoutHead.hidden = true;
    this.readout.replaceChildren();
    this.rows = [];
    this.deeperBody.replaceChildren(...c.deeper(this.app, this.bindings), notes(c));
    this.list.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
    this.refresh();
  }

  /** On a wide screen the graph lies over the picture; on a phone it follows the thing to try. */
  private place(): void {
    if (!this.wide.matches) this.controls.after(this.graphSlot);
    else if (this.graphSlot.parentElement !== this.root.closest('#app')) this.root.closest('#app')?.append(this.graphSlot);
  }

  private refresh(): void {
    const c = this.app.step;
    if (!c) return;
    for (const b of this.bindings) b();
    const rows = c.readout(this.app);
    this.readoutHead.hidden = rows.length === 0;
    // rebuild only when the set of rows changes; otherwise update text in place
    const keys = rows.map((r) => r.label + (r.color ?? ''));
    if (keys.length !== this.rows.length || keys.some((k, i) => this.rows[i]!.key !== k)) {
      const dts = rows.map((r) => h('dt', {}, r.color ? h('i', { class: 'swatch', style: `--c:${r.color}` }) : null, h('span', {}, r.label)));
      this.rows = rows.map((r, i) => ({ dd: h('dd', {}, r.value), key: keys[i]! }));
      this.readout.replaceChildren(...dts.flatMap((dt, i) => [dt, this.rows[i]!.dd]));
    } else rows.forEach((r, i) => setText(this.rows[i]!.dd, r.value));
  }
}

const paragraphs = (body: readonly string[]): HTMLElement[] =>
  body.map((html) => {
    const p = h(html.startsWith('<table') ? 'div' : 'p');
    p.innerHTML = html;
    return p;
  });

/** What the picture leaves out, and where it comes from. */
const notes = (c: { limits: string; sources: { text: string; href: string }[] }): HTMLElement =>
  h(
    'div',
    { class: 'source' },
    h('p', {}, h('b', {}, 'Limits. '), c.limits),
    h('p', {}, h('b', {}, 'Sources. '), ...c.sources.flatMap((s, k) => [k ? ' · ' : '', h('a', { href: s.href, target: '_blank', rel: 'noopener' }, s.text)])),
  );

/** Top bar: name, how fast time runs, clock, play or pause. */
export class TopBar {
  readonly root: HTMLElement;
  constructor(app: App, restart: () => void) {
    const pace = h('span', { class: 'topbar-frame' });
    const value = h('span', {});
    const clock = h('div', { class: 'clock', role: 'timer', 'aria-label': 'Time in the picture' }, value);
    const play = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Play or pause (Space)', onclick: () => app.togglePlay() });
    this.root = h(
      'header',
      { class: 'topbar' },
      h('div', { class: 'brand' }, h('span', { class: 'brand-mark', 'aria-hidden': 'true' }), h('h1', { class: 'brand-name' }, 'Gravity Explain')),
      h('div', { class: 'topbar-meta' }, pace),
      h(
        'div',
        { class: 'topbar-clock' },
        clock,
        play,
        h('button', { class: 'btn compact', type: 'button', title: 'Restart (R)', 'aria-label': 'Restart', onclick: restart }, icon(ICONS.reset, 14), h('span', { class: 'wide-only' }, 'Restart')),
      ),
    );
    let playing: boolean | null = null;
    app.subscribe(() => {
      const c = app.step;
      if (!c) return;
      setText(pace, c.paceName(app));
      const time = c.clock(app);
      clock.style.visibility = play.style.visibility = time === null ? 'hidden' : '';
      setText(value, time ?? '');
      if (playing !== app.playing) {
        playing = app.playing;
        play.replaceChildren(icon(app.playing ? ICONS.pause : ICONS.play));
        play.setAttribute('aria-pressed', String(!app.playing));
      }
    });
  }
}

/** On the stage: the button that brings the view back, and the picture in words. */
export function stageOverlays(app: App, stage: HTMLElement): void {
  const canvas = app.scene.renderer.domElement;
  const words = h('p', { class: 'sr-only', id: 'scene-description' });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '3D view of the Earth');
  canvas.setAttribute('aria-describedby', words.id);
  stage.append(h('div', { class: 'overlay camera-bar segmented compact' }, h('button', { type: 'button', onclick: () => app.step?.resetView() }, 'Reset view')), words);
  let last: Step | null = null;
  let when = 0;
  app.subscribe(() => {
    const now = performance.now();
    // the words change slowly; refresh them every 2 s, not every frame
    if (!app.step || (app.step === last && now - when < 2000)) return;
    last = app.step;
    when = now;
    setText(words, app.step.describe(app));
  });
}

export function attributionDialog(): HTMLDialogElement {
  const close = h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Close');
  const dlg = h('dialog', { class: 'attribution', 'aria-labelledby': 'attr-title' }, h('h2', { id: 'attr-title' }, 'Data and image attribution')) as HTMLDialogElement;
  const ul = h('ul');
  ul.innerHTML = [
    'Monthly gravity fields, degree-1 terms and C<sub>20</sub>/C<sub>30</sub>: <a href="https://doi.org/10.5067/GRGSM-20J06" target="_blank" rel="noopener">GRACE</a> and <a href="https://doi.org/10.5067/GFL20-MJ063" target="_blank" rel="noopener">GRACE-FO</a>, NASA Jet Propulsion Laboratory (GSM-2 RL06 and RL06.3, technical notes TN-13 and TN-14), downloaded from GFZ’s <a href="https://isdc-data.gfz.de/" target="_blank" rel="noopener">public server</a>. GRACE was a mission of NASA and the German Aerospace Center DLR; GRACE-FO is one of NASA and the GFZ Helmholtz Centre for Geosciences.',
    'Ice age rebound: ICE-6G_D (VM5a), Peltier, Argus and Drummond (2018), as given with <a href="https://gravis.gfz.de" target="_blank" rel="noopener">GravIS</a>, GFZ.',
    'Land: <a href="https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/" target="_blank" rel="noopener">Blue Marble: Next Generation</a>, NASA Earth Observatory (Reto Stöckli, NASA GSFC), September 2004, resized. The sea is painted.',
    'Shores: <a href="https://www.naturalearthdata.com" target="_blank" rel="noopener">Natural Earth</a>, 1:50m, public domain.',
    'The stars are made up, not a star catalogue.',
    'Software: <a href="https://threejs.org" target="_blank" rel="noopener">three.js</a> (MIT); IBM Plex fonts (SIL Open Font License); icon shapes from Lucide (ISC).',
  ]
    .map((t) => `<li>${t}</li>`)
    .join('');
  dlg.append(ul, close);
  document.body.append(dlg);
  return dlg;
}

/** The second tab: what this is, how to drive it, and what is real. */
export function aboutPanel(openAttribution: () => void): HTMLElement {
  const div = h('div', { class: 'about-scroll' });
  div.innerHTML = `
  <h3>What this is</h3>
  <p>A guided tour for people who have never studied gravity or satellites. It follows one question: can you weigh a river from space? Each step shows one idea and has a “Go deeper” section with the proper terms, the equations, the limits and the sources.</p>
  <h3>What is real</h3>
  <p>The lumps of the Earth and all the water maps come from the measurements of the GRACE and GRACE-FO satellites, one field a month from April 2002 to September 2026. Your browser holds them as spherical harmonics and works out every map, ring and line from them as you watch.</p>
  <p>The falling ball, the orbits, the tracks and the change of the gap between the two satellites are calculated here too, from Newton’s law of gravity. The heavy place and the lakes the satellites fly over in steps 7 to 10 are made up.</p>
  <h3>What is left out</h3>
  <p>Real satellites also feel the air, sunlight, the tides, the Moon and the Sun. The mission teams measure or calculate these and take them away before they make a month’s map. That work is the hard part, and it is not shown here.</p>
  <h3>Keys</h3>
  <ul>
    <li><kbd>Space</kbd> play or pause</li>
    <li><kbd>←</kbd> <kbd>→</kbd> previous or next step</li>
    <li><kbd>R</kbd> restart the step</li>
    <li>In the 3D view: drag to turn, scroll or pinch to zoom.</li>
  </ul>
  <h3>Source</h3>
  <p>The code, export scripts and tests are on <a href="https://github.com/OrbitAR7/Gravity_Explain" target="_blank" rel="noopener">GitHub</a>.</p>`;
  div.append(h('button', { class: 'btn', type: 'button', onclick: openAttribution }, 'Data and image attribution'));
  return h('section', { class: 'about', role: 'tabpanel', id: 'panel-about', 'aria-labelledby': 'tab-about', hidden: true }, div);
}
