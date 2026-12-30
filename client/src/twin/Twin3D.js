// The 3D stage (lazy chunk): a canvas that renders scene/world.js, with its
// camera, pointer picking, post-processing and the labels drawn over it. The
// picture quality is the one the person chose; nothing here changes it.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { limitOf, reading, worstFirst } from './model/tag';
import { World } from './scene/world';
import { assemblyOf } from './model/anatomy';
import { skyMaterial } from './scene/materials';
import { gradePass } from './scene/grade';
import { showing } from './scene/detail';
import { Album, bodyOf, lensOf, plateOf, rectOf } from './scene/gatecam';
import { flight, place } from './scene/views';
import { CAMERAS } from './model/cameras';
import { num } from './model/signals';
import { doing } from './model/trucks';

const QUALITY = { high: { dpr: 2, ao: true, bloom: true, shadow: true }, balanced: { dpr: 1.35, ao: false, bloom: true, shadow: true }, lite: { dpr: 1, ao: false, bloom: false, shadow: false } };

const FOV = 34; const LEVEL = Math.PI * 0.496; // the camera stays above what it looks at, except for someone standing in the plant
/** `hop` lifts the camera on its way, so that going from one place on the ground to another leads over the buildings and not through them.
 * A flight swings round what it looks at, so a view from the other side never passes through the plant. */
function arc(p, t, f) {
  const s0 = new THREE.Spherical().setFromVector3(p.clone().sub(t)); const s1 = new THREE.Spherical().setFromVector3(f.pos.clone().sub(f.target)); return { s0, s1, turn: Math.atan2(Math.sin(s1.theta - s0.theta), Math.cos(s1.theta - s0.theta)) };
}
/** Orbit camera with an eased flight. Any drag or scroll hands control back to the user at once. */
function useRig(world, sel, motion, tour, apart, card, eye, asked, stand, onLand) {
  const { camera, gl, size } = useThree(); const rig = useRef(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement); c.enableDamping = true; c.dampingFactor = 0.08; c.maxPolarAngle = LEVEL; c.minDistance = 2.5; c.maxDistance = world.real ? 1500 : 1050; c.zoomSpeed = 0.9; c.screenSpacePanning = false; c.zoomToCursor = true;
    const page = gl.domElement.getRootNode(); const r = { c, fly: null, idle: 0 }; const stop = () => { r.fly = null; r.idle = 0; if (r.air) { r.air = null; r.land?.('free'); } }; c.addEventListener('start', stop); gl.domElement.addEventListener('wheel', stop, { passive: true }); rig.current = r; world.orbit = c;
    // By now the canvas is out of the page, so the controls cannot find the key listener they put on it. Left there, it would keep the whole plant in memory.
    return () => { gl.domElement.removeEventListener('wheel', stop); page.removeEventListener('keydown', c._interceptControlDown, { capture: true }); c.dispose(); };
  }, [camera, gl, world]);
  const wide = Math.round((size.width / size.height) * 6);
  useEffect(() => {
    const r = rig.current; if (!r || !size.width || stand === 'free') return; const there = !eye && stand && stand !== 'fly' ? place(world, stand) : null; r.land = onLand; const low = !!(there || r.stand); r.stand = there; r.air = null; const f = eye ? lensOf(world, eye) : there || world.frame(sel, size.width / size.height, FOV, apart === 1 ? 1.85 : card ? 1.3 : 1); const lens = eye ? eye.fov : there ? there.fov : FOV; if (!there) r.c.maxPolarAngle = LEVEL; r.eye = eye; r.c.enabled = !eye; const first = !r.seen; r.seen = true; const at = world.bench.id; r.c.minDistance = at ? 1.4 : 2.5; r.c.maxDistance = at ? 70 : world.real ? 1500 : 1050;
    // Going to the workbench and back is a cut, not a flight: the camera starts a little further out and settles.
    if (at !== r.at && (at || !first)) { camera.position.copy(f.pos).sub(f.target).multiplyScalar(at ? 1.22 : 1.12).add(f.target); r.c.target.copy(f.target); } r.at = at;
    if (first && !at) { camera.position.copy(motion ? f.pos.clone().sub(f.target).multiplyScalar(1.5).add(f.target).add(new THREE.Vector3(-90, 60, 0)) : f.pos); r.c.target.copy(f.target); }
    if (!motion) { camera.position.copy(f.pos); r.c.target.copy(f.target); r.fly = null; camera.fov = lens; camera.updateProjectionMatrix(); return; }
    if (stand === 'fly' && !eye) { r.fly = null; r.idle = 0; r.air = { t: 0, ...flight(world, { pos: camera.position, target: r.c.target }, f) }; if (process.env.NODE_ENV !== 'production') window.__flight = r.air; if (camera.fov !== FOV) { camera.fov = FOV; camera.updateProjectionMatrix(); } return; }
    if (there) r.c.maxPolarAngle = Math.PI * 0.94; const d = camera.position.distanceTo(f.pos); r.fly = { t: 0, dur: first ? 2.6 : THREE.MathUtils.clamp(0.9 + d / 420, 1, 2.2), p0: camera.position.clone(), t0: r.c.target.clone(), p1: f.pos, t1: f.target, v0: camera.fov, v1: lens, hop: low ? THREE.MathUtils.clamp(d * 0.25, 1, 80) : d * 0.05, ...arc(camera.position, r.c.target, f) }; r.idle = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, sel.eq, sel.cmp, sel.zone, sel.pc, wide, motion, tour, apart, card, eye, asked, stand]);
  return (dt) => {
    const r = rig.current; if (!r) return null; const f = r.fly;
    if (r.air) { r.air.t += dt; if (r.air.at(r.air.t, camera.position, r.c.target)) { r.air = null; r.idle = 0; r.land?.(null); } }
    else if (f) { f.t = Math.min(1, f.t + dt / f.dur); const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2; r.c.target.lerpVectors(f.t0, f.t1, k); camera.position.setFromSphericalCoords(THREE.MathUtils.lerp(f.s0.radius, f.s1.radius, k), THREE.MathUtils.lerp(f.s0.phi, f.s1.phi, k), f.s0.theta + f.turn * k).add(r.c.target); camera.position.y += Math.sin(k * Math.PI) * f.hop; if (f.v0 !== f.v1) { camera.fov = THREE.MathUtils.lerp(f.v0, f.v1, k); camera.updateProjectionMatrix(); } if (f.t >= 1) r.fly = null; } else r.idle += dt;
    ride(r, world, camera, dt); r.c.autoRotate = motion && !sel.eq && !eye && !r.on && !r.air && !r.stand && r.idle > 9; r.c.autoRotateSpeed = 0.28; r.c.update(); const low = world.bench.on ? 0.3 : 1.6; if (camera.position.y < low) camera.position.y = low;
    // Depth precision follows the distance: thin plates close up, road markings from far away.
    const near = THREE.MathUtils.clamp(camera.position.distanceTo(r.c.target) * 0.012, 0.15, 5); if (Math.abs(near - camera.near) > camera.near * 0.15) { camera.near = near; camera.updateProjectionMatrix(); } return r.c.target;
  };
}

/** Ride along with a lorry: the camera keeps its place beside it, and can still be turned by hand. */
function ride(r, world, camera, dt) {
  const s = world.state; const o = s?.follow && s.truck && !world.bench.on ? world.traffic.place?.get(s.truck) : null; if (!o?.t) { r.on = null; return; }
  const at = r.c.target; const P = r.p || (r.p = new THREE.Vector3()); P.set(o.cx, o.y + 1.5, o.cz); if (r.on !== s.truck) { r.on = s.truck; r.fly = null; r.near = 1; } r.idle = 0;
  // What is left between the view and the lorry closes smoothly, so taking up the ride is a glide and not a jump.
  const d = r.d || (r.d = new THREE.Vector3()); if (r.last && r.lastOf === s.truck) { d.copy(P).sub(r.last); at.add(d); camera.position.add(d); } (r.last || (r.last = new THREE.Vector3())).copy(P); r.lastOf = s.truck; d.copy(P).sub(at).multiplyScalar(1 - Math.exp(-dt * 3)); at.add(d); camera.position.add(d);
  if (r.near > 0.01) { r.near *= Math.exp(-dt * 1.4); d.copy(camera.position).sub(at); const l = d.length(); if (l > 30) camera.position.copy(at).add(d.multiplyScalar((30 + (l - 30) * Math.exp(-dt * 2.6)) / l)); }
}

function Scene({ world, state, labels, plates, nav, eyes, onPick, onTruck, onHover, onLand, quality, tour, shot }) {
  const { gl, scene, camera, size, advance } = useThree(); const m = world.mood; const q = QUALITY[quality]; const aoPass = useRef(null);
  useEffect(() => { world.set(state); }, [world, state]); // before the rig, which asks the world where to stand
  const step = useRig(world, state.sel, state.motion, tour, state.view === 'explode' ? 1 : state.view === 'parts' ? 2 + Math.round((state.apart ?? 1) * 4) : 0, !!state.lift, state.eye || null, world.real && state.answer ? (state.answer.link ? 2 : 1) : 0, state.stand || null, onLand);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl); const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), skyMaterial(m, true)); const room = new THREE.Scene(); room.add(dome); const env = pm.fromScene(room, 0.02, 0.1, 100); dome.geometry.dispose(); dome.material.dispose(); scene.environment = env.texture; scene.environmentIntensity = m.env; scene.fog = new THREE.Fog(m.fog, m.fogNear, m.fogFar); scene.background = m.fog;
    gl.localClippingEnabled = true; gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = m.exposure; gl.shadowMap.type = THREE.PCFSoftShadowMap; pm.dispose();
    return () => { env.dispose(); scene.environment = null; };
  }, [gl, scene, m]);
  useEffect(() => { gl.shadowMap.enabled = q.shadow; gl.shadowMap.autoUpdate = false; world.sun.castShadow = q.shadow; const px = q.ao ? 4096 : 2048; if (world.sun.shadow.mapSize.x !== px) { world.sun.shadow.mapSize.set(px, px); world.sun.shadow.map?.dispose(); world.sun.shadow.map = null; world.shade.r = 0; } world.shadowDirty = 3; scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => { x.needsUpdate = true; }); }); }, [gl, scene, world, q]);
  const composer = useMemo(() => {
    if (!q.bloom) return null; const target = new THREE.WebGLRenderTarget(size.width, size.height, { type: THREE.HalfFloatType, samples: 4 }); const c = new EffectComposer(gl, target); c.addPass(new RenderPass(scene, camera));
    aoPass.current = null;
    if (q.ao) { const ao = new GTAOPass(scene, camera, size.width, size.height); ao.blendIntensity = m.ao; ao.updateGtaoMaterial({ radius: 3.2, distanceExponent: 1.4, thickness: 2, scale: 1.2, samples: 8 });
      // Leaf cards and see-through bands would cast solid occlusion, so they are left out of its depth pass.
      const gone = []; const strip = (o) => { if (!o.visible) return; if (o.isPoints || o.isLine || o.userData.far || o.userData.leaves || (o.isMesh && (o.material.alphaTest > 0 || o.material.isShaderMaterial))) { o.visible = false; gone.push(o); return; } for (const q of o.children) strip(q); };
      ao.overrideVisibility = () => { gone.length = 0; strip(scene); }; ao.restoreVisibility = () => { for (const o of gone) o.visible = true; gone.length = 0; }; c.addPass(ao); aoPass.current = ao; }
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width / 2, size.height / 2), ...m.bloom)); c.addPass(gradePass(size)); return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, q, m]);
  useEffect(() => { showing.value.y = composer ? 1 : 0; return () => composer?.dispose(); }, [composer]); // without the last step nothing reads the marks
  useEffect(() => { if (composer) { composer.setPixelRatio(gl.getPixelRatio()); composer.setSize(size.width, size.height); } if (world.plume) world.plume.material.uniforms.px.value = size.height * gl.getPixelRatio() * 1.1; world.streams.mesh.material.uniforms.px.value = size.height * gl.getPixelRatio() * 1.6; }, [composer, size, gl, world, q]);

  // Picking: a click is a press that did not move. Hover is sampled once a frame.
  const ptr = useRef({ x: 0, y: 0, dirty: false, down: null }); const ray = useMemo(() => new THREE.Raycaster(), []); const cb = useRef({}); cb.current = { onPick, onHover, onTruck };
  useEffect(() => {
    const el = gl.domElement; const pos = (e) => { const b = el.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1]; };
    const move = (e) => { const [x, y] = pos(e); Object.assign(ptr.current, { x, y, dirty: !e.buttons, on: true }); }; const down = (e) => { ptr.current.down = [e.clientX, e.clientY]; }; const leave = () => { ptr.current.on = false; cb.current.onHover(null); };
    const up = (e) => { const d = ptr.current.down; ptr.current.down = null; if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 5 || e.button !== 0) return; const [x, y] = pos(e); ray.setFromCamera(new THREE.Vector2(x, y), camera); const h = world.pick(ray); const q = world.lorry(ray, true); if (q) cb.current.onTruck(q); else cb.current.onPick(h); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointerleave', leave); };
  }, [gl, camera, world, ray]);

  const album = useMemo(() => new Album(world, CAMERAS), [world]); useEffect(() => { world.album = album; if (world.traffic.on) world.traffic.sim.album = album; return () => album.dispose(); }, [world, album]);
  const last = useRef(null); const v = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1); const target = step(dt); lift(camera, gl.domElement, state.lift, size, dt, state.motion); world.tick(dt, camera, target);
    const p = ptr.current; if (p.dirty && p.on && !p.down) { p.dirty = false; ray.setFromCamera(new THREE.Vector2(p.x, p.y), camera); let h = world.pick(ray); const q = world.lorry(ray, false); if (q) h = null; const id = q ? `lorry${q}` : h ? `${h.eq}|${h.cmp || ''}|${h.pc || ''}` : null; if (id !== last.current) { last.current = id; gl.domElement.style.cursor = h || q ? 'pointer' : ''; cb.current.onHover(h); } }
    // Haze starts behind whatever is in view, so the background falls away at every zoom.
    if (scene.fog) { scene.fog.near = Math.max(world.haze.clear || 0, world.focus.d * world.haze.near + 40); scene.fog.far = scene.fog.near + world.haze.reach + world.focus.d * 0.8; }
    if (scene.fog) { scene.fog.color.copy(m.fog); const tone = world.ir && !world.bench.on ? THREE.NoToneMapping : THREE.AgXToneMapping; if (gl.toneMapping !== tone) gl.toneMapping = tone; }
    if (scene.fog && world.bench.on) { scene.fog.near = world.focus.d * 1.25 + 4; scene.fog.far = scene.fog.near + 62; }
    if (q.shadow && world.shadowDirty > 0) { world.shadowDirty -= 1; gl.shadowMap.needsUpdate = true; }
    // The occlusion pass cannot see cuts or faded machines, so it rests while a machine is opened. Its reach follows the distance.
    if (aoPass.current) { const on = state.view === 'parts' ? !state.sel.pc : (!state.sel.eq || (state.view === 'solid' && !state.isolate)) && !state.trace; const a = aoPass.current; const reach = THREE.MathUtils.clamp(world.focus.d * 0.014, 0.3, 4.5); if (Math.abs(reach - (a.reach || 0)) > 0.12 * reach) { a.reach = reach; a.updateGtaoMaterial({ radius: reach, thickness: reach * 0.7 }); } a.blendIntensity = THREE.MathUtils.damp(a.blendIntensity, on ? m.ao : 0, 7, dt); a.enabled = a.blendIntensity > 0.02; }
    if (album.tick(gl, scene, !!composer, state.sel.zone === 'gate')) world.traffic.tick(0, camera, world.state, ...world.posts);
    if (composer) composer.render(dt); else gl.render(scene, camera);
    placeLabels(labels.current, world, camera, size, v); placePlates(plates.current, labels.current, world, camera, size, v); placeEyes(eyes.current, world, camera, size, state.eye); placeNav(nav.current, camera, target, size, world.bench.on ? world.bench.def.mm / 1000 : 1);
  }, 1);
  // Development only: lets a test drive frames by hand when the tab is in the background.
  useEffect(() => { if (process.env.NODE_ENV !== 'production') { let t = performance.now() / 1000; window.__twin = { world, gl, scene, camera, composer, album, step: (n = 60, dt = 0.05) => { for (let i = 0; i < n; i++) { t += dt; advance(t, true); } } }; } }, [world, gl, scene, camera, composer, album, advance]);
  useEffect(() => { if (shot) shot.current = () => { if (composer) composer.render(0); else gl.render(scene, camera); return gl.domElement.toDataURL('image/jpeg', 0.88); }; }, [shot, composer, gl, scene, camera]);
  return <primitive object={world.root} />;
}

/** With a card over the lower part of the stage, the picture moves up into the part that is still free. */
function lift(camera, el, on, size, dt, motion) {
  const c = on ? el.closest('.dt-stage')?.querySelector('.dt-stop') : null; const want = c ? Math.min(0.34, (c.offsetHeight + 14) / 2 / size.height) : 0; const was = camera.userData.lift || 0; let k = motion ? THREE.MathUtils.damp(was, want, 4, dt) : want; if (Math.abs(k - want) < 0.001) k = want;
  const key = `${k}|${size.width}|${size.height}`; if (camera.userData.liftKey === key) return; camera.userData.lift = k; camera.userData.liftKey = key; if (k) camera.setViewOffset(size.width, size.height, 0, k * size.height, size.width, size.height); else camera.clearViewOffset();
}

const STEPS = [22, 50, 78, 106, 134, 162];
/** Hang each plate over its anchor on a leader line. A plate that would cover another is lifted; if there is no room it is dropped, least urgent first. */
function placeLabels(root, world, camera, size, v) {
  if (!root) return; const items = [...root.children]; const taken = [];
  // Plates stay below the buttons at the top, which take two rows on a phone. Measured now and then, not every frame.
  root._t = (root._t || 0) + 1; if (root._t % 40 === 1) { const bars = root.closest('.dt-stage')?.querySelectorAll('.dt-tools') || []; root._cards = [...(root.closest('.dt-stage')?.querySelectorAll('.twin-walk, .dt-heat') || [])].map((b) => { const p = b.parentElement.getBoundingClientRect(); const r = b.getBoundingClientRect(); return [r.left - p.left, r.top - p.top, r.right - p.left, r.bottom - p.top, -99, -99]; }); root._top = Math.max(8, ...[...bars].map((b) => (b.offsetHeight ? b.offsetTop + b.offsetHeight + 4 : 0))); } const top = root._top;
  taken.push(...root._cards); const under = (x, y) => root._cards.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]); root._taken = taken; items.sort((a, b) => Number(b.dataset.p) - Number(a.dataset.p));
  items.forEach((el, rank) => {
    const hide = () => { if (el._on !== 0) { el._on = 0; el.style.opacity = 0; el.style.pointerEvents = 'none'; } };
    const a = world.anchor(el.dataset.eq, el.dataset.cmp || null, v, el.dataset.pc || null); if (!a) { hide(); return; } a.project(camera); if (a.z > 1 || Math.abs(a.x) > 1.02 || Math.abs(a.y) > 1.02) { hide(); return; }
    const x = (a.x * 0.5 + 0.5) * size.width; const y = (-a.y * 0.5 + 0.5) * size.height; if (under(x, y)) { hide(); return; } const w = el._w || (el._w = el.offsetWidth); const h = el._h || (el._h = el.offsetHeight); const L = Math.max(4, Math.min(size.width - w - 4, x - 14));
    // The height used last time is tried first, so plates do not jump about while the camera moves.
    const tries = el._o ? [el._o, ...STEPS] : STEPS; const free = (o) => { const T = y - h - o; return T >= top && !taken.some((r) => L < r[2] + 4 && L + w > r[0] - 4 && T < r[3] + 3 && T + h > r[1] - 3); };
    // Better still if it hides nobody's anchor and its leader crosses no plate.
    const clean = (o) => { const T = y - h - o; return !taken.some((r) => (r[4] > L - 5 && r[4] < L + w + 5 && r[5] > T - 5 && r[5] < T + h + 5) || (x > r[0] - 3 && x < r[2] + 3 && r[3] > T + h && r[1] < y + 3)); }; const off = tries.find((o) => free(o) && clean(o)) || (el.dataset.p >= 1 || el.dataset.cmp ? tries.find(free) : 0);
    if (!off) { el._o = 0; hide(); return; } el._o = off; const T = y - h - off; taken.push([L, T, L + w, T + h, x, y]);
    el.style.transform = `translate(${Math.round(L)}px,${Math.round(T)}px)`; const lx = Math.round(Math.max(3, Math.min(w - 4, x - L))); if (el._lx !== lx || el._lo !== off) { el._lx = lx; el._lo = off; el.style.setProperty('--lx', `${lx}px`); el.style.setProperty('--lh', `${off}px`); } if (el._r !== rank) { el._r = rank; el.style.zIndex = 200 - rank; }
    if (el._on !== 1) { el._on = 1; el.style.opacity = 1; el.style.pointerEvents = 'auto'; }
  });
}

const NEAREST = [];
/** Number plates and what each lorry is doing, over the few nearest ones. They give way to the machine labels. */
function placePlates(root, labels, world, camera, size, v) {
  if (!root) return; const F = world.traffic; const show = F.on && F.group.visible && !world.bench.on && world.state.layers.labels; const list = show ? F.named(root.children.length, 150, NEAREST) : (NEAREST.length = 0, NEAREST); const taken = labels?._taken ? [...labels._taken] : []; const top = labels?._top || 8;
  [...root.children].forEach((el, i) => {
    const o = list[i]; const hide = () => { if (el._on !== 0) { el._on = 0; el.style.opacity = 0; el.style.pointerEvents = 'none'; } }; if (!o) { hide(); return; } const t = o.t; const sel = t.id === world.state.truck; const text = doing(t); const over = t.plan !== 'limestone' && t.min > 120 ? `${Math.round(t.min)} min` : ''; if (el._over !== over) { el._over = over; el.querySelector('em').textContent = over; el._w = 0; } if (el._t !== text || el._id !== t.id) { el._t = text; el._id = t.id; el.dataset.id = t.id; el.querySelector('b').textContent = t.plate; el.querySelector('span').textContent = text; el._w = 0; } if (el._s !== sel) { el._s = sel; el.classList.toggle('is-on', sel); }
    if (!F.anchor(t.id, v)) { hide(); return; } v.project(camera); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) { hide(); return; } const x = (v.x * 0.5 + 0.5) * size.width; const y = (-v.y * 0.5 + 0.5) * size.height; const w = el._w || (el._w = el.offsetWidth); const h = el._h || (el._h = el.offsetHeight); const L = x - w / 2; const T = y - h - 6; if (T < top || L < 4 || L + w > size.width - 4 || (!sel && taken.some((r) => L < r[2] + 4 && L + w > r[0] - 4 && T < r[3] + 3 && T + h > r[1] - 3))) { hide(); return; } taken.push([L, T, L + w, T + h]);
    el.style.transform = `translate(${L.toFixed(1)}px,${T.toFixed(1)}px)`; if (el._on !== 1) { el._on = 1; el.style.opacity = 1; el.style.pointerEvents = 'auto'; }
  });
}

/** Boxes round what a gate camera recognises: each lorry, and its number plate once it has been read. */
function placeEyes(root, world, camera, size, eye) {
  if (!root || !eye) return; const F = world.traffic; const list = F.on && Math.abs(camera.fov - eye.fov) < 0.3 ? [...F.place.values()].filter((o) => o.t && o.seen && o.dist < 75 && o.t.plan !== 'limestone').sort((a, b) => a.dist - b.dist) : []; let n = 0; const kids = root.children;
  const put = (r, kind, text) => { const el = kids[n]; if (!el || !r) return; const w = (r[2] - r[0]) * size.width; const h = (r[3] - r[1]) * size.height; if (w < 9 || h < 5) return; n += 1; if (el._k !== kind) { el._k = kind; el.className = `is-${kind}`; } if (el._t !== text) { el._t = text; el.firstChild.textContent = text; } el.style.transform = `translate(${(r[0] * size.width).toFixed(1)}px,${(r[1] * size.height).toFixed(1)}px)`; el.style.width = `${w.toFixed(1)}px`; el.style.height = `${h.toFixed(1)}px`; if (!el._on) { el._on = 1; el.style.opacity = 1; } };
  for (const o of list.slice(0, 5)) { const b = rectOf(bodyOf(o), camera); if (!b) continue; const read = o.t.leg >= 1 || o.t.state !== 'road'; put(b, 'lorry', read ? '' : 'Lorry'); const front = Math.cos(o.h) * (camera.position.x - o.x) - Math.sin(o.h) * (camera.position.z - o.z) > 0; put(rectOf(plateOf(o, front, 1.35), camera), 'plate', read ? o.t.plate : ''); }
  for (; n < kids.length; n += 1) if (kids[n]._on) { kids[n]._on = 0; kids[n].style.opacity = 0; }
}

const NICE = [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
/** North arrow and scale bar, both read off the camera. The scale is true at the point the camera looks at. */
function placeNav(root, camera, target, size, unit) {
  if (!root || !target) return; const dx = camera.position.x - target.x; const dz = camera.position.z - target.z; const turn = Math.round((Math.atan2(dx, dz) * 180) / Math.PI); const mpp = (2 * camera.position.distanceTo(target) * Math.tan((camera.fov * Math.PI) / 360)) / size.height * unit; const m = NICE.find((n) => n / mpp >= 44) || 1000; const px = Math.round(m / mpp); const key = `${turn}|${m}|${px}|${unit}`;
  if (root._k === key) return; root._k = key; root.querySelector('g').setAttribute('transform', `rotate(${turn})`); root.querySelector('i').style.width = `${px}px`; root.querySelector('b').textContent = m < 1 && unit !== 1 ? `${m * 1000} mm` : `${m} m`; root.classList.toggle('is-bench', unit !== 1);
}

export default function Twin3D({ equipment, type, plant, yard, dark, tokens, state, labels, onPick, onTruck, onSim, onLand, quality, tour, shot }) {
  const world = useMemo(() => new World({ equipment, type, dark, tokens, plant, yard }), [plant, type, dark, tokens]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => world.dispose(), [world]); useEffect(() => { world.traffic.feed(yard); }, [world, yard]); useEffect(() => { onSim(world.traffic.on ? world.traffic.sim : null); return () => onSim(null); }, [world, onSim]);
  const box = useRef(null); const plates = useRef(null); const nav = useRef(null); const eyes = useRef(null); const [hover, setHover] = useState(null); const [lorry, setLorry] = useState(null); const full = useMemo(() => ({ ...state, hover: state.stand === 'fly' ? null : hover?.eq || null, hoverPc: hover?.pc || null }), [state, hover]);
  const lt = lorry != null && world.traffic.on ? world.traffic.sim.trucks.find((q) => q.id === lorry) : null; const free = yard?.freeMin || 120;
  const he = hover && state.stand !== 'fly' && equipment.find((e) => e.id === hover.eq); const hc = he && hover.cmp && he.comps.find((c) => c.id === hover.cmp); const why = he && !hc && !he.comps.some((c) => c.signals.some((q) => q.rag === 'critical' || q.rag === 'warning')) ? labels.find((l) => l.eq === he.id)?.why : null; const hp = hc && hover.pc ? assemblyOf(he, hc.part)?.pieces.find((p) => p.id === hover.pc) : null;
  return (
    <>
      <Canvas shadows dpr={[1, QUALITY[quality].dpr]} camera={{ fov: FOV, near: 1, far: 3600, position: [300, 260, 420] }} gl={{ antialias: quality === 'lite', powerPreference: 'high-performance', preserveDrawingBuffer: false }}>
        <Scene world={world} state={full} labels={box} plates={plates} nav={nav} eyes={eyes} onPick={onPick} onTruck={onTruck} onHover={setHover} onLand={onLand} quality={quality} tour={tour} shot={shot} />
      </Canvas>
      <div className="dt-labels" ref={box} hidden={!!state.eye}>
        {labels.map((l) => (
          <button key={l.key} type="button" tabIndex={-1} data-eq={l.eq} data-cmp={l.cmp || ''} data-pc={l.pc || ''} data-p={l.p} className={`dt-label rag-${l.rag || 'none'} ${l.cmp ? 'is-cmp' : ''} ${l.on ? 'is-on' : ''} ${l.loss ? 'is-loss' : ''}`} onClick={() => onPick(l.pick)} onMouseEnter={() => setHover({ eq: l.eq, cmp: l.cmp || null, pc: l.pc || null })} onMouseLeave={() => setHover(null)} ref={(el) => { if (el) { el._w = 0; el._h = 0; } }}>
            {(l.rag === 'critical' || l.rag === 'warning') && <i />}<span>{l.text}</span><small>{l.code}</small>{l.tag && <em>{l.tag}</em>}{l.value && <b>{l.value}</b>}
          </button>
        ))}
      </div>
      <div className="dt-labels dt-plates" ref={plates} hidden={!!state.eye}>{[0, 1, 2, 3, 4].map((i) => <button key={i} type="button" tabIndex={-1} className="dt-lorry dt-gate-tag" onClick={(e) => onTruck(+e.currentTarget.dataset.id)} onMouseEnter={(e) => setLorry(+e.currentTarget.dataset.id)} onMouseLeave={() => setLorry(null)}><b /><span /><em /></button>)}</div>
      {state.eye && <div className="dt-eye" aria-hidden="true"><p><b>{state.eye.id}</b>{state.eye.name}<small>Drawn from the model, not video</small></p><div ref={eyes}>{Array.from({ length: 16 }, (_, i) => <i key={i}><span /></i>)}</div></div>}
      <div className="dt-nav" ref={nav} aria-hidden="true" hidden={!!state.eye}><span className="dt-scale"><b /><i /></span><svg viewBox="-20 -20 40 40" width="36" height="36"><circle r="13" /><g><path d="M0 -12 L4 5 L0 2 L-4 5 Z" /><path className="tick" d="M13 0h3M-13 0h-3M0 13v3" /><text y="-14.5">N</text></g></svg></div>
      {lt && <div className="dt-hover" aria-hidden="true"><header><b>{lt.plate}</b></header><div><span>Load</span><b>{lt.grade}</b></div><div><span>Now</span><b>{doing(lt)}</b></div><div><span>Stay</span><b className={lt.min > free ? 'dt-gate-late' : ''}>{Math.round(lt.min)} of {free} min</b></div>{lt.min > free && <div><span>Detention so far</span><b className="dt-gate-late">₹{num(((lt.min - free) / 60) * (yard?.detentionRsH || 1500))}</b></div>}</div>}
      {hp && <div className="dt-hover" aria-hidden="true"><header><b>{hp.name}</b><small>{he.code}</small></header><p>{hp.spec}</p></div>}
      {he && !hp && <div className="dt-hover" aria-hidden="true"><header><b>{hc ? hc.name : he.name}</b><small>{he.code}</small></header>{why && <div className={why.rag === 'critical' ? 'is-bad' : 'is-warn'}><span>{why.label}</span><b>{why.value}{why.unit ? ` ${why.unit}` : ''}</b><small>for the whole zone</small></div>}{worstFirst(hc ? hc.signals : he.comps.flatMap((c) => c.signals)).slice(0, 3).map((q) => <div key={q.id + q.label} className={q.rag === 'critical' ? 'is-bad' : q.rag === 'warning' ? 'is-warn' : ''}><span>{q.label}</span><b>{reading(q)}</b><small>{limitOf(q)}</small></div>)}</div>}
    </>
  );
}
