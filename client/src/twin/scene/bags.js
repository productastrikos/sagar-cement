// The 50 kg cement bag, one model for the packer spouts, the belts, the loading
// boom, pallets and lorries. A block of woven polypropylene tape about
// 0.72 × 0.48 × 0.14 m: pillow bulge, sewn ends under a strip of crepe paper with
// a chain stitch through it, a valve in one corner, a printed face. Every bag gets
// its own slump, creases, dust and print position from a seed, so no two match.
// Far bags are light; the nearest few are drawn with the stitches as real thread.
import * as THREE from 'three';
import { colorOf, cssOf, hsl } from './materials';
import { rng } from '../model/signals';

export const BAG = { l: 0.72, w: 0.48, h: 0.135 };
/** Printed faces. Colours follow the grade, as on the yard. */
const PRINT = { 'OPC 53': [212, 0.72, 0.27], 'OPC 43': [198, 0.62, 0.3], PPC: [150, 0.58, 0.23], PSC: [18, 0.7, 0.36], CC: [282, 0.36, 0.3], PCC: [282, 0.36, 0.3] };
const GRADES = Object.keys(PRINT); export const gradeIndex = (g) => Math.max(0, GRADES.indexOf(g));
const COLS = 2; const ROWS = 4; const CW = 1024; const CH = 512; // six faces and one plain back, on one sheet

/** The printed sheet: one cell per grade. Ink only; the cloth itself is made in the shader. */
function sheet() {
  const c = document.createElement('canvas'); c.width = CW * COLS; c.height = CH * ROWS; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); const F = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif'; const r = rng('print');
  const fit = (t, px, max, weight = 700) => { let f = px; do { x.font = `${weight} ${f}px ${F}`; f -= 2; } while (x.measureText(t).width > max && f > 8); };
  GRADES.forEach((g, i) => {
    const ox = (i % COLS) * CW; const oy = Math.floor(i / COLS) * CH; const ink = cssOf(PRINT[g]); const red = cssOf([4, 0.74, 0.36]); x.save(); x.beginPath(); x.rect(ox, oy, CW, CH); x.clip(); x.translate(ox, oy); x.textBaseline = 'middle'; x.textAlign = 'center';
    x.fillStyle = ink; x.fillRect(96, 40, 832, 13); x.fillRect(96, 459, 832, 13); x.fillStyle = red; x.fillRect(96, 60, 832, 5); x.fillRect(96, 447, 832, 5);
    // House name, a plain sunrise over water as the pictorial mark, the grade in a solid band.
    x.fillStyle = red; fit('SAGAR', 128, 520, 800); x.fillText('SAGAR', 512, 128); x.fillStyle = ink; fit('C E M E N T S', 60, 420, 700); x.fillText('C E M E N T S', 512, 208); x.save(); x.translate(188, 164); x.fillStyle = red; x.beginPath(); x.arc(0, 0, 46, Math.PI, 0); x.fill(); x.strokeStyle = ink; x.lineWidth = 9; for (let k = 0; k < 3; k++) { x.beginPath(); for (let q = -70; q <= 70; q += 5) x[q === -70 ? 'moveTo' : 'lineTo'](q, 16 + k * 17 + Math.sin(q * 0.09 + k) * 5); x.stroke(); } x.restore();
    x.fillStyle = ink; x.beginPath(); x.moveTo(236, 250); x.lineTo(808, 250); x.lineTo(788, 356); x.lineTo(216, 356); x.closePath(); x.fill(); x.globalCompositeOperation = 'destination-out'; fit(g === 'CC' || g === 'PCC' ? 'COMPOSITE' : g, 104, 500, 800); x.fillText(g === 'CC' || g === 'PCC' ? 'COMPOSITE' : g, 512, 306); x.globalCompositeOperation = 'source-over';
    x.strokeStyle = ink; x.lineWidth = 8; x.beginPath(); x.arc(866, 160, 62, 0, 7); x.stroke(); x.fillStyle = ink; fit('50', 72, 100, 800); x.fillText('50', 866, 150); fit('KG NET', 25, 90); x.fillText('KG NET', 866, 194);
    fit('PORTLAND CEMENT', 34, 400); x.fillText(g === 'PPC' ? 'PORTLAND POZZOLANA CEMENT' : g === 'PSC' ? 'PORTLAND SLAG CEMENT' : g === 'CC' || g === 'PCC' ? 'COMPOSITE CEMENT' : 'ORDINARY PORTLAND CEMENT', 512, 390); fit('KEEP DRY', 23, 500); x.fillText('KEEP DRY  ·  USE NO HOOKS  ·  STACK UNDER COVER', 512, 426);
    x.textAlign = 'left'; x.fillStyle = cssOf([0, 0, 0.14]); x.font = `600 24px ${F}`; x.fillText(`WK ${50 + (i % 3)} / 2026   B.NO ${1200 + Math.floor(r() * 700)}`, 640 + r() * 40, 486); x.restore();
  });
  // The back of every bag: the name once, large and pale.
  { const oy = 3 * CH; x.save(); x.translate(0, oy); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = cssOf([4, 0.6, 0.42]); fit('SAGAR CEMENTS', 150, 800, 800); x.fillText('SAGAR CEMENTS', 512, 256); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.generateMipmaps = true; return t;
}
let SHEET = null; let USERS = 0;

const NOISE = 'float bh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float bn(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y); }';
/** How a bag gives under its neighbours: same function moves the skin and tilts its normal. */
const SLUMP = `${NOISE}
  float sag(vec2 p,float s){ float e=smoothstep(0.17,0.36,abs(p.x)); return (bn(p*5.5+s*61.0)-0.5)*0.026+(bn(p*15.0+s*23.0)-0.5)*0.009+(bn(vec2(p.x*9.0+s*11.0,p.y*42.0+s*7.0))-0.5)*0.013*e; }`;

/** Cloth, paper and thread. `kind` in uv2.x: 0 cloth, 1 crepe tape, 2 thread. */
export function bagMaterial(thread) {
  if (!SHEET) SHEET = sheet(); USERS++;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide, emissiveIntensity: 0 }); const U = { uInk: { value: SHEET }, uCloth: { value: colorOf([40, 0.2, 0.8]) }, uTape: { value: colorOf([34, 0.36, 0.66]) }, uYarn: { value: hsl(46, 0.22, 0.86) }, uGrey: { value: colorOf([38, 0.05, 0.52]) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aBag; attribute vec3 kind; varying vec3 vK; varying vec3 vB; varying vec4 vS; varying float vTop; ${SLUMP}`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal; { float up=sign(position.y+0.0001); float e=0.006; float s0=sag(position.xz,aBag.x+up); vec2 g=vec2(sag(position.xz+vec2(e,0.0),aBag.x+up)-s0,sag(position.xz+vec2(0.0,e),aBag.x+up)-s0)/e; objectNormal=normalize(normal-vec3(g.x,0.0,g.y)*abs(normal.y)); }\n#ifdef USE_TANGENT\nvec3 objectTangent=tangent.xyz;\n#endif`)
      .replace('#include <begin_vertex>', `vec3 transformed=position; { float up=sign(position.y+0.0001); float q=aBag.w; float mid=clamp(abs(position.y)/0.03,0.0,1.0);
        transformed.y*=q; transformed.xz*=1.0+(1.0-q)*0.09; transformed.y+=sag(position.xz,aBag.x+up)*(0.35+0.65*mid);
        transformed.z+=(bn(vec2(position.x*4.0,aBag.x*37.0))-0.5)*0.03*step(0.12,abs(position.z)); transformed.x+=(bn(vec2(position.z*5.0,aBag.x*53.0))-0.5)*0.016*step(0.3,abs(position.x));
        transformed.y-=(1.0-q)*0.02*position.x*position.x*8.0; vK=kind; vB=position; vS=aBag; vTop=up; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uInk; uniform vec3 uCloth; uniform vec3 uTape; uniform vec3 uYarn; uniform vec3 uGrey; varying vec3 vK; varying vec3 vB; varying vec4 vS; varying float vTop; ${NOISE}
      mat3 bFrame(vec3 e,vec3 n,vec2 q){ vec3 a=dFdx(e); vec3 b=dFdy(e); vec2 s=dFdx(q); vec2 t=dFdy(q); vec3 p=cross(b,n); vec3 r=cross(n,a); vec3 T=p*s.x+r*t.x; vec3 B=p*s.y+r*t.y; float d=max(dot(T,T),dot(B,B)); float k=d==0.0?0.0:inversesqrt(d); return mat3(T*k,B*k,n); }`)
      .replace('#include <normal_fragment_maps>', `
      { vec2 p=vK.yz; vec3 c=uCloth; vec3 nn=vec3(0.0,0.0,1.0); float rough=0.55; float sd=vS.x*97.0;
        if(vK.x<0.5){
          // Flat tapes 2.6 mm wide, over one and under one. Each tape has its own shade for its whole length.
          vec2 g=p/0.0026; vec2 cell=floor(g); vec2 f=fract(g)-0.5; vec2 w=fwidth(g); float near=1.0-smoothstep(0.28,0.85,max(w.x,w.y)); float warp=mod(cell.x+cell.y,2.0);
          float across=warp>0.5?f.x:f.y; float alongT=warp>0.5?f.y:f.x; float tint=warp>0.5?bh(vec2(cell.x,3.0+sd)):bh(vec2(cell.y,71.0+sd)); float ridge=1.0-pow(abs(across)*2.0,4.0); float dive=1.0-0.62*pow(abs(alongT)*2.0,3.0);
          float streak=mix(bh(vec2(floor(g.x*0.5),5.0+sd)),bh(vec2(floor(g.y*0.5),9.0+sd)),0.5); c*=0.95+0.1*mix(streak,tint,near); c*=mix(1.0,0.68+0.36*ridge*dive,near);
          vec2 b=(warp>0.5?vec2(-pow(abs(f.x)*2.0,3.0)*sign(f.x),-f.y*0.7):vec2(-f.x*0.7,-pow(abs(f.y)*2.0,3.0)*sign(f.y))); nn.xy-=b*0.55*near*vec2(1.0,1.0); rough=mix(0.6,0.42+0.2*(1.0-ridge),near);
          // Print: a little off square on every bag, thin where the cloth dips.
          vec2 q=p+vec2((bh(vec2(sd,1.0))-0.5)*0.03,(bh(vec2(sd,2.0))-0.5)*0.022); float an=(bh(vec2(sd,4.0))-0.5)*0.05; q=mat2(cos(an),-sin(an),sin(an),cos(an))*q; vec2 uvI=vec2(q.x/0.66+0.5,q.y/0.33+0.5); bool face=vTop>0.0;
          if(uvI.x>0.0&&uvI.x<1.0&&uvI.y>0.0&&uvI.y<1.0){ float k=face?floor(vS.y*8.0+0.5):6.0; vec2 cl=vec2(mod(k,2.0),floor(k*0.5)); vec2 st=(cl+vec2(uvI.x,uvI.y))/vec2(2.0,4.0); st.y=1.0-st.y; vec2 dx=dFdx(q)/vec2(1.32,-1.32); vec2 dy=dFdy(q)/vec2(1.32,-1.32); vec4 ink=textureGrad(uInk,st,dx,dy); float a=ink.a*(0.9-0.3*bn(p*60.0+sd))*mix(1.0,0.74+0.3*ridge*dive,near)*(1.0-0.55*smoothstep(0.62,0.8,bn(p*17.0+sd*1.7))); vec3 inkC=ink.a>0.004?ink.rgb/max(ink.a,0.2):ink.rgb; c=mix(c,inkC,clamp(a,0.0,1.0)*(face?0.94:0.6)); }
          // Valve: the patch folded into one corner, with its slit.
          { vec2 v=p-vec2(0.268,-0.172)*vec2(1.0,1.0); vec2 av=abs(v)-vec2(0.052,0.044); float d=max(av.x,av.y); if(face&&d<0.0){ c*=0.93; c*=1.0-0.55*(1.0-smoothstep(0.0,0.0025,abs(d+0.004))); } c*=1.0-0.5*(1.0-smoothstep(0.0,0.004,abs(d)))*(face?1.0:0.0); if(face&&abs(v.x-0.034)<0.0022&&abs(v.y)<0.034) c*=0.25; }
        } else if(vK.x<1.5){
          // Crepe paper: fine ribs across the strip, and the stitch line itself where the real thread is too far off to be drawn.
          float ribs=sin(p.y*2600.0+bn(p*300.0)*5.0); float w=fwidth(p.y*2600.0); float near=1.0-smoothstep(0.8,2.4,w); c=uTape*(0.93+0.14*bn(p*vec2(90.0,40.0)+sd)); c*=1.0+0.1*ribs*near; nn.y+=0.3*cos(p.y*2600.0)*near; rough=0.92;
          ${thread ? '' : 'float sx=abs(abs(p.x)-0.3445); float st=fract(p.y/0.0085+sd); float sw=fwidth(p.y/0.0085); float dash=mix(smoothstep(0.08,0.16,st)*(1.0-smoothstep(0.8,0.9,st)),0.7,smoothstep(0.35,1.0,sw)); float ln=1.0-smoothstep(0.0009,0.0009+max(0.0009,fwidth(p.x)*1.2),sx); c=mix(c*(1.0-0.3*(1.0-smoothstep(0.0,0.005,sx))),uYarn,ln*dash);'}
        } else { float tw=sin(p.x*4200.0+p.y*2600.0); c=uYarn*(0.86+0.14*tw); nn.x+=0.35*tw; rough=0.85; }
        // Cement: a film everywhere, heavier in the hollows and round the valve, wiped where hands and belts have been.
        float d1=bn(p*7.0+sd); float d2=bn(p*31.0+sd*2.0); float dust=vS.z*(0.16+0.95*smoothstep(0.42,0.9,d1*0.66+d2*0.36)); dust+=vS.z*0.5*(1.0-smoothstep(0.03,0.15,length(p-vec2(0.29,-0.17))))*(vTop>0.0?1.0:0.4); vec2 wp=vec2(p.x*3.0+p.y*2.0,p.y*16.0-p.x*5.0); dust*=1.0-0.6*smoothstep(0.6,0.75,bn(wp+sd*3.0)); dust=clamp(dust,0.0,0.82);
        c=mix(c,uGrey*(0.88+0.24*d2),dust); rough=mix(rough,0.97,dust); nn.xy*=1.0-dust*0.7; c*=1.0-0.16*smoothstep(0.62,0.78,bn(p*11.0-sd))*(1.0-dust);
        diffuseColor.rgb=c; roughnessFactor=rough; normal=normalize(bFrame(-vViewPosition,normal,p)*vec3(nn.xy*faceDirection,1.0)); }`)
      .replace('#include <opaque_fragment>', 'if(!(dot(outgoingLight,vec3(1.0))<1e6)) outgoingLight=vec3(0.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => (thread ? 'bagT' : 'bag'); m.addEventListener('dispose', () => { if (--USERS <= 0 && SHEET) { SHEET.dispose(); SHEET = null; USERS = 0; } }); return m;
}

/* ── Shape ──────────────────────────────────────────────────────────────── */
const G = {};
/** Half thickness of the filled bag at (x, z): flat at the sewn ends, round along the folded sides, ears at the corners. */
const thick = (u, v) => 0.0675 * Math.max(0, 1 - Math.abs(u) ** 5.5) ** 0.72 * Math.max(0, 1 - Math.abs(v) ** 4.2) ** 0.52;
function build(nx, nz, tape, thread) {
  const pos = []; const nor = []; const kd = []; const idx = []; const v3 = (x, y, z, a, b, c, k, u, v) => { pos.push(x, y, z); nor.push(a, b, c); kd.push(k, u, v); return pos.length / 3 - 1; };
  const L = BAG.l / 2 - 0.018; const W = BAG.w / 2; const shape = (u, v) => { const x = u * L * (1 - 0.022 * (1 - Math.abs(v) ** 3) * Math.abs(u) ** 6); const z = v * W * (1 - 0.055 * (1 - Math.abs(u) ** 2.4) * 0.4 - 0.035 * (Math.abs(u) ** 9) * -1); return [x, z]; };
  const cell = (i, n) => { const t = -1 + (2 * i) / n; return Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.35); };
  for (const s of [1, -1]) { const b0 = pos.length / 3; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const u = cell(i, nx); const v = cell(j, nz); const [x, z] = shape(u, v); const y = 0.0025 + thick(u, v); const e = 0.004; const du = (thick(Math.min(1, u + e), v) - thick(Math.max(-1, u - e), v)) / (2 * e * L); const dv = (thick(u, Math.min(1, v + e)) - thick(u, Math.max(-1, v - e))) / (2 * e * W); const l = Math.hypot(du, 1, dv); const edge = Math.abs(v) > 0.999; v3(x, s * y, z, edge ? 0 : -du / l, edge ? 0 : s / l, edge ? Math.sign(v) : -dv / l, 0, x, z); } for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = b0 + i * (nz + 1) + j; if (s > 0) idx.push(a, a + 1, a + nz + 2, a, a + nz + 2, a + nz + 1); else idx.push(a, a + nz + 2, a + 1, a, a + nz + 1, a + nz + 2); } }
  // Ends: the flat lip, wrapped on both faces and over the edge by the paper strip.
  const n = tape; const wob = (z, s) => 0.0016 * Math.sin(z * 60 + s * 2) + 0.001 * Math.sin(z * 137 + s); for (const s of [-1, 1]) { const x0 = s * (L - 0.017); const x1 = s * (BAG.l / 2 + 0.002); const prof = [[x0, 0.0085], [x0 + s * 0.004, 0.0075], [x1 - s * 0.003, 0.0052], [x1, 0.002], [x1, -0.002], [x1 - s * 0.003, -0.0052], [x0 + s * 0.004, -0.0075], [x0, -0.0085]]; const b0 = pos.length / 3; for (let i = 0; i <= n; i++) { const z = (-1 + (2 * i) / n) * (W + 0.004); prof.forEach(([x, y], k) => { const nx1 = k === 3 || k === 4 ? s : 0; v3(x + wob(z, s) * (Math.abs(x - x1) < 0.004 ? 1 : 0.6), y, z, nx1, nx1 ? 0 : k < 4 ? 1 : -1, 0, 1, x, z); }); } const m = prof.length; for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) { const a = b0 + i * m + k; if (s > 0) idx.push(a, a + m + 1, a + 1, a, a + m, a + m + 1); else idx.push(a, a + 1, a + m + 1, a, a + m + 1, a + m); } }
  if (thread) {
    // Chain stitch: on the face a row of open loops, each held by the next; on the back straight runs. Tails are left hanging at the far corner.
    const tube = (pts, r) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const g = new THREE.TubeGeometry(c, pts.length * 2, r, 5, false); const b0 = pos.length / 3; const P = g.attributes.position; const N = g.attributes.normal; for (let i = 0; i < P.count; i++) v3(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), 2, P.getX(i), P.getZ(i)); for (let i = 0; i < g.index.count; i++) idx.push(b0 + g.index.getX(i)); g.dispose(); };
    const V = (x, y, z) => new THREE.Vector3(x, y, z); const st = 0.0085; const N = Math.floor((BAG.w - 0.012) / st);
    for (const s of [-1, 1]) { const xs = s * 0.3445; const top = []; const back = []; for (let i = 0; i < N; i++) { const z = -BAG.w / 2 + 0.006 + i * st; const w = 0.0017; top.push(V(xs, 0.0083, z), V(xs - w, 0.0098, z + st * 0.32), V(xs - w * 0.9, 0.0096, z + st * 0.78), V(xs, 0.0086, z + st * 1.02), V(xs + w * 0.9, 0.0096, z + st * 0.78), V(xs + w, 0.0099, z + st * 0.3), V(xs, 0.0104, z + st * 0.08), V(xs, 0.0088, z + st * 0.6)); back.push(V(xs, -0.0068, z), V(xs, -0.0094, z + st * 0.5)); } tube(top, 0.00078); back.push(V(xs, -0.0068, BAG.w / 2 - 0.004)); tube(back, 0.0008); for (const [q, l] of [[0, 0.075], [0.004, 0.052]]) tube([V(xs + q, 0.0085, BAG.w / 2 - 0.008), V(xs + q * 2, 0.0075, BAG.w / 2 + 0.008), V(xs + s * 0.006 + q, -0.006, BAG.w / 2 + 0.018), V(xs + s * 0.012 - q, -0.02 - l * 0.35, BAG.w / 2 + 0.021 + q), V(xs + s * 0.006, -0.02 - l * 0.7, BAG.w / 2 + 0.016), V(xs + s * 0.016 + q * 2, -0.02 - l, BAG.w / 2 + 0.022)], 0.00075); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kd, 3)); g.setIndex(idx); g.boundingBox = new THREE.Box3(V3(-0.38, -0.09, -0.27), V3(0.38, 0.09, 0.27)); g.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 0.48); return g;
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** Shared shapes: 0 with thread, 1 close, 2 the rest. */
const shape = (k) => G[k] || (G[k] = [() => build(44, 30, 60, true), () => build(26, 18, 24, false), () => build(9, 6, 3, false)][k]());

const M4 = new THREE.Matrix4(); const P = new THREE.Vector3(); const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
/** A set of bags drawn together. put() places one; focus() swaps the nearest for the detailed ones. Matrices are in the frame the group hangs in. */
export class Bags {
  constructor(max, { hero = 10, close = 60, shadow = true } = {}) {
    this.max = max; this.n = 0; this.hero = Math.min(hero, max); this.near = Math.min(close, max); this.group = new THREE.Group(); this.m = new Float32Array(max * 16); this.s = new Float32Array(max * 4); this.mat = bagMaterial(false); this.matT = bagMaterial(true); this.materials = [this.mat, this.matT];
    this.lod = [[0, this.hero, this.matT], [1, this.near, this.mat], [2, max, this.mat]].map(([k, n, mat]) => { const g = new THREE.BufferGeometry(); const b = shape(k); g.setAttribute('position', b.attributes.position); g.setAttribute('normal', b.attributes.normal); g.setAttribute('kind', b.attributes.kind); g.setIndex(b.index); g.boundingBox = b.boundingBox.clone(); g.boundingSphere = b.boundingSphere.clone(); const a = new THREE.InstancedBufferAttribute(k === 2 ? this.s : new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aBag', a); const x = new THREE.InstancedMesh(g, mat, n); if (k === 2) x.instanceMatrix = new THREE.InstancedBufferAttribute(this.m, 16); x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.frustumCulled = false; x.castShadow = shadow && k === 2; x.receiveShadow = true; x.count = 0; x.userData.bags = true; this.group.add(x); return x; });
    this.out = []; this.key = '';
  }
  /** Bag i: matrix, seed 0–1, grade index, dust 0–1, how full (1 = 50 kg). */
  put(i, m, seed, grade = 0, dust = 0.4, full = 1) { m.toArray(this.m, i * 16); this.s[i * 4] = seed; this.s[i * 4 + 1] = grade / 8; this.s[i * 4 + 2] = dust; this.s[i * 4 + 3] = full; if (i >= this.n) this.n = i + 1; this.dirty = true; }
  clear() { this.n = 0; this.dirty = true; }
  /** `eye` in the same frame as the matrices. */
  focus(eye) {
    const far = this.lod[2]; for (const [i, m] of this.out) this.m.set(m, i * 16); this.out.length = 0; const c = []; if (eye) for (let i = 0; i < this.n; i++) { const d = (this.m[i * 16 + 12] - eye.x) ** 2 + (this.m[i * 16 + 13] - eye.y) ** 2 + (this.m[i * 16 + 14] - eye.z) ** 2; if (d < 90) c.push([d, i]); } c.sort((a, b) => a[0] - b[0]);
    let a = 0; let b = 0; for (const [d, i] of c) { const k = d < 16 && a < this.hero ? 0 : b < this.near ? 1 : -1; if (k < 0) break; const x = this.lod[k]; const j = k ? b++ : a++; M4.fromArray(this.m, i * 16); x.setMatrixAt(j, M4); x.geometry.attributes.aBag.array.set(this.s.subarray(i * 4, i * 4 + 4), j * 4); this.out.push([i, this.m.slice(i * 16, i * 16 + 16)]); }
    for (const [i] of this.out) HIDE.toArray(this.m, i * 16); this.lod[0].count = a; this.lod[1].count = b; far.count = this.n; for (const x of this.lod) { x.visible = x.count > 0; if (x.count) { x.instanceMatrix.needsUpdate = true; x.geometry.attributes.aBag.needsUpdate = true; } } this.dirty = false;
  }
  /** Eye given in the world: call each frame; it does work only when something changed or the camera moved. */
  look(camera) { this.group.updateWorldMatrix(true, false); P.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(M4.copy(this.group.matrixWorld).invert()); const k = `${P.x.toFixed(1)}|${P.y.toFixed(1)}|${P.z.toFixed(1)}`; if (this.dirty || k !== this.key) { this.key = k; this.focus(P); } }
}

/* ── Stacking ───────────────────────────────────────────────────────────── */
/**
 * Places for bags on a floor len × w, layer by layer, starting at the +x end. Bags lie along
 * the load in one layer and across it in the next, so every joint is covered. Returns
 * [x, y, z, ry, tilt] per bag, x from 0 (front) to −len.
 */
export function brick(len, w, count, seed = 'load', lift = 0.128) {
  const r = rng(seed); const out = []; const j = (a) => (r() - 0.5) * a;
  for (let l = 0; out.length < count && l < 40; l++) { const along = l % 2 === 0; const a = along ? BAG.l : BAG.w; const b = along ? BAG.w : BAG.l; const nx = Math.floor(len / (a * 0.985)); const nz = Math.floor((w + 0.04) / (b * 0.985)); const px = len / nx; const pz = Math.min(w / nz, b * 1.03); for (let i = 0; i < nx && out.length < count; i++) for (let q = 0; q < nz && out.length < count; q++) { const k = i % 2 ? nz - 1 - q : q; out.push([-(i + 0.5) * px + j(0.035), l * lift + BAG.h * 0.5 + j(0.012), (k - (nz - 1) / 2) * pz + j(0.03), (along ? 0 : Math.PI / 2) + (r() < 0.5 ? Math.PI : 0) + j(0.09), j(0.07), j(0.05)]); } }
  return out;
}
const E = new THREE.Euler(); const Q = new THREE.Quaternion(); const S1 = new THREE.Vector3(1, 1, 1); const PV = new THREE.Vector3();
export const bagMatrix = (m, x, y, z, ry = 0, rx = 0, rz = 0) => m.compose(PV.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S1);
/** One close-up bag as an ordinary mesh, for the workbench. `mat` comes from bagMaterial(true). */
export function oneBag(mat, seed, grade = 0, dust = 0.3, full = 1) {
  const src = shape(0); const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'kind']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); const n = src.attributes.position.count; const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([seed, grade / 8, dust, full], i * 4); g.setAttribute('aBag', new THREE.BufferAttribute(a, 4));
  g.boundingBox = src.boundingBox.clone(); g.boundingSphere = src.boundingSphere.clone(); return new THREE.Mesh(g, mat);
}
