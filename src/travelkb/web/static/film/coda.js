// 开场的尾声，点缀，致敬《崩坏：星穹铁道》的歌者知更鸟。只学气质：没有用她的模型、立绘和歌。
// 前半句弹完，剩下的五根谱线从江上飘起来，跟着后半句绕着钟转，越绕越高越细，最后一个和弦响起时在钟顶收成一圈光环；
// 一路上散落星星。
// 每一样在哪，全由「开场第几秒」算，不记状态。
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from '../vendor/three.js';
import {random} from './crowd.js';
import {GRID, SPAN, cellOf, engrave} from './engrave.js';
import {COMMON} from './glsl.js';
import {CODA} from './score.js';

const TRIP = CODA.halo - CODA.rises + 0.6; // 飘带的头走完全程要几秒：跟着后半句走，最后一个和弦响起时正好到钟顶
const LONG = 0.207; // 飘带有多长，占全程几成
const LIFT = (CODA.lifts - CODA.rises) / TRIP; // 走到几成开始往上绕
const STARS = 280;

export function makeCoda(shared) {
  const own = {
    uNow: {value: 0}, // 开场第几秒
    uCenter: {value: new Vector3()}, // 钟心在哪
    uFrom: {value: new Vector3()}, // 飘带从哪儿飘起来
    uHush: {value: 1}, // 没演完就按了「核验」：飘带淡出去
    uHalo: {value: 0}, // 光环亮起来多少
    uAtlas: {value: engrave()},
  };
  const uniforms = {...shared, ...own};
  const [scarf, sparks] = [
    new Mesh(ribbon(), scarfMaterial(uniforms)),
    new Mesh(confetti(), confettiMaterial(uniforms)),
  ];
  const halo = new Mesh(new PlaneGeometry(15, 15).rotateX(-Math.PI / 2), haloMaterial(uniforms));
  for (const mesh of [scarf, sparks, halo]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 4; // 比钟晚：绕到前面的盖住钟，绕到后面的被钟挡住
  }
  const group = new Group();
  group.add(scarf, sparks, halo);
  return {group, uniforms: own};
}

// 飘带走的路。k 是走了几成：从谱子那头飘过来，先绕钟一大圈，再盘旋着往上收，收进钟顶的光环
const WAY = /* glsl */ `
    uniform float uNow, uHush, uHalo;
    uniform vec3 uCenter, uFrom;
    const float CROWN = 19.2, RING = 4.7; // 光环比钟心高几米、半径几米
    vec3 way(float k) {
      float turn = 1.15 - k * 24.77, rise = smoothstep(${LIFT.toFixed(3)}, .985, k); // 绕将近四圈
      float wide = mix(22.5, RING, rise);
      vec3 around = uCenter + vec3(sin(turn) * wide, mix(.2, CROWN, rise) - cos(turn) * 3.2 * (1. - rise),
        cos(turn) * wide * mix(.72, 1., rise));
      return mix(uFrom + vec3(0., sin(k * 40.) * .8, 0.), around, smoothstep(0., .084, k));
    }
    float headAt(float now) {
      return (now - ${CODA.rises.toFixed(2)}) / ${TRIP.toFixed(2)};
    }
    // 银里透着淡紫和浅蓝，越往上越金
    vec3 silk(float k, float v) {
      float hue = .5 + .5 * sin(k * 30. + v * .9 - uTime * .8);
      vec3 c = mix(vec3(.74, .70, 1.05), vec3(.56, .84, 1.05), hue);
      return mix(c, vec3(1.2, .86, .46), smoothstep(.80, .99, k));
    }
    float gapAt(float k) { // 五根线隔几米：越往上收得越紧
      return mix(.56, .05, smoothstep(${LIFT.toFixed(3)}, .985, k));
    }
  `;

// ---- 飘带 ----

function ribbon() {
  const [steps, place, index] = [420, [], []];
  for (let i = 0; i <= steps; i++) {
    place.push(i / steps, -0.5, 0, i / steps, 4.5, 0);
    if (i) index.push(...[-2, -1, 0, -1, 1, 0].map(k => i * 2 + k));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(place), 3)); // [从头往后第几成, 第几根线, 0]
  return g.setIndex(index);
}

function scarfMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    ${WAY}
    varying vec3 vPlace; // [走到几成, 第几根线, 从头往后第几成]
    varying float vSheen;
    void main() {
      float k = headAt(uNow) - position.x * ${LONG.toFixed(3)};
      float at = clamp(k, 0., 1.), gap = gapAt(at);
      vec3 here = way(at), next = way(min(at + .002, 1.)) - way(max(at - .002, 0.));
      vec3 along = normalize(next), out_ = normalize(cross(along, vec3(0., 1., 0.)) + 1e-4);
      float lean = .55 * sin(at * 34. + uTime * .9); // 像绸子一样侧来侧去
      vec3 up = normalize(vec3(0., 1., 0.) * cos(lean) + out_ * sin(lean));
      vec3 p = here + up * (position.y - 2.) * gap
        + vec3(0., .35 * sin(at * 81. - uTime * 2.), 0.) * (1. - smoothstep(.75, .95, at));
      p.y = max(p.y, .15);
      vPlace = vec3(k, position.y, position.x);
      vSheen = abs(dot(normalize(cameraPosition - p), normalize(cross(along, up))));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${WAY}
    uniform float uMirror;
    varying vec3 vPlace;
    varying float vSheen;
    void main() {
      float k = vPlace.x, v = vPlace.y, q = vPlace.z;
      if (k < 0. || k > 1.) discard;
      float pixel = max(fwidth(v), 1e-4), away = abs(v - clamp(floor(v + .5), 0., 4.));
      float line = clamp((.032 + pixel * .5 - away) / pixel, 0., 1.) * clamp(.10 / pixel, .22, 1.);
      float ends = smoothstep(0., .05, q) * smoothstep(1., .55, q) * smoothstep(0., .025, k); // 头尾都是淡的
      // 线中间一层薄绸，侧着看才亮
      float film = smoothstep(-.5, .2, v) * smoothstep(4.5, 3.8, v) * mix(.10, .025, vSheen);
      gl_FragColor = vec4(silk(k, v) * (line * .85 + film) * ends * uHush * (1. - .5 * uMirror), 1.);
    }
  `,
  });
}

// ---- 飘带上的音符，和一路散落的星星 ----

function confetti() {
  const next = random(20240508);
  const names = ['up', 'down', 'pair', 'sixteenth', 'clef'];
  const notes = Array.from({length: 13}, (_, i) => ({
    q: 0.07 + i * 0.045,
    v: 0.4 + next() * 3.2,
    name: names[i % 5],
  }));
  const stars = Array.from({length: STARS}, () => ({q: next(), v: next() * 4, name: 'star', loose: 1}));
  const list = [...notes, ...stars];
  const g = new InstancedBufferGeometry();
  const each = (name, size, get) =>
    g.setAttribute(name, new InstancedBufferAttribute(Float32Array.from(list.flatMap(get)), size));
  const corners = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0];
  g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  g.instanceCount = list.length;
  each('aSpot', 3, ({q, v, loose = 0}) => [q, v, loose]);
  each('aCell', 2, ({name}) => cellOf(name));
  each('aSeed', 4, () => [next(), next(), next(), next()]);
  return g;
}

function confettiMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    ${WAY}
    attribute vec3 aSpot;
    attribute vec2 aCell;
    attribute vec4 aSeed;
    uniform float uMirror;
    varying vec2 vUv;
    varying vec3 vTint;
    void main() {
      float loose = aSpot.z, head = headAt(uNow);
      // 音符骑在飘带上；星星留在飘带经过的地方，慢慢往下落
      float k = loose > .5 ? .03 + aSpot.x * .95 : head - aSpot.x * ${LONG.toFixed(3)};
      float age = (head - k) * ${TRIP.toFixed(2)} - .2 - aSeed.x * 1.4; // 飘带过去几秒了
      float at = clamp(k, 0., 1.), gap = gapAt(at);
      vec3 p = way(at) + vec3(0., (aSpot.y - 2.) * gap, 0.);
      p += loose * ((aSeed.yzw - .5) * vec3(3., 2., 3.)
        + vec3(sin(age * 1.3 + aSeed.y * 9.) * .5, -.55 * age, 0.) * step(0., age));
      float size = loose > .5 ? .5 + 1.5 * aSeed.w * aSeed.w : ${SPAN.toFixed(1)} * gap * .92;
      vec4 v = viewMatrix * vec4(p, 1.);
      float spin = loose > .5 ? 0. : .25 * sin(uTime * .8 + aSeed.y * 6.);
      v.xy += mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy * size;
      gl_Position = projectionMatrix * v;
      if (uMirror > .5 && p.y < 0.) gl_Position = vec4(2., 2., 2., 1.);
      vUv = vec2(aCell.x + position.x + .5, ${GRID}. - aCell.y - .5 + position.y) / ${GRID}.;
      float twinkle = .55 + .45 * sin(uTime * (3. + aSeed.y * 5.) + aSeed.z * 20.);
      float seen = loose > .5 ? smoothstep(0., .25, age) * (1. - smoothstep(.9, 2.6, age)) * twinkle
        : smoothstep(.01, .045, k) * (1. - smoothstep(.76, .90, k));
      vTint = silk(at, aSpot.y) * seen * mix(.95, 1.25, loose) * uHush * (1. - .5 * uMirror);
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

// ---- 光环：里圈一根细金线，外圈是一道分钟刻度，12 个小光点正好 12 个钟头 ----

function haloMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    ${WAY}
    varying vec2 vP;
    void main() {
      vP = position.xz;
      vec3 p = uCenter + vec3(position.x, CROWN + .10 * sin(uTime * .7), position.z);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${WAY}
    uniform float uMirror;
    varying vec2 vP;
    float thin(float away, float half_) { // 细到不足一个像素也不断线
      float pixel = max(fwidth(away), 1e-4);
      return clamp((half_ + pixel * .5 - abs(away)) / pixel, 0., 1.) * clamp(half_ * 2.6 / pixel, .45, 1.);
    }
    void main() {
      float r = length(vP), a = atan(vP.x, vP.y) / 6.2831853 + .5 - uTime * .006;
      float drawn = smoothstep(0., .12, uHalo * 1.12 - fract(a + uTime * .006)); // 顺着圈画出来
      float hours = abs(fract(a * 12. + .5) - .5) / 12. * 6.2831853 * RING,
        minutes = abs(fract(a * 60. + .5) - .5) / 60. * 6.2831853 * 5.6;
      float ring = thin(r - RING, .014) + .35 * thin(r - RING + .22, .006); // 一粗一细两根金丝，都细得像头发
      // 像素不够就不画刻度
      float ticks = step(5.42, r) * step(r, 5.78)
        * clamp((.014 + fwidth(minutes) * .5 - minutes) / max(fwidth(minutes), 1e-4), 0., 1.) * .20
        * smoothstep(.13, .06, fwidth(r));
      float gems = exp(-(hours * hours + (r - RING) * (r - RING)) * 90.) * .95;
      float haze = exp(-pow((r - RING) * 1.5, 2.)) * .045;
      vec3 gold = vec3(1.15, .80, .42), pale = vec3(.86, .80, 1.10);
      vec3 c = gold * (ring * .80 + haze) + mix(gold, pale, .45) * gems + pale * ticks;
      gl_FragColor = vec4(c * drawn * (1. - .4 * uMirror) * (.94 + .06 * sin(uTime * 1.1)), 1.);
    }
  `,
  });
}
