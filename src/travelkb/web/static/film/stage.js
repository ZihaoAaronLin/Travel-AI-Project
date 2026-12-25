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
  WebGLRenderTarget,
  WebGLRenderer,
} from '../vendor/three.js';
import {HazePass} from './haze.js';
import {makeLamps} from './lamps.js';
import {paletteAt} from './palette.js';
import {makeSky} from './sky.js';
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
      vec2 off = c * (.0003 + uShake * .003) * (1. + r2 * 4.);
      vec3 x = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - off).b);
      x = aces(x * uExposure);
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
    uMist: value(0.004),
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
  const target = new WebGLRenderTarget(4, 4, {type: HalfFloatType, samples: 4});
  target.depthTexture = new DepthTexture(4, 4); // 体积雾要知道每个像素有多远
  const haze = new HazePass(shared, camera);
  const composer = new EffectComposer(renderer, target),
    bloom = new UnrealBloomPass(new Vector2(4, 4), 0.1, 0.8, 1.1),
    grade = new ShaderPass(GRADE);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(haze);
  composer.addPass(bloom);
  composer.addPass(grade);

  function resize(width, height, ratio) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    mirrors.forEach(mirror => mirror.resize(width * ratio, height * ratio));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    grade.uniforms.uAspect.value = width / height;
    shared.uScale.value = height * ratio;
  }
  const aspect = () => grade.uniforms.uAspect.value; // 窗口宽高比。作品集挪镜头时，相机自己的 aspect 会变，不能用

  // altitude：太阳高度（度）；heading：太阳在画面里的左右位置；clock：片子里走过的小时数。
  // 太阳照真实高度走；月亮是布景，天黑了就升起来，不按真的月相算
  function setSky(altitude, heading, clock) {
    paletteAt(altitude, look);
    sky.material.uniforms.uDim.value = 1;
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
