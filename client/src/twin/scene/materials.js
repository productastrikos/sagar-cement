// Every physical colour of the 3D plant, in one place. Status and interface
// colours come from the design tokens; the ones here are what things are made
// of (concrete, brick, clinker). They are given as hue, saturation, lightness,
// then the surface they have: layer (detail.js), roughness, metalness, and how
// readily dust and rust take hold.
import * as THREE from 'three';

const S = THREE.SRGBColorSpace;
const M = {
  concrete: [38, 0.07, 0.56, 'conc', 0.92, 0, 1], concreteDark: [36, 0.07, 0.42, 'conc', 0.94, 0, 1], slip: [38, 0.1, 0.6, 'slip', 0.9, 0, 0.9], plaster: [42, 0.14, 0.72, 'plaster', 0.92, 0, 0.7], fire: [14, 0.2, 0.36, 'conc', 0.95, 0, 0.8],
  steel: [210, 0.04, 0.58, 'steel', 0.42, 0.85, 0.6], polished: [212, 0.03, 0.66, 'steel', 0.24, 0.95, 0.12], cast: [30, 0.05, 0.27, 'steel', 0.55, 0.6, 0.35], zinc: [205, 0.05, 0.6, 'paint', 0.5, 0.65, 0.7], greased: [32, 0.18, 0.13, 'steel', 0.28, 0.7, 0.05],
  steelDark: [205, 0.13, 0.36, 'paint', 0.62, 0, 0.9], frameRed: [10, 0.34, 0.3, 'paint', 0.66, 0, 0.9], clad: [200, 0.05, 0.64, 'corr', 0.5, 0.25, 0.8], cladDark: [208, 0.13, 0.42, 'panel', 0.58, 0, 0.9], cladBlue: [208, 0.32, 0.4, 'corr', 0.5, 0.1, 0.8], roof: [206, 0.09, 0.5, 'corr', 0.55, 0.25, 1], casing: [198, 0.07, 0.55, 'panel', 0.58, 0.05, 0.9],
  shell: [22, 0.16, 0.33, 'plate', 0.7, 0.35, 0.25], duct: [32, 0.06, 0.5, 'plate', 0.62, 0.3, 0.8], jacket: [205, 0.03, 0.68, 'jacket', 0.36, 0.75, 0.6], vessel: [28, 0.08, 0.47, 'plate', 0.66, 0.2, 0.8],
  brick: [16, 0.42, 0.34, 'brick', 0.95, 0, 0], coating: [22, 0.26, 0.24, 'gran', 0.95, 0, 0], castable: [34, 0.15, 0.5, 'plaster', 0.95, 0, 0], rail: [44, 0.78, 0.44, 'paint', 0.55, 0, 0.6], guard: [40, 0.8, 0.45, 'paint', 0.55, 0, 0.7], motor: [212, 0.42, 0.33, 'paint', 0.48, 0.05, 0.75], pump: [6, 0.5, 0.33, 'paint', 0.52, 0.05, 0.7], green: [152, 0.22, 0.31, 'paint', 0.5, 0.05, 0.75],
  white: [44, 0.06, 0.8, 'paint', 0.5, 0, 0.6], grey: [206, 0.04, 0.52, 'paint', 0.55, 0.05, 0.8], red: [6, 0.62, 0.38, 'paint', 0.52, 0, 0.6], black: [220, 0.06, 0.07, 'paint', 0.6, 0, 0.5], rubber: [220, 0.05, 0.09, 'paint', 0.9, 0, 0.6], copper: [24, 0.5, 0.42, 'steel', 0.4, 0.85, 0.2], porcelain: [14, 0.42, 0.2, 'steel', 0.18, 0, 0.3], polymer: [210, 0.06, 0.48, 'paint', 0.5, 0, 0.4], glass: [200, 0.25, 0.4, 'paint', 0.1, 0, 0], panel: [219, 0.52, 0.17, 'steel', 0.22, 0.1, 0.04], tread: [205, 0.05, 0.45, 'tread', 0.55, 0.55, 0.6], grating: [205, 0.05, 0.47, 'steel', 0.55, 0.7, 0.4],
  limestone: [40, 0.16, 0.62, 'gran', 0.97, 0, 0], meal: [36, 0.24, 0.68, 'soil', 0.98, 0, 0], coal: [24, 0.07, 0.07, 'gran', 0.85, 0, 0], clinker: [32, 0.08, 0.2, 'gran', 0.95, 0, 0], cement: [70, 0.04, 0.54, 'soil', 0.98, 0, 0], slag: [46, 0.24, 0.6, 'gran', 0.97, 0, 0], gravel: [36, 0.07, 0.48, 'gran', 0.97, 0, 0.4], water: [178, 0.24, 0.17, 'steel', 0.08, 0.1, 0],
  // Gudipadu: tan frame concrete, orange-tan silo concrete, blue-green head frames, sheets faded red-brown and sky blue, yellow plaster, red laterite.
  rcc: [31, 0.15, 0.5, 'slip', 0.92, 0, 0.8], siloTan: [27, 0.21, 0.48, 'slip', 0.92, 0, 0.7], teal: [196, 0.24, 0.29, 'paint', 0.62, 0, 0.8], brownClad: [13, 0.26, 0.4, 'corr', 0.6, 0.05, 1], rustRoof: [14, 0.26, 0.5, 'corr', 0.65, 0.05, 1], paleRoof: [34, 0.1, 0.68, 'corr', 0.6, 0.1, 1], skyClad: [204, 0.3, 0.56, 'corr', 0.55, 0.05, 0.8], yellow: [41, 0.5, 0.7, 'plaster', 0.92, 0, 0.5],
  laterite: [13, 0.42, 0.32, 'soil', 1, 0, 0.1], scrub: [56, 0.24, 0.27, 'soil', 1, 0, 0.1], straw: [43, 0.4, 0.42, 'soil', 1, 0, 0.1], thicket: [84, 0.28, 0.16, 'soil', 1, 0, 0.1], ash: [40, 0.05, 0.62, 'soil', 1, 0, 0.1], dirt: [26, 0.24, 0.39, 'soil', 1, 0, 0.2], track: [34, 0.17, 0.5, 'soil', 1, 0, 0.3],
  hay: [43, 0.27, 0.4, 'soil', 1, 0, 0], weed: [62, 0.24, 0.25, 'soil', 1, 0, 0], brush: [18, 0.22, 0.26, 'soil', 1, 0, 0], shrubs: [78, 0.24, 0.11, 'soil', 1, 0, 0], wornEarth: [28, 0.22, 0.44, 'soil', 1, 0, 0], dustPale: [36, 0.08, 0.58, 'soil', 1, 0, 0], clay: [20, 0.33, 0.39, 'soil', 1, 0, 0],
  soil: [32, 0.24, 0.4, 'soil', 1, 0, 0.3], yard: [40, 0.05, 0.42, 'slab', 0.93, 0, 0.35], pave: [40, 0.06, 0.48, 'slab', 0.92, 0, 0.3], asphalt: [220, 0.03, 0.19, 'asph', 0.94, 0, 0.35], line: [48, 0.1, 0.72, 'asph', 0.85, 0, 0.6], grass: [68, 0.24, 0.29, 'soil', 1, 0, 0.1], leaf: [88, 0.3, 0.24, 'soil', 0.95, 0, 0], trunk: [28, 0.22, 0.24, 'soil', 1, 0, 0], rock: [36, 0.16, 0.5, 'gran', 1, 0, 0], bag: [36, 0.24, 0.64, 'paint', 0.9, 0, 0.4], wood: [31, 0.32, 0.4, 'slip', 0.9, 0, 0.4], cab: [24, 0.68, 0.42, 'paint', 0.34, 0.1, 0.55],
};
const cache = {};
export const hsl = (h, s, l) => new THREE.Color().setHSL(h / 360, s, l, S);
export function colorOf(c, k = 1) {
  if (Array.isArray(c)) return hsl(...c).multiplyScalar(k);
  if (c?.isColor) return k === 1 ? c : c.clone().multiplyScalar(k);
  const base = cache[c] || (cache[c] = hsl(M[c][0], M[c][1], M[c][2]));
  return k === 1 ? base : base.clone().multiplyScalar(k);
}
const SURF = Object.fromEntries(Object.entries(M).map(([k, m]) => [k, { s: m[3], r: m[4], mt: m[5], d: m[6] }])); const PLAIN = { s: 'paint', r: 0.55, mt: 0, d: 0.6 };
/** How a named material is finished: layer, roughness, metalness, dust. */
export const surfaceOf = (c) => SURF[c] || PLAIN;
export const cssOf = (c) => `#${colorOf(c).getHexString()}`;

/** Colour of a glowing body at t °C. Dark below ~550 °C, red, orange, then near white. `gain` pushes it into bloom. */
export function heat(t, gain = 1) {
  const u = THREE.MathUtils.clamp((t - 520) / 1500, 0, 1);
  if (u <= 0) return colorOf('clinker').clone();
  const c = hsl(6 + u * 44, 1, 0.14 + 0.62 * u ** 0.8); const dark = colorOf('clinker');
  return dark.clone().lerp(c, Math.min(1, u * 6)).multiplyScalar(0.55 + gain * (0.35 + u * 1.5));
}
/** Shell-scanner palette, as operators see it: blue where the tyres shade the shell, green normal, yellow and orange to watch, red to act, white past 500 °C. */
const SCAN = [[100, 230, 0.7, 0.1], [150, 224, 0.75, 0.24], [185, 158, 0.6, 0.28], [260, 108, 0.62, 0.4], [285, 58, 0.85, 0.48], [340, 45, 0.95, 0.52], [355, 32, 0.95, 0.5], [390, 20, 0.95, 0.48], [405, 6, 0.9, 0.45], [450, 0, 0.85, 0.4], [520, 30, 0.6, 0.94]];
export function thermal(t) {
  const k = Math.max(1, SCAN.findIndex((q) => q[0] >= t)); const last = SCAN.length - 1; const b = t >= SCAN[last][0] ? last : k; const [t0, ...p] = SCAN[b - 1]; const [t1, ...q] = SCAN[b];
  return hsl(...p).lerp(hsl(...q), THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1));
}

/** Infrared palette for the whole plant, cool to hot. The steps are uneven on purpose: most skins lie between 30 and 120 °C. */
export const IR = [[20, 232, 0.5, 0.12], [40, 246, 0.5, 0.31], [60, 276, 0.6, 0.41], [80, 306, 0.68, 0.45], [100, 336, 0.8, 0.5], [150, 8, 0.86, 0.5], [200, 23, 0.95, 0.52], [300, 38, 1, 0.55], [400, 50, 1, 0.7], [500, 56, 1, 0.94]];
export function infrared(t) {
  const n = IR.length - 1; const k = THREE.MathUtils.clamp(IR.findIndex((q) => q[0] >= t), t >= IR[n][0] ? n : 1, n); const [a, ...p] = IR[k - 1]; const [b, ...q] = IR[k];
  return hsl(...p).lerp(hsl(...q), THREE.MathUtils.clamp((t - a) / (b - a), 0, 1));
}

/** Sky, light and exposure for the two themes: light = hazy working day, dark = last light with the plant lit. */
export function mood(dark) {
  return dark ? {
    top: hsl(212, 0.26, 0.15), mid: hsl(210, 0.14, 0.34), low: hsl(32, 0.2, 0.56), ground: hsl(34, 0.06, 0.13), fog: hsl(210, 0.1, 0.27), fogNear: 380, fogFar: 1500, cloud: 0.45,
    sun: hsl(34, 0.46, 0.8), sunI: 4.6, sunPos: [-250, 185, 260], hemiSky: hsl(210, 0.18, 0.58), hemiGround: hsl(34, 0.1, 0.24), hemiI: 0.6, fill: hsl(210, 0.26, 0.68), fillI: 0.5,
    env: 0.85, exposure: 1.5, bloom: [0.22, 0.42, 1.2], ao: 1, lamps: 0.2, soil: 0.72, dust: hsl(36, 0.08, 0.5), hill: hsl(212, 0.15, 0.19),
  } : {
    top: hsl(212, 0.38, 0.5), mid: hsl(210, 0.22, 0.74), low: hsl(38, 0.24, 0.86), ground: hsl(36, 0.14, 0.42), fog: hsl(206, 0.14, 0.78), fogNear: 420, fogFar: 1700, cloud: 0.75,
    sun: hsl(40, 0.6, 0.86), sunI: 4.2, sunPos: [190, 230, 210], hemiSky: hsl(210, 0.3, 0.8), hemiGround: hsl(36, 0.2, 0.46), hemiI: 0.55, fill: hsl(210, 0.3, 0.8), fillI: 0.3,
    env: 0.8, exposure: 1.32, bloom: [0.06, 0.45, 1.3], ao: 1, lamps: 0, soil: 1, dust: hsl(38, 0.12, 0.62), hill: hsl(208, 0.16, 0.5),
  };
}
export const RUST = hsl(18, 0.56, 0.2); export const BARE = hsl(210, 0.05, 0.46);
/** Token string → THREE.Color (rgba alpha is dropped). */
export function tokenColor(s) {
  const c = new THREE.Color();
  if (!s) return c.setScalar(0.5);
  return c.set(s.startsWith('rgba') ? s.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgb($1,$2,$3)') : s);
}

/** Burner flame: layered noise pulled along the kiln, white at the root and orange at the tip. */
export function flameMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, clipping: false,
    uniforms: { t: { value: 0 }, power: { value: 1 }, hot: { value: heat(1950, 1.6) }, mid: { value: heat(1450, 1.3) }, tip: { value: heat(1000, 0.9) } },
    vertexShader: 'varying vec3 vN; varying vec3 vE; varying vec2 vUv; void main(){ vUv=uv; vN=normalMatrix*normal; vec4 q=modelViewMatrix*vec4(position,1.0); vE=q.xyz; gl_Position=projectionMatrix*q; }',
    fragmentShader: `varying vec3 vN; varying vec3 vE; varying vec2 vUv; uniform float t; uniform float power; uniform vec3 hot; uniform vec3 mid; uniform vec3 tip;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
      float n(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float u=vUv.y; float s=n(vec2(abs(vUv.x-0.5)*7.0,u*4.0-t*2.6))*0.6+n(vec2(abs(vUv.x-0.5)*17.0,u*11.0-t*5.2))*0.4; float edge=pow(abs(dot(normalize(vN),normalize(vE))),1.6);
        // The jet stays dark for its first stretch: fuel that has left the burner but not caught yet.
        float lit=0.06+0.94*smoothstep(0.03,0.17,u+(s-0.5)*0.09); float a=smoothstep(1.02,0.12,u+s*0.6-0.18*power)*0.8*edge*(0.45+0.75*s)*lit; vec3 c=mix(hot,mid,smoothstep(0.0,0.45,u)); c=mix(c,tip,smoothstep(0.4,1.0,u));
        gl_FragColor=vec4(c*(0.7+0.5*s)*power,a); }`,
  });
}
/** Sky dome: haze near the horizon and thin high cloud. Below the horizon it takes the ground colour, for reflections. */
export function skyMaterial(m, forEnv = false) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: m.top }, mid: { value: m.mid }, low: { value: m.low }, gnd: { value: m.ground }, sun: { value: new THREE.Vector3(...m.sunPos).normalize() }, sc: { value: m.sun }, cl: { value: m.cloud }, env: { value: forEnv ? 1 : 0 }, fog: { value: m.fog }, hill: { value: m.hill } },
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 gnd; uniform vec3 sun; uniform vec3 sc; uniform vec3 fog; uniform vec3 hill; uniform float cl; uniform float env;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
      float n(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return n(p)*0.5+n(p*2.1+3.1)*0.27+n(p*4.3+7.7)*0.15+n(p*9.1+1.3)*0.08; }
      void main(){ vec3 d=normalize(vD); float y=clamp(d.y,0.0,1.0); vec3 c=mix(low,mid,smoothstep(0.0,0.2,y)); c=mix(c,top,smoothstep(0.12,0.8,y));
        vec2 q=d.xz/(d.y+0.16); float k=smoothstep(0.46,0.78,fb(vec2(q.x*0.9,q.y*2.1)+4.0))*smoothstep(0.02,0.24,y)*cl; c=mix(c,mix(mid,vec3(1.0),0.45)*1.06,k*0.55);
        float s=max(dot(d,sun),0.0); c+=sc*(pow(s,900.0)*(env>0.5?6.0:1.2)+pow(s,9.0)*0.16);
        if(env>0.5){ c=mix(c,gnd,smoothstep(0.02,-0.06,d.y)); c*=1.0+y*0.3; } else { c=mix(fog,c,smoothstep(-0.005,0.11,d.y));
          // Low ridges a long way off: two rows of flat-topped hills, crisp against the sky.
          vec2 a=normalize(d.xz+vec2(1e-5)); float r1=0.004+0.034*smoothstep(0.42,0.78,fb(a*2.3+7.0))+0.004*n(a*46.0); float r2=0.001+0.017*smoothstep(0.35,0.7,fb(a*4.1+2.0))+0.003*n(a*70.0); float eg=max(cameraPosition.y,0.0)/1650.0+0.004; vec3 hc=mix(fog,hill,smoothstep(-eg,-eg*0.15,d.y)); float far1=smoothstep(0.0012,-0.0012,d.y-r1); float far2=smoothstep(0.001,-0.001,d.y-r2); c=mix(c,mix(hc,fog,0.42),far1); c=mix(c,mix(hc,fog,0.16),far2); }
        gl_FragColor=vec4(c,1.0);
        #include <colorspace_fragment>
      }`,
  });
}
