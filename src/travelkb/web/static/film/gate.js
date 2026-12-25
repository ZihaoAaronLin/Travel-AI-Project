// 天文钟：一座景点一座。整个圆环是 24 小时，12 点在最上面，夜里的钟点沉在水下。
//   外圈那道金线 = 官网写的开放时段；细斜线 = 还没关门但已经不让进了；指针 = 行程写的到达时刻
//   钟心的光圈 = 进得去就旋开，进不去就咬死，没有依据就只剩雾
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RingGeometry,
  ShaderMaterial,
} from '../vendor/three.js';
import {NUMERALS} from './fonts.js';
import {COMMON} from './glsl.js';
import {wheelGeometry} from './wheels.js';

const RADIUS = 11; // 光圈多大
const [DIAL_IN, DIAL_OUT] = [11.75, 14.5]; // 表盘那一圈的里外
export const GOLD = new Color(1, 0.56, 0.2);
export const RED = new Color(1, 0.05, 0.035);
export const IVORY = new Color(0.86, 0.84, 0.8);

// 把一条截面绕一圈。每一段各用各的法线，棱角才是硬的
function revolve(profile, segments = 220) {
  const position = [],
    normal = [],
    index = [];
  for (let k = 0; k < profile.length; k++) {
    const [r0, z0] = profile[k],
      [r1, z1] = profile[(k + 1) % profile.length];
    const len = Math.hypot(r1 - r0, z1 - z0) || 1,
      nr = (z1 - z0) / len,
      nz = -(r1 - r0) / len,
      base = position.length / 3;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      position.push(c * r0, s * r0, z0, c * r1, s * r1, z1);
      normal.push(c * nr, s * nr, nz, c * nr, s * nr, nz);
      if (i < segments) {
        const o = base + i * 2;
        index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setIndex(index);
  return g;
}

function bodyGeometry() {
  const front = [[11, 1.2], [11.35, 1.62], [11.62, 1.62], [11.72, 1.36], [14.52, 1.36], [14.62, 1.62], [15.05, 1.62], [15.2, 1.42], [15.6, 1.42]]; // prettier-ignore
  return revolve([...front, ...front.toReversed().map(([r, z]) => [r, -z])]);
}

// 表盘上的数字和刻度。红通道是数字，绿通道是刻度
export function dialTexture(size = 2048) {
  const canvas = Object.assign(document.createElement('canvas'), {width: size, height: size});
  const g = canvas.getContext('2d');
  const k = size / 2 / DIAL_OUT;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.translate(size / 2, size / 2);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.globalCompositeOperation = 'lighter';
  const at = (turn, draw) => {
    g.save();
    g.rotate((turn - 0.5) * Math.PI * 2);
    draw();
    g.restore();
  };
  g.fillStyle = '#0f0';
  for (let i = 0; i < 288; i++) {
    const [wide, long] = i % 12 === 0 ? [0.05, 0.46] : i % 6 === 0 ? [0.03, 0.34] : [0.018, 0.2];
    at(i / 288, () => g.fillRect((-wide / 2) * k, -(DIAL_OUT - 0.1) * k, wide * k, long * k));
  }
  g.fillStyle = '#f00';
  g.font = `400 ${1.42 * k}px ${NUMERALS}`;
  for (let hour = 1; hour <= 24; hour++) at(hour / 24, () => g.fillText(String(hour), 0, -12.72 * k));
  const texture = new CanvasTexture(canvas);
  return Object.assign(texture, {
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: 8,
  });
}

const VERTEX = `
    varying vec3 vWorld, vN;
    varying vec2 vP;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vP = position.xy;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;
const HEAD = `
    ${COMMON}
    uniform float uMirror, uBuilt;
    varying vec3 vWorld, vN;
    varying vec2 vP;
    void underwater() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
    }
    float hourAt(vec2 p) { // 钟面上这一点是几点：最上面 12，最下面 0
      return 12. + atan(p.x, p.y) / 6.2831853 * 24.;
    }
    // uBuilt：拼到第几个钟点了。钟圈一格一格凝出来，正中的叶片等钟圈有了一半再一起显。
    // 受光的边和数字先看得见，暗的地方后看得见
    vec4 finish(vec3 c, float a) {
      float here = length(vP) > 11.1 ? (uBuilt - hourAt(vP)) / 6. : (uBuilt - 11.) / 16.;
      float light = smoothstep(.015, .30, dot(c, vec3(.3, .6, .1)));
      a *= smoothstep(0., 1., clamp(here, 0., 1.) * 1.9 - (1. - light) * .9);
      vec3 d = vWorld - cameraPosition;
      float l = length(d);
      return vec4(withFog(c, l, d / l), a);
    }
  `;

let shapes; // 所有的钟共用同一套模型
// fades：这座钟要不要能一格一格凝出来（uBuilt）。只有开场那座要，片子里的钟是从水里升起来的
export function makeGate(shared, dial, {fades = false} = {}) {
  shapes ??= {
    body: bodyGeometry(),
    teeth: wheelGeometry({r: 16.35, teeth: 156, spokes: 0, thick: 0.7, bore: 15.3, tooth: 0.34}),
    dial: new RingGeometry(DIAL_IN, DIAL_OUT, 200, 1),
    iris: new CircleGeometry(RADIUS + 0.1, 120),
  };
  for (const shape of Object.values(shapes)) shape.userData.shared = true;

  const own = {
    uBuilt: {value: 99}, // 拼到第几个钟点了，99 是早就拼好了
    uOpenAt: {value: -1}, // 几点开、几点关、最后入场、几点到
    uCloseAt: {value: -1},
    uLastEntry: {value: 99},
    uArrive: {value: 12},
    uReveal: {value: 0}, // 金线画出多少
    uHand: {value: 0}, // 指针露出多少
    uAperture: {value: 0}, // 光圈开了多少
    uTwist: {value: 0},
    uAlarm: {value: 0}, // 叶片缝里的红光
    uFlash: {value: 0},
    uTone: {value: new Color(GOLD)},
    uVeil: {value: 0},
    uDial: {value: dial},
  };
  const uniforms = {...shared, ...own};
  const [metal, face, blades] = [metalMaterial(uniforms), faceMaterial(uniforms), irisMaterial(uniforms)];
  const [body, gear, iris] = [
    new Mesh(shapes.body, metal),
    new Mesh(shapes.teeth, metal),
    new Mesh(shapes.iris, blades),
  ];
  const [front, back] = [new Mesh(shapes.dial, face), new Mesh(shapes.dial, face)];
  front.position.z = 1.4;
  back.position.z = -1.4;
  back.rotation.y = Math.PI;
  const group = new Group();
  group.add(body, gear, front, back, iris);
  if (fades) group.children.forEach(seeThrough);
  return {group, uniforms: own, gear};
}

// 半透明的东西，前后几层会互相透出来，看着像玻璃模型。
// 所以每个零件先画一遍「只占位、不上色」的，再正式上色：这样只有最前面那一层看得见
function seeThrough(part) {
  part.material.transparent = true;
  const holder = part.material.clone();
  holder.uniforms = part.material.uniforms;
  holder.colorWrite = false;
  const shadow = new Mesh(part.geometry, holder);
  shadow.renderOrder = 2; // 碎银是 0，先画，钟凝出来以后就把它们盖住
  part.renderOrder = 3;
  part.add(shadow);
}

function metalMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: `
    ${HEAD}
    uniform float uAlarm, uFlash;
    uniform vec3 uTone;
    void main() {
      underwater();
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      if (dot(N, V) < 0.) N = -N;
      float r = length(vP), a = atan(vP.y, vP.x);
      float turned = noise(vec2(r * 70., a * 2.)), age = fbm(vec2(a * 5., r * .7)); // 车床留下的同心细纹；年头留下的深浅
      vec3 tint = vec3(.40, .305, .19) * (.80 + .22 * turned) * (.82 + .36 * age); // 暗青铜
      vec3 c = metal(tint, N, V, vWorld, .20 + .10 * turned);
      // 内圈那道棱：开门时亮一下金，报警时一线红
      float lip = smoothstep(11.36, 11.08, r) * smoothstep(10.85, 11., r);
      c += uTone * lip * (uFlash * 1.6 + .04 + uAlarm * .55);
      gl_FragColor = finish(c, 1.);
    }
  `,
  });
}

function faceMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexShader: VERTEX,
    fragmentShader: `
    ${HEAD}
    uniform sampler2D uDial;
    uniform float uOpenAt, uCloseAt, uLastEntry, uArrive, uReveal, uHand, uAlarm, uFlash;
    uniform vec3 uTone;
    void main() {
      underwater();
      vec2 p = vP;
      float r = length(p), hour = 12. + atan(p.x, p.y) / 6.2831853 * 24.;
      vec4 ink = texture2D(uDial, p / ${(DIAL_OUT * 2).toFixed(2)} + .5);
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      if (dot(N, V) < 0.) N = -N;
      vec3 c = metal(vec3(.034, .035, .040), N, V, vWorld, .09); // 黑珐琅
      float till = mix(uOpenAt, uCloseAt, uReveal), soft = fwidth(hour) * 1.2;
      float open_ = uOpenAt < 0. ? 0. : smoothstep(uOpenAt - soft, uOpenAt + soft, hour)
        * smoothstep(till + soft, till - soft, hour);
      float late = open_ * smoothstep(uLastEntry - soft, uLastEntry + soft, hour);
      float hatch = smoothstep(.62, .80, abs(fract(hour * 8. + r * 1.1) - .5) * 2.);
      vec3 gold = vec3(1., .56, .20);
      float track = smoothstep(14.04, 14.08, r) * smoothstep(14.42, 14.38, r);
      // 开放时段：外圈一道金线，底下很淡一层金；过了最后入场，金线断成细斜线
      c += gold * open_ * (.085 * (1. - late) + track * mix(1.15 + uFlash * .7, hatch * .95, late)
        + late * hatch * .14);
      float bright = .30 + .55 * uNight;
      vec3 letters = mix(vec3(.62, .50, .34) * bright, vec3(1.02, .90, .70), open_ * (1. - late * .55));
      float struck = uBuilt - floor(hour + .5); // 这个钟点的音刚落下来：数字亮一下，再慢慢暗回去
      letters *= 1. + 2.4 * step(0., struck) * exp(-struck * .42);
      c = mix(c, letters, ink.r * .94);
      c += vec3(.62, .50, .34) * bright * ink.g * .75 * (1. - open_ * track);
      // 到达时刻：一根细长的针
      float da = abs(mod(hour - uArrive + 12., 24.) - 12.) / 24. * 6.2831853 * r;
      float wide = mix(.018, .085, smoothstep(${DIAL_IN.toFixed(2)}, ${DIAL_OUT.toFixed(2)}, r));
      float needle = smoothstep(wide + .025, wide - .025, da) * uHand;
      c = mix(c, vec3(0.), smoothstep(wide + .16, wide + .02, da) * uHand * .55); // 针的影子
      c = mix(c, mix(vec3(1.05, 1., .90), uTone * 1.5, clamp(uAlarm, 0., 1.)), needle);
      gl_FragColor = finish(c, 1.);
    }
  `,
  });
}

function irisMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    transparent: true,
    vertexShader: VERTEX,
    fragmentShader: `
    ${HEAD}
    uniform float uAperture, uTwist, uAlarm, uFlash, uVeil;
    uniform vec3 uTone;
    const int BLADES = 16;
    mat2 turn(float a) {
      float c = cos(a), s = sin(a);
      return mat2(c, s, -s, c);
    }
    // 没有依据：不是关着，是看不清。雾慢慢打着旋；镜头越近它越淡，穿过去的时候才不会「噗」一下全没
    vec4 mist(vec2 p, float r) {
      vec2 q = turn(r * 1.7 - uTime * .10) * p;
      float swirl = fbm(q * 2.1 + vec2(uTime * .06, 0.)) * .72 + fbm(q * 5.3 - uTime * .09) * .42;
      float thick = smoothstep(.30, .88, swirl) * smoothstep(1., .72, r) * 1.1 + .16;
      vec3 c = mix(uAmbient * 1.8 + .05, uHorizon * .55 + vec3(.32, .36, .42), swirl) * (.8 + uFlash);
      return vec4(c, clamp(thick, 0., .96) * uVeil * smoothstep(1.5, 26., length(cameraPosition - vWorld)));
    }
    // 光圈叶片：每片的内缘是一条弯线，挨着压住下一片。洞里什么都没有
    vec4 blades(vec2 p, float r) {
      float hole = uAperture * .965, spin = uTwist + uAperture * 1.25 + (r - hole) * .62;
      vec2 q = turn(-spin) * p;
      float last = dot(q, vec2(cos(6.2831853 * float(BLADES - 1) / float(BLADES)),
        sin(6.2831853 * float(BLADES - 1) / float(BLADES)))) - hole;
      float edge = -1., under = -1., which = -1.;
      for (int k = 0; k < BLADES; k++) {
        float a = 6.2831853 * float(k) / float(BLADES);
        float d = dot(q, vec2(cos(a), sin(a))) - hole;
        if (d > 0. && last <= 0.) {
          edge = d;
          under = last;
          which = float(k);
        }
        last = d;
      }
      float fine = max(fwidth(edge), .0016); // 缝再细也至少一个像素宽，不然会断断续续
      if (which < 0.) return vec4(0.);
      float a = 6.2831853 * which / float(BLADES) + spin;
      vec2 n = vec2(cos(a), sin(a));
      vec3 V = normalize(cameraPosition - vWorld), side = normalize(vN);
      if (dot(side, V) < 0.) side = -side;
      vec3 N = normalize(side + vec3(n, 0.) * (.30 - edge * .22));
      float grain = noise(vec2(dot(q, vec2(-n.y, n.x)) * 5. + which * 7., edge * 160.)) * .5 + .5;
      vec3 c = metal(vec3(.24, .25, .28) * (.72 + .36 * grain), N, V, vWorld, .34);
      c *= .42 + .58 * smoothstep(0., .17, -under); // 上一片投下的影子
      // 内缘的倒角。报警时倒角不反白光，红才是正的红
      c += metal(vec3(.9), normalize(side + vec3(n, 0.) * .9), V, vWorld, .2)
        * smoothstep(.013, .004, edge) * .8 * (1. - uAlarm * .85);
      float seam = smoothstep(.005 + fine, .0, -under) + .6 * smoothstep(.002 + fine, .0, edge);
      c += uTone * seam * (uAlarm * .85 + uFlash * .5) + uTone * uAlarm * exp(-r * r * 14.) * .16;
      return vec4(c, 1.);
    }
    void main() {
      underwater();
      vec2 p = vP / ${RADIUS.toFixed(1)};
      float r = length(p);
      vec4 back = uVeil < .85 ? blades(p, r) : vec4(0.), front = uVeil > .001 ? mist(p, r) : vec4(0.);
      back.a *= 1. - smoothstep(.05, .85, uVeil); // 雾起来，叶片就在雾里化开
      float rest = back.a * (1. - front.a), a = front.a + rest;
      if (a < .002) discard;
      gl_FragColor = finish((front.rgb * front.a + back.rgb * rest) / a, a);
    }
  `,
  });
}
