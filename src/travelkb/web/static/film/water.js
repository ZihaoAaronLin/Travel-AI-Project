// 江面。清风徐来，水波不兴：大半是一面镜子，风过的地方才起细纹，鼠标划过会漾开一圈一圈。
// 先把镜头翻到水底下拍一张倒影（mirror.js），再看每一点水面斜多少，去倒影里偏一点取颜色。
import {Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4} from '../vendor/three.js';
import {random} from './crowd.js';
import {COMMON} from './glsl.js';
import {makeMirror} from './mirror.js';
import {makeRipples} from './ripples.js';

const WAVES = 20;
const WIND = 0.7; // 风往哪边吹（弧度）
const SLOW = 0.55; // 钟有三十米高，水慢一点才配得上
const SLOPE = 0.0075; // 每道波最陡多少。很小，才叫「不兴」

// 水面这一点往哪边斜、斜多少。洒在水上的星河也用它，星星才跟着同一片水波晃
export const SLOPES = /* glsl */ `
    uniform vec4 uWaves[${WAVES}];
    uniform sampler2D uRipples;
    uniform vec3 uPatch;
    // 风吹出来的细纹。
    // 一个像素里挤了好几道的波看不清，不画，折算进 rough（有多粗糙），远处的水才不会闪
    vec2 breeze(vec2 p, vec2 ahead, float wide, float deep, out float rough) {
      vec2 sum = vec2(0.);
      rough = 0.;
      for (int i = 0; i < ${WAVES}; i++) {
        vec4 w = uWaves[i];
        float k = length(w.xy);
        vec2 way = w.xy / k;
        float across = k * wide, along = abs(dot(way, ahead)) * k * deep;
        float seen = exp(-(across * across + along * along) * .12);
        sum += way * cos(dot(w.xy, p) - w.z * uTime + w.w) * seen;
        rough += 1. - seen * seen;
      }
      vec2 wind = vec2(${Math.cos(WIND).toFixed(4)}, ${Math.sin(WIND).toFixed(4)});
      float gust = noise(p * .014 - wind * uTime * .05) * .65 + noise(p * .043 - wind * uTime * .09) * .35;
      // 风一阵一阵的，一片皱一片平。再大，月光就碎成一块块的了
      float strong = ${SLOPE.toFixed(4)} * mix(.18, .58, smoothstep(.38, .74, gust));
      rough = rough * strong * strong * .5 + 1e-5;
      return sum * strong;
    }
    // 鼠标、河灯、钟荡开的圈
    vec2 rings(vec2 p) {
      vec2 at = (p - uPatch.xy) / uPatch.z + .5,
        edge = smoothstep(0., .1, at) * smoothstep(0., .1, 1. - at);
      if (edge.x * edge.y <= 0.) return vec2(0.);
      const vec2 e = vec2(1. / 512., 0.);
      vec2 d = vec2(texture2D(uRipples, at + e.xy).x - texture2D(uRipples, at - e.xy).x,
        texture2D(uRipples, at + e.yx).x - texture2D(uRipples, at - e.yx).x);
      return d * 256. / uPatch.z * edge.x * edge.y;
    }
  `;

export function makeWater(shared) {
  const mirror = makeMirror(shared, {sharp: 1});
  const ripples = makeRipples();
  const own = {
    uDeep: {value: null}, // 水底的颜色
    uReflection: {value: mirror.texture},
    uInverse: {value: new Matrix4()}, // 屏幕上一点 → 世界里哪个方向
    uForward: {value: new Matrix4()}, // 反过来
    uScreen: {value: new Vector2(1, 1)}, // 画面有多少像素
    uPixel: {value: 0.001}, // 一米远处，一个像素有多宽
    uWaves: {value: breeze()},
    uSilver: {value: 1e6}, // 离镜头这么多米以外，月光那道碎银让给星河
    uNear: {value: 0}, // 离镜头这么多米以内，月光和倒影淡下去，好放字。0 就是不淡
  };
  const material = waterMaterial({...shared, ...own, ...ripples.shared});
  const mesh = new Mesh(new PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;

  // 每一帧画之前：河面跟着镜头走，涟漪往前算一步
  function ready(renderer, camera, dt, height) {
    mesh.position.set(camera.position.x, 0, camera.position.z);
    own.uInverse.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    own.uForward.value.copy(own.uInverse.value).invert();
    own.uScreen.value.set(height * camera.aspect, height);
    own.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
    const {elements: e} = camera.matrixWorld; // 第三列是镜头背对的方向：往前走 46 米，就是眼前那块水面
    const flat = Math.hypot(e[8], e[10]) || 1;
    ripples.step(
      renderer,
      dt,
      camera.position.x - (e[8] / flat) * 46,
      camera.position.z - (e[10] / flat) * 46,
    );
  }
  const waves = {uWaves: own.uWaves, ...ripples.shared};
  return {mesh, mirror, material, ready, waves, silver: own.uSilver, near: own.uNear, drop: ripples.drop};
}

// 二十道波叠在一起，方向在风的两边散开。深水里长波跑得快、短波跑得慢，照这个规矩算，看着就像真水
function breeze() {
  const next = random(1082);
  return Array.from({length: WAVES}, (_, i) => {
    const k = (Math.PI * 2) / (0.55 * 1.18 ** i); // 波长从半米到十三米
    const angle = WIND + (next() + next() - 1) * 1.2;
    return new Vector4(
      Math.cos(angle) * k,
      Math.sin(angle) * k,
      Math.sqrt(9.8 * k) * SLOW,
      next() * Math.PI * 2,
    );
  });
}

function waterMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: `
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform sampler2D uReflection;
    uniform mat4 uInverse, uForward;
    uniform vec2 uScreen;
    uniform vec3 uDeep;
    uniform float uPixel, uSilver, uNear;

    ${SLOPES}
    // 碎银：一闪一闪的小光点。远近看着差不多大，所以按距离挑粗细
    float shimmer(vec2 p, float size) {
      float level = log2(size), a = floor(level), sum = 0.;
      for (int i = 0; i < 2; i++) {
        vec2 q = p * exp2(-a - float(i));
        float dots = noise(q + uTime * vec2(.55, .2)) * noise(q * 1.37 - uTime * vec2(.35, .5) + 7.);
        sum += smoothstep(.20, .62, dots) * (i == 0 ? 1. - level + a : level - a);
      }
      return sum;
    }
    // 一盏灯（月亮、太阳、河灯）照在水上：只有斜得刚好的那一小片，才把光弹进眼睛。
    // 顺着视线散得开、横着散得窄，所以是长长一道，不是一个圆
    float path(vec3 toLight, vec3 ray, vec2 s, vec2 ahead, float long_, float wide) {
      vec3 H = normalize(toLight - ray);
      vec2 miss = -H.xz / max(H.y, .02) - s;
      float a = dot(miss, ahead), b = dot(miss, vec2(-ahead.y, ahead.x));
      return exp(-a * a / long_ - b * b / wide);
    }
    void main() {
      // 每个像素自己算视线落在水上哪一点。河面太大，靠三角形的三个角推算会差出好几个像素，倒影就一跳一跳的
      vec2 at = gl_FragCoord.xy / uScreen;
      vec4 far = uInverse * vec4(at * 2. - 1., 1., 1.);
      vec3 ray = normalize(far.xyz / far.w - cameraPosition);
      float dist = cameraPosition.y / max(-ray.y, 1e-4);
      vec2 p = cameraPosition.xz + ray.xz * dist, ahead = normalize(ray.xz);
      float wide = dist * uPixel, deep = wide / max(-ray.y, .012); // 一个像素横着、竖着各盖住几米

      float rough;
      vec2 ring = rings(p), fine = breeze(p, ahead, wide, deep, rough), s = fine + ring;
      vec3 N = normalize(vec3(-s.x, 1., -s.y)), R = reflect(ray, N);
      // 反射出去的方向落在倒影图的哪一点。近处的东西其实偏得没这么多，所以打个折
      vec4 to = uForward * vec4(R.x, -max(R.y, .004), R.z, 0.);
      vec2 still = vec2(at.x, 1. - at.y), uv = mix(still, vec2(to.x, -to.y) / to.w * .5 + .5, .5);
      float spread = sqrt(rough) * .42 / (uPixel * uScreen.y), jitter = hash(gl_FragCoord.xy) - .5;
      vec3 mirrored = vec3(0.);
      for (int i = -2; i <= 2; i++) {
        vec2 q = uv + vec2(0., (float(i) + jitter) * spread * .7);
        mirrored += texture2D(uReflection, clamp(q, .002, .998)).rgb
          * (i == 0 ? .3 : abs(i) == 1 ? .22 : .13);
      }
      float calm = uNear > 0. ? smoothstep(uNear * .5, uNear * 1.7, dist) : 1.;
      mirrored *= mix(.14, 1., calm);
      float fres = .07 + .93 * pow(clamp(1. + ray.y, 0., 1.), 4.6);
      vec3 c = mix(uDeep + uAmbient * .05, mirrored, fres);

      float spark = shimmer(p, 4. * sqrt(wide * deep));
      float silver = path(uMoonDir, ray, fine * 2. + ring, ahead, .021, .0024);
      silver *= mix(1., .13, smoothstep(uSilver * .7, uSilver * 1.25, dist));
      silver *= mix(.10, 1., calm);
      c += uMoonlight * silver * (.10 + 1.15 * spark) * smoothstep(.0, .05, -ray.y);
      c += uMoonlight * .8 * max(dot(ring, -ahead), 0.); // 圈上朝着月亮的那一面亮一点，看得见它荡开
      float gold = path(uSunDir, ray, fine * 2. + ring, ahead, .010, .0016);
      c += uSun * gold * (.25 + 1.5 * spark) * smoothstep(-.02, .05, uSunDir.y);
      vec3 L = uLanternPos - vec3(p.x, 0., p.y);
      c += uLanternCol * path(normalize(L), ray, fine * 2. + ring, ahead, .012, .0020) * (.35 + spark)
        * 2. / (1. + dot(L, L) * .0012);
      gl_FragColor = vec4(withFog(c, dist * .9, ray), 1.);
    }
  `,
  });
}
