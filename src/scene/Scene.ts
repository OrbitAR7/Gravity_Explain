import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Globe, placeOf, RE } from './globe';
import { Labels } from './labels';
import { setLineResolution } from './lines';

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

interface Flight {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  start: number;
  duration: number;
  fromFov: number;
  toFov: number;
  /** go round the target instead of straight */
  swing: boolean;
}

/** The camera's usual field of view, degrees. */
export const FOV = 34;

/** The three.js stage: renderer, camera and controls, stars, light and the Earth. */
export class Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly labels: Labels;
  /** what the steps put on the stage */
  readonly world = new THREE.Group();
  readonly globe: Globe;
  private readonly sun: THREE.DirectionalLight;
  private readonly stars: THREE.Points;
  private readonly container: HTMLElement;
  private flight: Flight | null = null;
  readonly lowPower: boolean;
  /** where the light comes from: fixed in space, or null to follow the camera from its upper left */
  sunFrom: THREE.Vector3 | null = null;
  /** how much light reaches the side turned from the Sun, 0 to 1 */
  fill = 0.35;
  width = 1;
  height = 1;
  /** pixels on the right that a panel covers; the picture is centred in what is left */
  private insetRight = 0;
  /** pixels at the bottom that a note covers */
  private insetBottom = 0;
  /** called after a real change of shape, so a step can refit its view */
  onResize: (() => void) | null = null;
  /** called when the visitor clicks or taps a place on the Earth */
  onPick: ((lat: number, lon: number) => void) | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.lowPower = window.matchMedia?.('(max-width: 960px)').matches ?? false;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.lowPower ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x08090a);
    container.append(this.renderer.domElement);
    const canvas = this.renderer.domElement;
    canvas.setAttribute('tabindex', '0');

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 20000);
    this.camera.position.set(0, 10, 40);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    // on phones one finger scrolls the page when it moves vertically
    if (this.lowPower) canvas.style.touchAction = 'pan-y';
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 140;
    this.controls.zoomSpeed = 0.9;
    this.controls.addEventListener('start', () => (this.flight = null));

    this.labels = new Labels(container);
    this.scene.add(this.world);
    this.stars = makeStars(this.lowPower ? 2500 : 5000);
    this.scene.add(this.stars);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8);
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x6a6258, 0.9));

    const loader = new THREE.TextureLoader();
    const picture = (url: string, colour: boolean) => {
      const t = loader.load(url);
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.wrapS = THREE.RepeatWrapping;
      return t;
    };
    this.globe = new Globe(picture('./textures/earth_land.jpg', true), picture('./textures/earth_shore.png', false));
    this.scene.add(this.globe.object);
    this.pointer(canvas);

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.resize();
  }

  /** A click that is not a drag picks a place. */
  private pointer(canvas: HTMLCanvasElement): void {
    let from: [number, number, number] | null = null;
    canvas.addEventListener('pointerdown', (e) => (from = [e.clientX, e.clientY, e.pointerId]));
    canvas.addEventListener('pointerup', (e) => {
      if (!from || !this.onPick || e.pointerId !== from[2] || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 6) return;
      const box = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera);
      const hit = ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), RE), new THREE.Vector3());
      if (hit) this.onPick(...placeOf(hit.applyQuaternion(this.globe.object.quaternion.clone().invert())));
    });
  }

  setInset(right: number): void {
    if (right === this.insetRight) return;
    this.insetRight = right;
    this.resize();
    this.onResize?.();
  }

  setInsetBottom(bottom: number): void {
    this.insetBottom = bottom;
    this.resize();
  }

  /** The share of the stage's height that no note covers. */
  get freeHeight(): number {
    return Math.max(0.5, 1 - this.insetBottom / this.height);
  }

  /** Width over height of the part of the stage that no panel covers. */
  get freeAspect(): number {
    return Math.max(0.3, (this.width - this.insetRight) / this.height);
  }

  resize(): void {
    const old = this.freeAspect;
    const w = (this.width = this.container.clientWidth || 1);
    const h = (this.height = this.container.clientHeight || 1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (this.insetRight > 0 || this.insetBottom > 0) this.camera.setViewOffset(w, h, this.insetRight / 2, this.insetBottom / 2, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    setLineResolution(w * pr, h * pr);
    // small changes (a phone's address bar) should not undo the visitor's own view
    if (Math.abs(this.freeAspect / old - 1) > 0.08) this.onResize?.();
  }

  /** Hides the stars where they could be taken for something else. */
  showStars(on: boolean): void {
    this.stars.visible = on;
  }

  /** Eased camera flight; instant when the user prefers reduced motion. */
  flyTo(position: THREE.Vector3, target: THREE.Vector3, duration = 1.4, { fov = this.camera.fov, swing = false } = {}): void {
    if (prefersReducedMotion() || duration <= 0) {
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.setFov(fov);
      this.flight = null;
      return;
    }
    this.flight = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: position.clone(),
      toTarget: target.clone(),
      start: performance.now(),
      duration: duration * 1000,
      fromFov: this.camera.fov,
      toFov: fov,
      swing,
    };
  }

  setFov(fov: number): void {
    if (fov === this.camera.fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** True while an eased camera flight is under way. */
  get flying(): boolean {
    return this.flight !== null;
  }

  render(): void {
    if (this.flight) {
      const f = this.flight;
      const a = Math.min(1, (performance.now() - f.start) / f.duration);
      const e = a < 0.5 ? 4 * a * a * a : 1 - (-2 * a + 2) ** 3 / 2;
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, e);
      if (f.swing) {
        sphA.setFromVector3(tmpV2.subVectors(f.fromPos, f.fromTarget));
        sphB.setFromVector3(tmpV2.subVectors(f.toPos, f.toTarget));
        let turn = sphB.theta - sphA.theta;
        turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
        sphA.radius *= (sphB.radius / sphA.radius) ** e;
        sphA.phi += (sphB.phi - sphA.phi) * e;
        sphA.theta += turn * e;
        this.camera.position.setFromSpherical(sphA).add(this.controls.target);
      } else this.camera.position.lerpVectors(f.fromPos, f.toPos, e);
      this.setFov(f.fromFov + (f.toFov - f.fromFov) * e);
      if (a >= 1) this.flight = null;
    }
    this.controls.update();
    // the light: from where the step says, or over the visitor's left shoulder
    if (this.sunFrom) light.copy(this.sunFrom).normalize();
    else light.set(-0.55, 0.5, 0.75).normalize().applyQuaternion(this.camera.quaternion);
    this.sun.position.copy(light).multiplyScalar(100);
    this.globe.light(light, this.fill);
    this.renderer.render(this.scene, this.camera);
    this.labels.update(this.camera, this.width, this.height, this.insetRight, this.insetBottom);
  }

  /** The point, unless the Earth hides it from the camera. */
  inSight(p: THREE.Vector3): THREE.Vector3 | null {
    const c = this.camera.position;
    tmpV2.subVectors(p, c);
    const far = tmpV2.length();
    tmpV2.divideScalar(far);
    const b = -c.dot(tmpV2);
    const d2 = c.lengthSq() - b * b;
    // the lumpy Earth dips below the smooth one in places
    const r = Math.min(RE, p.length()) * 0.985;
    return b > 0 && d2 < r * r && b - Math.sqrt(r * r - d2) < far ? null : p;
  }
}

const sphA = new THREE.Spherical();
const sphB = new THREE.Spherical();
const tmpV2 = new THREE.Vector3();
const light = new THREE.Vector3();

function makeStars(n: number): THREE.Points {
  // decorative: a seeded random sky, denser towards a tilted band
  let seed = 1234567;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const tilt = new THREE.Matrix4().makeRotationX(1.05).multiply(new THREE.Matrix4().makeRotationZ(0.4));
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const band = rnd() < 0.45;
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const z = band ? (rnd() - 0.5) * 0.35 : u;
    const r = Math.sqrt(1 - z * z);
    v.set(r * Math.cos(th), z, r * Math.sin(th)).applyMatrix4(tilt).multiplyScalar(5000);
    pos.set([v.x, v.y, v.z], i * 3);
    const m = rnd() ** 3;
    size[i] = 0.6 + 2.6 * m;
    const temp = rnd();
    const c = temp < 0.2 ? [1, 0.82, 0.68] : temp < 0.6 ? [0.95, 0.96, 1] : [0.72, 0.82, 1];
    const b = 0.35 + 0.65 * m;
    col.set([c[0]! * b, c[1]! * b, c[2]! * b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: `attribute float size; varying vec3 vColor;
      void main(){ vColor = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * ${Math.min(window.devicePixelRatio, 2).toFixed(2)}; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vColor; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vColor * a, a); }`,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -10;
  // the sky stays centred on the camera
  pts.onBeforeRender = (_r, _s, cam) => pts.position.copy(cam.position);
  return pts;
}
