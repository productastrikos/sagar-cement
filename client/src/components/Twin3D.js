// Procedural 3D twin of the plant (lazy chunk). Simple primitives only — no
// model files — laid out from the server's site model. Every colour is read
// from the theme tokens. Zones take the worst RAG band of the chosen overlay;
// an advisory marker floats over zones with an open advisory.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

function Controls({ autoRotate }) {
  const { camera, gl } = useThree();
  const ref = useRef(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enableDamping = true; c.dampingFactor = 0.08; c.maxPolarAngle = Math.PI * 0.46; c.minDistance = 140; c.maxDistance = 900;
    c.target.set(-10, 0, 10);
    ref.current = c;
    return () => c.dispose();
  }, [camera, gl]);
  useFrame(() => { const c = ref.current; if (c) { c.autoRotate = autoRotate; c.autoRotateSpeed = 0.35; c.update(); } });
  return null;
}

const col = (s, fallback = '#888888') => { try { return new THREE.Color(s && s.startsWith('rgba') ? s.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgb($1,$2,$3)') : s || fallback); } catch { return new THREE.Color(fallback); } };

function Zone({ z, color, base, accent, selected, hovered, onSelect, onHover, motion }) {
  const kiln = useRef(null);
  useFrame((_, dt) => { if (motion && kiln.current) kiln.current.rotation.x += dt * 0.6; });
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: base.clone().lerp(color, base.getHSL({}).l > 0.5 ? 0.78 : 0.42), roughness: 0.82, metalness: 0.1, emissive: color, emissiveIntensity: hovered || selected ? 0.28 : 0.05 }), [base, color, hovered, selected]);
  const events = {
    onClick: (e) => { e.stopPropagation(); onSelect(z.id); },
    onPointerOver: (e) => { e.stopPropagation(); onHover(z.id); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { onHover(null); document.body.style.cursor = ''; },
  };
  let body;
  if (z.kind === 'silo') body = <mesh position={[0, z.h / 2, 0]} material={mat} {...events}><cylinderGeometry args={[z.w / 2, z.w / 2, z.h, 32]} /></mesh>;
  else if (z.kind === 'kiln') {
    body = (
      <group rotation={[0, 0, -0.035]} position={[0, 9, 0]}>
        <mesh ref={kiln} rotation={[0, 0, Math.PI / 2]} material={mat} {...events}><cylinderGeometry args={[z.d / 2 + 1, z.d / 2 + 1, z.w, 28]} /></mesh>
        {[-0.3, 0, 0.3].map((f) => <mesh key={f} position={[z.w * f, -5, 0]} material={mat}><boxGeometry args={[4, 10, z.d + 4]} /></mesh>)}
      </group>
    );
  } else if (z.kind === 'tower') {
    body = (
      <group {...events}>
        <mesh position={[0, z.h / 2, 0]} material={mat}><boxGeometry args={[z.w, z.h, z.d]} /></mesh>
        {[0.25, 0.45, 0.65, 0.85].map((f) => <mesh key={f} position={[z.w / 2 + 3, z.h * f, 0]} material={mat}><cylinderGeometry args={[4, 2, 10, 16]} /></mesh>)}
      </group>
    );
  } else if (z.kind === 'stockpile') body = <mesh position={[0, z.h / 2, 0]} scale={[z.w / 2, 1, z.d / 2]} material={mat} {...events}><coneGeometry args={[1, z.h, 4, 1]} /></mesh>;
  else if (z.kind === 'pond') body = <mesh position={[0, 0.8, 0]} scale={[z.w / 2, 1, z.d / 2]} material={mat} {...events}><cylinderGeometry args={[1, 1, 1.6, 32]} /></mesh>;
  else if (z.kind === 'mill') {
    body = (
      <group {...events}>
        <mesh position={[0, z.h * 0.35, 0]} material={mat}><boxGeometry args={[z.w, z.h * 0.7, z.d]} /></mesh>
        <mesh position={[0, z.h * 0.85, 0]} material={mat}><cylinderGeometry args={[z.d * 0.25, z.d * 0.35, z.h * 0.3, 20]} /></mesh>
      </group>
    );
  } else body = <mesh position={[0, z.h / 2, 0]} material={mat} {...events}><boxGeometry args={[z.w, z.h, z.d]} /></mesh>;
  return (
    <group position={[z.x, 0, z.z]}>
      {body}
      {selected && <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[Math.max(z.w, z.d) * 0.62, Math.max(z.w, z.d) * 0.62 + 2.5, 48]} /><meshBasicMaterial color={accent} /></mesh>}
    </group>
  );
}

function Marker({ z, color, motion }) {
  const ref = useRef(null);
  useFrame(({ clock }) => { if (ref.current) { const s = motion ? 1 + Math.sin(clock.elapsedTime * 3) * 0.18 : 1; ref.current.scale.setScalar(s); } });
  const top = (z.kind === 'kiln' ? 22 : z.h) + 14;
  return (
    <group position={[z.x, top, z.z]}>
      <mesh ref={ref}><sphereGeometry args={[4.5, 20, 20]} /><meshBasicMaterial color={color} /></mesh>
      <mesh position={[0, -top / 2 + 2, 0]}><cylinderGeometry args={[0.4, 0.4, top - 6, 6]} /><meshBasicMaterial color={color} transparent opacity={0.5} /></mesh>
    </group>
  );
}

export default function Twin3D({ zones, overlay, selected, onSelect, tokens, motion }) {
  const [hover, setHover] = useState(null);
  const c = useMemo(() => ({
    bg: col(tokens['app-surface-soft']), ground: col(tokens['app-surface']), grid: col(tokens['app-border-strong']), base: col(tokens['app-surface-raised']),
    normal: col(tokens['app-success']), warning: col(tokens['app-warning']), critical: col(tokens['app-danger']), none: col(tokens['app-text-faint']),
    accent: col(tokens['app-accent']), advisory: col(tokens['app-advisory']),
  }), [tokens]);
  const hz = zones.find((z) => z.id === hover);
  return (
    <>
      <Canvas camera={{ position: [390, 330, 430], fov: 36, near: 1, far: 4000 }} dpr={[1, 2]} onPointerMissed={() => onSelect(null)} gl={{ antialias: true }}>
        <color attach="background" args={[c.bg]} />
        <fog attach="fog" args={[c.bg, 700, 1500]} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[200, 400, 150]} intensity={1.2} />
        <directionalLight position={[-300, 200, -200]} intensity={0.35} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0, 10]}><planeGeometry args={[640, 440]} /><meshStandardMaterial color={c.ground} roughness={1} /></mesh>
        <gridHelper args={[640, 32, c.grid, c.grid]} position={[-10, 0.05, 10]} />
        {zones.map((z) => {
          const rag = z.overlays?.[overlay]?.rag;
          return <Zone key={z.id} z={z} color={rag ? c[rag] : c.none} base={c.base} accent={c.accent} selected={selected === z.id} hovered={hover === z.id} onSelect={onSelect} onHover={setHover} motion={motion} />;
        })}
        {zones.filter((z) => z.advisories?.length).map((z) => <Marker key={`m-${z.id}`} z={z} color={c.advisory} motion={motion} />)}
        <Controls autoRotate={motion && !selected && !hover} />
      </Canvas>
      {hz && <div className="twin-float bl twin-legend" aria-hidden="true"><b>{hz.name}</b><span className="faint">{hz.overlays?.[overlay] ? hz.overlays[overlay].kpis.slice(0, 2).map((k) => `${k.label} ${k.value}${k.unit ? ` ${k.unit}` : ''}`).join(' · ') : 'No data for this overlay'}</span></div>}
    </>
  );
}
