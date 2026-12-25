// 烟花。只有一种情况会放：必须改的地方全改好了。只用金和象牙白，一发一发地放。
// 每根光丝飞到哪，由「第几发」「第几根」「放了几秒」直接算出来；河里的倒影是水面自己照出来的。
import {AdditiveBlending, Color, DoubleSide, InstancedBufferAttribute, Mesh, ShaderMaterial, Vector3} from '../vendor/three.js'; // prettier-ignore
import {random, streaks} from './crowd.js';

const [SHELLS, EACH, RISE] = [15, 1000, 1.7]; // 几发，每发几根，升空几秒
const PAINT = [[1.15, 0.66, 0.24], [1, 0.8, 0.5], [0.95, 0.9, 0.8], [1.1, 0.56, 0.16]].map(rgb => new Color(...rgb)); // prettier-ignore

export function makeFireworks(shared) {
  const shells = plan();
  const material = streakMaterial(shared);
  const mesh = new Mesh(allStreaks(shells), material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 7;

  // 正在炸开的那一发照亮两岸和河面：返回它在哪、多亮。没有就是 null
  function flash(age) {
    const power = ({at}) => (age > at + RISE ? Math.exp((at + RISE - age) * 5) : 0);
    const best = shells.toSorted((a, b) => power(b) - power(a))[0];
    if (power(best) < 0.02) return null;
    return {power: power(best), color: paintOf(best), x: best.x, y: best.y, z: best.z};
  }

  // age：开始放了几秒；at：从河面哪里升起来；aspect：画面宽高比
  function show(age, at, aspect) {
    mesh.visible = age > 0 && age < 15;
    const u = material.uniforms;
    u.uAge.value = age;
    u.uFrom.value.set(at.x, 0, at.z);
    u.uAspect.value = aspect;
  }
  return {mesh, flash, show};
}

const paintOf = ({tone}) => PAINT[Math.floor(tone * PAINT.length)];

// 每一发：第几秒升空、哪一种（2 是垂柳，0 是圆的）、多大、什么颜色、在哪炸开
function plan() {
  const next = random(31337);
  return Array.from({length: SHELLS}, (_, i) => ({
    at: i < SHELLS - 4 ? 0.7 * i : 7.9 + (i % 4) * 0.35, // 一发一发地放，最后四发一起
    kind: i % 3 ? 2 : 0, // 多数是垂柳，慢慢往下坠
    power: 0.66 + next() * 0.46,
    tone: next(),
    x: (((i * 0.381966) % 1) - 0.5) * 300, // 黄金分割：怎么排都不会挤在一起
    y: 88 + next() * 66,
    z: 20 + next() * 150,
  }));
}

// 所有光丝装在一个模型里，每根带着自己那一发的数据
function allStreaks(shells) {
  const g = streaks(SHELLS * EACH, 90210);
  const shell = new Float32Array(SHELLS * EACH * 4);
  const spot = new Float32Array(SHELLS * EACH * 3);
  for (let i = 0; i < SHELLS * EACH; i++) {
    const {at, kind, power, tone, x, y, z} = shells[Math.floor(i / EACH)];
    shell.set([at, kind, power, tone], i * 4);
    spot.set([x, y, z], i * 3);
  }
  g.setAttribute('aShell', new InstancedBufferAttribute(shell, 4));
  g.setAttribute('aSpot', new InstancedBufferAttribute(spot, 3));
  return g;
}

function streakMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {
      ...shared,
      uAge: {value: -1},
      uFrom: {value: new Vector3()},
      uAspect: {value: 1.7},
      uPaint: {value: PAINT},
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: `
    attribute vec4 aSeed, aShell;
    attribute vec3 aSpot;
    uniform float uAge, uAspect, uMirror;
    uniform vec3 uFrom, uPaint[4];
    varying vec3 vColor;
    varying vec2 vQ;
    float willow() {
      return step(1.5, aShell.y) * step(aShell.y, 2.5);
    } // 垂柳：慢、长、往下坠
    vec3 rise(float t) {
      float u = clamp(t / ${RISE.toFixed(2)}, 0., 1.), e = 1. - (1. - u) * (1. - u);
      return uFrom + vec3(aSpot.x + sin(u * 9. + aShell.w * 6.) * 1.2, mix(1., aSpot.y, e), aSpot.z);
    }
    vec3 fly(float b) { // 炸开 b 秒以后在哪：先冲，被空气拖住，再往下掉
      float z = aSeed.x * 2. - 1., a = aSeed.y * 6.2831853, r = sqrt(max(1. - z * z, 0.));
      vec3 d = vec3(r * cos(a), z, r * sin(a));
      float w = willow(), drag = mix(1.7, 1.05, w),
        fast = mix(34. + 76. * sqrt(aSeed.z), 30. + 52. * aSeed.z, w) * aShell.z;
      vec3 p = uFrom + aSpot + d * fast * (1. - exp(-drag * b)) / drag;
      p.y -= mix(4.5, 6.5, w) * b * b * .5 * (1. + b * .2);
      return p;
    }
    void main() {
      float t = uAge - aShell.x, b = t - ${RISE.toFixed(2)}, w = willow(), bright;
      vec3 tail, head;
      vQ = position.xy;
      if (b < 0.) {
        head = rise(t);
        tail = rise(t - .16);
        bright = step(0., t) * step(aSeed.z, .012) * .9;
      } else {
        float life = mix(1.5 + aSeed.w * .9, 2.8 + aSeed.w * 1.5, w), left = clamp(1. - b / life, 0., 1.);
        head = fly(b);
        tail = fly(max(b - mix(.13, .42, w) * (.5 + left), 0.));
        // 快灭的时候一闪一闪
        float glitter = mix(1., .15 + 1.7 * step(.5,
          fract(sin(aSeed.w * 91. + floor(uAge * 18.) * 7.1) * 437.5)), smoothstep(.55, .2, left));
        bright = pow(left, 1.6) * glitter * .85 + exp(-b * 6.) * .35;
      }
      vec3 tone = uPaint[int(mod(floor(aShell.w * 4.), 4.))],
        second = uPaint[int(mod(floor(aShell.w * 4.) + 1. + floor(aShell.z * 7.), 4.))];
      vColor = mix(mix(tone, second, step(.72, aSeed.z) * (1. - w)), vec3(1.2, 1., .7),
        exp(-max(b, 0.) * 4.5) * .6) * bright * mix(.62, 1., w)
        * mix(.05, 1., smoothstep(0., .5, b + step(b, 0.)));
      if (uMirror > .5 && head.y < 0.) bright = 0.;
      vec4 A = projectionMatrix * viewMatrix * vec4(tail, 1.),
        B = projectionMatrix * viewMatrix * vec4(head, 1.);
      vec2 d = (B.xy / B.w - A.xy / A.w) * vec2(uAspect, 1.);
      d = length(d) > 1e-5 ? normalize(d) : vec2(1., 0.);
      vec2 n = vec2(-d.y / uAspect, d.x);
      gl_Position = position.x < .5 ? A : B;
      gl_Position.xy += n * position.y * gl_Position.w * (.0010 + .0008 * aSeed.z);
      if (bright <= .003 || A.w < 1. || B.w < 1. || head.y < .1) gl_Position = vec4(2., 2., 2., 1.);
    }
  `,
    fragmentShader: `
    varying vec3 vColor;
    varying vec2 vQ;
    void main() {
      float x = clamp(vQ.x, 0., 1.);
      gl_FragColor = vec4(vColor * max(1. - abs(vQ.y), 0.) * (.06 + .94 * x * x) * 1.9, 1.);
    }
  `,
  });
}
