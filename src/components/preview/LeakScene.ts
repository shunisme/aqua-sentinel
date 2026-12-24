import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LeakSimulation, LeakSize, POST_TRAVEL_S, TRAY_MAX } from './leakSimulation';
import { brushed, contactShadow, oak, paintedPanel, roomLight, stone, tarnish, tiles } from './sceneTextures';
import { SPECULAR_ALPHA, TrayWater } from './trayWater';
import { GRAVITY, WaterJet } from './waterJet';

/**
 * The under-sink prototype as a cutaway: a copper riser with a leaking joint,
 * a drip tray with the water sensor in it, the ESP32 on the back wall and a
 * tablet showing the dashboard. One unit is about 10 cm.
 */

export type ViewName = 'all' | 'joint' | 'sensor' | 'board' | 'dashboard';
export type LabelName = 'joint' | 'sensor' | 'board' | 'dashboard';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const VIEWS: Record<ViewName, { from: THREE.Vector3; at: THREE.Vector3 }> = {
  all: { from: V(7, 6.9, 17.6), at: V(0.25, 3.45, 0) },
  joint: { from: V(3.2, 3.9, 5.2), at: V(0.7, 2.7, 0) },
  sensor: { from: V(3.4, 3.1, 4.9), at: V(1.6, 0.35, 0.4) },
  board: { from: V(3.6, 3.1, 4.2), at: V(2.75, 2.45, -1.6) },
  dashboard: { from: V(3.4, 6.7, 6.2), at: V(2.5, 6.0, 0) },
};

const JOINT = V(0.6, 3.1, -0.4);
const TRAY = { x: 0.35, z: 0.1, w: 5.6, d: 3, h: 0.5, y: 0.1 };
const SENSOR = V(2.05, 0.2, 0.55);
const BOARD = V(2.9, 2.75, -1.78);

/** How each leak leaves the joint: speed, stream width, and loose drops a second. A drip has no stream. */
const JET: Record<LeakSize, { v: THREE.Vector3; radius: number; rate: number }> = {
  drip: { v: V(0.02, 0, 0.36), radius: 0, rate: 0 },
  steady: { v: V(0.42, 0.5, 1.15), radius: 0.072, rate: 34 },
  burst: { v: V(0.5, 1.1, 1.6), radius: 0.108, rate: 130 },
};
/** Seconds a drip hangs from the joint before it lets go. */
const DRIP_EVERY = 0.62;

const WATER_Y0 = TRAY.y + 0.05;
const waterY = (volume: number) => WATER_Y0 + 0.02 + (volume / TRAY_MAX) * 0.3;
const jetStart = JOINT.clone().add(V(0.03, 0, 0.17));

/** Slow start and slow finish, for things with weight. */
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
/** Moves a value towards its target at the same pace on fast and slow screens. */
const ease = (from: number, to: number, dt: number, perSecond: number) => from + (to - from) * (1 - Math.exp(-dt * perSecond));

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

interface Pose {
  from: THREE.Vector3;
  at: THREE.Vector3;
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
const UP = V(0, 1, 0);

export class LeakScene {
  readonly ready = true;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private controls: OrbitControls;
  private disposables: Array<{ dispose(): void }> = [];

  private jet = new WaterJet(jetStart);
  private pool = new TrayWater({ x: TRAY.x, z: TRAY.z, w: TRAY.w - 0.07, d: TRAY.d - 0.07 }, WATER_Y0 - 0.025);
  /** Pressure at the joint, 0 with the valve shut and 1 with the leak at full size. */
  private pressure = 0;
  private drops: Drop[] = [];
  private dropMesh!: THREE.InstancedMesh;
  private hanging!: THREE.Mesh;
  private hangingFor = 0;
  private dropDebt = 0;
  private pipeMaterial!: THREE.MeshPhysicalMaterial;
  private supply!: THREE.CurvePath<THREE.Vector3>;
  private beads!: THREE.InstancedMesh;
  private beadPhase = 0;
  private valveHandle = new THREE.Group();
  private led!: THREE.MeshStandardMaterial;
  private ledLight = new THREE.PointLight('#4aa8ff', 0, 2.4);
  private signal!: THREE.Mesh;
  private signalUniforms = { uFront: { value: 0 } };
  private screenCanvas = document.createElement('canvas');
  private screenTexture!: THREE.CanvasTexture;
  private screenKey = '';
  /** What the tablet shows, easing towards what the dashboard knows. */
  private shown = { wet: 0, level: 0 };
  private tween: { from: Pose; to: Pose; t: number; seconds: number } | null = null;
  private slowFrames = 0;
  private narrow = false;
  private view: ViewName = 'all';
  xray = false;

  private anchors: Record<LabelName, THREE.Vector3> = {
    joint: JOINT.clone().add(V(-0.15, 0.05, 0.1)),
    sensor: SENSOR.clone().add(V(0.35, 0.1, 0.3)),
    board: BOARD.clone().add(V(0.4, 0.5, 0.1)),
    dashboard: V(3.35, 6.5, 0.1),
  };

  constructor(private host: HTMLElement, private sim: LeakSimulation, private calm = false) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // only the valve moves
    this.renderer.shadowMap.needsUpdate = true;
    const el = this.renderer.domElement;
    el.style.display = 'block';
    el.setAttribute('aria-hidden', 'true');
    host.appendChild(el);

    const env = roomLight(this.renderer);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.62;
    this.disposables.push(env, this.pool);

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
    const { from, at } = this.viewPose('all');
    this.controls.target.copy(at);
    this.camera.position.copy(from);
    if (!calm) {
      // Opens a little further round and back, then settles
      const start = { from: at.clone().add(from.clone().sub(at).multiplyScalar(1.22).applyAxisAngle(UP, 0.42)), at: at.clone().add(V(0, 0.3, 0)) };
      this.camera.position.copy(start.from);
      this.tween = { from: start, to: { from, at }, t: 0, seconds: 2.6 };
    }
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

  /** Keeps a texture for clean-up and hands it back. */
  private tex<T extends THREE.Texture>(texture: T, repeatX = 1, repeatY = 1) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    this.disposables.push(texture);
    return texture;
  }

  private buildLights() {
    // Low window light from the left, so the pipe and the tray throw long shadows
    const key = new THREE.DirectionalLight('#fff1dd', 3.3);
    key.position.set(-5.2, 8.6, 11);
    key.target.position.set(0.4, 2, -0.5);
    key.castShadow = true;
    const size = this.renderer.capabilities.maxTextureSize >= 8192 && window.innerWidth > 900 ? 4096 : 2048;
    key.shadow.mapSize.set(size, size);
    key.shadow.radius = 4;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -6, near: 1, far: 30 });
    this.scene.add(key, key.target);
    const fill = new THREE.DirectionalLight('#c4def0', 0.55);
    fill.position.set(8, 4, 7);
    this.scene.add(fill);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.08 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.59;
    this.add(floor, false, true);
    this.contact(0, -0.585, 0, 11.5, 6.6, 0.75);
  }

  /** Soft shade where something stands on a surface. */
  private contact(x: number, y: number, z: number, w: number, d: number, opacity: number, onWall = false) {
    this.contactMap ??= this.tex(contactShadow());
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: this.contactMap, transparent: true, opacity, depthWrite: false }),
    );
    if (!onWall) mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.renderOrder = 1;
    this.scene.add(mesh);
  }
  private contactMap?: THREE.Texture;

  private buildCabinet() {
    const wood = (edges = {}, repeatX = 1, repeatY = 1) => new THREE.MeshPhysicalMaterial({ map: this.tex(oak(edges), repeatX, repeatY), roughness: 0.62, clearcoat: 0.16, clearcoatRoughness: 0.45 });
    const back = new THREE.MeshStandardMaterial({ map: this.tex(paintedPanel('#54706f', { left: 0.16, right: 0.1, top: 0.34, bottom: 0.2 })), roughness: 0.8 });
    const side = wood({ right: 0.3, top: 0.24, bottom: 0.1 });
    const plinth = new THREE.MeshStandardMaterial({ color: '#2f3a3c', roughness: 0.8 });
    const slab = this.tex(stone());

    this.box(8.4, 0.16, 4.2, wood({ top: 0.42, left: 0.12, right: 0.05 }), 0, 0, 0, 0.02); // base
    this.box(8, 0.5, 3.6, plinth, 0, -0.33, -0.15);
    this.box(0.16, 5, 4.2, side, -4.12, 2.5, 0, 0.02); // left side
    this.box(8.4, 5, 0.12, back, 0, 2.5, -2.04, 0.01);
    this.cylinder(0.06, 0.06, 5, new THREE.MeshStandardMaterial({ color: '#c2c8ca', metalness: 1, roughness: 0.3 }), V(4.05, 2.5, 1.85));

    // Counter, built around the basin opening (x -3..0.0, z -1.2..1.3)
    const y = 5.12;
    const h = 0.24;
    const counter = (w: number, d: number, x: number, z: number) => {
      const map = slab.clone();
      map.repeat.set(w / 3.2, d / 3.2);
      map.offset.set(x / 3.2, z / 3.2);
      this.disposables.push(map);
      this.box(w, h, d, new THREE.MeshPhysicalMaterial({ map, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.25 }), x, y, z, 0.035);
    };
    counter(1.3, 4.4, -3.6, 0.05);
    counter(4.35, 4.4, 2.13, 0.05);
    counter(3.2, 0.92, -1.45, -1.69);
    counter(3.2, 0.9, -1.45, 1.8);

    // Tiled splashback
    const tile = tiles();
    const splash = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 2.3, 0.12),
      new THREE.MeshPhysicalMaterial({ map: this.tex(tile.color), bumpMap: this.tex(tile.height), bumpScale: 2.2, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.12 }),
    );
    splash.position.set(0, 6.39, -2.04);
    this.add(splash);
    this.contact(-0.4, 5.245, -1.98, 9, 0.9, 0.34);
  }

  private buildSink() {
    const scratches = this.tex(brushed(), 2, 2);
    const steel = new THREE.MeshPhysicalMaterial({ color: '#cdd3d5', metalness: 1, roughness: 0.52, roughnessMap: scratches, bumpMap: scratches, bumpScale: 0.12, side: THREE.DoubleSide });
    const chrome = new THREE.MeshStandardMaterial({ color: '#eef1f2', metalness: 1, roughness: 0.07 });
    const pvc = new THREE.MeshPhysicalMaterial({ color: '#eef0ec', roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 });

    const cx = -1.45;
    const cz = 0.05;
    this.box(3.1, 0.1, 2.64, steel, cx, 4.0, cz);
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
    this.contact(cx, 5.246, -1.52, 0.9, 0.8, 0.6);

    // Waste and trap
    this.cylinder(0.3, 0.3, 0.18, pvc, V(cx, 3.9, cz));
    this.tube(pipePath([V(cx, 3.9, cz), V(cx, 1.75, cz), V(cx - 0.95, 1.75, cz), V(cx - 0.95, 2.7, cz), V(cx - 0.95, 2.7, -2)], 0.42), 0.2, pvc, 160);
    [V(cx, 3.35, cz), V(cx, 2.35, cz), V(cx - 0.95, 2.3, cz)].forEach((p) => this.cylinder(0.27, 0.27, 0.26, pvc, p, 12));
  }

  private buildPipes() {
    this.pipeMaterial = new THREE.MeshPhysicalMaterial({
      color: '#d47c4a', metalness: 1, roughness: 0.62, roughnessMap: this.tex(tarnish(), 14, 1), transparent: true, opacity: 1, clearcoat: 0.25, clearcoatRoughness: 0.2,
    });
    const brass = new THREE.MeshStandardMaterial({ color: '#dcb25c', metalness: 1, roughness: 0.24 });
    const red = new THREE.MeshPhysicalMaterial({ color: '#c23a28', roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2 });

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
    this.valveHandle.rotation.x = Math.PI / 2;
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
    const { x, z, w, d, h, y } = TRAY;
    const floor = new THREE.MeshPhysicalMaterial({ color: '#f4f6f4', roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.3 });
    const wall = floor.clone();
    // The front is clear, so the water behind it shows
    const clear = new THREE.MeshPhysicalMaterial({ color: '#e8f2f3', roughness: 0.08, transparent: true, opacity: 0.2, clearcoat: 1, depthWrite: false });
    this.pool.lightBelow(floor);
    this.contact(x, 0.083, z + 0.06, w + 1.1, d + 1, 0.85);
    this.box(w, 0.05, d, floor, x, y, z);
    this.box(w, h, 0.07, wall, x, y + h / 2, z - d / 2);
    const front = this.box(w, h * 0.72, 0.05, clear, x, y + h * 0.36, z + d / 2);
    front.castShadow = false;
    front.renderOrder = 5;
    this.box(w, 0.045, 0.08, wall, x, y + h * 0.72, z + d / 2, 0.02);
    this.box(0.07, h, d, wall, x - w / 2, y + h / 2, z);
    this.box(0.07, h, d, wall, x + w / 2, y + h / 2, z);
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
    const top = new THREE.MeshPhysicalMaterial({ map: padMap, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    this.pool.lightBelow(top);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.9), [redPcb, redPcb, top, redPcb, redPcb, redPcb]);
    pad.position.copy(SENSOR);
    pad.rotation.y = -0.08;
    this.add(pad);

    const metal = new THREE.MeshStandardMaterial({ color: '#c9ced0', metalness: 0.9, roughness: 0.35 });
    const black = new THREE.MeshPhysicalMaterial({ color: '#15181a', roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25 });
    const gold = new THREE.MeshStandardMaterial({ color: '#d8b25a', metalness: 1, roughness: 0.3 });

    // ESP32 DevKit on the back wall
    const b = new THREE.Group();
    b.position.copy(BOARD);
    this.scene.add(b);
    this.contact(BOARD.x + 0.06, BOARD.y - 0.42, -1.975, 2.5, 3.9, 0.7, true);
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
    const shell = new THREE.MeshPhysicalMaterial({ color: '#23292c', roughness: 0.32, metalness: 0.6, clearcoat: 0.4 });
    this.contact(2.5, 5.246, -0.05, 3.6, 1.7, 0.7);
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
    const signalCurve = new THREE.CatmullRomCurve3([BOARD.clone().add(V(0.1, 1, 0.2)), V(3.9, 4.3, 0.6), V(4.55, 5.1, 2.1), V(4.1, 6, 1.6), V(3.3, 6.2, 0.35)]);
    this.signal = new THREE.Mesh(
      new THREE.TubeGeometry(signalCurve, 140, 0.045, 10),
      new THREE.ShaderMaterial({
        uniforms: this.signalUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          uniform float uFront; varying float vGlow;
          void main(){
            float behind = uFront-uv.x;
            vGlow = behind<0. ? 0. : exp(-behind*7.)*smoothstep(0.,.012,behind);
            gl_Position = projectionMatrix*modelViewMatrix*vec4(position-normal*.045*(1.-vGlow),1.);
          }`,
        fragmentShader: `
          varying float vGlow;
          void main(){
            if(vGlow<.02) discard;
            gl_FragColor = vec4(mix(vec3(.02,.36,.55),vec3(.55,.90,1.),vGlow*vGlow), smoothstep(.02,.3,vGlow));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.signal.visible = false;
    this.scene.add(this.signal);
  }

  private buildWater() {
    this.scene.add(this.jet.mesh, this.pool.mesh, this.pool.side);

    // Loose drops and splashes
    const drop = new THREE.MeshPhysicalMaterial({ color: '#a9dcec', roughness: 0.04, ior: 1.33, transparent: true, opacity: 0.45, envMapIntensity: 1.7 });
    drop.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `diffuseColor.a = mix(diffuseColor.a,.9,pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.));${SPECULAR_ALPHA}
        #include <opaque_fragment>`,
      );
    };
    const ball = new THREE.SphereGeometry(1, 14, 12);
    this.dropMesh = new THREE.InstancedMesh(ball, drop, MAX_DROPS);
    this.dropMesh.frustumCulled = false;
    this.dropMesh.renderOrder = 4;
    this.scene.add(this.dropMesh);
    for (let i = 0; i < MAX_DROPS; i++) this.drops.push({ p: V(0, 0, 0), v: V(0, 0, 0), size: 0, alive: false, splash: false });

    // The drip that is still growing on the joint
    this.hanging = new THREE.Mesh(ball, drop);
    this.hanging.renderOrder = 4;
    this.hanging.visible = false;
    this.scene.add(this.hanging);
  }

  /* ---------- the dashboard on the tablet ---------- */

  private drawScreen() {
    const { wet: mix, level: exact } = this.shown;
    const level = Math.round(exact);
    const wet = this.sim.dashboardWet;
    const idle = this.sim.mode === 'live' && !this.sim.live;
    const { place, idleTitle } = this.sim;
    const key = `${idle}-${place}-${idleTitle}-${wet}-${mix.toFixed(2)}-${exact.toFixed(1)}-${document.fonts?.status}`;
    if (key === this.screenKey) return;
    this.screenKey = key;
    const g = this.screenCanvas.getContext('2d')!;
    const face = '"Archivo Variable", system-ui, sans-serif';
    const blend = (dry: string, alarm: string) => `#${new THREE.Color(dry).lerp(new THREE.Color(alarm), mix).getHexString()}`;
    g.fillStyle = '#f3f5f5';
    g.fillRect(0, 0, 960, 640);

    // The logo: a drop cut by the sensor's tracks
    g.save();
    g.translate(44, 36);
    g.scale(1.6, 1.6);
    g.fillStyle = '#0b6b8f';
    g.fill(new Path2D('M16 1C20.6 7.2 27.2 13.4 27.2 19.8a11.2 11.2 0 0 1-22.4 0C4.8 13.4 11.4 7.2 16 1Z'));
    g.strokeStyle = '#f3f5f5';
    g.lineWidth = 2.2;
    g.stroke(new Path2D('M0 12.5H20M12 17.5H32M0 22.5H20M12 27.5H32'));
    g.restore();
    g.fillStyle = '#14191b';
    g.font = `600 38px ${face}`;
    g.fillText('Aqua Sentinel', 108, 74);

    g.fillStyle = blend('#ffffff', '#c2301c');
    g.beginPath();
    g.roundRect(40, 116, 880, 290, 24);
    g.fill();
    // The words change halfway through the colour
    g.globalAlpha = Math.min(1, Math.abs(mix - 0.5) * 2 + (mix === 0 || mix === 1 ? 1 : 0));
    const alarm = mix >= 0.5;
    g.fillStyle = alarm ? '#ffffff' : '#14191b';
    g.font = `600 92px ${face}`;
    g.fillText(alarm ? 'Water detected' : idle ? idleTitle : 'Dry', 84, 262, 790);
    g.font = `400 40px ${face}`;
    g.fillStyle = alarm ? '#ffe3de' : '#5d686d';
    g.fillText(alarm ? 'Critical alert, send someone now' : place, 84, 344, 790);
    g.globalAlpha = 1;

    g.fillStyle = '#5d686d';
    g.font = `400 34px ${face}`;
    g.fillText('Water level', 48, 486);
    g.fillStyle = '#14191b';
    g.textAlign = 'right';
    g.fillText(idle ? '' : `${level}%`, 912, 486);
    g.textAlign = 'left';
    g.fillStyle = '#d9dfe0';
    g.beginPath();
    g.roundRect(48, 520, 864, 28, 14);
    g.fill();
    if (exact > 0.5) {
      g.fillStyle = blend('#0b6b8f', '#c2301c');
      g.beginPath();
      g.roundRect(48, 520, Math.max(28, 8.64 * exact), 28, 14);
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

  private updateDrops(dt: number, surface: number) {
    const { sim, jet } = this;
    const { rate } = JET[sim.size];
    const between = (a: number, b: number) => a + Math.random() * (b - a);

    // Spray that leaves the joint next to the stream
    if (rate && this.pressure > 0.1 && jet.tail < 0) {
      this.dropDebt += rate * this.pressure * dt;
      const spread = sim.size === 'steady' ? 0.14 : 0.42;
      while (this.dropDebt >= 1) {
        this.dropDebt--;
        const { x, y, z } = jet.velocity;
        this.spawn(jetStart, V(x + between(-spread, spread), y + between(-spread, spread), z + between(-spread, spread)), between(0.01, 0.028), false);
      }
    }

    // A drip swells, hangs, then lets go. A closing valve leaves a last few of them.
    const dripping = this.pressure > 0.02 && (!rate || (!sim.leaking && this.pressure < 0.5));
    if (dripping) {
      this.hangingFor += dt * (rate ? 1.4 : 0.35 + 0.65 * this.pressure);
      if (this.hangingFor >= DRIP_EVERY) {
        this.hangingFor = 0;
        this.spawn(V(jetStart.x, jetStart.y - 0.17, jetStart.z + 0.03), V(0.02, -0.15, 0.3), 0.056, false);
      }
    } else this.hangingFor = 0;
    const grown = this.hangingFor / DRIP_EVERY;
    this.hanging.visible = grown > 0.03;
    const g = 0.056 * Math.cbrt(grown);
    this.hanging.scale.set(g, g * (1 + 0.75 * grown ** 4), g);
    this.hanging.position.set(jetStart.x, jetStart.y - 0.03 - 0.13 * grown ** 2.6, jetStart.z + 0.02);

    // Where the stream lands it keeps pushing the surface and throws up a crown
    if (jet.landed && jet.radius > 0.01) {
      const hit = jet.landing(surface, this.hit);
      const force = jet.radius / 0.072;
      const t = sim.t;
      this.pool.disturb(hit.x + Math.sin(t * 31) * 0.03, hit.z + Math.cos(t * 27) * 0.03, 0.13 * Math.sqrt(force), (0.75 + 0.55 * Math.sin(t * 43)) * force * dt * 60 * 0.34);
      this.crownDebt += dt * 85 * force;
      while (this.crownDebt >= 1) {
        this.crownDebt--;
        const a = Math.random() * Math.PI * 2;
        const out = between(0.35, 1.15) * Math.sqrt(force);
        this.spawn(
          V(hit.x + Math.cos(a) * 0.07, surface + 0.02, hit.z + Math.sin(a) * 0.07),
          V(Math.cos(a) * out + jet.velocity.x * 0.35, between(0.9, 2.3) * Math.sqrt(force), Math.sin(a) * out + jet.velocity.z * 0.3),
          between(0.006, 0.02),
          true,
        );
      }
    }

    const { matrix: m, turn: q, along } = this;
    this.drops.forEach((d, i) => {
      if (d.alive) {
        d.v.y -= GRAVITY * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < surface && d.v.y < 0) {
          d.alive = false;
          const heavy = d.size > 0.04;
          this.pool.disturb(d.p.x, d.p.z, d.size * 1.8, heavy ? 1.8 : d.size * (d.splash ? 9 : 22));
          const n = d.splash ? 0 : heavy ? 7 : 1;
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2 + Math.random();
            const s = between(0.45, 0.8);
            this.spawn(V(d.p.x, surface + 0.02, d.p.z), V(Math.cos(a) * s, between(1.2, 2.1), Math.sin(a) * s), between(0.01, 0.02), true);
          }
        }
      }
      if (d.alive) {
        // Fast drops stretch along their path and keep their volume
        const long = 1 + Math.min(1.1, d.v.length() * 0.13);
        const thin = 1 / Math.sqrt(long);
        q.setFromUnitVectors(UP, along.copy(d.v).normalize());
        m.compose(d.p, q, this.size.set(d.size * thin, d.size * long, d.size * thin));
      } else m.makeScale(0, 0, 0);
      this.dropMesh.setMatrixAt(i, m);
    });
    this.dropMesh.instanceMatrix.needsUpdate = true;
  }
  private crownDebt = 0;
  private hit = V(0, 0, 0);
  private matrix = new THREE.Matrix4();
  private turn = new THREE.Quaternion();
  private along = V(0, 0, 0);
  private size = V(1, 1, 1);

  /** Advance the simulation and everything that moves by dt seconds. */
  step(dt: number) {
    const { sim, jet } = this;
    sim.step(dt);

    // The handle turns first, then the pressure at the joint follows it
    const angle = sim.leaking ? 0 : Math.PI / 2;
    const handle = this.valveHandle.rotation;
    if (Math.abs(angle - handle.x) > 0.001) {
      handle.x = ease(handle.x, angle, dt, 6.5);
      this.renderer.shadowMap.needsUpdate = true;
    }
    const open = Math.max(0, Math.cos(handle.x));
    this.pressure = ease(this.pressure, sim.leaking ? open : 0, dt, sim.leaking ? 5 : 3.4);

    const target = JET[sim.size];
    const surface = Math.max(WATER_Y0, waterY(sim.volume) - 0.02);
    // Outflow speed follows the root of the pressure, so a weak stream falls close to the pipe
    const push = Math.sqrt(this.pressure);
    this.speed.copy(target.v).multiplyScalar(0.25 + 0.75 * push);
    jet.velocity.lerp(this.speed, 1 - Math.exp(-dt * 7));
    jet.radius = ease(jet.radius, target.radius * push, dt, 7);
    jet.step(dt, sim.t, sim.leaking || this.pressure > 0.16, surface);
    this.updateDrops(dt, surface);

    // Standing water: a puddle that spreads from where the water lands, then fills the tray
    if (sim.leaking) {
      const hit = jet.landing(surface, this.hit);
      const at = this.pool.uniforms.uImpact.value as THREE.Vector2;
      if (sim.volume < 0.05) at.set(hit.x, hit.z);
      else {
        at.x = ease(at.x, hit.x, dt, 0.8);
        at.y = ease(at.y, hit.z, dt, 0.8);
      }
    }
    const radius = 0.72 * Math.sqrt(sim.volume) + Math.max(0, sim.volume - 3) * 0.75;
    this.pool.step(dt, sim.t, waterY(sim.volume), Math.min(1, sim.volume / TRAY_MAX), radius);

    // X-ray pipe
    this.pipeMaterial.opacity = ease(this.pipeMaterial.opacity, this.xray ? 0.26 : 1, dt, 6);
    this.pipeMaterial.depthWrite = this.pipeMaterial.opacity > 0.9;
    this.beads.visible = this.pipeMaterial.opacity < 0.95;
    if (this.beads.visible) {
      this.beadPhase = (this.beadPhase + dt * this.pressure * (sim.size === 'burst' ? 0.16 : sim.size === 'steady' ? 0.09 : 0.03)) % 1;
      const end = 0.47; // the joint, where this water leaves the pipe
      for (let i = 0; i < BEADS; i++) {
        const f = (i / BEADS + this.beadPhase) % 1;
        const s = 0.85 + 0.3 * Math.sin(i * 2.4);
        this.beads.setMatrixAt(i, this.matrix.compose(this.supply.getPointAt(f * end), this.turn.identity(), this.size.set(s, s, s)));
      }
      this.beads.instanceMatrix.needsUpdate = true;
    }

    // Status LED, on while wet, like GPIO 2 on the real board
    this.led.emissiveIntensity = ease(this.led.emissiveIntensity, sim.wet ? 5 : 0, dt, 9);
    this.ledLight.intensity = this.led.emissiveIntensity * 0.45;

    // Post travelling to the dashboard, then the screen changes over
    const post = sim.mode === 'live' ? null : sim.posts[sim.posts.length - 1];
    const k = post ? (sim.t - post.sentAt) / POST_TRAVEL_S : 2;
    this.signal.visible = k >= 0 && k < 1.6 && !!post && post.event !== 'boot';
    this.signalUniforms.uFront.value = k < 1 ? easeInOut(k) * 0.35 + k * 0.65 : k;
    const { shown } = this;
    const wet = sim.dashboardWet ? 1 : 0;
    shown.wet += Math.max(-dt / 0.45, Math.min(dt / 0.45, wet - shown.wet));
    shown.level = Math.abs(sim.dashboardLevel - shown.level) < 0.2 ? sim.dashboardLevel : ease(shown.level, sim.dashboardLevel, dt, 6);

    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.seconds);
      this.fly(tw.from, tw.to, easeInOut(tw.t));
      if (tw.t === 1) this.tween = null;
    }
  }
  private speed = V(0, 0, 0);

  /** Moves the camera on an arc around what it looks at, so it never cuts through the cabinet. */
  private fly(a: Pose, b: Pose, k: number) {
    const { target } = this.controls;
    target.lerpVectors(a.at, b.at, k);
    const from = new THREE.Spherical().setFromVector3(a.from.clone().sub(a.at));
    const to = new THREE.Spherical().setFromVector3(b.from.clone().sub(b.at));
    const mix = (x: number, y: number) => x + (y - x) * k;
    this.camera.position.setFromSpherical(new THREE.Spherical(mix(from.radius, to.radius), mix(from.phi, to.phi), mix(from.theta, to.theta))).add(target);
  }

  /** Lowers the sharpness when a device can't keep up. */
  keepUp(dt: number) {
    this.slowFrames = dt > 0.03 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
    const ratio = this.renderer.getPixelRatio();
    if (this.slowFrames < 45 || ratio <= 1) return;
    this.slowFrames = 0;
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.5));
    this.resize();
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
    const from = { from: this.camera.position.clone(), at: this.controls.target.clone() };
    const to = this.viewPose(name);
    this.tween = { from, to, t: 0, seconds: this.calm ? 0.01 : 0.9 + Math.min(0.7, from.from.distanceTo(to.from) * 0.05) };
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
      if (this.tween) this.tween.to = pose;
      else {
        this.camera.position.copy(pose.from);
        this.controls.target.copy(pose.at);
      }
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
