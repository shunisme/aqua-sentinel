import * as THREE from 'three';
import { SPECULAR_ALPHA } from './trayWater';

export const GRAVITY = 14;

/**
 * The stream between the joint and the tray. The vertex shader lays the tube
 * along the path a thrown drop would take, so speed and width can change while
 * it runs and the stream bends with them. The bumps travel with the water.
 */
export class WaterJet {
  readonly mesh: THREE.Mesh;
  readonly velocity = new THREE.Vector3();
  radius = 0;
  /** How far the front of the stream has fallen, and where its end is, from 0 to 1. */
  head = 0;
  tail = -0.2;
  private uniforms = {
    uTime: { value: 0 },
    uFall: { value: 0.7 },
    uHead: { value: 0 },
    uTail: { value: -0.2 },
    uRadius: { value: 0 },
    uSpeed: { value: this.velocity },
    uStart: { value: new THREE.Vector3() },
  };

  constructor(readonly start: THREE.Vector3) {
    this.uniforms.uStart.value.copy(start);
    const material = new THREE.MeshPhysicalMaterial({ color: '#8fd0e6', roughness: 0.04, ior: 1.33, transparent: true, opacity: 0.22, envMapIntensity: 2.2 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime,uFall,uHead,uTail,uRadius; uniform vec3 uSpeed,uStart;
          float jetRadius(float t, float a){
            float u = t/uFall;
            vec3 v = uSpeed-vec3(0.,${GRAVITY.toFixed(1)}*t,0.);
            float thin = max(.5, pow(max(length(uSpeed),.6)/max(length(v),.6),.5));
            float born = uTime-t; // when this bit of water left the joint
            float bump = sin(born*47.)*.42+sin(born*83.+a)*.30+sin(born*29.+a*2.+1.3)*.34;
            float ends = smoothstep(0.,.10,uHead-u)*smoothstep(0.,.16,u-uTail);
            return uRadius*thin*mix(.6,1.,smoothstep(0.,.10,u))*(1.+bump*mix(.05,.44,smoothstep(.1,1.,u)))*sqrt(ends);
          }
          vec3 jetAlong(float t){ return normalize(uSpeed-vec3(0.,${GRAVITY.toFixed(1)}*t,0.)+1e-4); }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `float jt = uv.x*uFall, ja = uv.y*6.2831853;
          vec3 along = jetAlong(jt), s1 = normalize(cross(along,vec3(1.,0.,0.))), s2 = cross(s1,along);
          vec3 out1 = cos(ja)*s1+sin(ja)*s2;
          float r0 = jetRadius(jt,ja);
          float ds = max(length(uSpeed-vec3(0.,${GRAVITY.toFixed(1)}*jt,0.))*.012,.004);
          float slopeA = (jetRadius(jt+.012,ja)-r0)/ds, slopeB = (jetRadius(jt,ja+.2)-r0)/max(r0*.2,.004);
          vec3 around = -sin(ja)*s1+cos(ja)*s2;
          vec3 objectNormal = normalize(out1-along*clamp(slopeA,-1.4,1.4)-around*clamp(slopeB,-.8,.8));`,
        )
        .replace('#include <begin_vertex>', `vec3 transformed = uStart+uSpeed*jt-vec3(0.,${(GRAVITY / 2).toFixed(1)}*jt*jt,0.)+out1*r0;`);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float graze = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
        diffuseColor.a = mix(diffuseColor.a,.8,graze);
        outgoingLight = mix(outgoingLight, outgoingLight*vec3(.62,.86,.95), .5*(1.-graze));
        ${SPECULAR_ALPHA}
        #include <opaque_fragment>`,
      );
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 120, 20), material);
    material.side = THREE.DoubleSide;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** Seconds from the joint to a surface at height y. */
  fallTime(y: number) {
    const drop = Math.max(0.05, this.start.y - y);
    return (this.velocity.y + Math.sqrt(this.velocity.y ** 2 + 2 * GRAVITY * drop)) / GRAVITY;
  }

  landing(y: number, out: THREE.Vector3) {
    const t = this.fallTime(y);
    return out.set(this.start.x + this.velocity.x * t, y, this.start.z + this.velocity.z * t);
  }

  step(dt: number, t: number, running: boolean, surface: number) {
    const fall = this.fallTime(surface);
    if (running) {
      if (this.tail > -0.2) {
        this.head = 0;
        this.tail = -0.2;
      }
      this.head = Math.min(1.12, this.head + dt / fall);
    } else if (this.head > 0) {
      this.tail = Math.min(1.1, this.tail + dt / fall);
      if (this.tail >= 1.1) this.head = 0;
    }
    const u = this.uniforms;
    u.uTime.value = t;
    u.uFall.value = fall;
    u.uHead.value = this.head;
    u.uTail.value = this.tail;
    u.uRadius.value = this.radius;
    this.mesh.visible = this.radius > 0.006 && this.head > 0 && this.tail < 1.05;
  }

  /** The stream has reached the tray and still feeds it. */
  get landed() {
    return this.head >= 1 && this.tail < 0.9;
  }
}
