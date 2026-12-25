// 两岸：石堤、街灯、普通楼房，和每座城市的地标。河面宽 300 米，沿 -z 一直往前流。
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from '../vendor/three.js';
import {COMMON} from './glsl.js';
import {bastion, castle, chainBridge, duomo, eiffel, house, hradcany, lakeside, parliament, roof, stephansdom} from './landmarks.js'; // prettier-ignore
import {Masonry, PLAIN, stoneMaterial} from './masonry.js';

const BANK = 150; // 河中心到岸边
const SIDES = [['right', 1], ['left', -1]]; // prettier-ignore
// 每个编号固定对应一个 0 到 1 的数：同一栋楼每次搭都一样高
const rnd = n => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// 每座城市：[模型, 离岸多远, 底座高度, 射灯多亮, 朝向修正]，左岸和右岸各一两个
const CITY = {
  Budapest: {
    right: [[parliament, 62, 3, 0.8]],
    left: [
      [castle, 128, 52, 0.75],
      [bastion, 112, 48, 0.8],
    ],
  },
  Vienna: {right: [[stephansdom, 86, 3, 1.0]], left: []},
  Prague: {right: [], left: [[hradcany, 120, 46, 1.0]]},
  Milan: {right: [[duomo, 104, 3, 1.15]], left: []},
  Paris: {right: [], left: [[eiffel, 150, 3, 2.1]]},
  Hallstatt: {right: [[lakeside, 44, 3, 0.8]], left: [[lakeside, 44, 3, 0.8]], alps: true}, // 两边是雪山，没有成排的楼房
};
const PLAIN_TOWN = {right: [], left: []}; // 没有地标的城市，两岸只有普通楼房

// spans：[{city, from, to}]，z 从 from 往负方向到 to；bridges：每座桥的 z
export function makeCity(shared, spans, bridges) {
  const group = new Group();
  const shore = {first: spans[0].from + 420, last: spans.at(-1).to - 900}; // 两头各多搭一截，免得看到尽头
  const ranges = spans.filter(span => CITY[span.city]?.alps);
  group.add(embankment(shared, shore));
  const taken = addLandmarks(group, shared, spans);
  ranges.forEach(span => addAlps(group, span));
  group.add(...rowHouses(shared, shore, taken, ranges));
  if (bridges.length) group.add(...bridges.map(bridgeMaker(shared)));
  group.add(streetLamps(shared, shore, bridges));
  return group;
}

// 石堤：上下两级
function embankment(shared, {first, last}) {
  const quay = new Masonry();
  for (const s of [-1, 1]) {
    quay.box(s * (BANK + 7), -3, (first + last) / 2, 14, 5, first - last, PLAIN);
    quay.box(s * (BANK + 420), -3, (first + last) / 2, 812, 9, first - last, PLAIN);
  }
  return new Mesh(quay.geometry(), stoneMaterial(shared, {glow: 0.12, tone: [0.3, 0.28, 0.26]}));
}

// ---- 地标 ----

// 每 520 米重复一轮，行程再长也不会空。返回地标占了哪几段岸，普通楼房要让开
function addLandmarks(group, shared, spans) {
  const built = new Map(); // 同一个地标只搭一次，后面都用同一份
  const taken = [];
  for (const {city, from, to} of spans)
    for (const [side, x] of SIDES)
      (CITY[city] ?? PLAIN_TOWN)[side].forEach(([make, away, y, glow], i, all) => {
        if (!built.has(make)) built.set(make, landmark(make, shared, glow));
        const {geometry, material} = built.get(make);
        const {min, max} = geometry.boundingBox;
        const start = from - 120 - i * 330 - (side === 'left' ? 90 : 0); // 左右岸错开，不会同时出现
        for (let z = start; z > to - 120; z -= Math.max(520, all.length * 340)) {
          const mesh = new Mesh(geometry, material);
          mesh.position.set(x * (BANK + away), y, z);
          mesh.rotation.y = (-x * Math.PI) / 2; // 正面朝着河
          group.add(mesh);
          taken.push({x, from: z + max.x + 14, to: z + min.x - 14});
          if (y > 20) group.add(hill(x, z, max.x + 70, y)); // 城堡底下垫一座山
        }
      });
  return taken;
}
function landmark(make, shared, glow) {
  const tone = make === eiffel ? [0.2, 0.16, 0.12] : [0.7, 0.64, 0.54];
  const geometry = make();
  geometry.computeBoundingBox();
  return {geometry, material: stoneMaterial(shared, {glow, tone})};
}

// ---- 山 ----

let hillMaterial;
export function setHillMaterial(shared) {
  hillMaterial = stoneMaterial(shared, {glow: 0.05, tone: [0.16, 0.19, 0.12], snow: 105});
  hillMaterial.side = 2;
  hillMaterial.userData.shared = true;
}

// 雪山：每边一串，高低错开
function addAlps(group, {from, to}) {
  for (const x of [-1, 1])
    for (let z = from + 40, i = 0; z > to - 60; z -= 105, i++)
      group.add(hill(x, z, 150, 150 + rnd(i * 3.1 + x) * 130, 210, 3.4));
}

// 一座山：26 × 26 的格子，每格一个平面，棱角分明。half 半宽，y 多高，away 离岸多远；steep 大于 1 就是雪山
function hill(x, z, half, y, away = 34, steep = 1) {
  const n = 26;
  const alp = steep > 1;
  const spot = (i, j) => {
    const [u, v] = [(i / n) * 2 - 1, j / n]; // u 沿着河，v 往里走
    const along = 1 - Math.abs(u) ** (alp ? 1.3 : 2.6);
    const inland = alp ? 1 - Math.abs(v * 2 - 1) ** 1.2 : Math.sin((Math.min(1, v * 1.9) * Math.PI) / 2);
    const rough = (rnd(i * 7 + j * 13 + z) - 0.5) * 5 * steep ** 1.6 * (v > 0.02 ? 1 : 0);
    const height = Math.max(0, along * inland * (y + 1) + rough);
    return [x * (BANK + away - (alp ? 120 : 0) + v * 190 * steep ** 0.6), 4 + height, z + u * half];
  };
  const [position, normal, wall] = [[], [], []];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const p = [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)];
      const up = facing(p);
      for (const q of [0, 1, 2, 0, 2, 3]) {
        position.push(...p[q]);
        normal.push(up.x, up.y, up.z);
        wall.push(p[q][2], p[q][1], PLAIN);
      }
    }
  const g = new BufferGeometry();
  for (const [name, data] of [
    ['position', position],
    ['normal', normal],
    ['aWall', wall],
  ])
    // prettier-ignore
    g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3));
  return new Mesh(g, hillMaterial);
}

// 四个点围成的面朝哪，总是取朝上的那一面
function facing([p0, p1, , p3]) {
  const a = new Vector3(...p0);
  const up = new Vector3(...p1).sub(a).cross(new Vector3(...p3).sub(a)).normalize(); // prettier-ignore
  return up.y < 0 ? up.negate() : up;
}

// ---- 普通楼房 ----

// 每边三排，越往后越高；碰到地标就让开，雪山那一段不盖
function rowHouses(shared, {first, last}, taken, ranges) {
  const inAlps = z => ranges.some(({from, to}) => z < from + 60 && z > to - 60);
  const blocked = (x, z, half) => taken.some(one => one.x === x && z < one.from + half && z > one.to - half);
  const places = [];
  for (const x of [-1, 1])
    for (let row = 0; row < 3; row++)
      for (let z = first, i = 0; z > last; i++) {
        const s = i * 3.7 + row * 531 + x * 97;
        const wide = 17 + rnd(s) * 19;
        const at = z - wide / 2;
        const spot = {
          x: x * (BANK + 38 + row * 34 + rnd(s + 3) * 6),
          z: at,
          wide,
          deep: 18 + rnd(s + 1) * 10,
        };
        if (!inAlps(at) && !blocked(x, at, wide / 2))
          places.push({...spot, high: 15 + rnd(s + 2) * 9 + row * 5, pitch: 5 + rnd(s + 4) * 5});
        z -= wide + (rnd(s + 5) > 0.86 ? 12 : 0.4); // 隔几栋留一条巷子
      }
  return stamp(places, stoneMaterial(shared, {glow: 0.32}));
}

// 所有楼共用两个模型：墙和屋顶，各自拉伸到自己的大小
function stamp(places, material) {
  const [walls, roofs] = [house(), roof()].map(shape => new InstancedMesh(shape, material, places.length));
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  const at = new Matrix4();
  places.forEach(({x, z, wide, deep, high, pitch}, i) => {
    walls.setMatrixAt(i, at.compose(new Vector3(x, 5, z), turn, new Vector3(wide, high, deep)));
    roofs.setMatrixAt(i, at.compose(new Vector3(x, 5 + high, z), turn, new Vector3(wide, pitch, deep)));
  });
  walls.frustumCulled = roofs.frustumCulled = false;
  return [walls, roofs];
}

// ---- 桥和街灯 ----

function bridgeMaker(shared) {
  const geometry = chainBridge(BANK * 2);
  const material = stoneMaterial(shared, {glow: 0.85, tone: [0.6, 0.55, 0.47]});
  return z => {
    const bridge = new Mesh(geometry, material);
    bridge.position.z = z;
    return bridge;
  };
}

// 岸边一串，桥上一串
function streetLamps(shared, {first, last}, bridges) {
  const lamps = [];
  for (const s of [-1, 1])
    for (let z = first; z > last; z -= 17) {
      lamps.push(s * (BANK + 2.5), 7.5, z);
      if (rnd(z) > 0.35) lamps.push(s * (BANK + 15), 13.5, z + 8);
    }
  for (const z of bridges)
    for (let x = -BANK; x <= BANK; x += 9) for (const side of [-6.4, 6.4]) lamps.push(x, 20.5, z + side);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(lamps), 3));
  const points = new Points(g, lampMaterial(shared));
  points.frustumCulled = false;
  return points;
}

function lampMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {...shared},
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
    uniform float uScale;
    varying float vFade;
    varying float vSeed;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.);
      vFade = exp(-length(p.xyz) * .0016);
      vSeed = fract(position.z * .137);
      gl_Position = projectionMatrix * p;
      gl_PointSize = clamp(uScale * 4. / -p.z, 1.6, 70.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    varying float vFade, vSeed;
    void main() {
      vec2 p = gl_PointCoord * 2. - 1.;
      float r = length(p);
      float a = exp(-r * r * 26.) * 1.9 + exp(-r * r * 5.) * .12;
      gl_FragColor = vec4(vec3(1.35, .86, .44) * a * smoothstep(.12, .6, uNight) * vFade
        * (.8 + .4 * vSeed), 1.);
    }
  `,
  });
}
