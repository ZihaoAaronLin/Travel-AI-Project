// 洒在江面上的星河。「醉后不知天在水，满船清梦压星河。」（唐温如《题龙阳县青草湖》）
// 主题弹第二遍时，从月亮底下一拍一拍洒过来，一直洒到你脚边；洒完了，慢慢往这边流。
// 银河哪儿亮哪儿暗，先算好存成一张图。照着它画两样东西：一层星云，只画进倒影里，水面怎么晃它就怎么晃；
// 上面几万颗星，每颗按脚下那点水的斜度挪一点位置，也就跟着晃。
// 每颗星在哪、多亮，全由「开场第几秒」算，不记状态。
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  FullScreenQuad,
  Group,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from '../vendor/three.js';
import {random} from './crowd.js';
import {COMMON} from './glsl.js';
import {BEAT, CODA, LIGHTS} from './score.js';
import {Track, ramp, smooth} from './track.js';
import {SLOPES} from './water.js';

const [FAR, NEAR] = [420, 14]; // 星河那一头、这一头离镜头几米
const KNOTS = 33; // 河道取几个点交给显卡，中间的它自己连
const STARS = 110000;
const CROWD = 3.3; // 越往这一头星星越密，密度按 e 的几次方涨：近处摊得开，要更多才够
// 河道怎么弯：[从远到近走了几成, 在画面里比月亮偏右几成]
const BEND = new Track([[0, 0], [0.34, 0.05], [0.64, -0.07], [0.84, -0.02], [1, 0.06]]); // prettier-ignore
const HALF = new Track([
  [0, 16],
  [0.35, 10.5],
  [0.66, 7.4],
  [1, 4.6],
]); // 河半宽几米

export function makeGalaxy({renderer, shared, water, sky}) {
  const own = {
    uSky: {value: bake(renderer)}, // 银河的那张图
    uLane: {value: Array.from({length: KNOTS}, () => new Vector3())}, // 河道上每一点：[x, z, 半宽]
    uPoured: {value: 0}, // 洒到第几拍了
    uFlow: {value: 0}, // 往这边流了几成
    uPower: {value: 1},
    uFoot: {value: new Vector2()}, // 钟脚在水面哪一点
    uChord: {value: -1}, // 最后一个和弦响过几秒了
  };
  const uniforms = {...shared, ...water.waves, ...own};
  const [mist, stars] = [new Mesh(strip(), mistMaterial(uniforms)), new Points(scatter(), starMaterial(uniforms))]; // prettier-ignore
  const group = new Group();
  for (const one of [mist, stars]) one.frustumCulled = false;
  group.add(mist, stars);

  // spot(横着几成, 离镜头几米) → 水面上哪一点；moon：月亮在画面横着几成处；edge：往右最多到几成，再过去是表单；
  // foot：钟脚；power：多亮
  function show(t, {moon, edge, spot, foot, power}) {
    group.visible = t > LIGHTS[0] && power > 0;
    own.uLane.value.forEach((knot, i) => {
      const u = i / (KNOTS - 1);
      const {x, z} = spot(Math.min(moon + BEND.at(u), edge), FAR * (NEAR / FAR) ** u);
      knot.set(x, z, HALF.at(u));
    });
    const poured = (t - LIGHTS[0]) / BEAT;
    own.uPoured.value = poured;
    own.uFlow.value = Math.max(0, t - LIGHTS[0]) / 420;
    own.uPower.value = power;
    own.uFoot.value.set(foot.x, foot.z);
    own.uChord.value = t - CODA.halo;
    if (!group.visible) return;
    // 星河洒到哪儿，月光那道碎银就让到哪儿；脚边水里那轮月亮也隐去，月亮只留天上一轮
    const far = Math.min(poured / LIGHTS.length, 1.3);
    water.silver.value = FAR * (NEAR / FAR) ** far;
    sky.material.uniforms.uTwin.value = 1 - 0.94 * smooth(ramp(far, 0.7, 1)) * power;
  }
  return {group, show};
}

// ---- 银河的样子 ----

// 横着是顺着银河走，竖着是从这一岸到那一岸。远处用缩小的那几张，自然就糊了，不会闪
function bake(renderer) {
  const target = new WebGLRenderTarget(2048, 512, {
    ...{type: HalfFloatType, depthBuffer: false, generateMipmaps: true},
    ...{minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter},
  });
  const quad = new FullScreenQuad(
    new ShaderMaterial({
      vertexShader: `
    varying vec2 vPlace;
    void main() {
      vPlace = vec2(uv.x * 7., (uv.y * 2. - 1.) * 1.9);
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `,
      fragmentShader: `
    ${COMMON}
    varying vec2 vPlace;
    float core;
    // 一道暗缝：顺着河心走，自己拧来拧去，粗细不匀
    float rift(vec2 p, float k, float off, float wide) {
      float away = core + off + .55 * (fbm(vec2(p.x * 1.15 + k, k)) - .5)
        + .30 * (fbm(vec2(p.x * 4.2, p.y * 2.) + k) - .5);
      return exp(-away * away / (wide * wide));
    }
    void main() {
      vec2 p = vPlace;
      core = p.y + .42 * (fbm(vec2(p.x * .55, 3.)) - .5); // 河心自己先弯一弯
      vec2 w = vec2(p.x * .8, p.y * 1.9) + .9
        * vec2(fbm(p * vec2(.9, 1.7) + 3.) - .5, fbm(p * vec2(.9, 1.7) + 11.) - .5);
      float puff = fbm(w * 1.7 + 20.), fine = fbm(w * 5.6 + 40.);
      float dark = max(rift(p, 7., .02, .105), .8 * rift(p, 19., -.16, .07))
        * smoothstep(.30, .62, fbm(w * 1.3 + 60.) + .12);
      float body = exp(-core * core * 5.2) + .34 * exp(-core * core * 1.25); // 当中一道亮的，外面一圈淡的
      float c = body * (.42 + 1.35 * smoothstep(.34, .76, puff)) * (.62 + .85 * fine);
      gl_FragColor = vec4(c * (1. - .80 * min(dark * 1.2, 1.)), 0., 0., 1.);
    }
  `,
    }),
  );
  renderer.setRenderTarget(target);
  quad.render(renderer);
  renderer.setRenderTarget(null);
  quad.material.dispose();
  quad.dispose();
  return target.texture;
}

const RIVER = /* glsl */ `
    uniform sampler2D uSky;
    uniform vec3 uLane[${KNOTS}];
    uniform vec2 uFoot;
    uniform float uPoured, uFlow, uPower, uChord, uMirror;
    const float START = .63; // 从银河图的哪儿开始用，挑好看的一段
    vec3 lane(float u) {
      float x = clamp(u, 0., 1.) * ${KNOTS - 1}.;
      int i = int(min(x, ${KNOTS - 2}.));
      return mix(uLane[i], uLane[i + 1], x - float(i));
    }
    // 顺着河走到几成、横着离河心几个半宽 → 水面上哪一点
    vec2 spot(float u, float v) {
      vec3 c = lane(u);
      vec2 along = normalize(lane(min(u + .02, 1.)).xy - lane(max(u - .02, 0.)).xy);
      return c.xy + vec2(-along.y, along.x) * v * c.z;
    }
    // 这一点对着银河图上哪儿。图用到头就照原路折回去，接得上，看不出来
    vec2 onSky(float u, float v) {
      return vec2(abs(fract((u - uFlow) * .38 + START) * 2. - 1.), v / 3.8 + .5);
    }
    // 这一段洒下来几秒了。一拍洒一段，每拍前半拍洒，后半拍歇
    float since(float u) {
      float beat = u * ${LIGHTS.length}.;
      return (uPoured - floor(beat) - fract(beat) * .45) * ${BEAT.toFixed(2)};
    }
    // 水面看着越斜越像镜子，越往脚边越透。画进倒影里的光要先补回来
    float glassy(vec2 p) {
      vec3 ray = normalize(vec3(p.x, 0., p.y) - cameraPosition);
      return .07 + .93 * pow(1. - abs(ray.y), 4.6);
    }
    // 最后一个和弦：一圈光从钟脚下荡开，扫过整条星河
    float swell(vec2 p) {
      float ring = (distance(p, uFoot) - uChord * 21.) / 7.;
      return step(0., uChord) * exp(-ring * ring) * exp(-uChord * .28);
    }
    float ends(float u) { // 两头是淡的
      return smoothstep(0., .05, u) * smoothstep(1., .92, u);
    }
  `;

// ---- 星云 ----

function strip() {
  const [steps, place, index] = [150, [], []];
  for (let i = 0; i <= steps; i++) {
    place.push(i / steps, -1.85, 0, i / steps, 1.85, 0);
    if (i) index.push(...[-2, -1, 0, -1, 1, 0].map(k => i * 2 + k));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(place), 3)); // [从远到近第几成, 横着几个半宽, 0]
  return g.setIndex(index);
}

const LOOK = {transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide};

function mistMaterial(uniforms) {
  return new ShaderMaterial({
    ...LOOK,
    uniforms,
    vertexShader: `
    ${COMMON}
    ${RIVER}
    varying vec2 vPlace, vWater;
    void main() {
      vPlace = position.xy;
      vWater = spot(position.x, position.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWater.x, .02, vWater.y, 1.);
      if (uMirror < .5) gl_Position = vec4(2., 2., 2., 1.); // 只画进倒影
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${RIVER}
    varying vec2 vPlace, vWater;
    void main() {
      float u = vPlace.x, age = since(u + .02 * (noise(vec2(vPlace.y * 4., u * 40.)) - .5));
      float v = vPlace.y / mix(.4, 1., 1. - exp(-max(age, 0.) * 1.6)); // 刚洒下来是窄窄一道，再往两边化开
      float thick = texture2D(uSky, onSky(u, v)).r * smoothstep(1.9, 1.5, abs(v));
      float shown = smoothstep(0., .8, age) * (1. + 1.4 * exp(-max(age, 0.) * 2.4))
        * (1. + 1.6 * swell(vWater));
      thick *= .45 + 1.1 * fbm(vec2(u - uFlow, v * .28) * 60.); // 近看还有一层细碎的颗粒
      vec3 c = mix(vec3(.12, .23, .60), vec3(.60, .70, 1.), smoothstep(.1, 1.4, thick)) * thick;
      gl_FragColor = vec4(c * shown * ends(u) * uPower * .115 / glassy(vWater), 1.);
    }
  `,
  });
}

// ---- 星星 ----

function scatter() {
  const next = random(76543);
  // 星星一直往这边流，又得一直是近处密。所以每颗星只在自己那一段里循环：从 from 冒出来，流到脚边，再回到 from。
  // 密度是 e^(CROWD·u) 的话，from 就得按 (1 - u)·e^(CROWD·u) 来挑，另有一小份从最远处出发
  const most = Math.exp(CROWD - 1) / CROWD;
  const from = () => {
    if (next() * (Math.exp(CROWD) - 1) < CROWD) return 0;
    for (;;) {
      const u = next();
      if (next() * most < (1 - u) * Math.exp(CROWD * u)) return u;
    }
  };
  const wide = () => (next() + next() + next() - 1.5) * 1.3; // 三个随机数加起来：中间多、两边少
  const fill = (size, get) => new BufferAttribute(Float32Array.from({length: STARS * size}, get), size);
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    fill(3, (_, i) => [from, wide, next][i % 3]()),
  ); // [从哪儿冒出来, 横着几个半宽, 开头走到哪了]
  g.setAttribute('aSeed', fill(4, next));
  return g;
}

function starMaterial(uniforms) {
  return new ShaderMaterial({
    ...LOOK,
    uniforms,
    vertexShader: `
    ${COMMON}
    ${RIVER}
    ${SLOPES}
    attribute vec4 aSeed;
    uniform float uScale;
    varying vec3 vTint;
    varying float vBig;
    // 一个方向落在画面哪儿
    vec2 onScreen(vec3 way) {
      vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * way, 1.);
      return p.xy / p.w;
    }
    void main() {
      float from = position.x, long_ = 1. - from; // 只在 from 到脚边这一段里循环
      float u = from + fract(position.z + uFlow / long_) * long_;
      float age = since(from + position.z * long_) - aSeed.x * .16;
      float thick = textureLod(uSky, onSky(u, position.y), 0.).r;
      float big = pow(aSeed.w, 420.), some = pow(aSeed.w, 34.);
      // 银河亮的地方星星才密；落在暗缝里的不要
      if (age < 0. || thick * sqrt(thick) + .05 + big < fract(aSeed.x * 57.) || uMirror > .5) {
        gl_Position = vec4(2., 2., 2., 1.);
        return;
      }
      float v = position.y * mix(.3, 1., 1. - exp(-age * 1.9)); // 落水以后往两边漾开
      vec2 p = spot(u, v) + .12 * vec2(sin(uTime * .5 + aSeed.y * 6.3), cos(uTime * .43 + aSeed.z * 6.3));
      vec3 at = vec3(p.x, .03, p.y), ray = at - cameraPosition;
      float dist = length(ray), rough;
      ray /= dist;
      vec2 ahead = normalize(ray.xz), s = breeze(p, ahead, .01, .05, rough) + rings(p);
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      // 水面斜了，倒影就偏。星星照着偏，和水里那层星云一起晃
      vec3 R = reflect(ray, normalize(vec3(-s.x, 1., -s.y)));
      gl_Position.xy -= (onScreen(vec3(R.x, -max(R.y, .004), R.z)) - onScreen(ray)) * .5 * gl_Position.w;
      float glint = 1. + clamp(dot(s, -ahead) * 60., -.6, 2.5); // 波面迎着人的一刹那亮一下
      float twinkle = .75 + .25 * sin(uTime * (.8 + 2.6 * aSeed.y) + aSeed.z * 40.);
      float power = (.15 + .42 * aSeed.w * aSeed.w + .9 * some + 2.8 * big) * glint * twinkle;
      power *= (1. + 3.2 * exp(-age * 2.6)) * (1. + 2.2 * swell(p)) * ends(u)
        * smoothstep(from - .001, from + .05, u) * uPower;
      power *= (1. - riverMist(ray, dist)) * mix(1., .55, smoothstep(60., 300., dist));
      vec3 cool = mix(vec3(.58, .74, 1.2), vec3(.95, .97, 1.05), aSeed.y);
      vTint = mix(cool, vec3(1.15, .92, .70), step(.91, aSeed.z)) * power;
      vBig = big;
      gl_PointSize = max(uScale * (.0016 + .0008 * some + .0052 * big)
        * clamp(pow(34. / dist, .3), .6, 1.3), 1.6);
    }
  `,
    fragmentShader: `
    varying vec3 vTint;
    varying float vBig;
    void main() {
      vec2 p = gl_PointCoord * 2. - 1.;
      float r2 = dot(p, p);
      float dot_ = exp(-r2 * mix(3., 30., vBig)) + .07 * exp(-r2 * 4.) * vBig;
      gl_FragColor = vec4(vTint * dot_ * smoothstep(1., .7, r2), 1.);
    }
  `,
  });
}
