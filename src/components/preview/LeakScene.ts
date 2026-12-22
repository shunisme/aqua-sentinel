import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LeakSimulation, LeakSize, POST_TRAVEL_S, TRAY_MAX } from './leakSimulation';

/**
 * The under-sink prototype as a cutaway: a copper riser with a leaking joint,
 * a drip tray with the water sensor in it, the ESP32 on the back wall and a
 * tablet showing the dashboard. One unit is about 10 cm.
 */

export type ViewName = 'all' | 'joint' | 'sensor' | 'board' | 'dashboard';
export type LabelName = 'joint' | 'sensor' | 'board' | 'dashboard';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const VIEWS: Record<ViewName, { from: THREE.Vector3; at: THREE.Vector3 }> = {
  all: { from: V(6.6, 6.5, 16.4), at: V(0.25, 3.4, 0) },
  joint: { from: V(3.2, 3.9, 5.2), at: V(0.7, 2.7, 0) },
  sensor: { from: V(3.4, 3.1, 4.9), at: V(1.6, 0.35, 0.4) },
  board: { from: V(3.6, 3.1, 4.2), at: V(2.75, 2.45, -1.6) },
  dashboard: { from: V(3.4, 6.7, 6.2), at: V(2.5, 6.0, 0) },
};

const JOINT = V(0.6, 3.1, -0.4);
const GRAVITY = 14;
const TRAY = { x: 0.35, z: 0.1, w: 5.6, d: 3, h: 0.5, y: 0.1 };
const SENSOR = V(2.05, 0.2, 0.55);
const BOARD = V(2.9, 2.75, -1.78);

const JET: Record<LeakSize, { v: THREE.Vector3; radius: number; rate: number }> = {
  drip: { v: V(0.12, 0, 0.75), radius: 0, rate: 5 },
  steady: { v: V(0.42, 0.5, 1.15), radius: 0.07, rate: 60 },
  burst: { v: V(0.5, 1.1, 1.6), radius: 0.1, rate: 190 },
};

const WATER_Y0 = TRAY.y + 0.05;
const waterY = (volume: number) => WATER_Y0 + 0.02 + (volume / TRAY_MAX) * 0.3;

function fallTime(v: THREE.Vector3) {
  const drop = JOINT.y - WATER_Y0 - 0.1;
  return (v.y + Math.sqrt(v.y * v.y + 2 * GRAVITY * drop)) / GRAVITY;
}
const jetStart = JOINT.clone().add(V(0.03, 0, 0.17));
const jetPoint = (v: THREE.Vector3, t: number) =>
  V(jetStart.x + v.x * t, jetStart.y + v.y * t - 0.5 * GRAVITY * t * t, jetStart.z + v.z * t);

class PathCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private f: (u: number) => THREE.Vector3) {
    super();
  }
  getPoint(u: number) {
    return this.f(u);
  }
}

/** Straight runs joined by rounded elbows, the way pipe is laid. */
function pipePath(points: THREE.Vector3[], bend: number) {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const a = p.clone().add(points[i - 1].clone().sub(p).setLength(bend));
    const b = p.clone().add(points[i + 1].clone().sub(p).setLength(bend));
    path.add(new THREE.LineCurve3(from, a));
    path.add(new THREE.QuadraticBezierCurve3(a, p, b));
    from = b;
  }
  path.add(new THREE.LineCurve3(from, points[points.length - 1]));
  return path;
}

interface Drop {
  p: THREE.Vector3;
  v: THREE.Vector3;
  size: number;
  alive: boolean;
  splash: boolean;
}

const MAX_DROPS = 420;
const BEADS = 90;

export class LeakScene {
  readonly ready = true;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private controls: OrbitControls;
  private disposables: Array<{ dispose(): void }> = [];

  private jets = {} as Record<LeakSize, THREE.Mesh | null>;
  private jetUniforms = { uTime: { value: 0 }, uHead: { value: 0 }, uTail: { value: 0 } };
  private drops: Drop[] = [];
  private dropMesh!: THREE.InstancedMesh;
  private dropDebt = 0;
  private water!: THREE.Mesh;
  private waterUniforms = {
    uTime: { value: 0 },
    uImpact: { value: new THREE.Vector2(1, 0.5) },
    uRadius: { value: 0 },
    uAgitation: { value: 0 },
  };
  private pipeMaterial!: THREE.MeshPhysicalMaterial;
  private supply!: THREE.CurvePath<THREE.Vector3>;
  private beads!: THREE.InstancedMesh;
  private beadPhase = 0;
  private valveHandle = new THREE.Group();
  private led!: THREE.MeshStandardMaterial;
  private ledLight = new THREE.PointLight('#4aa8ff', 0, 2.4);
  private signal!: THREE.InstancedMesh;
  private signalCurve!: THREE.CatmullRomCurve3;
  private screenCanvas = document.createElement('canvas');
  private screenTexture!: THREE.CanvasTexture;
  private screenKey = '';
  private tween: { from: THREE.Vector3; at: THREE.Vector3; t: number; from0: THREE.Vector3; at0: THREE.Vector3 } | null = null;
  private wasLeaking = false;
  private narrow = false;
  private view: ViewName = 'all';
  xray = false;

  private anchors: Record<LabelName, THREE.Vector3> = {
    joint: JOINT.clone().add(V(-0.15, 0.05, 0.1)),
    sensor: SENSOR.clone().add(V(0.35, 0.1, 0.3)),
    board: BOARD.clone().add(V(0.4, 0.5, 0.1)),
    dashboard: V(3.35, 6.5, 0.1),
  };

  constructor(private host: HTMLElement, private sim: LeakSimulation) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const el = this.renderer.domElement;
    el.style.display = 'block';
    el.setAttribute('aria-hidden', 'true');
    host.appendChild(el);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.disposables.push(env);

    this.controls = new OrbitControls(this.camera, el);
    this.controls.enablePan = false;
    this.controls.enableZoom = false; // the page keeps the wheel
    this.controls.enableDamping = true;
    this.controls.minPolarAngle = 0.7;
    this.controls.maxPolarAngle = 1.62;
    this.controls.minAzimuthAngle = -0.35;
    this.controls.maxAzimuthAngle = 1.15;
    this.controls.rotateSpeed = 0.6;
    el.style.touchAction = 'pan-y'; // a vertical swipe still scrolls on phones
    this.controls.addEventListener('start', () => (this.tween = null));

    this.buildLights();
    this.buildCabinet();
    this.buildSink();
    this.buildPipes();
    this.buildTray();
    this.buildElectronics();
    this.buildDashboard();
    this.buildWater();

    this.resize();
    this.camera.position.copy(this.viewPose('all').from);
    this.controls.target.copy(this.viewPose('all').at);
    this.controls.update();
  }

  /* ---------- helpers ---------- */

  private add<T extends THREE.Mesh>(mesh: T, cast = true, receive = true, parent: THREE.Object3D = this.scene) {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  private box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, r = 0.03, parent?: THREE.Object3D) {
    const radius = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), mat);
    mesh.position.set(x, y, z);
    return this.add(mesh, true, true, parent);
  }

  private cylinder(r1: number, r2: number, h: number, mat: THREE.Material, p: THREE.Vector3, segments = 40, parent?: THREE.Object3D) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, segments), mat);
    mesh.position.copy(p);
    return this.add(mesh, true, true, parent);
  }

  private tube(path: THREE.Curve<THREE.Vector3>, radius: number, mat: THREE.Material, segments = 90, sides = 20) {
    return this.add(new THREE.Mesh(new THREE.TubeGeometry(path, segments, radius, sides), mat));
  }

  /* ---------- the set ---------- */

  private buildLights() {
    const key = new THREE.DirectionalLight('#fff6ea', 2.5);
    key.position.set(5, 10, 9);
    key.target.position.set(0, 2, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 8, bottom: -5, near: 1, far: 30 });
    this.scene.add(key, key.target);
    const fill = new THREE.DirectionalLight('#cfe6f2', 0.7);
    fill.position.set(-6, 4, 8);
    this.scene.add(fill);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.16 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.62;
    this.add(floor, false, true);
  }

  private buildCabinet() {
    const panel = new THREE.MeshStandardMaterial({ color: '#d3dcdc', roughness: 0.75 });
    const inside = new THREE.MeshStandardMaterial({ color: '#a9b9bb', roughness: 0.85 });
    const counter = new THREE.MeshStandardMaterial({ color: '#39444a', roughness: 0.42 });

    this.box(8.4, 0.16, 4.2, panel, 0, 0, 0); // base
    this.box(8, 0.5, 3.6, inside, 0, -0.33, -0.15); // plinth
    this.box(0.16, 5, 4.2, panel, -4.12, 2.5, 0); // left side
    this.box(8.4, 5, 0.12, inside, 0, 2.5, -2.04); // back
    this.cylinder(0.07, 0.07, 5, new THREE.MeshStandardMaterial({ color: '#8d979b', metalness: 0.9, roughness: 0.35 }), V(4.05, 2.5, 1.85));

    // Counter, built around the basin opening (x -3..0.0, z -1.2..1.3)
    const y = 5.12;
    const h = 0.24;
    this.box(1.3, h, 4.4, counter, -3.6, y, 0.05);
    this.box(4.35, h, 4.4, counter, 2.13, y, 0.05);
    this.box(3.2, h, 0.92, counter, -1.45, y, -1.69);
    this.box(3.2, h, 0.9, counter, -1.45, y, 1.8);

    // Tiled splashback
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#b9c4c4';
    g.fillRect(0, 0, 1024, 256);
    const tones = ['#e9efed', '#e4ebea', '#edf1ef', '#e1e9e8'];
    for (let row = 0; row < 4; row++) {
      for (let col = -1; col < 11; col++) {
        g.fillStyle = tones[(row * 7 + col * 3 + 40) % 4];
        g.fillRect(col * 102.4 + (row % 2) * 51.2 + 2, row * 64 + 2, 98.4, 60);
      }
    }
    const tiles = new THREE.CanvasTexture(c);
    tiles.colorSpace = THREE.SRGBColorSpace;
    tiles.anisotropy = 8;
    this.disposables.push(tiles);
    const splash = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 2.3, 0.12),
      new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.28 })
    );
    splash.position.set(0, 6.39, -2.04);
    this.add(splash);
  }

  private buildSink() {
    const steel = new THREE.MeshStandardMaterial({ color: '#c3cbce', metalness: 0.95, roughness: 0.28, side: THREE.DoubleSide });
    const chrome = new THREE.MeshStandardMaterial({ color: '#e6eaec', metalness: 1, roughness: 0.12 });
    const pvc = new THREE.MeshStandardMaterial({ color: '#f3f4f1', roughness: 0.45 });

    const cx = -1.45;
    const cz = 0.05;
    this.box(3, 0.05, 2.5, steel, cx, 4.0, cz);
    this.box(0.05, 1.22, 2.5, steel, cx - 1.5, 4.62, cz);
    this.box(0.05, 1.22, 2.5, steel, cx + 1.5, 4.62, cz);
    this.box(3, 1.22, 0.05, steel, cx, 4.62, cz - 1.27);
    this.box(3, 1.22, 0.05, steel, cx, 4.62, cz + 1.27);
    this.box(3.14, 0.03, 0.12, steel, cx, 5.25, cz + 1.32);
    this.box(3.14, 0.03, 0.12, steel, cx, 5.25, cz - 1.32);
    this.box(0.12, 0.03, 2.7, steel, cx - 1.55, 5.25, cz);
    this.box(0.12, 0.03, 2.7, steel, cx + 1.55, 5.25, cz);

    // Tap: a swan neck over the basin
    this.cylinder(0.2, 0.24, 0.14, chrome, V(cx, 5.31, -1.55));
    const neck = new THREE.CatmullRomCurve3([
      V(cx, 5.3, -1.55), V(cx, 6.5, -1.55), V(cx, 7.15, -1.3), V(cx, 7.35, -0.75), V(cx, 7.1, -0.25), V(cx, 6.65, -0.12),
    ]);
    this.tube(neck, 0.105, chrome, 70);
    this.box(0.62, 0.09, 0.12, chrome, cx + 0.36, 5.62, -1.55, 0.04);

    // Waste and trap
    this.cylinder(0.3, 0.3, 0.18, pvc, V(cx, 3.9, cz));
    this.tube(pipePath([V(cx, 3.9, cz), V(cx, 1.75, cz), V(cx - 0.95, 1.75, cz), V(cx - 0.95, 2.7, cz), V(cx - 0.95, 2.7, -2)], 0.42), 0.2, pvc, 160);
    [V(cx, 3.35, cz), V(cx, 2.35, cz), V(cx - 0.95, 2.3, cz)].forEach((p) => this.cylinder(0.27, 0.27, 0.26, pvc, p, 12));
  }

  private buildPipes() {
    this.pipeMaterial = new THREE.MeshPhysicalMaterial({
      color: '#c4703f', metalness: 1, roughness: 0.24, transparent: true, opacity: 1, clearcoat: 0.2,
    });
    const brass = new THREE.MeshStandardMaterial({ color: '#cda24f', metalness: 1, roughness: 0.3 });
    const red = new THREE.MeshStandardMaterial({ color: '#b3372a', roughness: 0.45 });

    this.supply = pipePath([V(JOINT.x, 1.25, -2), V(JOINT.x, 1.25, JOINT.z), V(JOINT.x, 4.55, JOINT.z), V(JOINT.x - 0.9, 4.55, -1.55), V(-1.35, 4.62, -1.55), V(-1.45, 5.2, -1.55)], 0.32);
    this.tube(this.supply, 0.14, this.pipeMaterial, 260, 28);
    const flange = this.cylinder(0.3, 0.3, 0.06, brass, V(JOINT.x, 1.25, -1.95));
    flange.rotation.x = Math.PI / 2;

    // Leaking compression joint
    this.cylinder(0.215, 0.215, 0.2, brass, JOINT.clone().add(V(0, 0.17, 0)), 6);
    this.cylinder(0.17, 0.17, 0.2, brass, JOINT.clone());
    this.cylinder(0.215, 0.215, 0.2, brass, JOINT.clone().add(V(0, -0.17, 0)), 6);

    // Shut-off valve
    const vy = 2.05;
    this.cylinder(0.21, 0.21, 0.46, brass, V(JOINT.x, vy, JOINT.z), 8);
    const stem = this.cylinder(0.06, 0.06, 0.3, brass, V(JOINT.x - 0.3, vy, JOINT.z));
    stem.rotation.z = Math.PI / 2;
    this.valveHandle.position.set(JOINT.x - 0.46, vy, JOINT.z);
    this.box(0.07, 0.84, 0.15, red, 0, 0.2, 0, 0.03, this.valveHandle);
    this.scene.add(this.valveHandle);

    // Water inside the pipe, shown when the pipe is see-through
    this.beads = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.085, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#2f9bc6', roughness: 0.15, emissive: '#0d5f86', emissiveIntensity: 0.35 }),
      BEADS
    );
    this.beads.frustumCulled = false;
    this.beads.visible = false;
    this.scene.add(this.beads);
  }

  private buildTray() {
    const mat = new THREE.MeshStandardMaterial({ color: '#f6f8f7', roughness: 0.5 });
    const { x, z, w, d, h, y } = TRAY;
    this.box(w, 0.05, d, mat, x, y, z);
    this.box(w, h, 0.07, mat, x, y + h / 2, z - d / 2);
    this.box(w, h * 0.72, 0.07, mat, x, y + h * 0.36, z + d / 2);
    this.box(0.07, h, d, mat, x - w / 2, y + h / 2, z);
    this.box(0.07, h, d, mat, x + w / 2, y + h / 2, z);
  }

  private wire(points: THREE.Vector3[], color: string) {
    this.tube(
      new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.4),
      0.024,
      new THREE.MeshStandardMaterial({ color, roughness: 0.55 }),
      80,
      8
    );
  }

  private buildElectronics() {
    // Sensor pad: red board with interleaved traces
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 384;
    const g = c.getContext('2d')!;
    g.fillStyle = '#a3261f';
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = '#e8dcc0';
    g.fillRect(24, 24, 380, 16);
    g.fillRect(24, 344, 380, 16);
    for (let i = 0; i < 12; i++) g.fillRect(28 + i * 32, i % 2 ? 24 : 72, 13, 288);
    g.fillRect(400, 100, 76, 26);
    g.fillRect(400, 250, 76, 26);
    g.fillRect(398, 24, 14, 100);
    g.fillRect(398, 252, 14, 108);
    const padMap = new THREE.CanvasTexture(c);
    padMap.colorSpace = THREE.SRGBColorSpace;
    padMap.anisotropy = 8;
    this.disposables.push(padMap);
    const redPcb = new THREE.MeshStandardMaterial({ color: '#8f211b', roughness: 0.5 });
    const top = new THREE.MeshStandardMaterial({ map: padMap, roughness: 0.38, metalness: 0.1 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.9), [redPcb, redPcb, top, redPcb, redPcb, redPcb]);
    pad.position.copy(SENSOR);
    pad.rotation.y = -0.08;
    this.add(pad);

    const metal = new THREE.MeshStandardMaterial({ color: '#c9ced0', metalness: 0.9, roughness: 0.35 });
    const black = new THREE.MeshStandardMaterial({ color: '#15181a', roughness: 0.5 });
    const gold = new THREE.MeshStandardMaterial({ color: '#d8b25a', metalness: 1, roughness: 0.3 });

    // ESP32 DevKit on the back wall
    const b = new THREE.Group();
    b.position.copy(BOARD);
    this.scene.add(b);
    const plate = new THREE.MeshStandardMaterial({ color: '#f3f5f4', roughness: 0.6 });
    this.box(1.7, 3, 0.08, plate, 0, -0.35, -0.16, 0.04, b);
    this.box(1.02, 1.95, 0.06, black, 0, 0.1, 0, 0.03, b);
    this.box(0.66, 0.78, 0.1, metal, 0, 0.42, 0.07, 0.02, b);
    this.box(0.66, 0.22, 0.03, new THREE.MeshStandardMaterial({ color: '#2b3033', roughness: 0.6 }), 0, 0.95, 0.045, 0.01, b);
    for (let i = 0; i < 5; i++) this.box(0.08, 0.13, 0.012, gold, -0.24 + i * 0.12, 0.95, 0.065, 0.002, b);
    this.box(0.32, 0.22, 0.14, metal, 0, -0.84, 0.08, 0.03, b); // USB
    this.box(0.12, 0.1, 0.05, metal, -0.3, -0.76, 0.05, 0.01, b);
    this.box(0.12, 0.1, 0.05, metal, 0.3, -0.76, 0.05, 0.01, b);
    this.box(0.24, 0.24, 0.04, new THREE.MeshStandardMaterial({ color: '#24292c', roughness: 0.4 }), 0.05, -0.32, 0.05, 0.01, b);
    const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.045, 0.16), gold, 30);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 30; i++) pins.setMatrixAt(i, m.makeTranslation(i < 15 ? -0.45 : 0.45, 0.88 - (i % 15) * 0.115, 0.08));
    b.add(pins);
    this.led = new THREE.MeshStandardMaterial({ color: '#33414a', emissive: '#3da2ff', emissiveIntensity: 0 });
    this.box(0.1, 0.07, 0.05, this.led, -0.24, -0.32, 0.05, 0.01, b);
    this.ledLight.position.set(BOARD.x - 0.24, BOARD.y - 0.32, BOARD.z + 0.35);
    this.scene.add(this.ledLight);

    // LM393 comparator board below it
    const bluePcb = new THREE.MeshStandardMaterial({ color: '#1d4f7c', roughness: 0.5 });
    this.box(0.62, 0.5, 0.05, bluePcb, 0, -1.4, 0, 0.02, b);
    this.box(0.2, 0.2, 0.14, new THREE.MeshStandardMaterial({ color: '#2f7fc0', roughness: 0.4 }), -0.13, -1.37, 0.08, 0.02, b);
    this.box(0.18, 0.13, 0.05, black, 0.15, -1.4, 0.05, 0.01, b);

    // Sensor pad to comparator
    const lm = BOARD.clone().add(V(0, -1.62, 0.06));
    [-0.08, 0.08].forEach((o, i) =>
      this.wire(
        [SENSOR.clone().add(V(0.52, 0.04, o * 1.8)), SENSOR.clone().add(V(0.8, 0.22, o)), V(3.32 + o, 0.68, 0.1), V(3.42 + o, 0.62, -0.8), lm.clone().add(V(o + 0.12, -0.12, 0.2)), lm.clone().add(V(o, 0.02, 0.02))],
        i ? '#22282b' : '#8b969a'
      )
    );
    // Comparator to ESP32: VCC, GND, DO, AO
    const hues = ['#c0392b', '#22282b', '#e0b21c', '#2e8b57'];
    const targets = [V(-0.45, 0.88, 0.14), V(-0.45, -0.5, 0.14), V(-0.45, 0.08, 0.14), V(-0.45, 0.42, 0.14)];
    hues.forEach((color, i) => {
      const from = BOARD.clone().add(V(-0.12 + i * 0.08, -1.16, 0.05));
      const to = BOARD.clone().add(targets[i]);
      const out = -0.72 - i * 0.05;
      this.wire([from, from.clone().add(V(-0.05, 0.12, 0.12)), BOARD.clone().add(V(out + 0.12, -0.92, 0.16)), BOARD.clone().add(V(out, targets[i].y - 0.25, 0.2)), to.clone().add(V(-0.12, 0, 0.1)), to], color);
    });
  }

  private buildDashboard() {
    const shell = new THREE.MeshStandardMaterial({ color: '#1c2124', roughness: 0.35, metalness: 0.4 });
    const g = new THREE.Group();
    g.position.set(2.45, 6.12, 0.1);
    g.rotation.set(-0.16, 0.16, 0);
    this.scene.add(g);
    this.box(2.6, 1.78, 0.1, shell, 0, 0, 0, 0.05, g);
    this.screenCanvas.width = 960;
    this.screenCanvas.height = 640;
    this.screenTexture = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTexture.colorSpace = THREE.SRGBColorSpace;
    this.screenTexture.anisotropy = 8;
    this.disposables.push(this.screenTexture);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.42, 1.613),
      new THREE.MeshBasicMaterial({ map: this.screenTexture, toneMapped: false })
    );
    screen.position.z = 0.056;
    g.add(screen);
    const leg = this.box(1.2, 1.5, 0.05, shell, 0, -0.18, -0.36, 0.02, g);
    leg.rotation.x = 0.42;

    // The post travelling from the board to the dashboard
    this.signalCurve = new THREE.CatmullRomCurve3([BOARD.clone().add(V(0.1, 1, 0.2)), V(3.9, 4.3, 0.6), V(4.55, 5.1, 2.1), V(4.1, 6, 1.6), V(3.3, 6.2, 0.35)]);
    this.signal = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 12, 10), new THREE.MeshBasicMaterial({ color: '#0b6b8f', toneMapped: false }), 22);
    this.signal.frustumCulled = false;
    this.signal.visible = false;
    this.scene.add(this.signal);
  }

  private buildWater() {
    // Jet
    (Object.keys(JET) as LeakSize[]).forEach((size) => {
      const { v, radius } = JET[size];
      if (!radius) {
        this.jets[size] = null;
        return;
      }
      const T = fallTime(v);
      const mat = new THREE.ShaderMaterial({
        uniforms: this.jetUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          uniform float uTime; varying float vU; varying float vA; varying vec3 vN; varying vec3 vE;
          void main(){
            vU = uv.x; vA = uv.y;
            float w = sin(uv.x*46. - uTime*26. + uv.y*6.283)*.16 + sin(uv.x*23. - uTime*19.)*.14;
            vec3 p = position + normal * ${radius.toFixed(3)} * w * smoothstep(.02,.3,uv.x);
            vec4 mv = modelViewMatrix*vec4(p,1.); vN = normalize(normalMatrix*normal); vE = normalize(-mv.xyz);
            gl_Position = projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime,uHead,uTail; varying float vU; varying float vA; varying vec3 vN; varying vec3 vE;
          void main(){
            if(vU>uHead||vU<uTail) discard;
            float f = pow(1.-abs(dot(vN,vE)),1.6);
            float s = sin(vU*34.-uTime*24.+sin(vA*12.566)*1.3)*.5+.5;
            vec3 c = mix(vec3(.10,.42,.60), vec3(.93,.98,1.), clamp(f*.75+s*s*.34,0.,1.));
            gl_FragColor = vec4(c, .62+f*.3);
            #include <colorspace_fragment>
          }`,
      });
      const jet = new THREE.Mesh(new THREE.TubeGeometry(new PathCurve((u) => jetPoint(v, u * T)), 60, radius, 14), mat);
      jet.visible = false;
      jet.renderOrder = 3;
      this.scene.add(jet);
      this.jets[size] = jet;
    });

    // Drops and splashes
    this.dropMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshPhysicalMaterial({ color: '#5bb4d8', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.85, clearcoat: 1 }),
      MAX_DROPS
    );
    this.dropMesh.frustumCulled = false;
    this.dropMesh.renderOrder = 4;
    this.scene.add(this.dropMesh);
    for (let i = 0; i < MAX_DROPS; i++) this.drops.push({ p: V(0, 0, 0), v: V(0, 0, 0), size: 0, alive: false, splash: false });

    // Standing water: a puddle that spreads from the impact, then fills the tray
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#0f7aa8', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.7, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.8,
    });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.waterUniforms);
      const wave = `
        uniform float uTime,uRadius,uAgitation; uniform vec2 uImpact;
        float waterH(vec2 p){
          float d = distance(p,uImpact);
          return uAgitation*.020*sin(d*15.-uTime*11.)*exp(-d*.9)
            + .0035*sin(p.x*4.1+uTime*1.3)*sin(p.y*5.3-uTime*1.1);
        }`;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${wave}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 wp=(modelMatrix*vec4(position,1.)).xyz; transformed.y+=waterH(wp.xz); vWP=wp;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${wave}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 q = vWP.xz-uImpact; float a = atan(q.y,q.x);
          float edge = uRadius*(1.+.07*sin(a*3.+.6)+.05*sin(a*5.+2.)+.03*sin(a*8.));
          float rim = edge-length(q);
          if(rim<0.) discard;
          diffuseColor.a *= .55+.45*smoothstep(0.,.25,rim);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72,.9,.97), (1.-smoothstep(0.,.07,rim))*.7);
          float crest = waterH(vWP.xz)*28.; diffuseColor.rgb += vec3(.5,.62,.68)*max(crest,0.)*.55;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float e=.02; vec2 gd = vec2(waterH(vWP.xz+vec2(e,0.))-waterH(vWP.xz-vec2(e,0.)), waterH(vWP.xz+vec2(0.,e))-waterH(vWP.xz-vec2(0.,e)))/(2.*e);
          normal = normalize((viewMatrix*vec4(normalize(vec3(-gd.x,1.,-gd.y)),0.)).xyz);`);
    };
    const geo = new THREE.PlaneGeometry(TRAY.w - 0.08, TRAY.d - 0.08, 90, 50);
    geo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(geo, mat);
    this.water.position.set(TRAY.x, WATER_Y0, TRAY.z);
    this.water.renderOrder = 2;
    this.water.visible = false;
    this.water.receiveShadow = true;
    this.scene.add(this.water);
  }

  /* ---------- the dashboard on the tablet ---------- */

  private drawScreen() {
    const { dashboardWet: wet, dashboardLevel } = this.sim;
    const level = Math.round(dashboardLevel);
    const key = `${wet}-${level}-${document.fonts?.status}`;
    if (key === this.screenKey) return;
    this.screenKey = key;
    const g = this.screenCanvas.getContext('2d')!;
    const face = '"Archivo Variable", system-ui, sans-serif';
    g.fillStyle = '#f3f5f5';
    g.fillRect(0, 0, 960, 640);
    g.fillStyle = '#14191b';
    g.font = `600 38px ${face}`;
    g.fillText('Aqua Sentinel', 48, 74);
    g.fillStyle = wet ? '#c2301c' : '#ffffff';
    g.beginPath();
    g.roundRect(40, 116, 880, 290, 24);
    g.fill();
    g.fillStyle = wet ? '#ffffff' : '#14191b';
    g.font = `600 92px ${face}`;
    g.fillText(wet ? 'Water detected' : 'Dry', 84, 262);
    g.font = `400 40px ${face}`;
    g.fillStyle = wet ? '#ffe3de' : '#5d686d';
    g.fillText(wet ? 'Critical alert, send someone now' : 'Under the kitchen sink', 84, 344);
    g.fillStyle = '#5d686d';
    g.font = `400 34px ${face}`;
    g.fillText('Water level', 48, 486);
    g.fillStyle = '#14191b';
    g.textAlign = 'right';
    g.fillText(`${level}%`, 912, 486);
    g.textAlign = 'left';
    g.fillStyle = '#d9dfe0';
    g.beginPath();
    g.roundRect(48, 520, 864, 28, 14);
    g.fill();
    if (level > 0) {
      g.fillStyle = wet ? '#c2301c' : '#0b6b8f';
      g.beginPath();
      g.roundRect(48, 520, Math.max(28, 8.64 * level), 28, 14);
      g.fill();
    }
    this.screenTexture.needsUpdate = true;
  }

  /* ---------- running ---------- */

  private spawn(p: THREE.Vector3, v: THREE.Vector3, size: number, splash: boolean) {
    const d = this.drops.find((x) => !x.alive);
    if (!d) return;
    d.p.copy(p);
    d.v.copy(v);
    d.size = size;
    d.splash = splash;
    d.alive = true;
  }

  private updateDrops(dt: number) {
    const { sim } = this;
    const jet = JET[sim.size];
    if (sim.leaking) {
      this.dropDebt += jet.rate * dt;
      while (this.dropDebt >= 1) {
        this.dropDebt--;
        const spread = sim.size === 'drip' ? 0.03 : sim.size === 'steady' ? 0.16 : 0.42;
        const r = () => (Math.random() - 0.5) * 2 * spread;
        this.spawn(jetStart, V(jet.v.x + r(), jet.v.y + r(), jet.v.z + r()), sim.size === 'drip' ? 0.06 : 0.012 + Math.random() * 0.02, false);
      }
    }
    const surface = Math.max(WATER_Y0, waterY(sim.volume) - 0.02);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = V(0, 1, 0);
    this.drops.forEach((d, i) => {
      if (d.alive) {
        d.v.y -= GRAVITY * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < surface && d.v.y < 0) {
          d.alive = false;
          if (!d.splash) {
            const n = sim.size === 'drip' ? 5 : Math.random() < 0.55 ? 1 : 0;
            for (let k = 0; k < n; k++) {
              const a = Math.random() * Math.PI * 2;
              const s = 0.4 + Math.random() * 0.9;
              this.spawn(V(d.p.x, surface + 0.02, d.p.z), V(Math.cos(a) * s, 1 + Math.random() * 1.7, Math.sin(a) * s), 0.012 + Math.random() * 0.018, true);
            }
          }
        }
      }
      if (d.alive) {
        const speed = d.v.length();
        q.setFromUnitVectors(up, d.v.clone().normalize());
        m.compose(d.p, q, V(d.size, d.size * (1 + Math.min(1.4, speed * 0.16)), d.size));
      } else m.makeScale(0, 0, 0);
      this.dropMesh.setMatrixAt(i, m);
    });
    this.dropMesh.instanceMatrix.needsUpdate = true;
  }

  /** Advance the simulation and everything that moves by dt seconds. */
  step(dt: number) {
    const { sim } = this;
    sim.step(dt);
    const jet = JET[sim.size];
    const T = fallTime(jet.v);

    // Jet: the head falls when the leak starts, the tail follows when it stops
    const u = this.jetUniforms;
    u.uTime.value = this.waterUniforms.uTime.value = sim.t;
    if (sim.leaking && !this.wasLeaking) {
      u.uHead.value = 0;
      u.uTail.value = 0;
    }
    this.wasLeaking = sim.leaking;
    if (sim.leaking) u.uHead.value = Math.min(1, u.uHead.value + dt / T);
    else u.uTail.value = Math.min(1, u.uTail.value + dt / T);
    (Object.keys(this.jets) as LeakSize[]).forEach((s) => {
      const mesh = this.jets[s];
      if (mesh) mesh.visible = s === sim.size && u.uTail.value < 1 && u.uHead.value > 0;
    });
    this.updateDrops(dt);

    const hit = jetPoint(jet.v, T);
    const w = this.waterUniforms;
    if (sim.leaking) w.uImpact.value.lerp(new THREE.Vector2(hit.x, hit.z), Math.min(1, dt * 6));
    w.uAgitation.value += ((sim.leaking ? (sim.size === 'burst' ? 1.5 : sim.size === 'steady' ? 1 : 0.5) : 0) - w.uAgitation.value) * Math.min(1, dt * 2.2);
    w.uRadius.value = 0.72 * Math.sqrt(sim.volume) + Math.max(0, sim.volume - 3) * 0.75;
    this.water.visible = sim.volume > 0.02;
    this.water.position.y = waterY(sim.volume);

    // Valve, x-ray pipe
    const angle = sim.leaking ? 0 : Math.PI / 2;
    this.valveHandle.rotation.x += (angle - this.valveHandle.rotation.x) * Math.min(1, dt * 7);
    this.pipeMaterial.opacity += ((this.xray ? 0.26 : 1) - this.pipeMaterial.opacity) * Math.min(1, dt * 6);
    this.pipeMaterial.depthWrite = this.pipeMaterial.opacity > 0.9;
    this.beads.visible = this.pipeMaterial.opacity < 0.95;
    if (this.beads.visible) {
      if (sim.leaking) this.beadPhase = (this.beadPhase + dt * (sim.size === 'burst' ? 0.16 : sim.size === 'steady' ? 0.09 : 0.03)) % 1;
      const m = new THREE.Matrix4();
      const end = 0.47; // the joint, where this water leaves the pipe
      for (let i = 0; i < BEADS; i++) {
        const f = (i / BEADS + this.beadPhase) % 1;
        const s = 0.85 + 0.3 * Math.sin(i * 2.4);
        const p = this.supply.getPointAt(f * end);
        this.beads.setMatrixAt(i, m.compose(p, new THREE.Quaternion(), V(s, s, s)));
      }
      this.beads.instanceMatrix.needsUpdate = true;
    }

    // Status LED, on while wet, like GPIO 2 on the real board
    const lit = sim.wet ? 1 : 0;
    this.led.emissiveIntensity += (lit * 5 - this.led.emissiveIntensity) * Math.min(1, dt * 12);
    this.ledLight.intensity = this.led.emissiveIntensity * 0.45;

    // Post travelling to the dashboard
    const post = sim.live ? null : sim.posts[sim.posts.length - 1];
    const k = post ? (sim.t - post.sentAt) / POST_TRAVEL_S : 2;
    this.signal.visible = k >= 0 && k < 1.35 && !!post && post.event !== 'boot';
    if (this.signal.visible) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < this.signal.count; i++) {
        const f = k - i * 0.016;
        const s = f < 0 || f > 1 ? 0 : 1.25 - i / 20;
        const p = this.signalCurve.getPointAt(Math.max(0, Math.min(1, f)));
        this.signal.setMatrixAt(i, m.compose(p, new THREE.Quaternion(), V(s, s, s)));
      }
      this.signal.instanceMatrix.needsUpdate = true;
    }

    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / 0.9);
      const e = 1 - Math.pow(1 - tw.t, 3);
      this.camera.position.lerpVectors(tw.from0, tw.from, e);
      this.controls.target.lerpVectors(tw.at0, tw.at, e);
      if (tw.t === 1) this.tween = null;
    }
  }

  render() {
    this.drawScreen();
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private viewPose(name: ViewName) {
    const { from, at } = VIEWS[name];
    if (!this.narrow) return { from: from.clone(), at: at.clone() };
    // Portrait canvases step back so the same subject still fits
    const back = name === 'all' ? 1.5 : 1.3;
    return { from: at.clone().add(from.clone().sub(at).multiplyScalar(back)), at: at.clone() };
  }

  look(name: ViewName) {
    this.view = name;
    this.tween = { ...this.viewPose(name), t: 0, from0: this.camera.position.clone(), at0: this.controls.target.clone() };
  }

  resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const narrow = w / h < 1.05;
    if (narrow !== this.narrow) {
      this.narrow = narrow;
      const pose = this.viewPose(this.view);
      this.camera.position.copy(pose.from);
      this.controls.target.copy(pose.at);
    }
  }

  /** Where a label points, in canvas pixels. */
  project(name: LabelName) {
    const p = this.anchors[name].clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.host.clientWidth, y: ((1 - p.y) / 2) * this.host.clientHeight };
  }

  dispose() {
    this.controls.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      mats.forEach((x) => x.dispose());
    });
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
