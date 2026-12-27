// 说不准的那几间：柱间漫着一层雾，灯在雾里，看不到后面。在第一排和第二排柱子之间挂三层，一层比一层远。
import {BufferGeometry, Mesh, ShaderMaterial} from '../vendor/three.js';
import {Carving} from './carve.js';
import {COMMON} from './glsl.js';
import {FLOOR, TOP} from './orders.js';

export function makeVeil(shared) {
  const mesh = new Mesh(new BufferGeometry(), veilMaterial(shared));
  // plan：柱子的布置。换了行程，雾挂在哪几间也跟着换
  function hang(plan) {
    mesh.geometry.dispose();
    mesh.geometry = veils(plan);
  }
  return {mesh, hang, power: mesh.material.uniforms.uPower};
}

function veils({bays, bay}) {
  const c = new Carving();
  for (const {at} of bays.filter(({kind}) => kind === 'mist'))
    for (const far of [61.4, 63, 64.4]) c.sweep([[[far, FLOOR], [far, TOP - 0.4]]], at - bay * 0.5, at + bay * 0.5, 6); // prettier-ignore
  return c.geometry();
}
function veilMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {...shared, uPower: {value: 0}},
    transparent: true,
    depthWrite: false,
    vertexShader: `
    varying vec3 vWorld;
    void main() {
      vWorld = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform float uPower, uMirror;
    varying vec3 vWorld;
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      float r = length(vWorld.xz);
      vec2 p = vec2(atan(vWorld.x, -vWorld.z) * r, vWorld.y);
      float drift = fbm(p * vec2(.32, .22) + vec2(uTime * .05 + r * 3.1, -uTime * .035)); // 慢慢往上翻
      float high = vWorld.y - ${FLOOR.toFixed(1)};
      float thick = smoothstep(.18, .62, drift) * smoothstep(11.6, 3., high) * .62;
      vec3 c = uMoonlight * vec3(.10, .13, .19)
        + vec3(1., .72, .44) * uPower * 1.1 / (1. + high * high * .06);
      gl_FragColor = vec4(c, thick);
    }
  `,
  });
}
