// What is written and lit at the gate: painted signs, message boards of light
// diodes and signal lamps. Each kind shares one picture and one draw call,
// however many of them there are.
import * as THREE from 'three';
import { cssOf } from './materials';

const FACE = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif'; const M4 = THREE.Matrix4;
/** Sign colours as painted, [hue, saturation, lightness]. */
export const INK = { white: [40, 0.05, 0.92], black: [220, 0.1, 0.09], red: [4, 0.76, 0.42], yellow: [46, 0.92, 0.52], blue: [212, 0.72, 0.32], green: [148, 0.6, 0.26] };
/** Text on a canvas. o: {a align, w weight, f face, max widest}. */
export const text = (c, s, x, y, px, col, o = {}) => { c.fillStyle = cssOf(col); c.textAlign = o.a || 'center'; c.textBaseline = 'middle'; c.font = `${o.w || 700} ${px}px ${o.f || FACE}`; c.fillText(s, x, y, o.max); };

/** Flat boards from a list of planes, as one mesh. */
function sheet(geos, mat) {
  const n = geos.length; const pos = new Float32Array(n * 12); const nor = new Float32Array(n * 12); const uv = new Float32Array(n * 8); const idx = []; geos.forEach((g, i) => { pos.set(g.attributes.position.array, i * 12); nor.set(g.attributes.normal.array, i * 12); uv.set(g.attributes.uv.array, i * 8); for (const q of g.index.array) idx.push(q + i * 4); g.dispose(); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return new THREE.Mesh(g, mat);
}
/** A plane w × h with its foot at (x, y, z), facing +z turned by ry, in the frame the kit is working in; [a, b, c, d] is its part of the picture. */
function hang(K, w, h, x, y, z, ry, [a, b, c, d]) { const g = new THREE.PlaneGeometry(w, h); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, a + u.getX(i) * c, b + u.getY(i) * d); const m = K.top ? K.top.clone() : new M4(); g.applyMatrix4(m.multiply(new M4().makeRotationY(ry).setPosition(x, y + h / 2, z))); return g; }

/** Plain painted plates in the style of Indian works. Each is drawn in millimetres of its own board. */
export class Signs {
  constructor(w = 2048, h = 2048) { this.cv = document.createElement('canvas'); this.cv.width = w; this.cv.height = h; this.x = this.cv.getContext('2d'); this.W = w; this.H = h; this.cx = 0; this.cy = 0; this.row = 0; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.62, metalness: 0 }); this.geos = []; }
  /** Room for a w × h metre board at `px` pixels a metre; draw(c, W, H) paints it in pixels. */
  cell(w, h, px, draw) { const a = Math.round(w * px); const b = Math.round(h * px); if (this.cx + a + 4 > this.W) { this.cx = 0; this.cy += this.row + 4; this.row = 0; } const X = this.cx; const Y = this.cy; this.cx += a + 4; this.row = Math.max(this.row, b); if (Y + b > this.H) throw new Error('Sign sheet is full'); const c = this.x; c.save(); c.translate(X, Y); c.beginPath(); c.rect(0, 0, a, b); c.clip(); draw(c, a, b); c.restore(); return [X / this.W, 1 - (Y + b) / this.H, a / this.W, b / this.H]; }
  /** Hang a painted cell: foot in the middle at (x, y, z), facing +z turned by ry. */
  put(K, cell, w, h, x, y, z, ry = 0) { this.geos.push(hang(K, w, h, x, y, z, ry, cell)); return this; }
  build() { this.tex.needsUpdate = true; const m = sheet(this.geos, this.mat); m.receiveShadow = true; this.geos = []; return m; }
}

/** Paint on the road: white and yellow markings, worn to the stone in patches. One picture, one draw call. */
export class Paint {
  constructor(w = 1024, h = 1024) { this.s = new Signs(w, h); this.s.x.clearRect(0, 0, w, h); this.geos = []; }
  /** Room for a marking w × h metres; draw(c, W, H) paints it. */
  cell(w, h, px, draw) { return this.s.cell(w, h, px, draw); }
  /** Lay a marking flat with its middle at (x, y, z); its top points to −z turned by ry. */
  lay(K, cell, w, h, x, y, z, ry = 0) { const [a, b, c, d] = cell; const g = new THREE.PlaneGeometry(w, h); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, a + u.getX(i) * c, b + u.getY(i) * d); const m = K.top ? K.top.clone() : new M4(); g.applyMatrix4(m.multiply(new M4().makeRotationY(ry).multiply(new M4().makeRotationX(-Math.PI / 2)).setPosition(x, y, z))); this.geos.push(g); return this; }
  build() {
    this.s.tex.needsUpdate = true; const mat = new THREE.MeshStandardMaterial({ map: this.s.tex, transparent: true, depthWrite: false, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad=(modelMatrix*vec4(position,1.0)).xz;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoad; float rh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float rn(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(rh(i),rh(i+vec2(1.0,0.0)),f.x),mix(rh(i+vec2(0.0,1.0)),rh(i+vec2(1.0,1.0)),f.x),f.y); }').replace('#include <map_fragment>', '#include <map_fragment>\n{ float far=clamp(fwidth(vRoad.x)*24.0,0.0,1.0); float big=rn(vRoad*1.3)*0.6+rn(vRoad*4.1)*0.4; float fine=rn(vRoad*38.0)*0.55+rn(vRoad*91.0)*0.45; float k=mix(smoothstep(0.2,0.46,big*0.62+fine*0.5-0.02),0.8,far); diffuseColor.a*=0.94*k; diffuseColor.rgb*=0.8+0.2*fine; }'); }; mat.customProgramCacheKey = () => 'roadpaint';
    const m = sheet(this.geos, mat); m.receiveShadow = true; m.renderOrder = 1; m.userData.far = true; this.geos = []; return m;
  }
}

/** Lamps that change with the state: one draw call for all of them. */
export class Lamps {
  constructor() { this.list = []; this.by = new Map(); }
  /** One lens at p, facing +z turned by ry, in the frame the kit is working in. `k` is red, amber or green. */
  add(K, name, [x, y, z], ry, r, k) { const m = K.top ? K.top.clone() : new M4(); m.multiply(new M4().makeRotationY(ry).setPosition(x, y, z)).scale(new THREE.Vector3(r, r, 1)); this.by.set(name, this.list.length); this.list.push({ m, k }); return this; }
  build() {
    // Each lens is a disc of small diodes; the shader draws them, so they hold up close.
    const n = this.list.length; const g = new THREE.CircleGeometry(1, 28); const on = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('on', on); const col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('col', col); const C = { red: [4, 0.95, 0.5], green: [150, 0.85, 0.42], amber: [36, 1, 0.52] };
    const m = new THREE.ShaderMaterial({ uniforms: { power: { value: 1 } }, vertexShader: 'attribute float on; attribute vec3 col; varying vec2 u; varying float o; varying vec3 c; void main(){ u=uv*2.0-1.0; o=on; c=col; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec2 u; varying float o; varying vec3 c; void main(){ vec2 q=u*7.5; q.x+=mod(floor(q.y),2.0)*0.5; vec2 f=fract(q)-0.5; float far=clamp(max(fwidth(q.x),fwidth(q.y))*1.6,0.0,1.0); float d=mix(smoothstep(0.36,0.16,length(f)),0.5,far); float e=smoothstep(1.0,0.93,length(u)); vec3 off=vec3(0.012)+c*0.03; vec3 k=mix(off,mix(c*0.55,c*2.0+vec3(0.05),d),o)*e; gl_FragColor=vec4(k,1.0); }' });
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false; const c = new THREE.Color(); this.list.forEach((l, i) => { this.mesh.setMatrixAt(i, l.m); c.setHSL(C[l.k][0] / 360, C[l.k][1], C[l.k][2], THREE.SRGBColorSpace); col.setXYZ(i, c.r, c.g, c.b); }); this.on = on; return this.mesh;
  }
  set(name, v) { const i = this.by.get(name); if (i != null && this.on.array[i] !== v) { this.on.array[i] = v; this.on.needsUpdate = true; } }
}
/** Message boards of light-emitting diodes, 10 mm apart. Every board is a window on one small canvas in which a pixel is a diode. */
export class Leds {
  constructor(w = 512, h = 512) { this.cv = document.createElement('canvas'); this.cv.width = w; this.cv.height = h; this.x = this.cv.getContext('2d', { willReadFrequently: false }); this.x.fillStyle = cssOf([0, 0, 0]); this.x.fillRect(0, 0, w, h); this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.W = w; this.H = h; this.cells = new Map(); this.geos = []; this.cx = 0; this.cy = 0; this.row = 0; this.was = new Map();
    this.mat = new THREE.ShaderMaterial({ uniforms: { power: { value: 1 }, map: { value: this.tex }, size: { value: new THREE.Vector2(w, h) }, gain: { value: 1.5 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform sampler2D map; uniform vec2 size; uniform float gain; varying vec2 u; void main(){ vec2 p=u*size; float far=clamp(max(fwidth(p.x),fwidth(p.y))*1.7-0.25,0.0,1.0); vec3 near=texture2D(map,(floor(p)+0.5)/size,-8.0).rgb; vec3 soft=texture2D(map,u).rgb; float d=smoothstep(0.46,0.24,length(fract(p)-0.5)); vec3 c=mix(vec3(0.006)+near*d*2.3,soft*0.95+0.004,far)*gain; gl_FragColor=vec4(c,1.0); }' }); this.mat.addEventListener('dispose', () => this.tex.dispose()); }
  /** A board `w` × `h` diodes. */
  cell(name, w, h) { if (this.cx + w > this.W) { this.cx = 0; this.cy += this.row; this.row = 0; } const c = { x: this.cx, y: this.cy, w, h }; this.cx += w; this.row = Math.max(this.row, h); if (c.y + h > this.H) throw new Error('No room for another board'); this.cells.set(name, c); return c; }
  /** Hang the board: middle of its foot at (x, y, z), facing local +z turned by ry. `m` metres a diode. */
  put(K, name, x, y, z, ry = 0, m = 0.01) { const c = this.cells.get(name); this.geos.push(hang(K, c.w * m, c.h * m, x, y, z, ry, [c.x / this.W, 1 - (c.y + c.h) / this.H, c.w / this.W, c.h / this.H])); return this; }
  build() { const m = sheet(this.geos, this.mat); this.geos = []; return m; }
  /** Redraw a board only when what it says has changed. */
  draw(name, key, fn) { if (this.was.get(name) === key) return; this.was.set(name, key); const c = this.cells.get(name); const x = this.x; x.save(); x.beginPath(); x.rect(c.x, c.y, c.w, c.h); x.clip(); x.fillStyle = cssOf([0, 0, 0]); x.fillRect(c.x, c.y, c.w, c.h); x.translate(c.x, c.y); fn(x, c.w, c.h); x.restore(); this.tex.needsUpdate = true; }
}
