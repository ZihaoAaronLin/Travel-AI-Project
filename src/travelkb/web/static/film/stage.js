// 摄影棚：相机、渲染、辉光、调色。
import {
  Color,
  DepthTexture,
  EffectComposer,
  HalfFloatType,
  LinearSRGBColorSpace,
  NoToneMapping,
  PerspectiveCamera,
  RenderPass,
  Scene,
  ShaderPass,
  UnrealBloomPass,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
} from '../vendor/three.js';
import {FocusPass} from './focus.js';
import {HazePass} from './haze.js';
import {makeLamps} from './lamps.js';
import {paletteAt} from './palette.js';
import {RaysPass} from './rays.js';
import {makeSky} from './sky.js';
import {SmearPass} from './smear.js';
import {makeStars} from './stars.js';
import {makeWater} from './water.js';

// 最后一道调色。整体收住饱和度，暗部偏冷、亮部偏暖，高光慢慢化开，留一点点胶片颗粒
const GRADE = {
  uniforms: {
    tDiffuse: {value: null},
    uTime: {value: 0},
    uFade: {value: 0}, // 0 正常，1 全黑
    uShake: {value: 0}, // 撞上那一下，镜头边缘的色散
    uExposure: {value: 1},
    uAspect: {value: 1.7},
    uTint: {value: 1}, // 调色用几成。作品集里的卡片已经调过一遍，放大到满屏时要收回来
    uStep: {value: new Vector2()}, // 场景画得比屏幕细时，屏幕的一个像素里错开取四下，隔多远
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime, uFade, uShake, uExposure, uAspect, uTint;
    uniform vec2 uStep;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    vec3 aces(vec3 x) {
      return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
    }
    void main() {
      vec2 c = vUv - .5, q = c * vec2(uAspect, 1.) * .8;
      float r2 = dot(q, q);
      vec2 off = c * uShake * .003 * (1. + r2 * 4.);
      // 先压亮度，再取平均。反过来的话，一个特别亮的点会把旁边几个全带白，边又毛了
      vec3 x = vec3(0.);
      int taps = uStep.x > 0. ? 4 : 1;
      for (int i = 0; i < taps; i++) {
        vec2 at = vUv + (vec2(i & 1, i >> 1) - .5) * uStep;
        x += aces(uExposure * vec3(texture2D(tDiffuse, at + off).r, texture2D(tDiffuse, at).g,
          texture2D(tDiffuse, at - off).b));
      }
      x /= float(taps);
      float l = dot(x, vec3(.2126, .7152, .0722));
      vec3 y = mix(vec3(l), x, .8) * mix(vec3(.90, .97, 1.08), vec3(1.04, 1., .93),
        smoothstep(.02, .55, l));
      x = mix(x, y, uTint);
      x *= 1. - smoothstep(.20, 1.5, r2) * .58; // 四角压暗
      x = pow(x, vec3(1. / 2.2));
      x = mix(x, x * x * (3. - 2. * x), .22);
      x += (hash(vUv * 917. + fract(uTime) * 61.) - .5) * .014;
      gl_FragColor = vec4(x * (1. - uFade), 1.);
    }
  `,
};

// 辉光只要亮的地方。它的小图比场景粗好几倍，得把一格里的像素都看一遍，不然水面的碎光会一闪一闪
const BRIGHT = `
    uniform sampler2D tDiffuse;
    uniform float luminosityThreshold, smoothWidth;
    varying vec2 vUv;
    void main() {
      vec2 cell = 1. / vec2(textureSize(tDiffuse, 0)) * max(uFiner * .25, .5);
      vec4 sum = vec4(0.);
      for (int i = 0; i < 16; i++) {
        vec3 c = texture2D(tDiffuse, vUv + (vec2(i & 3, i >> 2) - 1.5) * cell).rgb;
        float v = dot(c, vec3(.2126, .7152, .0722));
        sum += vec4(c * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v), 1.) / (1.
          + v);
      }
      gl_FragColor = vec4(sum.rgb / sum.a, 1.);
    }
  `;

export function makeStage(canvas) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.autoClear = true;
  renderer.setClearColor(0, 1);
  const scene = new Scene(),
    camera = new PerspectiveCamera(50, 16 / 9, 0.3, 4200);
  const value = v => ({value: v});
  const shared = {
    uSunDir: value(new Vector3(0, 0.2, -1).normalize()),
    uKeyDir: value(new Vector3(0, 0.5, 0.8)),
    uSun: value(new Color()),
    uZenith: value(new Color()),
    uMid: value(new Color()),
    uHorizon: value(new Color()),
    uGlow: value(new Color()),
    uAmbient: value(new Color()),
    uFog: value(new Color()),
    uNight: value(0),
    uFogDensity: value(0.0021),
    uTime: value(0),
    uMirror: value(0),
    uScale: value(600),
    uLanternPos: value(new Vector3(0, -500, 0)),
    uLanternCol: value(new Color(0, 0, 0)),
    uMoonDir: value(new Vector3(0.21, 0.27, -0.94).normalize()),
    uMoonlight: value(new Color(0, 0, 0)),
    uPhase: value(0.5), // 月相：0 新月，0.5 满月。平时都是满月，翻月历时才变
    uGaze: value(0), // 抬头看天抬起来几成：天上多出细星和一道淡淡的银河
    uMist: value(0.004),
    uPole: value(new Vector4(0, 1, 0, 0)), // 满天的星绕哪根轴、转了多少。平时不转
    ...makeLamps(),
  };
  const sky = makeSky(shared),
    water = makeWater(shared),
    look = {},
    behind = new Vector3(-0.45, 0.62, 0.64); // 夜里照亮钟正面的那盏灯，在镜头身后
  const stars = makeStars(shared);
  const mirrors = [water.mirror];
  const PLACES = {
    river: {outdoors: true, haze: false, floor: water},
    hall: {outdoors: true, haze: false, floor: null},
  };
  scene.add(sky, water.mesh, stars.group);
  // 两张底片：场景永远画在 film 上，spare 只给后期倒一下手，不用多重采样也不用深度，省一半显存
  const film = new WebGLRenderTarget(4, 4, {type: HalfFloatType, samples: 4});
  film.depthTexture = new DepthTexture(4, 4); // 体积雾要知道每个像素有多远
  const spare = new WebGLRenderTarget(4, 4, {type: HalfFloatType, depthBuffer: false});
  const haze = new HazePass(shared, camera);
  const rays = new RaysPass();
  const smear = new SmearPass(camera, film.depthTexture);
  const focus = new FocusPass(camera, film.depthTexture);
  const composer = new EffectComposer(renderer, spare),
    bloom = new UnrealBloomPass(new Vector2(4, 4), 0.1, 0.8, 1.1),
    grade = new ShaderPass(GRADE);
  composer.renderTarget2 = film;
  bloom.highPassUniforms.uFiner = {value: 1};
  bloom.materialHighPassFilter.fragmentShader = `uniform float uFiner;${BRIGHT}`;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(haze);
  composer.addPass(rays);
  composer.addPass(smear);
  composer.addPass(focus);
  composer.addPass(bloom);
  composer.addPass(grade);

  // ratio：场景画多细，页面上一个点横竖各几个像素；screen：屏幕上一个点有几个真像素。
  // 场景可以比屏幕细，最后一道再缩回屏幕那么大。倒影、辉光、体积雾本来就是糊的，跟着屏幕走就够了
  function resize(width, height, ratio, screen = ratio) {
    const real = Math.min(ratio, screen);
    renderer.setPixelRatio(real);
    renderer.setSize(width, height, false);
    film.samples = ratio > screen ? 2 : 4; // 已经比屏幕细了，多重采样可以少一半
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    bloom.setSize(width, height); // 大小固定，光晕在哪台机器上都一样宽
    bloom.highPassUniforms.uFiner.value = ratio * 2;
    haze.setSize(width * Math.min(real, 1.75), height * Math.min(real, 1.75));
    rays.setSize(width, height);
    focus.setSize(width, height);
    mirrors.forEach(mirror => mirror.resize(width * real, height * real));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    grade.uniforms.uAspect.value = width / height;
    grade.uniforms.uStep.value.set(1 / width, 1 / height).multiplyScalar((1 - real / ratio) / real);
    shared.uScale.value = height * ratio;
  }
  const aspect = () => grade.uniforms.uAspect.value; // 窗口宽高比。作品集挪镜头时，相机自己的 aspect 会变，不能用

  // altitude：太阳高度（度）；heading：太阳在画面里的左右位置；clock：片子里走过的小时数。
  // 太阳照真实高度走；月亮是布景，天黑了就升起来，不按真的月相算
  function setSky(altitude, heading, clock) {
    paletteAt(altitude, look);
    sky.material.uniforms.uDim.value = sky.material.uniforms.uTwin.value = 1;
    water.silver.value = 1e6; // 水上的月光默认整条都在
    water.near.value = 0;
    shared.uPhase.value = 0.5;
    shared.uGaze.value = 0;
    shared.uPole.value.w = 0;
    rays.enabled = smear.enabled = focus.enabled = false;
    for (const name of ['sun', 'zenith', 'mid', 'horizon', 'glow', 'ambient', 'fog'])
      shared[`u${name[0].toUpperCase()}${name.slice(1)}`].value.copy(look[name]);
    shared.uNight.value = look.night;
    shared.uFogDensity.value = 0.0015 - 0.0004 * look.night; // 远处一层比一层淡
    shared.uMist.value = 0.0042 + 0.0018 * look.night;
    const risen = Math.min(1, Math.max(0, (-altitude - 5) / 8));
    shared.uMoonlight.value.setRGB(0.8, 0.88, 1).multiplyScalar(risen);
    shared.uMoonDir.value.set(0.21, 0.13 + 0.15 * risen, -0.95).normalize();
    grade.uniforms.uExposure.value = 0.6 + 0.4 * look.night;
    grade.uniforms.uTint.value = 1;
    bloom.strength = 0.07 + 0.06 * look.night; // 辉光只留一点，亮的地方自己亮
    water.material.uniforms.uDeep.value = look.deep;
    sky.material.uniforms.uCloudLit.value = look.cloudLit;
    sky.material.uniforms.uCloudDark.value = look.cloudDark;
    sky.material.uniforms.uClock.value = clock;
    stars.drift.uClock.value = clock;
    // 画面里的太阳压低一半，不然中午的太阳就在镜头外面了。颜色仍按真实高度来
    const up = Math.max(-0.32, Math.sin((altitude * Math.PI) / 180) * 0.55),
      flat = Math.sqrt(1 - up * up);
    shared.uSunDir.value.set(Math.sin(heading) * flat, up, -Math.cos(heading) * flat);
    // 太阳落下去以后，慢慢换成身后那盏灯
    shared.uKeyDir.value
      .copy(shared.uSunDir.value)
      .lerp(behind, Math.min(1, Math.max(0, (2 - altitude) / 8)))
      .normalize();
  }
  // place：这一幕在哪。outdoors 有没有天和星星，floor 会反光的那一面，haze 有没有体积雾
  let before = 0;
  function render(time, place = PLACES.river) {
    const dt = Math.min(Math.max(time - before, 0), 0.1);
    before = time;
    shared.uTime.value = time;
    grade.uniforms.uTime.value = time;
    camera.updateMatrixWorld();
    sky.visible = stars.group.visible = place.outdoors;
    haze.enabled = place.haze;
    water.mesh.visible = place.floor === water;
    if (water.mesh.visible) water.ready(renderer, camera, dt, shared.uScale.value);
    place.floor?.mirror.reflect(renderer, scene, camera, [place.floor.mesh]);
    composer.readBuffer = film; // 上一帧倒过手，换回来
    composer.writeBuffer = spare;
    composer.render();
  }
  // 鼠标在屏幕上从 a 划到 b（都是 -1 到 1，y 朝下）：换算成从水面哪儿划到哪儿，沿路轻轻按几下
  const ray = new Vector3();
  function touchedAt({x, y}) {
    ray.set(x, -y, 0.5).unproject(camera).sub(camera.position).normalize();
    const far = -camera.position.y / ray.y;
    return ray.y < -0.03 && far < 100 ? {x: camera.position.x + ray.x * far, z: camera.position.z + ray.z * far, far} : null; // prettier-ignore
  }
  function stroke(a, b) {
    if (a.x === b.x && a.y === b.y) return;
    const [from, to] = [touchedAt(a), touchedAt(b)];
    if (!from || !to) return;
    const long = Math.hypot(to.x - from.x, to.z - from.z);
    if (long > 40) return; // 一下跳得太远，是手抬起来又放下
    const wide = 0.42 + to.far * 0.01;
    const times = Math.min(4, Math.ceil(long / (wide * 0.9)));
    const push = 0.034 * Math.min(1, long / times / wide); // 挨得越近，每下越轻，叠起来还是一样深
    for (let i = 1; i <= times; i++) {
      const u = i / times;
      water.drop(from.x + (to.x - from.x) * u, from.z + (to.z - from.z) * u, wide, push);
    }
  }
  // 屋里那块地板的倒影，和河面的一起跟着窗口改大小
  function addMirror(mirror) {
    mirrors.push(mirror);
    mirror.resize(shared.uScale.value * aspect(), shared.uScale.value);
  }

  return {
    renderer,
    places: PLACES,
    haze,
    rays,
    smear,
    focus,
    addMirror,
    stroke,
    scene,
    camera,
    shared,
    sky,
    water,
    stars,
    bloom,
    grade: grade.uniforms,
    look,
    aspect,
    resize,
    setSky,
    render,
  };
}
