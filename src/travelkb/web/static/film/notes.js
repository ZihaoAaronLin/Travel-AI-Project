// 江上的一行谱：李斯特《钟》的第一句。五根银线从月亮底下铺到跟前，24 个音按顺序弹起来，
// 飞到自己的钟点上，各带一把碎音符，把那一段钟拼出来。每一片在哪，全由「开场第几秒」算，不记状态。
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from '../vendor/three.js';
import {random} from './crowd.js';
import {CLEF, GRID, SPAN, cellOf, engrave} from './engrave.js';
import {COMMON} from './glsl.js';
import {BARS, BEAT, FIRST, MELODY, staffStep} from './score.js';
import {Track} from './track.js';

const SPACE = 0.86; // 一间高几米
const LOW = 0.9; // 最下面那根线离水面几米
const LONG = 399; // 谱子一共铺多长
const [START, GAP] = [16.8, 2.9]; // 第一个音在谱子上第几米，两个音隔几米
const SHARDS = 30; // 每个钟点跟着几片碎音符

// 谱子在江面上怎么弯：[第几米, 在哪]。从左边跟前横着铺过江心，24 个音都在看得清的这一段；再折回月亮底下
const [X, Z] = [
  new Track([[0, -28], [14, -14.5], [28, -0.5], [44, 13], [64, 25], [84, 32.5], [109, 35.5], [149, 33], [209, 27], [299, 22], [399, 19]]), // prettier-ignore
  new Track([[0, 16], [14, 20], [28, 18.5], [44, 10.5], [64, -5], [84, -24], [109, -49], [149, -89], [209, -149], [299, -239], [399, -339]]), // prettier-ignore
];

export function makeNotes(shared) {
  const own = {
    uNow: {value: 0}, // 开场第几秒
    uHush: {value: 1}, // 还没弹完就按了「核验」：整行谱淡出去，1 是没人打断
    uCenter: {value: new Vector3()}, // 钟心在哪、朝哪偏
    uTurn: {value: 0},
    uSqueeze: {value: 1}, // 窗口窄的时候，谱子收成几成
    uFar: {value: 0}, // 远处那一头往右挪几米，好对准月亮
    uAtlas: {value: engrave()},
  };
  const uniforms = {...shared, ...own};
  const staff = new Mesh(ribbon(), staffMaterial(uniforms));
  const notes = new Mesh(sheet(), noteMaterial(uniforms));
  staff.frustumCulled = notes.frustumCulled = false;
  staff.renderOrder = notes.renderOrder = 1; // 比碎银晚、比钟早：钟凝出来以后就把它们盖住
  const group = new Group();
  group.add(staff, notes);
  return {group, uniforms: own};
}

// ---- 五根线 ----

// 一条长带子，跟着谱子弯。线是在着色器里画的，远近都只有一丝细
function ribbon() {
  const [position, place, index] = [[], [], []];
  const steps = 320;
  for (let i = 0; i <= steps; i++) {
    const s = LONG * (i / steps) ** 1.4; // 近处密一点
    for (const v of [-1, 5]) {
      position.push(X.at(s), 0, Z.at(s));
      place.push(s, v);
    }
    if (i) index.push(...[-2, -1, 0, -1, 1, 0].map(k => i * 2 + k));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('aPlace', new BufferAttribute(new Float32Array(place), 2));
  return g.setIndex(index);
}

// ---- 谱子上的每一样东西 ----

// 名字、在谱子上第几米、离最下面那根线几间、第几个音（飞到几点；0 是不飞的）
function engraving() {
  const list = [{name: 'clef', s: 2.4, high: 1 + CLEF}];
  [8, 5, 9, 6, 3].forEach((step, i) => list.push({name: 'sharp', s: 5.3 + i * 1.05, high: step / 2})); // 升 g 小调，五个升号
  list.push({name: 'six', s: 12.2, high: 3}, {name: 'eight', s: 12.2, high: 1});
  MELODY.forEach((note, i) => {
    const [s, step, hour] = [START + i * GAP, staffStep(note), i + 1];
    list.push({name: step < 4 ? 'up' : 'down', s, high: step / 2, hour});
    if (note[1] === 'x') list.push({name: 'doubleSharp', s: s - 1.15, high: step / 2, hour});
    for (let line = 10; line <= step; line += 2) list.push({name: 'dash', s, high: line / 2, hour}); // 谱子上方的加线
    if (BARS.includes(hour)) list.push({name: 'barline', s: s + GAP / 2, high: 2, hour});
  });
  return list;
}

// 跟着每个音一起飞的碎片：从谱子那一段剥下来，拼成钟圈上那一格，或者光圈叶片的边
function shards(next) {
  const kinds = ['head', 'up', 'down', 'sixteenth', 'pair', 'sharp', 'rest', 'clef', 'doubleSharp'];
  const pick = list => list[Math.floor(next() * list.length)];
  return MELODY.flatMap((_, i) =>
    Array.from({length: SHARDS}, (_, k) => {
      const hour = i + 1;
      const rim = k % 4 !== 3;
      const angle = ((hour - 0.5 + next()) / 24 - 0.5) * Math.PI * 2; // 12 点在最上面
      const along = next(); // 叶片的边是从钟心往外弯的一条弧
      const blade = (Math.floor(next() * 16) / 16) * Math.PI * 2 + 0.62 * along;
      const [r, a] = rim ? [11.4 + 4.7 * next(), angle] : [along * 11, blade];
      return {
        name: pick(kinds),
        s: START + (i + next() * 3 - 1.5) * GAP,
        high: next() * 4,
        hour,
        goal: [Math.sin(a) * r, Math.cos(a) * r],
        shard: true,
      };
    }),
  );
}

function sheet() {
  const next = random(18510131);
  const list = [...engraving(), ...shards(next)];
  const g = new InstancedBufferGeometry();
  const corners = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0];
  const each = (name, size, get) =>
    g.setAttribute(name, new InstancedBufferAttribute(Float32Array.from(list.flatMap(get)), size));
  const dial = hour => (hour / 24 - 0.5) * Math.PI * 2;
  g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  g.instanceCount = list.length;
  each('aHome', 4, ({s, high}) => [X.at(s), Z.at(s), s, high]);
  each('aWay', 2, ({s}) => {
    const [x, z] = [X.at(s + 0.5) - X.at(s - 0.5), Z.at(s + 0.5) - Z.at(s - 0.5)];
    return [x / Math.hypot(x, z), z / Math.hypot(x, z)];
  });
  each('aGoal', 3, ({hour = 0, goal = [Math.sin(dial(hour)) * 13.1, Math.cos(dial(hour)) * 13.1]}) => [...goal, hour]); // prettier-ignore
  each('aLook', 3, ({name, shard}) => [...cellOf(name), shard ? 1 : 0]);
  each('aSeed', 4, () => [next(), next(), next(), next()]);
  return g;
}

// ---- 上色 ----

const SHEET = /* glsl */ `
    uniform float uNow, uSqueeze, uFar;
    float small() { // 谱子横着收了，音符也跟着缩，不然挤成一团
      return min(uSqueeze, 1.);
    }
    // 谱子浮在江面上，跟着水轻轻起伏。s 是第几米，high 离最下面那根线几间
    vec3 afloat(vec2 home, float s, float high) {
      float swell = .30 * sin(s * .11 - uTime * .85) + .11 * sin(s * .29 + uTime * 1.2);
      float x = mix(-21., home.x, uSqueeze) + uFar * smoothstep(90., 330., s);
      return vec3(x, ${LOW} + high * ${SPACE} * small() + swell * (1. + s * .004), home.y
        + .3 * sin(s * .08 + uTime * .5));
    }
    // 谱子从月亮底下铺过来：第几米已经看得见了。远处走得快，到了跟前慢下来
    float unrolled(float s) {
      float left = 1. - clamp((uNow - .6) / 2.7, 0., 1.);
      float front = mix(-60., ${LONG}., pow(left, 2.2));
      return smoothstep(front, front + 60., s);
    }
    // 弹到谱子上第几米了。24 个音弹完，剩下的线越退越快，一路退回月光里
    float playhead() {
      float beats = (uNow - ${FIRST} - .1) / ${BEAT}, over = max(beats - ${MELODY.length - 1}., 0.);
      return ${START} + ${GAP} * beats + 9. * over * over;
    }
    float finished() { // 弹完以后过了几拍
      return (uNow - ${FIRST}) / ${BEAT} - ${MELODY.length - 1}.;
    }
  `;

function staffMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    ${SHEET}
    attribute vec2 aPlace;
    varying vec2 vPlace;
    void main() {
      vPlace = aPlace;
      gl_Position = projectionMatrix * viewMatrix * vec4(afloat(position.xz, aPlace.x, aPlace.y), 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${SHEET}
    uniform float uMirror, uHush;
    varying vec2 vPlace;
    void main() {
      float v = vPlace.y, pixel = fwidth(v), away = abs(v - clamp(floor(v + .5), 0., 4.));
      // 远处五根线并成一缕光
      float line = clamp((.030 + pixel * .5 - away) / pixel, 0., 1.) * clamp(.09 / pixel, .16, 1.);
      float played = playhead(), s = vPlace.x;
      float here = unrolled(s) * smoothstep(played - 5., played + 3., s); // 弹过去的那一段化掉
      here *= smoothstep(4.4, .8, finished()); // 尾声的飘带飘起来，它就让位
      float glow = 1. + 2.2 * exp(-pow((s - played) * .14, 2.)) * step(${FIRST} - .4, uNow);
      // 银里透一点淡紫
      vec3 silver = mix(vec3(.62, .72, .90), vec3(.72, .66, 1.), .5 + .5 * sin(s * .045 - uTime * .5));
      gl_FragColor = vec4(silver * line * here * glow * .85 * (1. - .45 * uMirror) * uHush, 1.);
    }
  `,
  });
}

function noteMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    ${SHEET}
    attribute vec4 aHome, aSeed;
    attribute vec2 aWay;
    attribute vec3 aGoal, aLook;
    uniform vec3 uCenter;
    uniform float uTurn, uMirror, uHush;
    varying vec2 vUv;
    varying vec3 vTint;
    vec3 onDial(vec2 p) {
      return uCenter + vec3(p.x * cos(uTurn), p.y, -p.x * sin(uTurn))
        + vec3(sin(uTurn), 0., cos(uTurn)) * 1.7;
    }
    void main() {
      float hour = aGoal.z, shard = aLook.z;
      // 第 hour 个音在这一刻落到钟上；碎片跟在它后面，陆续到
      float strike = ${FIRST} + (hour - 1.) * ${BEAT} + shard * (.05 + aSeed.y * .85);
      float flight = mix(.95, 1. + .35 * aSeed.x, shard);
      float u = clamp((uNow - strike) / flight + 1., 0., 1.), go = u * u * (3. - 2. * u),
        arc = sin(u * 3.14159);
      if (hour < .5) go = u = arc = 0.;
      vec3 from = afloat(aHome.xy, aHome.z, aHome.w), to = onDial(aGoal.xy);
      vec3 p = mix(from, to, go);
      p += arc * vec3((aSeed.z - .5) * 5., 3.5 + 4.5 * aSeed.w, 5. + 5. * aSeed.x);
      p += arc * shard * (vec3(noise(p.yz * .3 + aSeed.x * 9.), noise(p.zx * .3 + aSeed.y * 9.),
        noise(p.xy * .3)) - .5) * 5.;
      // 在谱子上顺着线站着，落到钟上时头朝外，跟钟面上的数字一样
      float spin = -(hour - 12.) / 24. * 6.2831853 * go + arc * (aSeed.x - .5) * 5.
        + shard * go * (aSeed.z - .5) * 2.4;
      vec3 right = normalize(mix(vec3(aWay.x, 0., aWay.y), vec3(cos(uTurn), 0., -sin(uTurn)), go));
      vec2 q = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy;
      float size = ${(SPAN * SPACE).toFixed(2)}
        * mix(mix(1., .16, shard) * small(), mix(.52, .17 + .15 * aSeed.w, shard), go);
      p += right * q.x * size + vec3(0., 1., 0.) * q.y * size;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      if (uMirror > .5 && p.y < 0.) gl_Position = vec4(2., 2., 2., 1.);
      vUv = vec2(aLook.x + position.x + .5, ${GRID}. - aLook.y - .5 + position.y) / ${GRID}.;

      float since = (uNow - strike) / ${BEAT}; // 落下来过了几拍
      float seen = shard > .5 ? smoothstep(0., .18, u) : unrolled(aHome.z);
      if (hour < .5) seen *= smoothstep(playhead() - 11., playhead() - 3., aHome.z); // 谱号和拍号先退场
      float left = 1. - smoothstep(mix(.2, 1.5, shard), mix(3.2, 6., shard), since); // 铜凝出来，它就隐去
      vec3 silver = mix(vec3(.80, .86, 1.), vec3(1., .90, .72), go);
      vec3 struck = vec3(1.9, 1.25, .62) * exp(-max(since, 0.) * .9) * step(0., since) * (1. - .75 * shard);
      vTint = (silver * mix(.62, .34, shard) * (1. + arc * .45) + struck) * seen * left
        * (1. - .55 * uMirror) * uHush;
    }
  `,
    fragmentShader: `
    uniform sampler2D uAtlas;
    varying vec2 vUv;
    varying vec3 vTint;
    void main() {
      gl_FragColor = vec4(vTint * texture2D(uAtlas, vUv).r, 1.);
    }
  `,
  });
}
