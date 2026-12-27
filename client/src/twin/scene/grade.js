// The last step of every picture: a little sharpening so plate edges and railings
// stay crisp, the tone curve, then contrast on top of it. The stage and the
// cameras at the gate share it, so their pictures match. In the loss view and on
// the way of a lot it also takes the colour out of sky, trees and lorries.
import * as THREE from 'three';
import { losing } from './detail';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function gradePass(size) {
  const p = new OutputPass(); const u = p.uniforms; u.texel = { value: new THREE.Vector2(1 / size.width, 1 / size.height) }; u.grey = losing; const f = p.material.fragmentShader;
  p.material.fragmentShader = f.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform vec2 texel; uniform float grey;')
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );', `gl_FragColor = texture2D( tDiffuse, vUv ); { vec3 a=texture2D(tDiffuse,vUv+vec2(texel.x,0.0)).rgb; vec3 b=texture2D(tDiffuse,vUv-vec2(texel.x,0.0)).rgb; vec3 c=texture2D(tDiffuse,vUv+vec2(0.0,texel.y)).rgb; vec3 d=texture2D(tDiffuse,vUv-vec2(0.0,texel.y)).rgb; vec3 e=gl_FragColor.rgb; vec3 lo=min(e,min(min(a,b),min(c,d))); vec3 hi=max(e,max(max(a,b),max(c,d))); gl_FragColor.rgb=clamp(e+(e*4.0-a-b-c-d)*0.16,lo,hi); }`)
    .replace('// color space', 'gl_FragColor.rgb=max(gl_FragColor.rgb,0.0); { float l=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722)); vec3 g=mix(vec3(l),gl_FragColor.rgb,1.14); gl_FragColor.rgb=pow(max(g,0.0),vec3(1.24))*1.2; if(grey>0.001){ float keep=smoothstep(0.4,-3.0,gl_FragColor.a); gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(l)*0.95,gl_FragColor.rgb,keep),grey); } gl_FragColor.a=1.0; }\n// color space');
  const set = p.setSize.bind(p); p.setSize = (w, h) => { set(w, h); u.texel.value.set(1 / w, 1 / h); }; return p;
}
