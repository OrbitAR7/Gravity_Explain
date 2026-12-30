import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import './styles/app.css';

import { App } from './app/App';
import { load } from './data';
import { h, setText } from './ui/dom';
import { blurStep } from './steps/blur';
import { changeStep } from './steps/change';
import { detailStep } from './steps/detail';
import { monthStep } from './steps/month';
import { orbitStep } from './steps/orbit';
import { pairStep, tugStep, waterStep } from './steps/pass';
import { pullStep } from './steps/pull';
import { recapStep } from './steps/recap';
import { scaleStep } from './steps/scale';
import { seaStep } from './steps/sea';
import { startStep } from './steps/start';
import { amazonStep, iceStep, tryStep } from './steps/weigh';
import { aboutPanel, attributionDialog, BriefingPanel, stageOverlays, TopBar, type Part } from './ui/shell';

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

async function mount(): Promise<void> {
  const root = document.getElementById('app')!;
  const stage = h('main', { class: 'stage', 'aria-label': '3D view' });
  if (!webglAvailable()) {
    root.append(h('div', { class: 'loading' }, 'This simulation needs WebGL 2, which this browser does not provide.'));
    return;
  }
  const wait = h('div', { class: 'loading' }, 'Loading the gravity fields…');
  root.append(wait);
  const data = await load().catch(() => null);
  if (!data) {
    setText(wait, 'The gravity fields could not be loaded. Please try again.');
    return;
  }
  wait.remove();
  const app = new App(stage, data);
  const parts: Part[] = [
    { name: 'Gravity is not the same everywhere', steps: [startStep(), pullStep(), scaleStep(), seaStep(), detailStep()] },
    { name: 'Feeling it from orbit', steps: [orbitStep(), tugStep(), pairStep(), waterStep(), blurStep()] },
    { name: 'Weighing water', steps: [monthStep(), changeStep(), amazonStep(), iceStep(), tryStep()] },
    { name: 'Looking back', steps: [recapStep()] },
  ];
  const steps = app.steps;
  steps.push(...parts.flatMap((p) => p.steps));

  const live = h('div', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
  const announce = (text: string) => {
    setText(live, '');
    setTimeout(() => setText(live, text), 50);
  };
  const graphSlot = h('div', { class: 'map-slot', hidden: true });
  const address = (i: number, deeper: boolean, push: boolean) => {
    const to = `?step=${steps[i]!.id}${deeper ? '&deeper' : ''}`;
    if (to !== location.search) history[push ? 'pushState' : 'replaceState'](null, '', to);
  };
  const briefing = new BriefingPanel(app, parts, graphSlot, announce, address);
  const dlg = attributionDialog();
  const about = aboutPanel(() => dlg.showModal());
  const tabs = {
    briefing: h('button', { class: 'tab', role: 'tab', id: 'tab-briefing', 'aria-controls': 'panel-briefing', 'aria-selected': 'true', type: 'button' }, 'Steps'),
    about: h('button', { class: 'tab', role: 'tab', id: 'tab-about', 'aria-controls': 'panel-about', 'aria-selected': 'false', tabindex: -1, type: 'button' }, 'About'),
  };
  const showTab = (key: keyof typeof tabs) => {
    (Object.keys(tabs) as (keyof typeof tabs)[]).forEach((k) => {
      tabs[k].setAttribute('aria-selected', String(k === key));
      tabs[k].tabIndex = k === key ? 0 : -1;
    });
    briefing.root.hidden = key !== 'briefing';
    about.hidden = key !== 'about';
  };
  tabs.briefing.addEventListener('click', () => showTab('briefing'));
  tabs.about.addEventListener('click', () => showTab('about'));
  const tablist = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Panels' }, tabs.briefing, tabs.about);
  tablist.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const next = tabs.briefing.getAttribute('aria-selected') === 'true' ? 'about' : 'briefing';
      showTab(next);
      tabs[next].focus();
      e.preventDefault();
    }
  });
  // links in the text from one step to another
  briefing.root.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a[href^="?"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    briefing.go(...find(a.getAttribute('href')!));
  });
  const left = h('aside', { class: 'left-panel', 'aria-label': 'Step text' }, tablist, briefing.root, about);
  stageOverlays(app, stage);
  const restart = () => briefing.restart();
  const top = new TopBar(app, restart);
  root.append(top.root, briefing.head, left, stage, graphSlot, live);

  // on wide screens a graph floats over the stage; keep the picture centred beside it
  const wide = window.matchMedia('(min-width: 961px)');
  const inset = () => app.scene.setInset(wide.matches && !graphSlot.hidden ? graphSlot.offsetWidth + 14 : 0);
  new ResizeObserver(inset).observe(graphSlot);
  wide.addEventListener('change', inset);

  // keyboard shortcuts (not while typing in a field or adjusting a slider)
  window.addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('input, select, textarea, [role="tablist"]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const onCanvas = el === app.scene.renderer.domElement;
    if (e.key === ' ' && (el === document.body || onCanvas)) {
      app.togglePlay();
      e.preventDefault();
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && el === document.body) {
      briefing.go(app.index + (e.key === 'ArrowRight' ? 1 : -1));
    } else if (e.key === 'r' || e.key === 'R') restart();
  });

  /** Which step an address names, and whether its "Go deeper" is open: ?step=pair or ?step=pair&deeper. */
  function find(search: string): [number, boolean] {
    const q = new URLSearchParams(search);
    return [Math.max(0, steps.findIndex((s) => s.id === q.get('step'))), q.has('deeper')];
  }
  const open = () => briefing.go(...find(location.search), false);
  window.addEventListener('popstate', open);
  open();
  inset();
  app.start();
  if (import.meta.env.DEV) (window as unknown as { app: App }).app = app;
}

void mount();
