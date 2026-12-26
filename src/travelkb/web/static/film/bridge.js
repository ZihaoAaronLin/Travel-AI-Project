// 铁链桥。照布达佩斯塞切尼链桥的样子搭：两座石塔像凯旋门，每边上下两条铁链，一节一节用销子连着，吊起桥面。
// 过一夜就从它底下穿过去；开场时月光照着它。桥沿 x 横跨河面，正中在 x = 0。
import {Mesh, ShaderMaterial} from '../vendor/three.js';
import {COMMON} from './glsl.js';
import {Masonry} from './masonry.js';
import {clamp} from './track.js';

const [STONE, IRON, CHAIN, UNDER, GLASS] = [0, 1, 2, 3, 4]; // 材质编号：石头、桥面侧板、铁链、桥底、灯罩
const TOWER = 87; // 桥塔离河中心几米
const END = 168; // 桥面到这里为止，埋进两头的石墩里
const DECK = 15; // 桥面离水面几米
const SIDE = 6.6; // 铁链和栏杆离桥中线几米
const LINK = 4; // 一节链环多长，也是吊杆的间距
const PLATE = 2.9; // 桥面侧板连栏杆，高出桥面几米
const SKIRT = 0.8; // 侧板往下多垂几米，挡住横梁的头

// 桥上每盏灯的位置。灯杆在这里搭，灯光在 banks.js 里点
export const LAMPS = Array.from({length: 17}, (_, i) => (i - 8) * 17)
  .filter(x => Math.abs(Math.abs(x) - TOWER) > 9) // 桥塔那儿不立灯
  .flatMap(x => [-SIDE, SIDE].map(z => [x, DECK + 6.1, z]));

// 铁链上的小灯，只有开场那座桥挂。从正中往两边一左一右轮着排，像钟摆越摆越开；一拍亮一盏，正好 24 盏
export const BEADS = Array.from({length: 24}, (_, i) => {
  const x = (i % 2 ? 1 : -1) * (3.4 + Math.floor(i / 2) * 6.8);
  return [x, hang(x) + 2.3, SIDE];
});

// 返回一个函数：给一个 z，就在那儿架一座。模型只搭一次，几座桥共用
export function bridgeMaker(shared) {
  const m = new Masonry();
  for (const side of [-1, 1]) {
    tower(m, side * TOWER);
    abutment(m, side);
  }
  deck(m);
  chains(m);
  LAMPS.forEach(at => lampPost(m, ...at));
  const geometry = m.geometry();
  const material = bridgeMaterial(shared);
  return z => {
    const bridge = new Mesh(geometry, material);
    bridge.position.z = z;
    return bridge;
  };
}

// ---- 石头 ----

// 一圈轮廓，逆时针。cut：往里缩几米，用来削棱角
const oblong = (x, z, w, d) => cut => {
  const [X, Z, c] = [w / 2 - cut, d / 2 - cut, 0.35]; // 四个竖棱也削掉一点
  return [[-X + c, Z], [X - c, Z], [X, Z - c], [X, -Z + c], [X - c, -Z], [-X + c, -Z], [-X, -Z + c], [-X, Z - c]].map(([a, b]) => [x + a, z + b]); // prettier-ignore
};
// 桥墩：迎着水流的两头是圆的
const rounded = (x, half, r) => cut =>
  Array.from({length: 28}, (_, i) => {
    const angle = Math.PI + ((i + 0.5) / 28) * Math.PI * 2;
    return [
      x + Math.cos(angle) * (r - cut),
      -Math.sin(angle) * (r - cut) + (Math.sin(angle) < 0 ? half : -half),
    ];
  });

// 桥塔从下往上一层一层：[从多高, 到多高, 宽, 深, 棱角削掉多少]
const COURSES = [
  [13, 14.8, 11.4, 26.6, 0.3], // 底座
  [33.8, 34.8, 10.4, 26.2, 0.25], // 拱门上面一道腰线
  [34.8, 38.8, 9.6, 25.4, 0.2],
  [38.8, 39.9, 12.4, 28.2, 0.35], // 两层檐口
  [39.9, 40.7, 13.6, 29.4, 0.25],
  [40.7, 45.2, 8.8, 23, 0.25], // 顶上收进去一截
  [45.2, 46.3, 9.8, 24, 0.35], // 压顶石
];
function tower(m, x) {
  m.rise(rounded(x, 9, 7.6), -4, 11.6, 0.5, STONE).rise(rounded(x, 9, 8.3), 11.6, 13, 0.4, STONE);
  for (const [from, to, wide, deep, cut] of COURSES) m.rise(oblong(x, 0, wide, deep), from, to, cut, STONE);
  for (const z of [-8.9, 8.9]) m.rise(oblong(x, z, 9.6, 7.6), 14.8, 33.8, 0.25, STONE); // 拱门两边的塔腿
  archway(m, x);
  dentils(m, x);
}

// 两条塔腿中间的拱门，车从里面过。拱顶是半圆，上面用石头填平
function archway(m, x) {
  const [r, foot, top] = [5.1, 27.6, 33.9];
  const at = i => [Math.cos((i / 14) * Math.PI) * r, foot + Math.sin((i / 14) * Math.PI) * r]; // [z, y]
  for (let i = 0; i < 14; i++) {
    const [[z0, y0], [z1, y1]] = [at(i), at(i + 1)];
    const [L, R] = [x - 4.8, x + 4.8];
    m.quad([R, y0, z0], [R, y1, z1], [R, top, z1], [R, top, z0], STONE, z0, y0);
    m.quad([L, y1, z1], [L, y0, z0], [L, top, z0], [L, top, z1], STONE, z1, y1);
    m.quad([L, y0, z0], [L, y1, z1], [R, y1, z1], [R, y0, z0], STONE); // 拱的里面
  }
}

// 檐口底下一排小石块
function dentils(m, x) {
  for (let z = -13; z <= 13; z += 1.625)
    for (const s of [-1, 1]) m.box(x + s * 5.1, 38, z, 0.6, 0.8, 0.8, STONE);
  for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) m.box(x + i * 1.9, 38, s * 13, 0.8, 0.8, 0.6, STONE);
}

// 两头的石墩：铁链拉到这里，埋进去锚住
function abutment(m, side) {
  m.rise(oblong(side * 170, 0, 36, 27), -4, DECK + 1.6, 0.4, STONE);
  for (const z of [-SIDE, SIDE]) {
    m.rise(oblong(side * 160, z, 13, 4.4), DECK + 1.6, DECK + 5.2, 0.3, STONE);
    m.rise(oblong(side * 160, z, 14, 5.4), DECK + 5.2, DECK + 6, 0.25, STONE);
  }
}

// ---- 铁 ----

function deck(m) {
  m.quad([-END, DECK, -SIDE], [END, DECK, -SIDE], [END, DECK, SIDE], [-END, DECK, SIDE], UNDER);
  for (const z of [-SIDE, SIDE]) m.box(0, DECK - SKIRT, z, END * 2, PLATE + SKIRT, 0.3, IRON);
  for (let x = -END; x < END; x += LINK) {
    const [a, b, low] = [x - 0.18, x + 0.18, DECK - 0.7]; // 桥底的横梁
    m.quad([a, low, -SIDE], [b, low, -SIDE], [b, low, SIDE], [a, low, SIDE], UNDER);
    m.quad([b, low, SIDE], [b, low, -SIDE], [b, DECK, -SIDE], [b, DECK, SIDE], UNDER);
    m.quad([a, low, -SIDE], [a, low, SIDE], [a, DECK, SIDE], [a, DECK, -SIDE], UNDER);
  }
}

// 铁链挂在 x 处有多高：中间一跨是抛物线，两边斜着拉到岸上
function hang(x) {
  const a = Math.abs(x);
  if (a <= TOWER) return DECK + 3.7 + (a / TOWER) ** 2 * 17.5;
  return DECK + 3.2 + 18 * (1 - clamp((a - TOWER) / (158 - TOWER))) ** 1.2;
}

function chains(m) {
  for (const z of [-SIDE, SIDE])
    for (let x = -160; x < 160; x += LINK) {
      for (const up of [0, 1.7]) link(m, [x, hang(x) + up], [x + LINK, hang(x + LINK) + up], z);
      const high = hang(x) - DECK - PLATE; // 吊杆：从铁链挂到桥面
      if (Math.abs(Math.abs(x) - TOWER) > 6 && high > 0.4) m.box(x, DECK + PLATE, z, 0.18, high, 0.18, IRON);
    }
}

// 一节链环，从 p 到 q：两头是圆孔，粗；中间细。[走到几成, 半高]
const SHAPE = [[0, 0.5], [0.1, 0.5], [0.22, 0.29], [0.78, 0.29], [0.9, 0.5], [1, 0.5]]; // prettier-ignore
function link(m, [x0, y0], [x1, y1], z) {
  const long = Math.hypot(x1 - x0, y1 - y0);
  const [nx, ny] = [(y0 - y1) / long, (x1 - x0) / long]; // 垂直于链环、朝上
  const at = ([u, h], up, out) => [
    x0 + (x1 - x0) * u + nx * h * up,
    y0 + (y1 - y0) * u + ny * h * up,
    z + out * 0.2,
  ];
  for (let i = 0; i < SHAPE.length - 1; i++) {
    const [a, b] = [SHAPE[i], SHAPE[i + 1]];
    m.quad(at(a, -1, 1), at(b, -1, 1), at(b, 1, 1), at(a, 1, 1), CHAIN, a[0] * LINK, -a[1]);
    m.quad(at(b, -1, -1), at(a, -1, -1), at(a, 1, -1), at(b, 1, -1), CHAIN, (1 - b[0]) * LINK, -b[1]);
    m.quad(at(a, 1, 1), at(b, 1, 1), at(b, 1, -1), at(a, 1, -1), CHAIN, 0, 0.9); // 上面一条，整条是亮的
    m.quad(at(a, -1, -1), at(b, -1, -1), at(b, -1, 1), at(a, -1, 1), UNDER);
  }
}

function lampPost(m, x, y, z) {
  m.prism(x, DECK + PLATE, z, 0.13, 0.08, y - DECK - PLATE - 0.35, 6, UNDER);
  m.prism(x, y - 0.35, z, 0.2, 0.32, 0.7, 6, GLASS).prism(x, y + 0.35, z, 0.42, 0, 0.35, 6, UNDER);
}

// ---- 上色 ----

// 白天是雾里的灰影；夜里月亮在桥后面，月光只勾边：朝上的、削出来的棱、链环的上沿是银的，其余沉在暗里
function bridgeMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {...shared},
    vertexShader: `
    attribute vec3 aWall;
    varying vec3 vWorld, vAt, vN, vWall;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      vAt = position;
      vN = normal;
      vWall = aWall;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform float uMirror;
    varying vec3 vWorld, vAt, vN, vWall; // vAt：在桥上的位置，正中是 0
    // 每隔 every 画一条线，半宽 half_。远到一个像素盖住小半格的时候就不画了，不然会闪，也会变成马赛克
    float line(float x, float every, float half_) {
      float soft = fwidth(x), near = abs(fract(x / every + .5) - .5) * every;
      return smoothstep(half_ + soft, half_, near) * smoothstep(every * .13, every * .045, soft);
    }
    // 石块：一层一层错缝砌，每块深浅差一点点，缝是暗的；靠近水面的地方潮。远了就只剩石头的颜色
    vec3 stones(vec2 p) {
      float row = floor(p.y / 1.15), shift = mod(row, 2.) * 1.3;
      float pixel = max(length(fwidth(p)) * .7, 1e-3), clear_ = smoothstep(.42, .16, pixel); // 离得多近，看得清几成
      vec2 joint = abs(fract(vec2((p.x + shift) / 2.6, p.y / 1.15) + .5) - .5) * vec2(2.6, 1.15);
      vec2 thin = clamp((.035 + pixel * .5 - joint) / pixel, 0., 1.) * min(.10 / pixel, 1.);
      float seam = max(thin.x, thin.y) * clear_;
      float block = (hash(vec2(row, floor((p.x + shift) / 2.6 + .5)) + 3.) - .5) * clear_;
      float grain = (noise(p * 5.3) - .5) * smoothstep(.12, .03, pixel);
      float tone = 1. + .26 * block + .20 * (noise(p * vec2(.5, .16)) - .5) + .08 * (noise(p * 2.3) - .5)
        + .16 * grain;
      return vec3(.42, .405, .375) * tone * (1. - .50 * seam) * mix(.5, 1., smoothstep(.2, 3.5, vWorld.y));
    }
    // 桥面侧板：下半截是一格一格的钢板，上半截是栏杆。返回 [凹进去多少, 边上多亮]
    vec2 plate(vec2 p) {
      p.y -= ${SKIRT};
      float rail = step(1.9, p.y);
      float post = mix(line(p.x, 2., .07), line(p.x, .5, .05), rail);
      float ledge = smoothstep(.10, .03, abs(p.y - 1.86)) + smoothstep(.10, .03, abs(p.y - 2.84))
        + .5 * smoothstep(.12, .04, abs(p.y + ${SKIRT - 0.08}));
      return vec2((1. - post) * mix(.45, .8, rail) * (1. - min(ledge, 1.)), ledge + post * .22);
    }
    // 链环：上沿一线亮，两头各有一颗销子
    float links(vec2 p) {
      float near = min(p.x, 4. - p.x), h = mix(.5, .29, smoothstep(.4, .88, near));
      float pin = length(vec2(near, p.y));
      return smoothstep(.40, .95, p.y / h) + smoothstep(.19, .12, pin) * .4
        - smoothstep(.26, .21, pin) * .2;
    }
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      vec3 N = normalize(gl_FrontFacing ? vN : -vN), d = vWorld - cameraPosition;
      float l = length(d), kind = floor(vWall.z + .5);
      d /= l;
      vec3 own = vec3(.13, .14, .15); // 铁
      float edge = 0.;
      if (kind < .5) own = stones(vWall.xy);
      else if (kind < 1.5) {
        vec2 p = plate(vWall.xy);
        own *= 1. - p.x;
        edge = p.y;
      } else if (kind < 2.5) edge = links(vWall.xy);
      float high = mix(.22, 1., smoothstep(2., 40., vWorld.y));
      if (abs(abs(vAt.x) - ${TOWER}.) < 4.9 && abs(vAt.z) < 5.2) high *= .16; // 拱门里面，月光进不去
      high *= 1. - .92 * smoothstep(154., 172., abs(vAt.x)); // 桥头没进林子的影子里
      vec3 c = own * (uAmbient * (.72 + .28 * N.y) + uSun * max(dot(N, uKeyDir), 0.) * (.85 - .6 * uNight));
      // 月亮在桥后面。正面借一点侧光，不然全是黑的；朝上的面和擦着边看过去的地方最亮
      float side = max(dot(N, normalize(uMoonDir * vec3(1.7, .8, -.42))), 0.);
      c += own * uMoonlight * (side * .62 + max(N.y, 0.) * 1.1
        + pow(max(1. - abs(dot(N, d)), 0.), 3.) * .35) * high;
      c += uMoonlight * edge * mix(.17, .42, smoothstep(60., 360., l)) * high; // 远了棱线比一个像素还细，得亮一点才看得见
      // 水面把月光反到桥底下，晃成一张网
      if (kind > 2.5 && kind < 3.5) {
        vec2 q = vWorld.xz * .32;
        float web = (1. - abs(noise(q + uTime * vec2(.22, .1)) * 2. - 1.))
          * (1. - abs(noise(q * 1.7 - uTime * vec2(.15, .26)) * 2. - 1.));
        c += (uMoonlight * .10 + uSun * .02) * pow(web, 3.) * max(-N.y, 0.);
      }
      // 河灯从底下漂过、烟花在天上炸开，也照得到桥
      vec3 L = uLanternPos - vWorld;
      c += own * uLanternCol * max(dot(N, normalize(L)), 0.) * 90. / (dot(L, L) + 60.);
      if (kind > 3.5) c = vec3(1.25, .78, .38) * smoothstep(.12, .6, uNight)
        + uAmbient * .3 * (1. - uNight);
      gl_FragColor = vec4(withFog(c, l, d), 1.);
    }
  `,
  });
}
