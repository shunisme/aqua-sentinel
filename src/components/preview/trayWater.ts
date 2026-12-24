import * as THREE from 'three';

const NX = 112;
const NZ = 62;
const WAVE_SPEED = 1.9;
const TICK = 1 / 120;

export interface TrayBox {
  x: number;
  z: number;
  w: number;
  d: number;
}

/**
 * Standing water in the tray. A small grid runs the wave equation, so every
 * drop that lands sends out a ring that bounces off the tray walls. The surface
 * reads its shape from that grid, and so does the light on the tray floor.
 */
export class TrayWater {
  readonly mesh: THREE.Mesh;
  /** The body of the water, seen through the clear front of the tray. */
  readonly side: THREE.Mesh;
  readonly uniforms: Record<'uTime' | 'uRadius' | 'uDepth' | 'uImpact' | 'uHeight' | 'uTray', THREE.IUniform>;
  private height = new Float32Array(NX * NZ);
  private speed = new Float32Array(NX * NZ);
  private pixels = new Uint16Array(NX * NZ);
  private texture: THREE.DataTexture;
  private debt = 0;
  private moving = false;

  constructor(private tray: TrayBox, floor: number) {
    this.texture = new THREE.DataTexture(this.pixels, NX, NZ, THREE.RedFormat, THREE.HalfFloatType);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.uniforms = {
      uTime: { value: 0 },
      uRadius: { value: 0 },
      uDepth: { value: 0 },
      uImpact: { value: new THREE.Vector2(1, 0.5) },
      uHeight: { value: this.texture },
      uTray: { value: new THREE.Vector4(tray.x - tray.w / 2, tray.z - tray.d / 2, tray.w, tray.d) },
    };

    const material = new THREE.MeshPhysicalMaterial({
      color: '#1c86ad',
      roughness: 0.035,
      ior: 1.33,
      transparent: true,
      envMapIntensity: 2.1,
      depthWrite: false,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vFlat;\nuniform vec4 uTray; uniform sampler2D uHeight;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFlat = (modelMatrix*vec4(position,1.)).xz;\ntransformed.y += texture2D(uHeight,(vFlat-uTray.xy)/uTray.zw).r;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vFlat;\n${POOL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float rim = poolRim(vFlat);
          if(rim<0.) discard;
          float deep = uDepth*smoothstep(0.,.5,rim);
          diffuseColor.rgb = mix(vec3(.05,.30,.36), vec3(.0,.13,.20), deep);
          diffuseColor.a = mix(.10,.50,deep)*smoothstep(0.,.025,rim);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec2 slope = poolSlope(vFlat);
          // The edge of a puddle stands up like the edge of a drop
          float lip = 1.-smoothstep(0.,.13,rim);
          vec2 outward = normalize(vFlat-uImpact+1e-4);
          slope -= outward*lip*lip*1.5;
          normal = normalize((viewMatrix*vec4(normalize(vec3(-slope.x,1.,-slope.y)),0.)).xyz);`,
        )
        .replace('#include <opaque_fragment>', `${SPECULAR_ALPHA}\n#include <opaque_fragment>`);
    };

    const geometry = new THREE.PlaneGeometry(tray.w, tray.d, NX - 1, NZ - 1);
    geometry.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.set(tray.x, 0, tray.z);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;

    this.side = new THREE.Mesh(
      new THREE.PlaneGeometry(tray.w, 1, NX - 1, 1),
      new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, uFloor: { value: floor }, uTop: this.top },
        transparent: true,
        depthWrite: false,
        vertexShader: `
          ${POOL} uniform float uFloor,uTop; varying float vUp; varying vec2 vFlat;
          void main(){
            vec3 p = (modelMatrix*vec4(position,1.)).xyz; vFlat = p.xz; vUp = uv.y;
            p.y = mix(uFloor, uTop+poolH(p.xz), uv.y);
            gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
          }`,
        fragmentShader: `
          ${POOL} varying float vUp; varying vec2 vFlat;
          void main(){
            float rim = poolRim(vFlat);
            if(rim<0.) discard;
            float line = smoothstep(.86,1.,vUp);
            gl_FragColor = vec4(mix(vec3(.02,.27,.36),vec3(.50,.80,.88),line*.8), (.34+.3*line)*smoothstep(0.,.4,rim));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.side.position.set(tray.x, 0, tray.z + tray.d / 2 - 0.005);
    this.side.renderOrder = 3;
    this.side.visible = false;
  }
  private top = { value: 0 };

  /** Bends light onto whatever lies under the water: bright lines where the surface focuses it. */
  lightBelow(material: THREE.MeshStandardMaterial) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vUnder;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUnder = (modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vUnder;\n${POOL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float under = smoothstep(0.,.12,poolRim(vUnder.xz));
          if(under>0.){
            float shine = poolLight(vUnder.xz);
            diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.80,.95,.97),vec3(.42,.78,.86),uDepth)*(.88+shine), under);
          }`,
        );
    };
  }

  /** A drop or a stream pushes the surface down at a point. */
  disturb(x: number, z: number, radius: number, push: number) {
    const { tray } = this;
    const gx = ((x - tray.x + tray.w / 2) / tray.w) * (NX - 1);
    const gz = ((z - tray.z + tray.d / 2) / tray.d) * (NZ - 1);
    const r = Math.max(1.2, (radius / tray.w) * NX);
    for (let j = Math.max(0, Math.floor(gz - r * 2)); j <= Math.min(NZ - 1, gz + r * 2); j++) {
      for (let i = Math.max(0, Math.floor(gx - r * 2)); i <= Math.min(NX - 1, gx + r * 2); i++) {
        const d2 = ((i - gx) ** 2 + (j - gz) ** 2) / (r * r);
        this.speed[j * NX + i] -= push * (1 - d2) * Math.exp(-d2);
      }
    }
    this.moving = true;
  }

  step(dt: number, t: number, y: number, depth: number, radius: number) {
    this.uniforms.uTime.value = t;
    this.uniforms.uDepth.value = depth;
    this.uniforms.uRadius.value = radius;
    this.mesh.visible = radius > 0.08;
    this.mesh.position.y = y;
    this.side.visible = this.mesh.visible;
    this.top.value = y;
    if (!this.moving) return;

    const { height: h, speed: v } = this;
    const k = (WAVE_SPEED / (this.tray.w / NX)) ** 2 * TICK;
    // Shallow water loses its waves sooner
    const keep = 1 - TICK * (3.4 - depth * 1.9);
    this.debt = Math.min(this.debt + dt, 0.1);
    while (this.debt >= TICK) {
      this.debt -= TICK;
      for (let j = 0; j < NZ; j++) {
        for (let i = 0; i < NX; i++) {
          const n = j * NX + i;
          const l = i ? h[n - 1] : h[n];
          const r = i < NX - 1 ? h[n + 1] : h[n];
          const u = j ? h[n - NX] : h[n];
          const d = j < NZ - 1 ? h[n + NX] : h[n];
          v[n] = (v[n] + (l + r + u + d - 4 * h[n]) * k) * keep;
        }
      }
      for (let n = 0; n < h.length; n++) h[n] = (h[n] + v[n] * TICK) * 0.9996;
    }
    let peak = 0;
    for (let n = 0; n < h.length; n++) {
      h[n] = Math.max(-0.06, Math.min(0.06, h[n]));
      peak = Math.max(peak, Math.abs(h[n]));
      this.pixels[n] = THREE.DataUtils.toHalfFloat(h[n]);
    }
    if (peak < 1e-5) this.moving = false;
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}

/** Shape, slope and light of the pool, shared by the surface and the floor under it. */
const POOL = `
  uniform float uTime,uRadius,uDepth; uniform vec2 uImpact; uniform vec4 uTray; uniform sampler2D uHeight;
  float poolH(vec2 p){ return texture2D(uHeight,(p-uTray.xy)/uTray.zw).r; }
  float poolRim(vec2 p){
    vec2 q = p-uImpact; float a = atan(q.y,q.x);
    float edge = uRadius*(1.+.075*sin(a*2.+.9)+.05*sin(a*3.+.6)+.035*sin(a*5.+2.));
    return edge-length(q);
  }
  vec2 poolSlope(vec2 p){
    vec2 e = uTray.zw/vec2(${NX}.,${NZ}.);
    vec2 s = vec2(poolH(p+vec2(e.x,0.))-poolH(p-vec2(e.x,0.)), poolH(p+vec2(0.,e.y))-poolH(p-vec2(0.,e.y)))/(2.*e);
    // Water is never fully still
    s += .010*vec2(cos(p.x*3.1+uTime*1.1+p.y*1.7), cos(p.y*3.9-uTime*.9+p.x*1.3));
    return s;
  }
  float poolLight(vec2 p){
    vec2 e = 1.6*uTray.zw/vec2(${NX}.,${NZ}.);
    float bend = poolH(p+vec2(e.x,0.))+poolH(p-vec2(e.x,0.))+poolH(p+vec2(0.,e.y))+poolH(p-vec2(0.,e.y))-4.*poolH(p);
    vec2 q = p*2.6; float glow = 0.;
    for(int i=0;i<3;i++){
      float n = float(i)+1.;
      q += vec2(sin(q.y*1.3+uTime*.7/n+n), cos(q.x*1.2-uTime*.6/n+n*2.))*.62;
      glow += 1.-smoothstep(0.,.34,abs(sin(q.x+q.y*.5)));
    }
    return clamp(-bend*60.,-.3,1.1) + glow*glow*.075*(.4+uDepth);
  }`;

/** Glints stay bright where the water itself is nearly clear. */
export const SPECULAR_ALPHA = `
  diffuseColor.a = clamp(diffuseColor.a + dot(reflectedLight.directSpecular+reflectedLight.indirectSpecular, vec3(.34)), 0., 1.);`;
