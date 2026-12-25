// 灯帘。两百多根细玻璃丝从铜轮上垂下来，像一盏吊灯；光从顶上往下流，流到末端落在地上。
// 每根丝上的一点，离顶多远、在哪一面，决定它读胶片上的哪一点，见 tape.js。
import {BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial} from '../vendor/three.js';
import {random} from './crowd.js';
import {COMMON} from './glsl.js';
import {COLUMN, LIGHT} from './lamps.js';

const THREADS = 264;
const HALF = 0.0052; // 一根丝一半多粗（米）
const DROP = [0.09, 0.05, 0.02, 0]; // 末端是一颗小水滴，这几处要多摆几个点

export function makeStrips(shared) {
  const material = threadMaterial(shared);
  const mesh = new Mesh(curtainGeometry(), material);
  mesh.frustumCulled = false;
  return {mesh, uniforms: material.uniforms};
}

// 每根丝是一条面向镜头的细带：一排排点，左右各一个，真正推开多宽由着色器按远近算
function curtainGeometry() {
  const rnd = random(20270101);
  const [position, data, index] = [[], [], []];
  for (let i = 0; i < THREADS; i++) {
    const turn = i / THREADS;
    const angle = turn * Math.PI * 2;
    const radius = COLUMN.radius - (i % 3) * 0.07; // 里外三层
    const long = COLUMN.top - COLUMN.foot + 0.16 * Math.sin(angle * 3) - (i % 3) * 0.1 + rnd() * 0.05; // 下沿有一点起伏
    const rows = [0, 0.2, 0.4, 0.6, 0.8].map(u => u * long).concat(DROP.map(d => long - d));
    const seed = rnd();
    const base = position.length / 3;
    rows.forEach((s, row) => {
      for (const side of [-1, 1]) {
        position.push(Math.sin(angle) * radius, COLUMN.top - s, Math.cos(angle) * radius);
        data.push(s, turn, side * (1 + long), seed); // 第三个数：符号是左右，大小减一是整根多长
      }
      const o = base + row * 2;
      if (row) index.push(o - 2, o - 1, o, o, o - 1, o + 1);
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('aData', new BufferAttribute(new Float32Array(data), 4));
  g.setIndex(index);
  return g;
}

function threadMaterial(shared) {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {...shared, uSway: {value: 0}, uIdle: {value: 0.4}},
    vertexShader: `
    attribute vec4 aData;
    uniform float uScale, uTime, uSway;
    varying vec3 vWorld, vSide, vOut;
    varying vec4 vData;
    varying float vAcross, vCover, vDrop;
    void main() {
      vec3 p = position;
      vOut = vec3(p.x, 0., p.z) / ${COLUMN.radius.toFixed(2)};
      float low = aData.x / 5.; // 越靠下晃得越多
      p.x += (sin(uTime * .5 + aData.w * 6.) * .012 + uSway * .07) * low * low;
      p.z += cos(uTime * .4 + aData.w * 5.) * .010 * low * low;
      vec3 side = normalize(cross(vec3(0., 1., 0.), cameraPosition - p));
      vDrop = smoothstep(.085, .03, abs(aData.z) - 1. - aData.x);
      float half_ = ${HALF} * (1. + 1.9 * vDrop * step(.004, abs(aData.z) - 1. - aData.x));
      float pixel = max(-(viewMatrix * vec4(p, 1.)).z, .1) * .77 / uScale; // 这么远，一个像素有多宽
      float wide = max(half_, pixel * .72);
      vCover = half_ / wide; // 比一个像素还细的，画粗一点、同时调暗，就不会闪
      vAcross = sign(aData.z);
      vWorld = p + side * vAcross * wide;
      vSide = side;
      vData = aData;
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${LIGHT}
    uniform float uMirror, uIdle;
    varying vec3 vWorld, vSide, vOut;
    varying vec4 vData;
    varying float vAcross, vCover, vDrop;
    void main() {
      vec3 V = normalize(cameraPosition - vWorld);
      vec3 N = normalize(vSide * vAcross + V * sqrt(max(1. - vAcross * vAcross, 0.)));
      float s = vData.x, front = smoothstep(-.5, .6, dot(vOut, V)); // 背面那半圈让一让，正面的字才读得清
      vec3 on = tape(vData.y, s, 0.) * (.10 + .90 * front);
      // 平时：玻璃丝自己吃到一点灯光，像很细的银线；光流过的时候让开
      float calm = 1. / (1. + 9. * max(on.r, max(on.g, on.b)));
      vec3 glass = vec3(.20, .22, .27) * uIdle * (.30 + .70 * fract(vData.w * 7.))
        * (.45 + .55 * noise(vec2(vData.y * 40., s * .8 - uTime * .10)));
      glass += room(reflect(-V, N), .1) * .5 + vec3(.55, .58, .64) * vDrop * uIdle;
      gl_FragColor = vec4((glass * calm * (.4 + .6 * front) + on * 2.3) * vCover, 1.);
    }
  `,
  });
}
