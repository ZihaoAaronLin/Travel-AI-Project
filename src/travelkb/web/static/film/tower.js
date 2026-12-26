// 钟楼里面。背后是那面巨大的钟，从里往外看，数字是反的；月光穿过钟面，把数字的影子打进雾里。
// 地板就是一圈 24 小时：正对镜头是中午，左边是上午，右边是下午，夜里的钟点藏在暗处。
// 光从头顶的铜轮垂下来，落到地上，指向这一站几点到；官网写的开放时段在地上亮成一道金弧。
import {CanvasTexture, CircleGeometry, CylinderGeometry, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RepeatWrapping, ShaderMaterial} from '../vendor/three.js'; // prettier-ignore
import {NUMERALS} from './fonts.js';
import {COMMON} from './glsl.js';
import {COLUMN, FLOOR_FROM, LIGHT, WINDOW} from './lamps.js';
import {Masonry} from './masonry.js';
import {makeMirror} from './mirror.js';
import {wheelGeometry} from './wheels.js';

const ROOM = {x: 13.5, back: -9.6, front: 18, y: 9.4};
export const RING = {from: 3.85, to: 5.75}; // 地上那圈钟点：里外各离中心多远
// 材质编号，写在每个顶点上：木梁、钢、黄铜、石头、铸铁
const [BEAM, PIPE, BRASS, STONE, CAST] = [0, 1, 2, 3, 4];
const WARM = [[-11, ROOM.back], [-7.2, ROOM.back], [7.2, ROOM.back], [11, ROOM.back], [-13.5, -5], [13.5, -5], [-13.5, 1.6], [13.5, 1.6]]; // prettier-ignore

export function makeTower(shared) {
  const group = new Group();
  const solid = solidMaterial(shared);
  const floor = makeFloor(shared);
  const face = makeFace(shared);
  const gears = makeGears(solid);
  group.add(new Mesh(shell(), solid), axle(solid), face.mesh, floor.mesh, ...gears.map(gear => gear.mesh));
  // drive：主轴转了多少；hour：钟面上的指针指几点
  function turn(drive, hour) {
    for (const {wheel, rate} of gears) wheel.rotation.z = rate * drive;
    face.uniforms.uHour.value = hour;
  }
  return {group, floor, turn, dial: floor.dial};
}

// ---- 四面石墙、石柱和屋顶的木梁 ----

function shell() {
  const m = new Masonry();
  const [length, middle] = [ROOM.front - ROOM.back, (ROOM.front + ROOM.back) / 2];
  const {x, back, front, y} = ROOM;
  m.quad([-x, 0, back], [x, 0, back], [x, y, back], [-x, y, back], STONE);
  m.quad([-x, 0, front], [-x, 0, back], [-x, y, back], [-x, y, front], STONE);
  m.quad([x, 0, back], [x, 0, front], [x, y, front], [x, y, back], STONE);
  for (const [px, pz] of [
    [-9.2, -7.2],
    [9.2, -7.2],
    [-10.4, 0.2],
    [10.4, 0.2],
    [-10.8, 7],
    [10.8, 7],
  ]) {
    // 石柱：柱础、柱身、柱头
    m.prism(px, 0, pz, 0.92, 0.92, 0.34, 8, STONE, 0.5).prism(px, 0.34, pz, 0.92, 0.66, 0.16, 8, STONE, 0.5);
    m.prism(px, 0.5, pz, 0.62, 0.58, 7, 20, STONE, 0, 0.32) // 花纹从 0.32 米处起：柱身每一段是整块石头，没有竖缝
      .prism(px, 7.5, pz, 0.62, 1.05, 0.5, 8, STONE, 0.5)
      .prism(px, 8, pz, 1.05, 1.05, 1.4, 8, STONE, 0.5);
  }
  for (const z of [-7.2, -3.4, 0.2, 3.6, 7, 11]) m.box(0, 8.25, z, x * 2, 0.44, 0.34, BEAM, BEAM);
  for (const px of [-6.4, -2.4, 2.4, 6.4]) m.box(px, 8.7, middle, 0.3, 0.34, length, BEAM, BEAM);
  m.box(0, y, middle, x * 2, 0.1, length, BEAM, BEAM);
  // 钟面外面一圈铸铁框
  for (let i = 0; i < 72; i++) {
    const at = (r, k) => [
      Math.cos((k / 72) * Math.PI * 2) * r,
      WINDOW.y + Math.sin((k / 72) * Math.PI * 2) * r,
    ];
    const [a, b] = [at(WINDOW.r + 0.16, i), at(WINDOW.r + 0.16, i + 1)];
    pipe(m, [a[0], a[1], back + 0.12], [b[0], b[1], back + 0.12], 0.2, CAST, 10);
  }
  return m.geometry();
}

// 两点之间一根圆管
function pipe(m, a, b, r, kind, sides = 10) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(...d);
  const t = d.map(v => v / l);
  const ref = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const u = cross(t, ref);
  const ul = Math.hypot(...u);
  const side = u.map(v => v / ul);
  const up = cross(side, t);
  const at = (o, angle) => o.map((v, k) => v + (side[k] * Math.cos(angle) + up[k] * Math.sin(angle)) * r);
  for (let i = 0; i < sides; i++) {
    const [p, q] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    m.quad(at(a, q), at(a, p), at(b, p), at(b, q), kind);
  }
}

// ---- 灯帘顶上：一根主轴，两只铜轮 ----

// 给现成的模型写上材质编号：第三个数是编号，前两个借用坐标当花纹
function paint(geometry, kind) {
  const wall = geometry.getAttribute('position').clone();
  for (let i = 0; i < wall.count; i++) wall.setZ(i, kind);
  geometry.setAttribute('aWall', wall);
  return geometry;
}
function axle(material) {
  const mesh = new Mesh(paint(new CylinderGeometry(0.1, 0.1, 3.2, 24), PIPE), material);
  mesh.position.y = COLUMN.top + 1.6;
  return mesh;
}

function makeGears(material) {
  // [离地多高, 半径, 几根辐条, 转多快]。都躺着，下面那只挂灯帘，不转
  const list = [[COLUMN.top + 0.06, 1.55, 9, 0], [COLUMN.top + 0.62, 0.86, 6, 0.9]]; // prettier-ignore
  return list.map(([y, r, spokes, rate]) => {
    const geometry = wheelGeometry({
      r,
      teeth: Math.round(r * 48),
      spokes,
      thick: 0.09,
      bore: 0.1,
      tooth: 0.07,
      rim: r * 0.13,
    });
    const wheel = new Mesh(paint(geometry, BRASS), material);
    const mesh = new Group();
    mesh.position.y = y;
    mesh.rotation.x = Math.PI / 2;
    mesh.add(wheel);
    return {mesh, wheel, rate};
  });
}

const VERTEX = `
    attribute vec3 aWall;
    varying vec3 vWorld, vN, vWall;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vWall = aWall;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;

// 墙脚的小暖灯，往上打在石墙上
const SPOTS = WARM.map(([x, z], i) => `at[${i}] = vec2(${x.toFixed(2)}, ${z.toFixed(2)});`).join(' ');
const UPLIGHT = `
    vec3 uplight(vec3 P, vec3 N) {
      vec3 sum = vec3(0.);
      vec2 at[8];
      ${SPOTS}
      for (int i = 0; i < 8; i++) {
        vec2 out_ = abs(at[i].y - ${ROOM.back.toFixed(2)}) < .1 ? vec2(0., 1.) : vec2(-sign(at[i].x), 0.);
        vec3 L = vec3(at[i].x + out_.x * .42, .10, at[i].y + out_.y * .42) - P;
        float d2 = dot(L, L);
        float wide = .16 + .46 * P.y;
        float beam = exp(-pow(abs(dot(P.xz - at[i], out_.yx)) / wide, 2.)) / (.30 + wide * 2.6);
        sum += vec3(1., .47, .17) * beam * (.30 + max(dot(N, normalize(L)), 0.)) / (d2 * .9 + .55);
      }
      return sum;
    }
  `;

// ---- 实心的东西共用一个材质，按编号换质感 ----

function solidMaterial(shared) {
  const look = [ // 颜色、粗糙、金属
    ['.085, .062, .044', '.60', '0.'],
    ['.30, .30, .31', '.34', '1.'],
    ['.66, .43, .17', '.30', '1.'],
    ['.115, .102, .090', '.88', '0.'],
    ['.050, .052, .056', '.48', '.4'],
  ]; // prettier-ignore
  const choose = look
    .map(([c, r, m], i) => `if (kind == ${i}) { color = vec3(${c}); rough = ${r}; metal_ = ${m}; }`)
    .join(' ');
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {...shared},
    vertexShader: VERTEX,
    fragmentShader: `
    ${COMMON}
    ${LIGHT}
    ${UPLIGHT}
    uniform float uMirror;
    varying vec3 vWorld, vN, vWall;
    // 石墙的高低：一块块错开的条石，中间凹进去的灰缝
    // 边角磨圆了，不是一条直线；面上有斜着的凿痕和大大小小的麻点
    float blocks(vec2 p) {
      float row = floor(p.y / .62);
      vec2 g = vec2(p.x / 1.28 + mod(row, 2.) * .5, p.y / .62), f = abs(fract(g) - .5) * vec2(1.28, .62);
      float gap = min(.64 - f.x, .31 - f.y) - .030 * noise(p * 7. + 3.);
      float face = smoothstep(.0, .040, gap), tilt = hash(floor(g)) - .5;
      float chisel = noise(vec2(p.x * 9. + p.y * (18. + 20. * tilt), p.y * 7. - p.x * 3.));
      float pits = smoothstep(.70, .86, noise(p * 19.)) + .6 * smoothstep(.72, .88, noise(p * 47.));
      return face * (.90 + .16 * tilt + .10 * chisel - .11 * pits) + .16 * fbm(p * 3.)
        + .03 * noise(p * 60.);
    }
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      if (dot(N, V) < 0.) N = -N;
      int kind = int(vWall.z + .5);
      vec3 color = vec3(0.);
      float rough = .5, metal_ = 0.;
      ${choose}
      // 颜色、粗糙、金属
      float wear = fbm(vWall.xy * 3. + vWorld.xz);
      color *= .70 + .6 * wear;
      if (kind == 3) {
        vec2 p = vWall.xy;
        float h = blocks(p);
        vec2 slope = vec2(blocks(p + vec2(.012, 0.)) - h, blocks(p + vec2(0., .012)) - h) / .012;
        vec3 side = abs(N.z) > .5 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), N));
        N = normalize(N - (side * slope.x + vec3(0., 1., 0.) * slope.y) * .052);
        // 每块石头的颜色都差一点；缝里是黑的；墙上有一道道往下淌的水渍
        vec2 g = floor(vec2(p.x / 1.28 + mod(floor(p.y / .62), 2.) * .5, p.y / .62));
        float damp = smoothstep(.45, .80, noise(vec2(p.x * 1.7, p.y * .16)) * .7
          + noise(vec2(p.x * 7., p.y * .5)) * .3);
        color *= (.16 + .92 * h * h) * (.80 + .42 * hash(g + 11.)) * mix(1., .62, damp);
        color = mix(color, color * vec3(1.10, 1.0, .86), hash(g + 4.));
      }
      if (kind == 0) color *= .6 + .8 * noise(vec2(vWall.x * 1.2, vWall.y * 26.)); // 木梁的纹路
      if (kind == 2 && abs(N.y) > .7) { // 铜轮的平面是车出来的：一圈一圈的细纹，斜看会亮成一片扇面
        vec2 out_ = normalize(vWall.xy + 1e-4);
        float groove = sin(length(vWall.xy) * 170.) * smoothstep(1., .35, fwidth(length(vWall.xy)) * 170.);
        N = normalize(N + vec3(out_.x, 0., -out_.y) * groove * .16);
        color *= .72 + .20 * groove;
      }
      rough = clamp(rough + (wear - .5) * .26, .12, .95);
      vec3 c = lit(vWorld, N, V, color, rough, metal_);
      float edge = grazing(N, V, 5.);
      vec3 F = mix(vec3(.04), color, metal_);
      c += (F + (1. - F) * edge * (1. - rough)) * room(reflect(-V, N), rough);
      c += color * (1. - metal_ * .8) * (vec3(.10, .095, .10) * (.62 - .38 * N.y)
        + vec3(.03, .04, .06) * max(N.z, 0.));
      c += color * (1. - metal_ * .6) * uplight(vWorld, N) * .8;
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });
}

// ---- 那面钟，从里面看 ----

// 从里往外看的钟面：反着的数字、刻度和窗棂都是挡光的铁件，其余是乳白玻璃
export function faceTexture() {
  const size = 1536;
  const canvas = Object.assign(document.createElement('canvas'), {width: size, height: size});
  const g = canvas.getContext('2d');
  const k = size / 2;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.translate(k, k);
  g.scale(-1, 1); // 从背面看，左右是反的
  g.strokeStyle = g.fillStyle = '#fff';
  const ring = (r, w) => {
    g.lineWidth = w * k;
    g.beginPath();
    g.arc(0, 0, r * k, 0, Math.PI * 2);
    g.stroke();
  };
  ring(0.985, 0.03);
  ring(0.9, 0.01);
  ring(0.645, 0.012);
  ring(0.13, 0.016);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `400 ${0.128 * k}px ${NUMERALS}`;
  for (let i = 0; i < 288; i++) {
    g.save();
    g.rotate((i / 288 - 0.5) * Math.PI * 2);
    const [w, l] = i % 12 === 0 ? [0.013, 0.07] : i % 6 === 0 ? [0.007, 0.05] : [0.003, 0.03];
    g.fillRect((-w / 2) * k, -0.9 * k, w * k, -l * k);
    if (i % 12 === 0) g.fillText(String(i / 12 || 24), 0, -0.775 * k);
    if (i % 24 === 0) g.fillRect(-0.005 * k, -0.645 * k, 0.01 * k, 0.515 * k); // 窗棂
    g.restore();
  }
  const texture = new CanvasTexture(canvas);
  Object.assign(texture, {minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8});
  return texture;
}

function makeFace(shared) {
  const own = {uHour: {value: 12}};
  shared.uFace.value = faceTexture();
  const material = new ShaderMaterial({
    uniforms: {...shared, ...own},
    vertexShader: `
    varying vec2 vP;
    varying vec3 vWorld;
    void main() {
      vP = position.xy / ${WINDOW.r.toFixed(2)};
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${LIGHT}
    uniform float uHour;
    varying vec2 vP;
    varying vec3 vWorld;
    void main() {
      float ink = texture2D(uFace, vP * .5 + .5).r;
      // 玻璃外面是夜里的多瑙河：右上方一轮月亮，底下一线城市的灯火
      vec2 moon = vP - vec2(.34, .42);
      float cloudy = fbm(vP * 2.1 + uTime * .012);
      vec3 glass = mix(vec3(.020, .036, .072), vec3(.070, .104, .165), smoothstep(-1., .9, vP.y))
        * (.65 + .7 * cloudy);
      glass += vec3(.74, .82, .96) * (exp(-dot(moon, moon) * 40.) * .6 + exp(-dot(moon, moon) * 3.2) * .22);
      glass += vec3(.80, .48, .20) * exp(-pow((vP.y + .74) * 7., 2.))
        * (.05 + .18 * pow(noise(vec2(vP.x * 26., 2.)), 3.));
      glass *= .82 + .30 * noise(vP * 90.) * .5 + .12 * noise(vP * 17.); // 乳白玻璃里的细纹
      // 指针在玻璃外面，只看得到影子
      float a = -(uHour / 24. - .5) * 6.2831853 + 3.14159;
      vec2 q = vec2(vP.x * cos(a) - vP.y * sin(a), vP.x * sin(a) + vP.y * cos(a));
      float hand = smoothstep(.052, .040, abs(q.x) + .030 * smoothstep(.2, .72, q.y)) * step(-.16, q.y)
        * step(q.y, .70) + smoothstep(.075, .068, length(vP));
      vec3 V = normalize(cameraPosition - vWorld);
      vec3 iron = lit(vWorld, vec3(0., 0., 1.), V, vec3(.030), .5, .2) + vec3(.004, .005, .007);
      vec3 c = mix(glass, iron, clamp(ink + hand * .86, 0., 1.));
      c += lit(vWorld, vec3(0., 0., 1.), V, vec3(.05), .22, 0.) * (1. - ink) * .6;
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });
  const mesh = new Mesh(new CircleGeometry(WINDOW.r, 128), material);
  mesh.position.set(0, WINDOW.y, WINDOW.z);
  return {mesh, uniforms: own};
}

// ---- 地面 ----

const [RING_FROM, RING_TO, RING_WIDE] = [
  RING.from.toFixed(2),
  RING.to.toFixed(2),
  (RING.to - RING.from).toFixed(2),
];

// 地上的钟点：1 到 24 排成一长条，着色器把它弯成一圈。字的头朝着中心，站在外面看是正的
function ringTexture() {
  const [w, h] = [8192, 516];
  const canvas = Object.assign(document.createElement('canvas'), {width: w, height: h});
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `400 ${h * 0.5}px ${NUMERALS}`;
  for (let hour = 0; hour <= 24; hour++) {
    g.save();
    g.translate((hour / 24) * w, h * 0.55);
    g.scale(0.74, 1); // 躺在地上看会变矮，所以先写瘦长一点
    g.fillText(String(hour || 24), 0, 0);
    g.restore();
  }
  for (let i = 0; i <= 288; i++) {
    const [wide, tall] = i % 12 === 0 ? [4, 0.15] : i % 6 === 0 ? [3, 0.1] : [2, 0.06];
    g.fillRect((i / 288) * w - wide / 2, 0, wide, h * tall);
  }
  for (const [y, t] of [
    [0, 4],
    [h - 6, 6],
  ])
    g.fillRect(0, y, w, t); // 里外两道圈
  const texture = new CanvasTexture(canvas);
  Object.assign(texture, {
    wrapS: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: 16,
  });
  return texture;
}

function makeFloor(shared) {
  const mirror = makeMirror(shared, {blurry: true});
  const dial = {
    uRing: {value: ringTexture()},
    uAt: {value: [12, 0]},
    uTone: {value: [1, 0.95, 0.85]},
    uBlaze: {value: 0},
  };
  const material = new ShaderMaterial({
    uniforms: {...shared, ...dial, uReflection: {value: mirror.texture}, uMatrix: {value: mirror.matrix}},
    vertexShader: `
    uniform mat4 uMatrix;
    varying vec3 vWorld;
    varying vec4 vScreen;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      vScreen = uMatrix * w;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${LIGHT}
    ${UPLIGHT}
    uniform sampler2D uReflection, uRing;
    uniform vec2 uAt;
    uniform vec3 uTone;
    uniform float uBlaze;
    varying vec3 vWorld;
    varying vec4 vScreen;
    void main() {
      vec3 V = normalize(cameraPosition - vWorld);
      vec2 p = vWorld.xz;
      // 石板：大片的深浅、细小的砂眼、三米多一块的拼缝、几道裂纹
      float big = fbm(p * .42 + 3.), mid = fbm(p * 2.3), fine = noise(p * 46.);
      vec2 slab = abs(fract(p / 3.3 + .37) - .5) * 3.3;
      float seam = smoothstep(.016, .004, 1.65 - max(slab.x, slab.y));
      float crack = smoothstep(.018, .0, abs(fbm(p * .9 + 11.) - .5)) * smoothstep(.45, .62, big);
      float wet = smoothstep(.565, .60, fbm(p * .33 + vec2(7.3, 1.9)) + .10 * (mid - .5)); // 几摊水：那里像镜子
      float rough = clamp(.24 + .34 * smoothstep(.30, .72, big) + .16 * mid + seam * .4 + crack * .2, .1,
        .85);
      rough = mix(rough, .035, wet);
      float grit = .55 * noise(p * 21.) + .45 * noise(p * 87.);
      vec3 color = vec3(.058, .052, .048) * (.10 + 2.9 * big * big + .60 * mid * mid * 2.)
        * (.55 + .90 * grit) * (.9 + .2 * fine) * (1. - .7 * seam) * (1. - .5 * crack) * (1. - .55 * wet);
      float bump = .055 * (1. - wet);
      vec3 N = normalize(vec3((noise(p * 9.) - .5) * bump, 1., (noise(p * 9. + 40.) - .5) * bump));

      // 倒影：越粗糙越糊，而且总是往下拖长
      vec2 uv = vScreen.xy / vScreen.w + N.xz * .05;
      float lod = 1. + rough * 6.5;
      vec3 back = vec3(0.);
      float sum = 0.;
      for (int k = -4; k <= 4; k++) {
        float w = exp(-float(k * k) * .11);
        back += textureLod(uReflection, clamp(uv + vec2(0., float(k) * rough * .030), .002, .998), lod).rgb
          * w;
        sum += w;
      }
      back /= sum;
      float gloss = .035 + .965 * grazing(N, V, 5.);
      vec3 c = back * gloss * (1.9 - rough * 1.6) + room(reflect(-V, N), rough) * gloss * .5;

      c += lit(vWorld, N, V, color * 2.4, rough, 0.)
        + color * (uplight(vWorld, N) * .5 + vec3(.20, .19, .185));
      // 光落到地上以后，贴着石板往外流，一直流到钟点圈
      float r = length(p), on = smoothstep(${(FLOOR_FROM - 0.9).toFixed(2)},
        ${(FLOOR_FROM + 0.2).toFixed(2)}, r) * smoothstep(6.2, 3.4, r);
      c += color * tape(atan(p.x, p.y) / 6.2831853, alongFloor(r), 2.) * on * 5.
        + tape(atan(p.x, p.y) / 6.2831853, alongFloor(r), 1.) * on * .16;
      // 地上那圈钟点：黄铜嵌在石头里；开放时段整段亮起来，过了最后入场画斜纹
      float hour = hourAt(p), v = (r - ${RING_FROM}) / ${RING_WIDE};
      float band = smoothstep(-.004, .004, v) * smoothstep(1.004, .996, v);
      float ink = texture2D(uRing, vec2(hour / 24., 1. - v)).r * band;
      vec3 brass = vec3(.74, .42, .12);
      vec3 inlay = brass * (back * 1.1 + room(reflect(-V, N), .22) * 1.4 + vec3(.05, .045, .04))
        + lit(vWorld, N, V, brass, .26, 1.);
      c = mix(c, inlay, ink * .92);
      float on2 = arcAt(hour) * band, late = on2 * smoothstep(uArc.z - .03, uArc.z + .03, hour);
      float stripe = smoothstep(.42, .5, abs(fract(hour * 2.6 + v * 1.5) - .5) * 2.);
      // 外沿一道金线，里面只有很淡的一层；数字跟着亮一点
      vec3 gold = vec3(1., .56, .20) * (1. + .6 * uBlaze);
      float track = smoothstep(.900, .905, v) * smoothstep(.955, .950, v);
      c += gold * on2 * (track * mix(1., stripe, late) + .035 + ink * .5);
      // 到达时刻：从灯帘底下伸出去的一根针
      float swing = abs(mod(hour - uAt.x + 12., 24.) - 12.) / 24. * 6.2831853 * r;
      float wide = mix(.008, .034, smoothstep(${FLOOR_FROM.toFixed(2)}, ${RING_TO}, r));
      float hand = smoothstep(wide + .015, wide - .015, swing) * smoothstep(2.6, 3.4, r)
        * smoothstep(${RING_TO}, ${RING_TO} - .06, r) * uAt.y;
      c = mix(c, uTone, hand);
      // 针底下晕开一小片同样的颜色，只在钟点圈里
      c += uTone * uTone * exp(-swing * swing * 7.) * band * uAt.y * (.10 + .22 * uBlaze);
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });
  const mesh = new Mesh(
    new PlaneGeometry(ROOM.x * 2, ROOM.front - ROOM.back).rotateX(-Math.PI / 2),
    material,
  );
  mesh.position.z = (ROOM.front + ROOM.back) / 2;
  return {mesh, mirror, dial};
}
