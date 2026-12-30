import * as THREE from 'three';
import { DEGREE, Grid } from '../physics/harmonics';

/** Scene units for the radius of the Earth, and for one metre. */
export const RE = 10;
export const M = RE / 6371e3;
const RAD = Math.PI / 180;

/** Direction of a place on the globe (longitude 0 on +x, north up). */
export function toward(lat: number, lon: number, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(lat * RAD);
  return out.set(c * Math.cos(lon * RAD), Math.sin(lat * RAD), -c * Math.sin(lon * RAD));
}
/** Latitude and longitude of a direction. */
export const placeOf = (v: THREE.Vector3): [number, number] => [Math.asin(v.y / v.length()) / RAD, Math.atan2(-v.z, v.x) / RAD];

/** Colours for more and less of something, with a neutral middle. */
export interface Palette {
  stops: readonly string[];
}
export const WATER: Palette = { stops: ['#6e4a22', '#a87a45', '#d3b88f', '#e9e6df', '#a3c3cd', '#5590aa', '#24597a'] };
export const HEIGHTS: Palette = { stops: ['#4b4a7d', '#7f7da8', '#bbb9cf', '#e9e6df', '#dfbf98', '#bf8a55', '#8d5326'] };

function strip(p: Palette): THREE.DataTexture {
  const n = 256;
  const px = new Uint8Array(4 * n);
  const c = p.stops.map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * (c.length - 1);
    const k = Math.min(c.length - 2, Math.floor(x));
    for (let j = 0; j < 3; j++) px[4 * i + j] = Math.round(c[k]![j]! + (x - k) * (c[k + 1]![j]! - c[k]![j]!));
    px[4 * i + 3] = 255;
  }
  const t = new THREE.DataTexture(px, n, 1, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const grid = new Grid();
const ALL = new Float64Array(DEGREE + 1).fill(1);

/** A field on the globe, as a picture the graphics card can blend. */
class Layer {
  readonly values = new Float32Array(grid.rows * grid.cols);
  private readonly half = new Uint16Array(grid.rows * grid.cols);
  readonly texture = new THREE.DataTexture(this.half, grid.cols, grid.rows, THREE.RedFormat, THREE.HalfFloatType);

  constructor() {
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
  }

  fill(field: ArrayLike<number>, weight: ArrayLike<number> = ALL): void {
    grid.fill(field, weight, this.values);
    this.send();
  }

  clear(): void {
    this.values.fill(0);
    this.send();
  }

  send(): void {
    for (let i = 0; i < this.values.length; i++) this.half[i] = THREE.DataUtils.toHalfFloat(this.values[i]!);
    this.texture.needsUpdate = true;
  }
}

/** The Earth: a photograph with a sharp shore, or a map of numbers in colour, smooth or lumpy. */
export class Globe {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly air: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly rows = grid.rows;
  private readonly cols = grid.cols + 1;
  private readonly dirs: Float32Array;
  readonly a = new Layer();
  readonly b = new Layer();
  private readonly palettes = new Map<Palette, THREE.DataTexture>();
  /** the lumps as drawn: metres and how many times too tall */
  private tall = 0;

  constructor(land: THREE.Texture, shore: THREE.Texture) {
    const { rows, cols } = this;
    const n = rows * cols;
    this.dirs = new Float32Array(3 * n);
    const uv = new Float32Array(2 * n);
    const index: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const k = i * cols + j;
        toward(90 - (180 * i) / (rows - 1), -180 + (360 * j) / (cols - 1), v).toArray(this.dirs, 3 * k);
        uv.set([j / (cols - 1), 1 - i / (rows - 1)], 2 * k);
        if (i < rows - 1 && j < cols - 1) index.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.dirs.map((x) => x * RE), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.dirs.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: {
          land: { value: land },
          shore: { value: shore },
          mapA: { value: this.a.texture },
          mapB: { value: this.b.texture },
          palette: { value: null },
          mixAB: { value: 0 },
          range: { value: 1 },
          data: { value: 0 },
          sunDir: { value: new THREE.Vector3(1, 0, 0) },
          fill: { value: 0.35 },
          ringAt: { value: new THREE.Vector3(1, 0, 0) },
          ring: { value: 0 },
          dim: { value: 0 },
          grid: { value: new THREE.Vector2(grid.cols, grid.rows) },
        },
        vertexShader: GLOBE_VS,
        fragmentShader: GLOBE_FS,
      }),
    );
    this.mesh.frustumCulled = false;
    this.air = new THREE.Mesh(
      new THREE.SphereGeometry(RE * 1.03, 96, 64),
      new THREE.ShaderMaterial({
        uniforms: { sunDir: this.mesh.material.uniforms.sunDir!, strength: { value: 1 } },
        vertexShader: AIR_VS,
        fragmentShader: AIR_FS,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.object.add(this.mesh, this.air);
  }

  private u(name: string): THREE.IUniform {
    return this.mesh.material.uniforms[name]!;
  }

  /** The direction of the light, in the scene, and how much of it reaches the far side. */
  light(dir: THREE.Vector3, fill: number): void {
    (this.u('sunDir').value as THREE.Vector3).copy(dir).normalize();
    this.u('fill').value = fill;
  }

  /** Shows the photograph (0), the map of numbers (1) or something between. */
  setData(share: number, palette?: Palette, range?: number): void {
    this.u('data').value = share;
    if (range) this.u('range').value = range;
    if (palette) {
      if (!this.palettes.has(palette)) this.palettes.set(palette, strip(palette));
      this.u('palette').value = this.palettes.get(palette);
    }
    this.air.material.uniforms.strength!.value = 1 - 0.75 * share;
    this.air.visible = this.tall === 0;
  }

  set mix(x: number) {
    this.u('mixAB').value = x;
  }

  /** Greys the map out a little, where there is no measurement. */
  set dim(x: number) {
    this.u('dim').value = x;
  }

  /** Draws a circle on the ground; radius 0 takes it away. */
  ring(lat = 0, lon = 0, radiusKm = 0): void {
    toward(lat, lon, this.u('ringAt').value as THREE.Vector3);
    this.u('ring').value = radiusKm / 6371;
  }

  /** Raises the ground by the numbers of layer A, in metres, so many times too tall; 0 for a smooth ball. */
  raise(times: number): void {
    if (!times && !this.tall) return;
    this.tall = times;
    const { rows, cols, dirs } = this;
    const position = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const normal = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const p = position.array as Float32Array;
    const z = this.a.values;
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const k = 3 * (i * cols + j);
        const r = RE + z[i * (cols - 1) + (j % (cols - 1))]! * M * times;
        p[k] = dirs[k]! * r;
        p[k + 1] = dirs[k + 1]! * r;
        p[k + 2] = dirs[k + 2]! * r;
      }
    if (times) {
      // the normal from the neighbours to the north, south, east and west
      const q = normal.array as Float32Array;
      for (let i = 0; i < rows; i++)
        for (let j = 0; j < cols; j++) {
          const k = 3 * (i * cols + j);
          if (i === 0 || i === rows - 1) {
            q.set(dirs.subarray(k, k + 3), k);
            continue;
          }
          const [n, s] = [k - 3 * cols, k + 3 * cols];
          const e = 3 * (i * cols + ((j + 1) % (cols - 1)));
          const w = 3 * (i * cols + ((j + cols - 2) % (cols - 1)));
          const [ax, ay, az] = [p[e]! - p[w]!, p[e + 1]! - p[w + 1]!, p[e + 2]! - p[w + 2]!];
          const [bx, by, bz] = [p[n]! - p[s]!, p[n + 1]! - p[s + 1]!, p[n + 2]! - p[s + 2]!];
          const [x, y, c] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
          const d = Math.hypot(x, y, c) || 1;
          q[k] = x / d;
          q[k + 1] = y / d;
          q[k + 2] = c / d;
        }
    } else (normal.array as Float32Array).set(dirs);
    position.needsUpdate = normal.needsUpdate = true;
    this.air.visible = times === 0;
  }

  /** The drawn surface at a place, `above` metres over it, in the scene. */
  point(lat: number, lon: number, above = 0, out = new THREE.Vector3()): THREE.Vector3 {
    let r = RE + above * M;
    if (this.tall) {
      const [y, x] = [((90 - lat) / 180) * (this.rows - 1), (((lon + 540) % 360) / 360) * (this.cols - 1)];
      const [i, j] = [Math.min(this.rows - 2, Math.floor(y)), Math.floor(x) % (this.cols - 1)];
      const at = (a: number, b: number) => this.a.values[a * (this.cols - 1) + (b % (this.cols - 1))]!;
      const [f, g] = [y - i, x - Math.floor(x)];
      r += ((1 - f) * ((1 - g) * at(i, j) + g * at(i, j + 1)) + f * ((1 - g) * at(i + 1, j) + g * at(i + 1, j + 1))) * M * this.tall;
    }
    return toward(lat, lon, out).multiplyScalar(r).applyQuaternion(this.object.quaternion);
  }
}

const GLOBE_VS = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vDir;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;

const GLOBE_FS = /* glsl */ `
uniform sampler2D land;
uniform sampler2D shore;
uniform sampler2D mapA;
uniform sampler2D mapB;
uniform sampler2D palette;
uniform float mixAB;
uniform float range;
uniform float data;
uniform vec3 sunDir;
uniform float fill;
uniform vec3 ringAt;
uniform float ring;
uniform float dim;
uniform vec2 grid;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vDir;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  float ndl = dot(normalize(vNormalW), sunDir);
  // kilometres from the shore, positive inland
  float km = (texture2D(shore, vUv).r * 2.0 - 1.0) * 254.0;
  float edge = max(fwidth(km), 0.5);
  float inland = smoothstep(-0.7 * edge, 0.7 * edge, km);
  vec3 ground = pow(texture2D(land, vUv).rgb, vec3(0.78)) * 1.05;
  vec3 sea = mix(vec3(0.018, 0.056, 0.105), vec3(0.024, 0.075, 0.125), exp(min(km, 0.0) / 90.0));
  vec3 photo = mix(sea, ground, inland);
  float day = max(ndl, 0.0);
  photo *= mix(1.3 * day * smoothstep(-0.12, 0.2, ndl) + 0.02, 0.45 + 0.8 * day, fill);
  photo = toneMapping(photo);

  vec3 col = photo;
  if (data > 0.0) {
    vec2 at = vec2(vUv.x + 0.5 / grid.x, ((1.0 - vUv.y) * (grid.y - 1.0) + 0.5) / grid.y);
    float value = mix(texture2D(mapA, at).r, texture2D(mapB, at).r, mixAB);
    vec3 tint = texture2D(palette, vec2(clamp(0.5 + 0.5 * value / range, 0.002, 0.998), 0.5)).rgb;
    tint = mix(tint, vec3(0.30), 0.55 * dim);
    float line = 1.0 - smoothstep(0.6 * edge, 1.7 * edge, abs(km));
    tint = mix(tint, vec3(0.045), 0.62 * line);
    tint *= 0.50 + 0.56 * smoothstep(-0.5, 0.95, ndl);
    col = mix(photo, tint, data);
  }
  if (ring > 0.0) {
    float off = acos(clamp(dot(normalize(vDir), ringAt), -1.0, 1.0)) - ring;
    float w = fwidth(off);
    float circle = 1.0 - smoothstep(1.1 * w, 2.1 * w, abs(off));
    float halo = 1.0 - smoothstep(2.1 * w, 3.6 * w, abs(off));
    col = mix(col, vec3(0.03), 0.5 * halo);
    col = mix(col, vec3(0.93, 0.90, 0.84), circle);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const AIR_VS = /* glsl */ `
varying vec3 vAt;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vAt = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;

const AIR_FS = /* glsl */ `
uniform vec3 sunDir;
uniform float strength;
varying vec3 vAt;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  // thinner and thinner with the height at which the line of sight passes the ground
  vec3 along = normalize(vAt - cameraPosition);
  vec3 near = cameraPosition - along * dot(cameraPosition, along);
  float height = max(length(near) - ${RE.toFixed(1)}, 0.0);
  float air = exp(-height / 0.075) - 0.018;
  float lit = 0.25 + 0.75 * smoothstep(-0.4, 0.5, dot(normalize(near), sunDir));
  gl_FragColor = vec4(vec3(0.20, 0.36, 0.52) * max(air, 0.0) * lit * strength, 1.0);
}`;
