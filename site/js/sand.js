// Sand simulation. Every grain jumps randomly, and the jump is larger the further
// the grain is from a node line of a Chladni field, so grains collect where the field rests.
// Runs entirely on the GPU (ping-pong float textures via GPUComputationRenderer).
import * as THREE from 'three';
import { GPUComputationRenderer } from '../vendor/GPUComputationRenderer.js';

const CHLADNI = /* glsl */`
  const float PI = 3.14159265359;
  float chl(vec2 p, float n, float m) {
    return cos(n * PI * p.x) * cos(m * PI * p.y) - cos(m * PI * p.x) * cos(n * PI * p.y);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

const POSITION = /* glsl */`
  uniform float uTime, uAmp, uMix, uAspect, uStep, uRadius;
  uniform vec2 uModeA, uModeB;
  uniform vec3 uPointer;
  ${CHLADNI}
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec2 p = texture2D(texturePosition, uv).xy;
    float f = abs(mix(chl(p, uModeA.x, uModeA.y), chl(p, uModeB.x, uModeB.y), uMix));
    float d = distance(p * vec2(uAspect, 1.0), uPointer.xy * vec2(uAspect, 1.0));
    float local = uPointer.z * smoothstep(uRadius, 0.0, d);
    float a = uAmp * f + local * 0.7 + 0.00015;
    vec2 r = vec2(hash(uv + uTime), hash(uv * 1.7 + uTime + 3.1)) - 0.5;
    p += r * a * uStep;
    p = 1.0 - abs(1.0 - abs(p));           // reflect at the borders
    gl_FragColor = vec4(p, 0.0, 1.0);
  }
`;

const VERT = /* glsl */`
  uniform sampler2D tPos;
  uniform float uMix, uDpr, uSize, uGlow;
  uniform vec3 uC1, uC2, uC3;
  uniform vec2 uModeA, uModeB;
  attribute vec2 aRef;
  varying vec3 vCol;
  ${CHLADNI}
  void main() {
    vec2 p = texture2D(tPos, aRef).xy;
    float f = abs(mix(chl(p, uModeA.x, uModeA.y), chl(p, uModeB.x, uModeB.y), uMix));
    float h = hash(aRef * 91.7);
    vec3 c = mix(uC1, uC2, h);
    c = mix(c, uC3, clamp(uGlow * smoothstep(0.35, 0.0, f) * (0.35 + 0.65 * h), 0.0, 1.0)); // heaped sand on node lines
    vCol = c;
    gl_PointSize = (1.1 + 0.9 * h) * uDpr * uSize;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */`
  varying vec3 vCol;
  void main() {
    float a = smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vCol, a * 0.9);
  }
`;

// dark, mid, light (light = sand heaped on the node lines)
export const PALETTES = {
  desert:   ['#6b5238', '#a88559', '#e8dcbf'],
  moonsand: ['#4a525f', '#7d8796', '#dfe6f0'],
  ember:    ['#5c2a1a', '#a8502a', '#ffd9a8'],
  emerald:  ['#17423a', '#2a8a6a', '#c8ffe9'],
  sapphire: ['#1c2a55', '#3a5fc0', '#cfdcff'],
};

export class Sand {
  /** @param size texture edge length: grains = size². 128 = 16k, 256 = 65k, 384 = 147k */
  constructor(canvas, size = 256) {
    this.size = size;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.dpr = Math.min(window.devicePixelRatio || 1, size <= 128 ? 1.5 : 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setClearColor(0x0c0a09, 1);

    this.gpu = new GPUComputationRenderer(size, size, this.renderer);
    const tex = this.gpu.createTexture();
    const d = tex.image.data;
    for (let i = 0; i < d.length; i += 4) { d[i] = Math.random(); d[i + 1] = Math.random(); d[i + 2] = 0; d[i + 3] = 1; }
    this.posVar = this.gpu.addVariable('texturePosition', POSITION, tex);
    this.gpu.setVariableDependencies(this.posVar, [this.posVar]);
    this.u = this.posVar.material.uniforms;
    Object.assign(this.u, {
      uTime: { value: 0 }, uStep: { value: 0.11 }, uRadius: { value: 0.14 },
      uAmp: { value: 0 }, uMix: { value: 0 }, uAspect: { value: 1 },
      uModeA: { value: new THREE.Vector2(1, 2) }, uModeB: { value: new THREE.Vector2(1, 2) },
      uPointer: { value: new THREE.Vector3(0.5, 0.5, 0) },
    });
    const err = this.gpu.init();
    if (err) throw new Error(err);

    const geo = new THREE.BufferGeometry();
    const ref = new Float32Array(size * size * 2);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 2; ref[i] = (x + 0.5) / size; ref[i + 1] = (y + 0.5) / size;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(size * size * 3), 3));
    geo.setAttribute('aRef', new THREE.BufferAttribute(ref, 2));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        tPos: { value: null }, uMix: this.u.uMix, uDpr: { value: this.dpr }, uSize: { value: 1 }, uGlow: { value: 1 },
        uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() },
        uModeA: this.u.uModeA, uModeB: this.u.uModeB,
      },
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.points);
    this.cam = new THREE.Camera();
    this.setPalette('desert');
    this.resize();
  }

  setPalette(name) {
    const pal = PALETTES[name] || PALETTES.desert;
    this.mat.uniforms.uC1.value.set(pal[0]); this.mat.uniforms.uC2.value.set(pal[1]); this.mat.uniforms.uC3.value.set(pal[2]);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.u.uAspect.value = w / h;
  }

  /** Cross-fade to a new vibration mode (n, m) over `seconds`. */
  setMode(n, m, seconds = 1.2) {
    if (this.u.uMix.value > 0) { this.u.uModeA.value.copy(this.u.uModeB.value); this.u.uMix.value = 0; }
    this.u.uModeB.value.set(n, m);
    this.fade = { t: 0, seconds };
  }

  /** Settle the sand without drawing (used when skipping the intro): `steps` compute passes. */
  warmup(steps, amplitude) {
    this.u.uAmp.value = amplitude;
    for (let i = 0; i < steps; i++) { this.u.uTime.value += 0.016; this.gpu.compute(); }
  }

  setPointer(x, y, strength) { this.u.uPointer.value.set(x, y, strength); }

  step(dt) {
    if (this.fade) {
      this.fade.t += dt;
      const k = Math.min(this.fade.t / this.fade.seconds, 1);
      this.u.uMix.value = k * k * (3 - 2 * k);
      if (k >= 1) { this.u.uModeA.value.copy(this.u.uModeB.value); this.u.uMix.value = 0; this.fade = null; }
    }
    this.u.uTime.value += dt;
    this.gpu.compute();
    this.mat.uniforms.tPos.value = this.gpu.getCurrentRenderTarget(this.posVar).texture;
    this.renderer.render(this.scene, this.cam);
  }
}
