// The 3D plant as one object the page can drive. React hands it a plain state
// (what is selected, how it is opened, the zone colours, the live values) and
// it eases everything toward that state each frame. No React in here.
import * as THREE from 'three';
import { Kit, surfaces } from './kit';
import { builderOf, siteOf } from './builders';
import { connectors, buildConnectors, buildSite } from './site';
import { Staff } from './staff';
import { crew } from './crew';
import { Fleet, prepare } from './trucks';
import { mood, skyMaterial, tokenColor, colorOf, infrared, RUST, BARE } from './materials';
import { detailed, infra, irGroup, losing, showing, weather } from './detail';
import { cooled, skins } from '../model/thermal';
import { rng } from '../model/signals';
import { OVER, shotOf } from './shots';
import { Bench } from './bench';
import { forecourt } from './yard';
import { assemblyOf } from '../model/anatomy';

const ease = (a, b, dt, k = 5) => a + (b - a) * (1 - Math.exp(-k * dt));
const V3 = THREE.Vector3; const UP = new V3(0, 1, 0);
const SHORT = 0.02;
const MATE = { kiln: 'cooler', cooler: 'kiln' }; // the burning zone runs through both, so they open together
const NEAR = 125; // metres from which bolts, treads and other fine parts are drawn

export class World {
  constructor({ equipment, type, dark, tokens, plant, yard }) {
    equipment = prepare(equipment, yard);
    this.root = new THREE.Group(); const real = siteOf(equipment); this.real = real; this.mood = mood(dark); if (real) this.mood.sunPos = real.LIGHT[dark ? 'dusk' : 'day']; this.haze = real?.LIGHT || { near: 1.05, reach: 620 }; this.type = type; this.dark = dark; this.time = 0; this.handles = new Map(); this.disposables = [];
    const t = (n) => tokenColor(tokens[n]);
    this.c = { normal: t('app-success'), warning: t('app-warning'), critical: t('app-danger'), none: t('app-text-faint'), accent: t('app-accent'), teal: t('app-teal'), violet: t('app-violet'), advisory: t('app-advisory') };
    this.state = { sel: {}, view: 'solid', isolate: false, layers: {}, rags: {}, live: {}, flow: [], motion: true };
    weather.uDustC.value.copy(this.mood.dust); weather.uRust.value.copy(RUST); weather.uBare.value.copy(BARE); this.focus = { p: new V3(0, 4, -22), d: 480 };
    this.lights(); this.siteMats = surfaces(); const skin = (S, t) => { const g = irGroup(t); for (const x of Object.values(S)) if (x.userData.detailed) x.userData.ir = g; };
    skin(this.siteMats, 39);
    this.site = real ? real.build(this.mood, this.siteMats) : buildSite(this.mood, this.siteMats, type); this.root.add(this.site); this.flora = []; this.site.traverse((o) => { if (o.userData.tick) this.flora.push(o.userData.tick); });
    for (const eq of equipment) this.addEquipment(eq);
    { const h = [...this.handles.values()].find((q) => q.eq.zone === 'gate'); if (h?.api.signs) this.site.add(forecourt({ api: h.api, gate: { ...h.eq.at }, real: !!real, m: this.mood, k: real || this.mood.soil < 1 ? (this.mood.soil < 1 ? 0.8 : 1) : 1, mats: this.siteMats })); this.flora = []; this.site.traverse((o) => { if (o.userData.tick) this.flora.push(o.userData.tick); }); }
    this.links = (real || { connectors }).connectors(equipment, type); this.linkMats = surfaces(); skin(this.linkMats, 42); this.linkBuilt = buildConnectors(this.links, this.linkMats); this.lanes = this.linkBuilt.lanes; this.root.add(this.linkBuilt.root); this.linkGhost = 1; this.fines = []; for (const o of [this.site, this.linkBuilt.root]) o.traverse((x) => { if (x.userData.fine) { x.visible = false; this.fines.push(x); } });
    this.traffic = new Fleet({ equipment, yard, plant, ground: real?.LANES.ground, sunDir: this.sunDir, dark, c: this.c }); this.root.add(this.traffic.group); this.posts = ['gate', 'packing'].map((z) => [...this.handles.values()].find((h) => h.eq.zone === z)); this.staff = this.posts[0]?.api.signs ? new Staff(this.root, this.posts[0], { sunDir: this.sunDir, dark }) : null;
    this.plumes(); this.streams = this.makeStreams(); this.probe = this.makeProbe();
    this.bench = new Bench(this.c); this.root.add(this.bench.root);
    // A stopped machine sends rings of light over the ground, so it is found at once from any side.
    this.alarm = new THREE.Mesh(new THREE.RingGeometry(0.968, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.c.critical, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.alarm.renderOrder = 3; this.alarm.visible = false; this.alarm2 = this.alarm.clone(); this.alarm2.material = this.alarm.material.clone(); this.root.add(this.alarm, this.alarm2);
    this.root.updateMatrixWorld(true); this.traffic.settle(this.root, (o) => o === this.sky || o === this.bench.root);
    { const c = crew([...this.handles.values()], this.traffic.sim?.lanes, this.root, (o) => o === this.sky || o === this.bench.root || o === this.staff?.group); this.open = c.open; if (this.staff) this.staff.crew = c.list; }
    for (const h of this.handles.values()) this.footprint(h);
    this.shadowDirty = 3;
  }

  lights() {
    const m = this.mood; const sun = new THREE.DirectionalLight(m.sun, m.sunI); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; this.sun = sun; this.sunDir = new V3(...m.sunPos).normalize(); this.shade = { r: 0, p: new V3(1e9, 0, 0) };
    const fill = new THREE.DirectionalLight(m.fill, m.fillI); fill.position.set(-220, 120, -200); const rim = new THREE.DirectionalLight(m.fill, m.fillI * 0.6); rim.position.set(260, 60, -160);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 48, 32), skyMaterial(m)); this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.hemi = new THREE.HemisphereLight(m.hemiSky, m.hemiGround, m.hemiI); this.fill = fill; this.root.add(sun, sun.target, fill, rim, this.hemi, this.sky); this.fitSun();
  }
  /** Keep the shadow map on what the camera looks at, so a close-up gets sharp shadows and the plant view gets all of them. */
  fitSun() {
    const want = THREE.MathUtils.clamp(this.focus.d * 0.8, this.bench?.on ? 13 : 26, 340); const S = this.shade; let r = S.r; if (!r || want > r * 1.02 || want < r * 0.62) r = want * 1.2; const c = this.focus.p; if (r === S.r && c.distanceTo(S.p) < r * 0.16) return;
    S.r = r; S.p.copy(c); const cam = this.sun.shadow.camera; cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 1; cam.far = 1100; cam.updateProjectionMatrix(); const px = (2 * r) / this.sun.shadow.mapSize.x; this.sun.shadow.normalBias = px * 1.6;
    // Move in whole texels, seen from the sun, so edges do not crawl.
    const X = new V3().crossVectors(new V3(0, 1, 0), this.sunDir).normalize(); const Y = new V3().crossVectors(this.sunDir, X); const p = new V3().addScaledVector(X, Math.round(c.dot(X) / px) * px).addScaledVector(Y, Math.round(c.dot(Y) / px) * px).addScaledVector(this.sunDir, c.dot(this.sunDir)); this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.sunDir, 560); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld(); this.shadowDirty = Math.max(this.shadowDirty || 0, 1);
  }

  addEquipment(eq) {
    const make = builderOf(eq); if (!make) return;
    const K = new Kit(); K.earth = true; const api = make(K, eq); const mats = surfaces(); const move = { value: 0 }; mats.belt = detailed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { move }); const built = K.finish(mats); K.built = built;
    const own = api.own || []; const root = built.root; root.position.set(eq.at.x, 0, eq.at.z); const ry = eq.at.ry || 0; root.rotation.y = ry;
    const all = new Set(); root.traverse((o) => { if (o.material) { all.add(o.material); if (o.userData.own && o.isMesh && !o.userData.inner && !o.material.isMeshBasicMaterial && !o.userData.flat) o.castShadow = true; } });
    all.forEach((x) => { x.userData.o = x.opacity; x.userData.tr = x.transparent; x.userData.dw = x.depthWrite; });
    root.updateMatrixWorld(true); const box = new THREE.Box3(); root.traverse((o) => { if (o.isMesh && !o.userData.inner) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    const size = box.getSize(new V3()); const mid = box.getCenter(new V3());
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z)); proxy.position.copy(mid); proxy.visible = false; proxy.userData.eq = eq.id; proxy.updateMatrixWorld(true);
    /* The cut face looks along the machine's own front (+z, or `cutRy` away from it), wherever the machine is turned. */ const face = new V3(0, 0, 1).applyAxisAngle(UP, ry + (api.cutRy || 0)); const front = Math.max(...[box.min.x, box.max.x].flatMap((x) => [box.min.z, box.max.z].map((z) => x * face.x + z * face.z))) + 2; const cz = face.dot(root.position) + (api.cutZ ?? 0);
    const planes = [new THREE.Plane(face.clone().negate(), front), ...(api.openTop ? [new THREE.Plane(new V3(0, -1, 0), box.max.y + 2)] : [])];
    const h = { eq, api, built, root, mats, move, near: false, fines: [], cut: [mats.std, mats.grate, mats.glow, mats.glass, mats.belt, ...(mats.sign ? [mats.sign] : []), ...own], all: [...all], box, proxy, planes, cz, front, ry, cur: { op: 1, cut: 0, out: 0, x: 0 }, inner: false, tint: new THREE.Color(0, 0, 0) };
    h.ir = irGroup(40); for (const m of h.all) if (m.userData.detailed) m.userData.ir = h.ir; // before the first picture: the shader takes its values then
    root.traverse((o) => { if (o.userData.inner || o.userData.fine) o.visible = false; if (o.userData.fine) h.fines.push(o); });
    api.recolor?.({}); api.paint?.({}, false);
    this.handles.set(eq.id, h); this.root.add(root); this.root.add(proxy);
  }

  /** Status marks on the ground: a corner bracket at each corner of the machine's plot, and a thin line of light for advice. */
  footprint(h) {
    const plot = h.api.plot && new THREE.Box3().setFromPoints([[0, 2], [1, 2], [0, 3], [1, 3]].map(([a, b]) => this.spot(h, [h.api.plot[a], 0, h.api.plot[b]]))); const B0 = plot || h.box; const s = B0.getSize(new V3()); const c = B0.getCenter(new V3()); const w = Math.max(6, s.x) / 2 + 1.4; const d = Math.max(6, s.z) / 2 + 1.4; const t = 0.34; const L = THREE.MathUtils.clamp(Math.min(w, d) * 0.4, 2.2, 7); const shapes = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const q = new THREE.Shape(); q.moveTo(a * w, b * d); q.lineTo(a * (w - L), b * d); q.lineTo(a * (w - L), b * (d - t)); q.lineTo(a * (w - t), b * (d - t)); q.lineTo(a * (w - t), b * (d - L)); q.lineTo(a * w, b * (d - L)); shapes.push(q); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shapes), new THREE.MeshBasicMaterial({ color: this.c.normal, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(c.x, 0.62, c.z); m.renderOrder = 2;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 10, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: this.c.advisory }, t: { value: 0 } }, vertexShader: 'varying float y; void main(){ y=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying float y; uniform vec3 c; uniform float t; void main(){ gl_FragColor=vec4(c*1.3,(1.0-y)*(0.7+0.25*sin(t*3.0-y*9.0))); }' }));
    beam.scale.set(1, 30, 1); beam.position.set(c.x, h.box.max.y, c.z); beam.visible = false; h.ring = m; h.beam = beam; this.root.add(m, beam);
  }

  /* ── Moving material ─────────────────────────────────────────────────── */
  stepFlows(dt, quiet) {
    const { flow, trace, layers, motion } = this.state; const on = layers.flow !== false && !quiet && !this.ir;
    for (const L of this.lanes) {
      const f = flow.find((x) => x.from === L.c.from && x.to === L.c.to); const bad = f && f.state !== 'normal'; const rate = this.state.rates?.[L.c.to] ?? 1; const traced = this.asked?.link ? this.asked.link(L.c) : trace ? trace.has(L.c.from) && trace.has(L.c.to) : null; const col = traced ? this.c.accent : bad ? this.c[f.state] : null;
      if (L.belt) { if (motion) L.move.value = (L.move.value + dt * 2 * rate) % 13; L.mat.emissive.copy(col || this.c.none); L.mat.emissiveIntensity = on && col ? (traced ? 0.75 : 0.4) : 0; } else { const u = L.mat.uniforms; L.mat.visible = on; u.c.value.copy(col || this.c.teal); u.a.value = (traced === false ? 0.04 : col ? 0.75 : 0.15) * this.linkGhost; if (motion) u.t.value = (u.t.value + dt * 0.45 * rate) % 1; }
    }
  }
  /** Gas and solids moving inside the opened machine. */
  makeStreams() {
    const n = 420; const g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['tone', 3], ['size', 1], ['soft', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 900 } }, vertexShader: 'attribute vec3 tone; attribute float size; attribute float soft; uniform float px; varying vec3 c; varying float s; void main(){ c=tone; s=soft; vec4 q=modelViewMatrix*vec4(position,1.0); gl_PointSize=clamp(px*size/-q.z,1.0,160.0); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec3 c; varying float s; void main(){ float d=length(gl_PointCoord-0.5)*2.0; if(d>1.0) discard; float a=mix(smoothstep(1.0,0.75,d),(1.0-d)*(1.0-d)*0.42,s); gl_FragColor=vec4(c*mix(0.75+0.5*(1.0-gl_PointCoord.y),1.0,s),a); }' });
    const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 5; this.root.add(m); return { mesh: m, list: [], id: null };
  }
  stepStreams(h, dt) {
    const S = this.streams; const show = h && h.inner && h.api.streams && this.state.layers.flow !== false; const id = show ? h.eq.id : null; const A = S.mesh.geometry.attributes;
    if (id !== S.id) { S.id = id; S.list = []; if (id) { const r = rng(id); for (const st of h.api.streams) { const gas = st.kind === 'gas'; const pts = new THREE.CatmullRomCurve3(st.pts.map((p) => new V3(...p).applyAxisAngle(UP, h.ry)), false, 'catmullrom', 0.1).getSpacedPoints(60); for (let i = 0; i < st.n && S.list.length < 420; i++) S.list.push({ st, pts, u: r(), v: 0.7 + r() * 0.6, a: r() * 6.283, d: Math.sqrt(r()) * st.spread, s: gas ? (0.7 + st.spread * (0.5 + r() * 0.7)) * (st.size || 1) : 0.09 + r() * 0.14 }); } S.list.forEach((p, i) => { A.soft.array[i] = p.st.kind === 'gas' ? 1 : 0; }); A.soft.needsUpdate = true; } S.mesh.geometry.setDrawRange(0, S.list.length); }
    if (!id) return; const o = h.root.position; const stop = this.state.live[id]?.stopped; const P = A.position.array; const C = A.tone.array;
    S.list.forEach((p, i) => { if (this.state.motion && !stop) p.u = (p.u + dt * p.st.speed * p.v) % 1; const k = p.u * 60; const a = Math.floor(k); const f = k - a; const q = p.pts[a]; const w = p.pts[Math.min(60, a + 1)]; const an = p.a + (p.st.kind === 'gas' ? this.time * (p.st.swirl ? 2.4 : 0.8) + p.u * 9 : 0); P[i * 3] = o.x + q.x + (w.x - q.x) * f + Math.cos(an) * p.d; P[i * 3 + 1] = o.y + q.y + (w.y - q.y) * f + Math.sin(an * 1.7) * p.d * 0.3; P[i * 3 + 2] = o.z + q.z + (w.z - q.z) * f + Math.sin(an) * p.d; A.size.array[i] = p.s * Math.min(1, p.u * 12, (1 - p.u) * 12); const c = p.st.color(p.u); C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; });
    A.position.needsUpdate = true; A.tone.needsUpdate = true; A.size.needsUpdate = true;
  }
  /**
   * What leaves a machine for the air: api.plume = [x, y, z, size, dust?]. Steam and flue gas rise, lean with the wind and thin out;
   * dust (1) hangs low over the place where stone falls. Each puff is lit by the same sun as the plant. Nothing is added to the air in between.
   */
  plumes() {
    const P = []; const seed = []; const kind = []; const r = rng('plume'); this.vents = []; for (const h of this.handles.values()) for (const [x, y, z, q, dust = 0] of h.api.plume || []) { const n = dust ? 26 : Math.round(34 + 14 * Math.min(q, 2)); this.vents.push({ id: h.eq.id, from: P.length / 3, n, on: 1 }); const at = this.spot(h, [x, y, z]).toArray(); for (let i = 0; i < n; i++) { P.push(...at); seed.push((i + r() * 0.8) / n, r()); kind.push(q, dust, 1); } }
    if (!P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 2)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 3)); const m0 = this.mood; const k = this.dark ? 1 : 0.62;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: colorOf('white') }, px: { value: 900 }, sun: { value: this.sunDir }, sunC: { value: m0.sun.clone().multiplyScalar(m0.sunI * 0.1 * k) }, sky: { value: m0.hemiSky.clone().multiplyScalar(0.34 * k) }, dust: { value: colorOf('limestone') }, uDet: weather.uDet },
      vertexShader: `attribute vec2 seed; attribute vec3 kind; uniform float t; uniform float px; varying float a; varying float d; varying vec3 q; void main(){ d=kind.y; float r=kind.x; float g=fract(seed.x+t*mix(0.042,0.07,d)); vec3 p=position; float w=g*g;
        p.y+=r*mix(g*19.0-w*5.0-0.9,g*1.7,d); p.x+=r*mix(w*17.0,g*6.5,d)+(seed.y-0.5)*r*(0.5+g*mix(4.2,3.0,d)); p.z+=sin(seed.x*41.0+t*0.13)*r*(0.35+g*2.2)-r*w*4.0;
        a=smoothstep(0.0,mix(0.06,0.16,d),g)*pow(1.0-g,mix(1.7,1.4,d))*kind.z; q=vec3(seed*7.0,g*0.32+seed.y); vec4 mv=modelViewMatrix*vec4(p,1.0); float s=r*mix(1.7+g*8.2,1.6+g*4.6,d); a*=smoothstep(s*0.6,s*1.9,-mv.z); gl_PointSize=px*s/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2DArray uDet; uniform vec3 c; uniform vec3 dust; uniform vec3 sun; uniform vec3 sunC; uniform vec3 sky; varying float a; varying float d; varying vec3 q; void main(){ vec2 v=gl_PointCoord-0.5; float r=length(v)*2.0; if(r>1.0) discard; vec4 n=texture(uDet,vec3(v*q.z+q.xy,15.0)); vec4 f=texture(uDet,vec3(v*q.z*2.6+q.yx,15.0)); float b=n.r*0.6+f.g*0.4; float e=smoothstep(1.0,0.05,r+(b-0.5)*1.5); if(e*a<0.004) discard;
        vec3 nn=normalize(vec3(v.x*2.0+(n.g-0.5)*1.6,-v.y*2.0+(f.r-0.5)*1.6,0.75)); float l=clamp(dot(nn,normalize(mat3(viewMatrix)*sun))*0.6+0.5,0.0,1.0); vec3 k=mix(c,dust,d); gl_FragColor=vec4(k*(sunC*(0.25+l)+sky*(0.8+0.4*nn.y)),e*a*mix(0.42,0.3,d)); }` });
    this.plume = new THREE.Points(g, m); this.plume.frustumCulled = false; this.plume.renderOrder = 4; this.root.add(this.plume);
  }
  /** A machine that stands still gives off nothing. */
  breathe(live) {
    if (!this.plume) return; const K = this.plume.geometry.attributes.kind; for (const v of this.vents) { const on = live[v.id]?.stopped ? 0 : 1; if (on === v.on) continue; v.on = on; for (let i = v.from; i < v.from + v.n; i++) K.setZ(i, on); K.needsUpdate = true; }
  }
  makeProbe() { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 10, 60), new THREE.MeshBasicMaterial({ color: this.c.accent, depthTest: false, transparent: true })); m.rotation.y = Math.PI / 2; m.visible = false; m.renderOrder = 20; this.root.add(m); return m; }

  /* ── State from the page ─────────────────────────────────────────────── */
  set(next) {
    const p = this.state; this.state = { ...p, ...next }; const s = this.state; this.takeApart(); this.thermalView(!!s.layers.heat && !this.bench.on); this.answer(!this.ir && !this.bench.on ? s.answer : null);
    if (p.sel?.eq !== s.sel?.eq || p.sel?.cmp !== s.sel?.cmp || p.view !== s.view) this.highlight();
    this.breathe(s.live);
    for (const h of this.handles.values()) {
      const st = s.live[h.eq.id] || {}; const key = `${Math.round(st.bzt || 0)}|${Math.round((st.shell || 0) * 2)}|${Math.round((st.redRiver || 0) / 2)}|${Math.round(st.level || 0)}|${st.stopped ? 1 : 0}`; const th = !!s.layers.heat; const wk = th ? `${key}|${Math.round((st.downH || 0) * 20)}` : '';
      if (h.liveKey !== key) { h.liveKey = key; h.api.recolor?.(st); }
      if (h.heatKey !== wk) { h.heatKey = wk; if (th) this.warm(h, st); h.api.paint?.(st, th, infrared, cooled(h.eq.model, st.downH || 0)); }
      const rag = s.eqRags?.[h.eq.id] ?? s.rags[h.eq.zone]; const col = rag ? this.c[rag] : this.c.none; h.rag = rag; h.ring.material.color.copy(col); h.beam.visible = !!s.marks?.has(h.eq.id) && !s.sel.eq && !s.stand;
    }
  }
  /** The workbench stands in for the plant while a component is taken apart. */
  takeApart() {
    const s = this.state; const B = this.bench; const e = s.view === 'parts' ? this.handles.get(s.sel?.eq)?.eq : null; const A = e && s.sel.cmp ? assemblyOf(e, e.comps.find((c) => c.id === s.sel.cmp)?.part) : null;
    // Indoors there is more bounce: soft light lifted so that no piece is lost in its own shadow.
    this.hemi.intensity = this.mood.hemiI * (A ? 2.1 : 1); this.fill.intensity = this.mood.fillI * (A ? 2 : 1);
    if (A) { if (!B.on) { this.away = this.root.children.filter((o) => o.visible && !o.isLight && o !== this.sky && o !== B.root); for (const o of this.away) o.visible = false; } if (B.open(A.id)) this.shadowDirty = 3; B.set({ pc: s.sel.pc, hover: s.hoverPc }); this.shadowDirty = Math.max(this.shadowDirty, 1); } else if (B.on) { B.close(); for (const o of this.away) o.visible = true; this.away = null; this.shadowDirty = 3; }
  }
  /** Box around a part, in its own frame or in the world. Bolts and other fine pieces are left out. */
  partBox(P, local) {
    const b = new THREE.Box3(); if (!P) return b; P.group.updateMatrixWorld(true); const inv = local ? P.group.matrixWorld.clone().invert() : null; const m = new THREE.Matrix4();
    P.group.traverse((o) => { if (!o.isMesh || !o.geometry || o.userData.fine || o.userData.hi) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); m.copy(o.matrixWorld); if (inv) m.premultiply(inv); b.union(o.geometry.boundingBox.clone().applyMatrix4(m)); }); return b;
  }
  /** The chosen component lights up, then settles to a faint rim inside corner brackets, so its surface stays readable. */
  highlight() {
    if (this.hi) { this.hi.forEach((o) => { o.parent?.remove(o); }); this.hi = null; } if (this.marks) { this.marks.parent?.remove(this.marks); this.marks.geometry.dispose(); this.marks = null; }
    const { eq, cmp } = this.state.sel; if (this.hiKey !== `${eq}/${cmp}`) { this.hiKey = `${eq}/${cmp}`; this.hiK = 1; } const h = this.handles.get(eq); if (!h || !cmp) return; const part = h.eq.comps.find((c) => c.id === cmp)?.part; const P = h.built.parts[part]; if (!P) return; this.hi = [];
    const make = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, clipping: true, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { c: { value: this.c.accent }, k: { value: 1 } }, vertexShader: '#include <clipping_planes_pars_vertex>\nvarying vec3 n; varying vec3 e; void main(){ n=normalize(normalMatrix*normal); vec4 mvPosition=modelViewMatrix*vec4(position,1.0); e=normalize(-mvPosition.xyz); gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}', fragmentShader: '#include <clipping_planes_pars_fragment>\nvarying vec3 n; varying vec3 e; uniform vec3 c; uniform float k; void main(){\n#include <clipping_planes_fragment>\nfloat f=1.0-abs(dot(normalize(n),normalize(e))); gl_FragColor=vec4(c,(0.1+0.7*f*f*f)*k); }' });
    this.skin = this.skin || make(); this.skinIn = this.skinIn || make(); this.skin.clippingPlanes = h.cutting ? h.planes : null; this.skin.needsUpdate = true;
    for (const m of P.meshes) { if (!m.isMesh || m.isInstancedMesh || !m.geometry || m.userData.fine || m.material.isShaderMaterial) continue; if (m.userData.inner && !h.inner && this.state.view === 'solid') continue; const a = new THREE.Mesh(m.geometry, m.userData.inner ? this.skinIn : this.skin); a.position.copy(m.position); a.quaternion.copy(m.quaternion); a.scale.copy(m.scale); a.renderOrder = 8; a.userData.hi = true; m.parent.add(a); this.hi.push(a); }
    const b = this.partBox(P, true); if (b.isEmpty()) return; b.expandByScalar(0.25); const s = b.getSize(new V3()); const L = THREE.MathUtils.clamp(Math.min(s.x, s.y, s.z) * 0.12, 0.2, 1.1); const pts = [];
    for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) { const p = [i ? b.max.x : b.min.x, j ? b.max.y : b.min.y, k ? b.max.z : b.min.z]; const to = [i ? -L : L, j ? -L : L, k ? -L : L]; for (let q = 0; q < 3; q++) { const e = [...p]; e[q] += to[q]; pts.push(...p, ...e); } }
    this.lineMat = this.lineMat || new THREE.LineBasicMaterial({ color: this.c.accent, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }); this.marks = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), this.lineMat); this.marks.renderOrder = 21; this.marks.userData.hi = true; P.group.add(this.marks);
  }

  /* ── Thermal view of the whole plant ─────────────────────────────────── */
  /** One box per part of a machine, in the world, measured once with every part in its place. */
  boxes(h) {
    if (!h.warm) { h.warm = h.eq.comps.map((c) => { const P = h.built.parts[c.part]; const at = P?.group.position.clone(); if (P) P.group.position.set(0, 0, 0); const b = this.partBox(P); if (P) P.group.position.copy(at); return b.isEmpty() ? null : { P, c: b.getCenter(new V3()), e: b.getSize(new V3()).multiplyScalar(0.5).addScalar(0.15) }; }); }
  }
  /** Each machine carries up to eight warm boxes, one per part, at the temperature of that part's outside. */
  warm(h, st) {
    this.boxes(h);
    const T = skins(h.eq, st.downH); let n = 0; h.hotAt = []; const at = [...T.keys()].filter((i) => h.warm[i]).sort((a, b) => T[b].t - T[a].t).slice(0, 8);
    for (const i of at) { h.ir.uHC.value[n].copy(h.warm[i].c); h.ir.uHE.value[n].copy(h.warm[i].e); h.ir.uHT.value[n] = T[i].t; h.hotAt.push(h.warm[i]); n += 1; }
  }
  /** A camera place from which all the given machines are in the picture, seen from one side. `t` is the tangent of half the lens. */
  fit(ids, dir, t, aspect) {
    const d = new V3(...dir).normalize(); const r = new V3(0, 1, 0).cross(d).normalize(); const u = d.clone().cross(r); const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; const p = new V3();
    for (const h of this.handles.values()) if (ids.includes(h.eq.id)) for (const x of [h.box.min.x, h.box.max.x]) for (const y of [h.box.min.y, h.box.max.y]) for (const z of [h.box.min.z, h.box.max.z]) { p.set(x, y, z); [r, u, d].forEach((q, i) => { const v = p.dot(q); lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); }); }
    if (hi[0] < lo[0]) return this.frame({}, aspect, 34); const mid = lo.map((v, i) => (v + hi[i]) / 2); const target = r.clone().multiplyScalar(mid[0]).addScaledVector(u, mid[1] + (hi[1] - lo[1]) * 0.06).addScaledVector(d, mid[2]);
    return { target, pos: target.clone().addScaledVector(d, Math.max(110, ((hi[1] - lo[1]) * 0.62) / t, ((hi[0] - lo[0]) * 0.6) / (t * aspect)) + (hi[2] - lo[2]) * 0.3) };
  }
  /** The plant goes grey and only the answer stands out. a = { by: { [machine id]: { '*': whole machine, [component id]: that part, share 0..1 } }, link?(route): the way of a lot }, or null for off. */
  answer(a) {
    if (this.asked === a) return; const was = this.asked; this.asked = a; const by = a?.by; if (a) showing.value.x = a.link ? 1 : 0;
    if (a?.link || was?.link) this.linkBuilt.root.traverse((o) => { const at = o.geometry?.attributes.lit; const S = o.geometry?.userData.slots; if (!S) return; const on = this.links.map((c) => (a?.link?.(c) ? 1 : 0)); for (let i = 0; i < S.length; i++) at.array[i] = S[i] ? on[S[i] - 1] : 0; at.needsUpdate = true; });
    if (!by) { if (was) for (const h of this.handles.values()) { h.heatKey = null; h.ir.uLB.value = 0; h.ir.uHT.value.fill(0); } return; }
    for (const h of this.handles.values()) { h.heatKey = null; this.boxes(h); const q = by[h.eq.id] || {}; const U = h.ir; U.uLB.value = q['*'] || 0; U.uHT.value.fill(0); h.eq.comps.map((c, i) => [i, q[c.id] || 0]).filter(([i, s]) => s > 0 && h.warm[i]).sort((a, b) => b[1] - a[1]).slice(0, 8).forEach(([i, s], n) => { U.uHC.value[n].copy(h.warm[i].c); U.uHE.value[n].copy(h.warm[i].e); U.uHT.value[n] = s; }); }
  }
  /** Turn the camera into an infrared one: sky and trees go cold and dark, flow lines and status marks step back. */
  thermalView(on) {
    if (this.ir === on) return; this.ir = on; const m = this.mood; const U = this.sky.material.uniforms; const cold = infrared(20);
    if (!this.day) { this.day = ['top', 'mid', 'low', 'fog', 'hill'].map((k) => [m[k], m[k].clone()]); this.dayCloud = U.cl.value; this.daySun = U.sc.value; this.plain = new Map(); }
    const dim = { 0: 0.25, 1: 0.45, 2: 0.7, 3: 0.7, 4: 0.8 }; this.day.forEach(([c, was], i) => c.copy(on ? cold : was).multiplyScalar(on ? dim[i] : 1)); U.cl.value = on ? 0 : this.dayCloud; U.sc.value = on ? new THREE.Color(0, 0, 0) : this.daySun;
    if (on) this.root.traverse((o) => { for (const x of [].concat(o.material || [])) if (x.isMeshStandardMaterial && !x.userData.detailed && !this.plain.has(x)) this.plain.set(x, [x.color.clone(), x.emissive.clone(), x.emissiveIntensity, x.envMapIntensity]); });
    const leaf = infrared(27); for (const [x, [c, e, k, v]] of this.plain) { if (on) { x.color.copy(leaf).multiplyScalar(0.35); x.emissive.copy(leaf); x.emissiveIntensity = 0.62; x.envMapIntensity = 0.1; } else { x.color.copy(c); x.emissive.copy(e); x.emissiveIntensity = k; x.envMapIntensity = v; } }
    this.root.traverse((o) => { if (o.isInstancedMesh && o.material.blending === THREE.AdditiveBlending) o.visible = !on; }); // pools of lamp light are not heat
    for (const x of [this.siteMats.glow, this.linkMats.glow, ...[...this.handles.values()].map((h) => h.mats.glow)]) x.color.setScalar(on ? 0.12 : 1);
    if (this.plume) { this.dayPlume = this.dayPlume || this.plume.material.uniforms.c.value; this.plume.material.uniforms.c.value = on ? infrared(66) : this.dayPlume; }
  }

  /* ── Every frame ─────────────────────────────────────────────────────── */
  tick(dt, camera, target) {
    infra.value = this.ir && !this.bench.on ? 1 : 0; losing.value = ease(losing.value, this.asked && !this.bench.on ? 1 : 0, dt, 5); if (losing.value < 0.002) losing.value = 0;
    if (target) { this.focus.p.copy(target); this.focus.d = camera.position.distanceTo(target); this.fitSun(); } const close = this.focus.d < 175; if (close !== this.close) { this.close = close; for (const o of this.fines) o.visible = close; }
    for (const f of this.flora) if (f(camera, this.time, this.focus)) this.shadowDirty = Math.max(this.shadowDirty, 1);
    if (this.bench.on) { this.time += dt; if (this.bench.tick(dt, this.state.apart ?? 1, this.state.motion)) this.shadowDirty = Math.max(this.shadowDirty, 1); this.sky.position.copy(camera.position); return; }
    this.time += dt; const s = this.state; const sel = this.handles.get(s.sel.eq); const mo = s.motion; const real = dt; if (!mo) dt = 1; const pulse = mo ? 0.5 + 0.5 * Math.sin(this.time * 3) : 0.6;
    if (this.hi) { this.hiK = ease(this.hiK, 0.12, dt, 1.6); this.skin.uniforms.k.value = this.hiK; this.skinIn.uniforms.k.value = this.hiK; }
    for (const q of this.site.userData.racks || []) { const v = !(sel && (s.isolate || (q.z > sel.box.min.z + 6 && q.z - sel.box.max.z < 95 && sel.box.max.x > q.x0 && sel.box.min.x < q.x1))); if (q.group.visible !== v) { q.group.visible = v; this.shadowDirty = 2; } }
    for (const h of this.handles.values()) {
      const me = h === sel; const pair = sel && MATE[sel.eq.model] === h.eq.model && h.eq.id.split('-')[1] === sel.eq.id.split('-')[1]; const view = me ? s.view : pair && s.view === 'cut' ? 'cut' : 'solid'; const c = h.cur;
      let op = 1; if (sel && !me) op = s.isolate ? 0 : !pair && this.blocks(h, sel) ? 0 : 1; if (s.trace && !sel) op = s.trace.has(h.eq.zone) ? 1 : 0.28;
      const was = c.op + c.cut + c.x + c.out; c.op = ease(c.op, op, dt, 6); c.cut = ease(c.cut, view === 'cut' ? 1 : 0, dt, 3.2); c.x = ease(c.x, view === 'xray' ? 1 : 0, dt, 5); c.out = ease(c.out, view === 'explode' ? 1 : 0, dt, 3.4);
      for (const k of ['op', 'cut', 'x', 'out']) if (Math.abs(c[k] - Math.round(c[k])) < 0.004 && k !== 'op') c[k] = Math.round(c[k]);
      const moved = Math.abs(was - (c.op + c.cut + c.x + c.out)) > 1e-4; h.root.visible = c.op > SHORT; h.ring.visible = h.root.visible && s.layers.status !== false && !this.ir; if (this.ir && h.hotAt && (c.out > 0 || h.apart)) { h.apart = c.out > 0; h.hotAt.forEach((w, i) => { h.ir.uHC.value[i].copy(w.P.group.position).applyAxisAngle(UP, h.ry).add(w.c); }); }
      const inner = c.cut > SHORT || c.x > SHORT || c.out > SHORT; if (inner !== h.inner) { h.inner = inner; h.root.traverse((o) => { if (o.userData.inner) o.visible = inner && (!o.userData.fine || h.near); }); if (me) this.highlight(); }
      const near = h.root.visible && h.box.distanceToPoint(camera.position) < NEAR; if (near !== h.near) { h.near = near; for (const o of h.fines) o.visible = near && (!o.userData.inner || h.inner); this.shadowDirty = Math.max(this.shadowDirty, 1); }
      if (moved || h.fresh !== 1) {
        h.fresh = 1; this.shadowDirty = Math.max(this.shadowDirty, 1);
        for (const m of h.all) { const shell = h.cut.includes(m); const o = m.userData.o * c.op * (shell ? 1 - 0.9 * c.x : 1); const tr = m.userData.tr || o < 0.985; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = o; m.depthWrite = m.userData.dw && o > 0.6; if (m.uniforms?.power && !m.userData.tr) m.visible = o > 0.3; }
        const cutting = c.cut > SHORT; if (cutting) { h.planes[0].constant = THREE.MathUtils.lerp(h.front, h.cz, c.cut); if (h.planes[1]) h.planes[1].constant = THREE.MathUtils.lerp(h.box.max.y + 2, h.api.openTop, c.cut); }
        if (h.cutting !== cutting) { h.cutting = cutting; for (const m of h.cut) { m.clippingPlanes = cutting ? h.planes : null; m.clipShadows = true; m.needsUpdate = true; } if (me && this.hi) this.highlight(); }
        for (const p of Object.values(h.built.parts)) p.group.position.copy(p.out).multiplyScalar(c.out);
      }
      const hot = h.eq.id === s.hover && !me; for (const m of [h.mats.std, h.mats.grate]) { m.emissive.copy(this.c.accent); m.emissiveIntensity = ease(m.emissiveIntensity, hot ? 0.1 : 0, dt, 9); } if (mo && !s.live[h.eq.id]?.stopped) h.move.value = (h.move.value + dt * 1.7) % 13;
      h.ring.material.opacity = me ? 0.9 : (h.rag === 'critical' ? 0.6 + 0.4 * pulse : h.rag === 'warning' ? 0.85 : h.rag ? 0.4 : 0.2) * c.op; if (h.eq.id === s.alarm) { h.ring.visible = h.root.visible; h.ring.material.color.copy(this.c.critical); h.ring.material.opacity = 0.7 + 0.3 * pulse; } else if (me) h.ring.material.color.copy(this.c.accent); else h.ring.material.color.copy(h.rag ? this.c[h.rag] : this.c.none);
      if (h.beam.visible) h.beam.material.uniforms.t.value = mo ? this.time : 0;
      if (h.root.visible) h.api.tick?.(real, this.time, s.live[h.eq.id] || {}, mo, camera);
    }
    const lg = sel ? (s.isolate ? 0 : s.sel.cmp ? 0 : s.view === 'solid' ? 0.5 : 0.05) : s.trace ? 0.75 : 1; this.linkGhost = ease(this.linkGhost, lg, dt, 5); this.linkBuilt.root.visible = this.linkGhost > SHORT; for (const m of Object.values(this.linkMats)) { if (m.isShaderMaterial) continue; const tr = this.linkGhost < 0.985; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = this.linkGhost; m.depthWrite = !tr; }
    const cast = this.linkGhost > 0.4; if (cast !== this.linkCast) { this.linkCast = cast; this.linkBuilt.root.traverse((o) => { if (o.isMesh && (o.material === this.linkMats.std || o.material.userData.duct || o.material === this.linkMats.grate)) o.castShadow = cast; }); this.shadowDirty = 2; }
    this.stepFlows(real, sel && (s.view !== 'solid' || s.isolate));
    this.stepStreams(sel, real); this.traffic.group.visible = s.layers.traffic !== false && !(sel && s.isolate); if (this.traffic.group.visible) this.traffic.tick(real, camera, { motion: mo, truck: s.truck, routes: s.layers.routes }, ...this.posts); this.staff?.tick(real, camera, mo, this.traffic.group.visible);
    { const h = this.handles.get(s.alarm); [this.alarm, this.alarm2].forEach((a, i) => { a.visible = !!h && h.root.visible; if (!a.visible) return; const k = mo ? (this.time * 0.38 + i * 0.5) % 1 : 0.35 + i * 0.3; const z = h.box.getSize(new V3()); const c = h.box.getCenter(new V3()); const r = Math.max(z.x, z.z) * (0.45 + 0.5 * k) + 3; a.position.set(c.x, 0.7, c.z); a.scale.set(r, 1, Math.max(z.z / z.x > 1 ? r : r * 0.62, 6)); a.material.opacity = 0.95 * (1 - k); }); }
    if (this.plume) { this.plume.visible = s.layers.flow !== false && !(sel && s.isolate); if (mo) this.plume.material.uniforms.t.value = this.time; }
    const pr = s.probe != null && sel?.api.along; this.probe.visible = !!pr; if (pr) { const [x, y, z, r] = sel.api.along(s.probe); this.spot(sel, [x, y, z], this.probe.position); this.probe.scale.setScalar(r * (1 + (mo ? 0.03 * Math.sin(this.time * 5) : 0))); }
    this.sky.position.copy(camera.position);
  }
  /** Would this machine stand between the camera (always on the +z side) and the selected one? */
  blocks(h, sel) { const a = h.box; const b = sel.box; return a.min.z > b.min.z + 6 && a.min.z - b.max.z < 95 && a.max.x > b.min.x - 26 && a.min.x < b.max.x + 40; }

  /** Nearest thing under the pointer: a component of the selected machine, or another machine. */
  /** Lorry under the pointer, unless a machine stands in front of it. */
  lorry(ray, exact) {
    if (this.bench.on || (this.state.sel?.eq && this.state.isolate)) return null; const q = this.traffic.pick(ray); if (!q) return null; if (!exact) return q.id;
    // Gate and bays enclose the lorries in their boxes, so on a click the real surfaces decide.
    const near = [...this.handles.values()].filter((h) => h.cur.op > 0.5 && ray.intersectObject(h.proxy, false).length); ray.far = Math.max(0.1, q.d - 1.2); const list = near.flatMap((h) => Object.values(h.built.parts).flatMap((p) => p.meshes.filter((m) => m.visible && m.isMesh && !m.isInstancedMesh))); const wall = ray.intersectObjects(list, false).some((x) => !near.some((h) => h.cutting && h.planes.some((pl) => pl.distanceToPoint(x.point) < 0))); ray.far = Infinity; return wall ? null : q.id;
  }
  pick(ray) {
    const sel = this.handles.get(this.state.sel.eq);
    if (this.bench.on) { const pc = this.bench.pick(ray); return pc ? { eq: sel.eq.id, zone: sel.eq.zone, cmp: this.state.sel.cmp, pc } : null; }
    if (sel) { const list = []; for (const p of Object.values(sel.built.parts)) for (const m of p.meshes) if (m.visible && (m.isMesh || m.isGroup)) list.push(m); const hit = ray.intersectObjects(list, true).find((x) => !(sel.cutting && !x.object.userData.inner && sel.planes.some((pl) => pl.distanceToPoint(x.point) < 0))); if (hit) { let o = hit.object; while (o && !o.userData.part) o = o.parent; const part = o?.userData.part; const cmp = sel.eq.comps.find((c) => c.part === part); return { eq: sel.eq.id, zone: sel.eq.zone, cmp: cmp?.id || null }; } }
    const hit = ray.intersectObjects([...this.handles.values()].filter((h) => h !== sel && h.cur.op > 0.5).map((h) => h.proxy), false)[0]; const h = hit && this.handles.get(hit.object.userData.eq); return h ? { eq: h.eq.id, zone: h.eq.zone, cmp: null } : null;
  }
  /** A point given in a machine's own frame, in the world. */
  spot(h, p, out = new V3()) { return out.set(...p).applyAxisAngle(UP, h.ry).add(h.root.position); }
  /** World position of a machine's label point or of one of its components. */
  anchor(eqId, cmpId, out = new V3(), pc = null) {
    if (this.bench.on) return pc ? this.bench.anchor(pc, out) : null;
    const h = this.handles.get(eqId); if (!h) return null; if (!cmpId) return out.set((h.box.min.x + h.box.max.x) / 2, Math.min(h.box.max.y, h.api.top ?? 1e3) + 3, h.eq.model === 'kiln' ? h.eq.at.z : (h.box.min.z + h.box.max.z) / 2);
    const part = h.eq.comps.find((c) => c.id === cmpId)?.part; const a = h.api.anchors?.[part]; const p = h.built.parts[part]; if (!a) return null; return this.spot(h, p ? a.map((q, i) => q + p.out.getComponent(i) * h.cur.out) : a, out);
  }
  /** A view given in the machine's own frame: look at p from dir, `half` metres above and below. */
  shot(h, q, t, fitA, wide) { const target = this.spot(h, q.p); return { target, pos: target.clone().addScaledVector(new V3(...q.dir).normalize().applyAxisAngle(UP, h.ry), (q.half * wide) / t / fitA) }; }
  /** Where the camera should stand to frame a machine or a component. */
  frame(sel, aspect, fov, wide = 1) {
    if (this.bench.on) return this.bench.frame(aspect, fov, this.state.apart ?? 1);
    const t = Math.tan((fov * Math.PI) / 360); const fitA = Math.min(1, aspect * 0.82);
    const h = this.handles.get(sel?.eq); const zoned = !h && sel?.zone ? [...this.handles.values()].filter((x) => x.eq.zone === sel.zone) : [];
    // A zone spread over the site is shown by its leading machine.
    const lead = zoned.find((x) => x.eq.lead); if (lead) return this.frame({ eq: lead.eq.id }, aspect, fov, wide * 1.2);
    if (zoned.length) { // a zone: frame its machines from the working side
      const b = new THREE.Box3(); zoned.forEach((x) => b.union(x.box)); const s = b.getSize(new V3()); const target = b.getCenter(new V3()); target.y = Math.min(target.y, 26); const fit = Math.max(26, s.x * 0.5, s.y * 0.72, s.z * 0.8) * 1.3; return { target, pos: target.clone().addScaledVector(new V3(0.42, 0.52, 1).normalize(), fit / t / fitA) };
    }
    if (!h && this.real) { if (this.asked) return this.fit(Object.keys(this.asked.by).filter((id) => !['crusher', 'stacker'].includes(id)), this.real.HERO.dir, t, aspect); const q = this.real.HERO; const target = new V3(...q.target); return { target, pos: target.clone().addScaledVector(new V3(...q.dir).normalize(), q.half / t / Math.min(1.12, Math.max(0.5, aspect * 0.62))) }; }
    if (!h) { const target = new V3(0, 4, -22); const dist = (this.type === 'integrated' ? 146 : 142) / t / Math.min(1.12, Math.max(0.5, aspect * 0.62)); return { target, pos: target.clone().addScaledVector(new V3(0.42, 0.5, 1).normalize(), dist) }; }
    const dir = new V3(...((this.real && OVER[h.eq.id]) || h.api.view.dir)).normalize().applyAxisAngle(UP, h.ry); const a = sel.cmp && this.anchor(sel.eq, sel.cmp); const fit = h.api.view.fit;
    if (a) {
      const key = h.eq.comps.find((c) => c.id === sel.cmp)?.part; const q = shotOf(h.eq, key); if (q?.p) return this.shot(h, q, t, fitA, wide); const part = h.built.parts[key]; const b = this.partBox(part, true); const size = b.isEmpty() ? new V3(12, 12, 12) : b.getSize(new V3()); const s = size.length(); const near = q?.k ? Math.max(2.6, s * q.k) : THREE.MathUtils.clamp(s * 0.42, 3.2, fit * 0.5);
      const target = q?.at && !b.isEmpty() ? part.group.localToWorld(new V3(...q.at).multiply(size).add(b.min)) : a.clone(); return { target, pos: target.clone().addScaledVector(q?.dir ? new V3(...q.dir).normalize().applyAxisAngle(UP, h.ry) : dir, (near * wide) / t / fitA) };
    }
    if (h.api.view.p) return this.shot(h, h.api.view, t, fitA, wide);
    const target = h.box.getCenter(new V3()); target.y = Math.min(target.y, (h.api.top || 40) * 0.5); return { target, pos: target.clone().addScaledVector(dir, (fit * 1.12 * wide) / t / fitA) };
  }
  dispose() { this.bench.dispose(); this.root.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.dispose(); }); o.userData.edges?.dispose?.(); if (o.isInstancedMesh) o.dispose(); }); this.sun.shadow.map?.dispose(); }
}
