// 作品集的中轴：一根细钢轴，疏疏地串着几只镂空的黄铜轮；旁边一根副轴，上面的小轮和大轮咬着转。
// 正中套着一圈时刻鼓：转到哪一站，鼓就转到那一站几点到；官网写的开放时段，是上沿的一道金线。
import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
} from '../vendor/three.js';
import {NUMERALS} from './fonts.js';
import {COMMON} from './glsl.js';
import {wheelGeometry} from './wheels.js';

const TAU = Math.PI * 2;
const PERIOD = 40; // 每 40 米重复一次：转多远都能悄悄挪回来，看不出接缝
const SIDE = 5.4; // 副轴离主轴多远。小轮最外沿不能超过时刻鼓的半径，不然爬过去时会戳出来
const TOOTH = 0.32; // 一个齿占多宽。所有轮子一样，才咬得上
// 主轴上的四只大轮：[高度, 齿尖半径, 几根辐条]
const WHEELS = [[4, 4.8, 8], [14, 4.3, 7], [24, 4.9, 9], [34, 4.35, 6]]; // prettier-ignore

// 摄影棚：左前方一大块暖的柔光板，右后方一条冷的轮廓光，头顶一点点。别处都是暗的
export const STUDIO = /* glsl */ `
    vec3 studio(vec3 R, float rough) {
      float soft = .05 + rough * .6, a = atan(R.x, R.z);
      float key = smoothstep(.62 + soft, .06, abs(a + 1.0)) * smoothstep(1.05, .4, abs(R.y));
      float rim = smoothstep(.12 + soft, .0, abs(a - 1.95)) * smoothstep(1., .5, abs(R.y));
      float top = smoothstep(.35 - soft, .95, abs(R.y)); // 上下各一块大柔光：躺平的轮子主要照见它们
      vec3 c = vec3(1.12, 1., .84) * key * 2.7 + vec3(.52, .68, 1.) * rim * 1.9
        + vec3(.96, .88, .76) * top * 1.15;
      return c / (1. + rough * 2.) + vec3(.010, .012, .018);
    }
  `;

export function makeMovement(shared) {
  const group = new Group();
  const climbing = new Group(); // 跟着往上爬的部分；时刻鼓不爬，一直停在眼前
  const card = {uCard: {value: [0, 0, 0]}}; // 正面那张卡片的颜色，会映在金属上
  const steel = metalMaterial(shared, card, [0.4, 0.42, 0.46], 0.16);
  const brass = metalMaterial(shared, card, [0.78, 0.5, 0.2], 0.24);
  const wheels = [-1, 0, 1].flatMap(k =>
    WHEELS.flatMap((wheel, i) => pair(wheel, i, k * PERIOD, brass, steel)),
  );
  climbing.add(arbor(0.2, 0, steel), arbor(0.07, SIDE, steel), ...wheels.map(({mesh}) => mesh));
  const drum = makeDrum(shared, brass);
  group.add(climbing, drum.group);

  // climb：往上爬了几米；angle：整根转了多少；t：秒
  function turn(climb, angle, t) {
    climbing.rotation.y = angle;
    climbing.position.y = climb - Math.round(climb / PERIOD) * PERIOD;
    const drive = t * 0.06 + climb * 0.16;
    for (const {mesh, rate} of wheels) mesh.rotation.y = rate * drive;
  }
  return {group, turn, drum, uniforms: card};
}

function arbor(radius, x, material) {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, PERIOD * 3, 32), material);
  mesh.position.x = x;
  return mesh;
}

// 主轴上一只大轮，副轴上一只小轮。两个半径加起来正好是两根轴的距离，转速按齿数反过来
function pair([y, r, spokes], i, shift, brass, steel) {
  const small = SIDE - r + 0.16;
  const teeth = radius => Math.round((TAU * (radius - 0.08)) / TOOTH);
  const one = (radius, x, material, shape, rate) => {
    const geometry = wheelGeometry({r: radius, teeth: teeth(radius), tooth: 0.17, ...shape}).rotateX(
      Math.PI / 2,
    );
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y + shift - PERIOD / 2, 0);
    return {mesh, rate};
  };
  return [
    one(r, 0, brass, {spokes, thick: 0.24, bore: 0.21, rim: 0.5}, 1),
    one(small, SIDE, i % 2 ? steel : brass, {spokes: 0, thick: 0.36, bore: 0.08}, -teeth(r) / teeth(small)),
  ];
}

// 金属：车床留下的同心细纹，高光顺着纹路拉开；颜色几乎全靠反射灯光
function metalMaterial(shared, card, color, rough) {
  return new ShaderMaterial({
    uniforms: {...shared, ...card},
    vertexShader: `
    varying vec3 vWorld, vN, vOut, vLocal;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vLocal = position;
      vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vOut = mat3(modelMatrix) * vec3(position.x, 0., position.z);
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${STUDIO}
    uniform vec3 uCard;
    varying vec3 vWorld, vN, vOut, vLocal;
    void main() {
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      if (dot(N, V) < 0.) N = -N;
      float r = length(vLocal.xz), flat_ = smoothstep(.7, .95, abs(N.y));
      N = normalize(N + vOut / max(r, .01) * (noise(vec2(r * 34., 3.)) - .5) * .12 * flat_);
      float wear = fbm(vLocal.xz * 1.3 + vLocal.y);
      vec3 F0 = vec3(${color.join(', ')}) * (.74 + .4 * wear);
      float rough = ${rough.toFixed(2)} + wear * .16;
      vec3 F = F0 + (1. - F0) * pow(1. - max(dot(N, V), 0.), 5.) * (1. - rough);
      vec3 c = F * studio(reflect(-V, N), rough);
      c += F0 * uCard * max(dot(N, normalize(vec3(-vWorld.x * .2, -vWorld.y, 11.))), 0.)
        * exp(-vWorld.y * vWorld.y * .018) * .05;
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });
}

// ---- 时刻鼓 ----

const DRUM = {r: 7, h: 1.8, y: -4.5};
const TONES = {BLOCKER: [1, 0.1, 0.06], OK: [1, 0.96, 0.88], WARNING: [1, 0.96, 0.88]};
const PLAIN = [0.6, 0.62, 0.66];

function makeDrum(shared, brass) {
  const own = {
    uDial: {value: drumTexture()},
    uOpen: {value: [-1, -1, 99]},
    uAt: {value: -1},
    uTone: {value: PLAIN},
  };
  const group = new Group();
  group.position.y = DRUM.y;
  group.add(
    new Mesh(new CylinderGeometry(DRUM.r, DRUM.r, DRUM.h, 160, 1, true), enamel({...shared, ...own})),
  );
  for (const side of [-1, 1]) {
    const lip = wheelGeometry({
      r: DRUM.r + 0.05,
      teeth: 200,
      spokes: 0,
      thick: 0.03,
      bore: DRUM.r - 0.16,
      tooth: 0.01,
    });
    const mesh = new Mesh(lip.rotateX(Math.PI / 2), brass);
    mesh.position.y = (side * DRUM.h) / 2;
    group.add(mesh);
  }
  let at = 0;
  // stop：现在正对着的那一站；没写几点就不指
  function show(stop, dt) {
    own.uOpen.value = [stop?.openAt ?? -1, stop?.closeAt ?? -1, stop?.lastEntry ?? 99];
    own.uAt.value = stop?.hour ?? -1;
    own.uTone.value = TONES[stop?.state] ?? PLAIN;
    at += (-((stop?.hour ?? 12) / 24) * TAU - at) * (1 - Math.exp(-dt * 2.4));
    group.rotation.y = at; // 几点到，几点就转到正前方
  }
  return {group, show};
}

// 鼓面：黑珐琅。上沿一道金线是开放时段，过了最后入场断成细斜线；一根细针是到达时刻
function enamel(uniforms) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: `
    varying vec3 vWorld, vN;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${STUDIO}
    uniform sampler2D uDial;
    uniform vec3 uOpen, uTone;
    uniform float uAt;
    varying vec3 vWorld, vN;
    varying vec2 vUv;
    void main() {
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      float hour = vUv.x * 24., y = vUv.y, soft = fwidth(hour) * 1.2, thin = fwidth(y);
      vec3 c = vec3(.006, .007, .010) + studio(reflect(-V, N), .06)
        * (.04 + .8 * pow(1. - max(dot(N, V), 0.), 5.));
      float open_ = uOpen.x < 0. ? 0. : smoothstep(uOpen.x - soft, uOpen.x + soft, hour)
        * smoothstep(uOpen.y + soft, uOpen.y - soft, hour);
      float late = open_ * smoothstep(uOpen.z - soft, uOpen.z + soft, hour);
      float hatch = smoothstep(.55, .75, abs(fract(hour * 10. + y * 3.) - .5) * 2.);
      float track = smoothstep(.83 - thin, .83 + thin, y) * smoothstep(.90 + thin, .90 - thin, y);
      vec3 gold = vec3(1., .56, .20);
      vec4 ink = texture2D(uDial, vUv);
      c = mix(c, mix(vec3(.20, .18, .15), vec3(.92, .80, .60), open_ * (1. - late * .6)), ink.r);
      c += vec3(.30, .25, .17) * ink.g * (1. - open_ * track);
      c += gold * open_ * (track * mix(1.05, hatch * .8, late) + .025);
      float needle = uAt < 0. ? 0. : smoothstep(.022 + soft * .5, .022 - soft * .5, abs(hour - uAt))
        * smoothstep(.10, .12, y);
      c = mix(c, uTone * 1.25, needle);
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });
}

// 1 到 24，长短刻度。红通道是数字，绿通道是刻度。圆柱的贴图从正前方开始绕，转多少度就是几点
function drumTexture() {
  const [w, h] = [8192, 336]; // 和鼓面一个比例，字才不会被拉扁
  const canvas = Object.assign(document.createElement('canvas'), {width: w, height: h});
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f00';
  g.font = `400 ${h * 0.46}px ${NUMERALS}`;
  for (let hour = 0; hour <= 24; hour++) g.fillText(String(hour || 24), (hour / 24) * w, h * 0.56);
  g.fillStyle = '#0f0';
  for (let i = 0; i <= 288; i++) {
    const [wide, tall] = i % 12 === 0 ? [3, 0.12] : i % 6 === 0 ? [2, 0.09] : [1.4, 0.055];
    g.fillRect((i / 288) * w - wide / 2, h * 0.06, wide, h * tall);
  }
  const texture = new CanvasTexture(canvas);
  return Object.assign(texture, {
    wrapS: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: 8,
  });
}
