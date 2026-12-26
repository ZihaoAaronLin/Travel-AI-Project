// 两岸：一层一层的远山。近的浓、远的淡，山脚都泡在江雾里，像一轴山水。
// 每座山是一道从岸边往里延伸的山脊，前后都是坡，所以顺着河看、转过身来看都是山。
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
} from '../vendor/three.js';
import {BEADS, LAMPS, bridgeMaker} from './bridge.js';
import {random} from './crowd.js';
import {COMMON} from './glsl.js';
import {clamp, mix, smooth} from './track.js';

const BANK = 150; // 河中心到岸边
const DEEP = 1500; // 山往里铺多远
const EVERY = 230; // 沿河隔多远一座
// 每座城市左右两岸的山多高（米）。布达高、佩斯平；哈尔施塔特在阿尔卑斯山里
const HILLS = {
  Budapest: [120, 44],
  Vienna: [90, 60],
  Prague: [130, 70],
  Milan: [52, 46],
  Paris: [60, 44],
  Hallstatt: [460, 420],
};
const PLAIN = [70, 56];

// spans：[{city, from, to}]，z 从 from 往负方向到 to；bridges：每座桥的 z；
// beat：给了就在铁链上也挂一串小灯，它的 value 是弹到第几拍，弹到哪盏哪盏亮
export function makeBanks(shared, spans, bridges, beat = null) {
  const group = new Group();
  const [first, last] = [spans[0].from + 260, spans.at(-1).to - 1500]; // 两头多搭一截，免得看到尽头
  const cityAt = z => (spans.find(({to}) => z > to) ?? spans.at(-1)).city;
  group.add(new Mesh(hills(first, last, cityAt, bridges), inkMaterial(shared)));
  if (bridges.length) group.add(...bridges.map(bridgeMaker(shared)));
  group.add(lights(shared, first, last, bridges, beat));
  return group;
}

// ---- 山 ----

const ALONG = Array.from({length: 73}, (_, i) => DEEP * (i / 72) ** 1.7); // 顺着山脊往里走，在这几处取点：靠岸的地方密一点
const ACROSS = Array.from({length: 27}, (_, k) => (k - 13) / 7.2); // 横着翻过山脊，0 是脊上
const FOOT = Math.exp(-ACROSS[0] * ACROSS[0]);
const BELL = ACROSS.map(u => (Math.exp(-u * u) - FOOT) / (1 - FOOT)); // 坡的形状：山脚是 0，脊上是 1

// 固定的随机数，每次搭都一样。桥头另外各有一片高一点的林子，桥就从林子里伸出来
function hills(first, last, cityAt, bridges) {
  const next = random(20270101);
  const made = {position: [], normal: [], data: [], index: []};
  for (let z = first; z > last; z -= EVERY)
    [-1, 1].forEach((side, k) => {
      const high = (HILLS[cityAt(z)] ?? PLAIN)[k] * (0.6 + 0.8 * next());
      hill(made, {side, z: z - k * EVERY * 0.45 - next() * 60, high, wide: 80 + 60 * next(), line: ridgeLine(next), tone: next()}); // prettier-ignore
    });
  for (const z of bridges)
    for (const side of [-1, 1]) hill(made, {side, z: z + 14, high: 30, wide: 44, line: ridgeLine(next), tone: 0.6, wood: 27, deep: 44}); // prettier-ignore
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(made.position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(made.normal), 3));
  geometry.setAttribute('data', new BufferAttribute(new Float32Array(made.data), 2));
  return geometry.setIndex(made.index);
}

// 几个不同长短的起伏叠在一起，像山脊线
function ridgeLine(next) {
  const waves = [[760, 0.40], [330, 0.20], [150, 0.07], [61, 0.022], [27, 0.009]] // prettier-ignore
    .map(([long, high]) => ({k: (Math.PI * 2) / long, high, at: next() * 9}));
  return x => 0.62 + waves.reduce((sum, {k, high, at}) => sum + high * Math.sin(x * k + at), 0);
}

// 一座山。side 在哪一岸，z 山脊从哪儿起，high 多高，wide 坡有多宽；岸边先是一溜 wood 米高的树，离岸 deep 米长齐
function hill(made, {side, z, high, wide, line, tone, wood = 8, deep = 26}) {
  const top = away => {
    const trees = wood * smooth(clamp(away / deep)) * (0.55 + 0.45 * Math.max(0, line(away * 6)));
    return trees + high * Math.max(0.12, line(away)) * smooth(clamp((away + 4) / 820));
  };
  // 往里走 away 米、横着翻到第 k 格的那一点
  const spot = (away, k) => {
    const slope = wide * mix(0.3, 1, smooth(clamp(away / 260))); // 伸进水里的那一头窄，往里越来越宽
    const rough = 1 + 0.1 * Math.sin(away * 0.021 + ACROSS[k] * 2.6 + tone * 9);
    const y = mix(-3, top(away) * rough, BELL[k]);
    return new Vector3(side * (BANK + away), y, z - away * 0.35 + ACROSS[k] * slope);
  };
  const grid = ALONG.map(away => ACROSS.map((_, k) => spot(away, k)));
  const base = made.position.length / 3;
  grid.forEach((row, i) =>
    row.forEach((at, k) => {
      made.position.push(at.x, at.y, at.z);
      made.normal.push(...facing(grid, i, k));
      made.data.push(BELL[k], tone);
      if (i === 0 || k === 0) return;
      const c = base + i * row.length + k; // 和左边、后边、斜后方三点连成两个三角形
      const [a, b, d] = [c - row.length - 1, c - 1, c - row.length];
      made.index.push(...(side > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); // 两岸的正面相反
    }),
  );
}

// 坡朝哪边：左右、前后两个邻居连线的叉积
function facing(grid, i, k) {
  const at = (m, n) => grid[clamp(m, 0, grid.length - 1)][clamp(n, 0, grid[0].length - 1)];
  const n = at(i + 1, k).clone().sub(at(i - 1, k)).cross(at(i, k + 1).clone().sub(at(i, k - 1))).normalize(); // prettier-ignore
  return (n.y < 0 ? n.negate() : n).toArray();
}

function inkMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {...shared},
    vertexShader: `
    attribute vec2 data;
    varying vec3 vWorld, vN;
    varying vec2 vData;
    void main() {
      vWorld = (modelMatrix * vec4(position, 1.)).xyz;
      vN = normal;
      vData = data;
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform float uMirror;
    varying vec3 vWorld, vN;
    varying vec2 vData; // [离山脊多近，这座山的深浅]
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      vec3 N = normalize(vN);
      // 只有一点深浅：林子的斑驳、坡的向背，和山脊上一线天光
      float woods = noise(vWorld.xy * vec2(.05, .11) + vWorld.z * .04) * .5
        + noise(vWorld.xy * vec2(.19, .4) + vWorld.z * .15) * .5;
      vec3 c = uAmbient * mix(vec3(.10, .115, .12), vec3(.15, .16, .155), vData.y) * (.7 + .6 * woods)
        * (.75 + .35 * N.y);
      c += uSun * vec3(.030, .032, .028) * max(dot(N, uKeyDir), 0.) * (1. - uNight);
      c += uMoonlight * (.012 + .040 * max(dot(N, uMoonDir), 0.)) * (.5 + woods);
      c += (uAmbient * .10 + uMoonlight * .050) * smoothstep(.45, 1., vData.x) * (.5 + woods);
      vec3 d = vWorld - cameraPosition;
      float l = length(d);
      gl_FragColor = vec4(withFog(c, l * 1.25, d / l), 1.);
    }
  `,
  });
}

// ---- 几点灯火 ----

// 桥上一排，岸边零星几点，像江枫渔火。白天不亮
function lights(shared, first, last, bridges, beat) {
  const next = random(415411);
  const lamps = [];
  for (const z of bridges) for (const [x, y, dz] of LAMPS) lamps.push(x, y, z + dz);
  for (const side of [-1, 1])
    for (let z = first; z > last; z -= 40 + next() * 130) lamps.push(side * (BANK - 2 - next() * 8), 1.8 + next() * 1.4, z); // prettier-ignore
  const always = lamps.length / 3; // 前面这些一直亮着
  if (beat) for (const z of bridges) for (const [x, y, dz] of BEADS) lamps.push(x, y, z + dz);
  const turns = Array.from({length: lamps.length / 3}, (_, i) =>
    i < always ? -1 : (i - always) % BEADS.length,
  );
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(lamps), 3));
  g.setAttribute('aTurn', new BufferAttribute(new Float32Array(turns), 1));
  const points = new Points(g, lightMaterial(shared, beat));
  points.frustumCulled = false;
  return points;
}

function lightMaterial(shared, beat) {
  return new ShaderMaterial({
    uniforms: {...shared, uBeat: beat ?? {value: 0}},
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
    attribute float aTurn; // 第几拍亮，-1 是一直亮着
    uniform float uScale, uBeat;
    varying float vFade, vSeed;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.);
      vFade = exp(-length(p.xyz) * .0016);
      bool bead = aTurn >= 0.;
      float lit = uBeat - aTurn; // 亮了几拍了
      if (bead) vFade *= step(0., lit) * (1.25 + 1.6 * exp(-max(lit, 0.) * .8)); // 点着时闪一下，再淡下来，不抢镜
      vSeed = fract(position.z * .137 + position.x * .31);
      gl_Position = projectionMatrix * p;
      gl_PointSize = clamp(uScale * (bead ? 2.9 : 3.) / -p.z, 1.6, 60.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    varying float vFade, vSeed;
    void main() {
      float r = length(gl_PointCoord * 2. - 1.);
      float a = exp(-r * r * 26.) * 1.7 + exp(-r * r * 5.) * .10;
      gl_FragColor = vec4(vec3(1.30, .78, .36) * a * smoothstep(.12, .6, uNight) * vFade
        * (.45 + .6 * vSeed), 1.);
    }
  `,
  });
}
