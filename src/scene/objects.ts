import * as THREE from 'three';
import { M, RE } from './globe';

let round: THREE.Texture | null = null;

/** A plain round dot of constant size on the screen. */
export function marker(color: THREE.ColorRepresentation): THREE.Sprite {
  if (!round) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = 'white';
    g.beginPath();
    g.arc(32, 32, 26, 0, 2 * Math.PI);
    g.fill();
    round = new THREE.CanvasTexture(c);
    round.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: round, color, transparent: true, depthWrite: false, toneMapped: false }));
  s.renderOrder = 5;
  return s;
}

/** One of the two satellites, about one unit long: a low box with sloping sides, solar cells on top. It flies along +x with +y up. */
export function satellite(): THREE.Group {
  const g = new THREE.Group();
  const section = new THREE.Shape([new THREE.Vector2(-0.31, -0.12), new THREE.Vector2(0.31, -0.12), new THREE.Vector2(0.11, 0.12), new THREE.Vector2(-0.11, 0.12)]);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(section, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xcfcbc1, roughness: 0.55, metalness: 0.25 }));
  g.add(body);
  const cells = new THREE.MeshStandardMaterial({ color: 0x3a4657, roughness: 0.35, metalness: 0.4 });
  const slope = Math.atan2(0.24, 0.2);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.012, 0.29), cells);
    p.position.set(0, 0.004, side * 0.217);
    p.rotation.x = side * slope;
    g.add(p);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.012, 0.2), cells);
  top.position.y = 0.126;
  g.add(top);
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.4, metalness: 0.5 }));
  horn.rotation.z = Math.PI / 2;
  horn.position.x = 0.52;
  g.add(horn);
  return g;
}

/** Puts an object at a point of the globe's frame, upright there, pointing along `ahead`. */
export function stand(o: THREE.Object3D, at: THREE.Vector3, ahead: THREE.Vector3): void {
  o.position.copy(at);
  up.copy(at).normalize();
  x.copy(ahead).addScaledVector(up, -ahead.dot(up)).normalize();
  z.crossVectors(x, up);
  o.quaternion.setFromRotationMatrix(basis.makeBasis(x, up, z));
}
const up = new THREE.Vector3();
const x = new THREE.Vector3();
const z = new THREE.Vector3();
const basis = new THREE.Matrix4();

/** A low round heap or lake on the ground, seen from the side. Its height is set with `tall` (metres as drawn). */
export class Heap {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly flat: Float32Array;
  private readonly rise: Float32Array;
  private readonly out: Float32Array;

  constructor(
    readonly radiusKm: number,
    color: THREE.ColorRepresentation,
    { roughness = 1, metalness = 0, level = false } = {},
  ) {
    const rings = 24;
    const around = 72;
    const n = (rings + 1) * around;
    this.flat = new Float32Array(3 * n);
    this.rise = new Float32Array(n);
    this.out = new Float32Array(3 * n);
    const index: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j < around; j++) {
        const k = i * around + j;
        const s = i / rings;
        const a = (s * radiusKm) / 6371;
        const b = (2 * Math.PI * j) / around;
        // the middle is up (+y), and the object is turned to its place
        v.set(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b));
        v.toArray(this.out, 3 * k);
        v.multiplyScalar(RE).toArray(this.flat, 3 * k);
        this.rise[k] = level ? Math.min(1, (1 - s) * 7) ** 0.6 : (0.5 + 0.5 * Math.cos(Math.PI * s)) * (1 + 0.07 * Math.sin(3 * b + 1) * s + 0.05 * Math.sin(7 * b) * s);
        if (i < rings) {
          const [p, q] = [i * around + ((j + 1) % around), (i + 1) * around + ((j + 1) % around)];
          index.push(k, p, k + around, p, q, k + around);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    g.setIndex(index);
    this.object = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    this.tall(1000);
  }

  tall(metres: number): void {
    const p = this.object.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < this.rise.length; k++) {
      const h = (this.rise[k]! * metres + 1500) * M;
      p.setXYZ(k, this.flat[3 * k]! + this.out[3 * k]! * h, this.flat[3 * k + 1]! + this.out[3 * k + 1]! * h, this.flat[3 * k + 2]! + this.out[3 * k + 2]! * h);
    }
    p.needsUpdate = true;
    this.object.geometry.computeVertexNormals();
  }

  /** Turns it to its place on the globe. */
  put(dir: THREE.Vector3): void {
    this.object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}

/** An arrow with a round shaft: from a point, along a direction, so long. */
export class Arrow {
  readonly object = new THREE.Group();
  private readonly shaft: THREE.Mesh;
  private readonly head: THREE.Mesh;

  constructor(color: THREE.ColorRepresentation, private readonly thick = 0.05) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, 1, 16).translate(0, 0.5, 0), m);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(2.6 * thick, 6 * thick, 20).translate(0, 3 * thick, 0), m);
    this.object.add(this.shaft, this.head);
  }

  set(from: THREE.Vector3, dir: THREE.Vector3, length: number): void {
    this.object.visible = length > 0.02;
    if (!this.object.visible) return;
    this.object.position.copy(from);
    this.object.quaternion.setFromUnitVectors(y, tmp.copy(dir).normalize());
    // a short arrow is all head
    const head = Math.min(1, length / (9 * this.thick));
    const body = Math.max(1e-4, length - 6 * this.thick * head);
    this.shaft.scale.set(head, body, head);
    this.head.scale.setScalar(head);
    this.head.position.y = body;
  }
}
const y = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();

/** A kitchen scale with a bag of sugar on it, one unit wide, standing on +y. */
export function kitchenScale(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bab8, roughness: 0.4, metalness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x34383c, roughness: 0.6 });
  const paper = new THREE.MeshStandardMaterial({ map: sugarBag(), roughness: 0.95 });
  const plain = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.95 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], h: number, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(0, h, z);
    g.add(o);
    return o;
  };
  add(new THREE.BoxGeometry(1, 0.16, 0.92), metal, 0.08);
  add(new THREE.BoxGeometry(0.5, 0.09, 0.02), dark, 0.08, 0.465);
  add(new THREE.CylinderGeometry(0.44, 0.4, 0.06, 40), metal, 0.21);
  add(new THREE.BoxGeometry(0.5, 0.66, 0.34), [plain, plain, plain, plain, paper, paper], 0.57);
  const fold = add(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 3), plain, 0.955);
  fold.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  fold.scale.set(0.55, 1, 1);
  return g;
}

function sugarBag(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 200;
  c.height = 264;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6dfd0';
  g.fillRect(0, 0, 200, 264);
  g.fillStyle = '#8b5a3c';
  g.fillRect(0, 78, 200, 104);
  g.fillStyle = '#f1ece0';
  g.textAlign = 'center';
  g.font = '600 40px "IBM Plex Sans", sans-serif';
  g.fillText('SUGAR', 100, 126);
  g.font = '500 34px "IBM Plex Sans", sans-serif';
  g.fillText('1 kg', 100, 166);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
