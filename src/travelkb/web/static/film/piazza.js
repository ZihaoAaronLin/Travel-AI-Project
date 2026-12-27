// 柱廊那一幕。照贝尼尼圣彼得广场的样子，左右两臂立在月下的多瑙河上，中间望出去是链子桥和月亮。
// 走到圆心那块圆盘上，四排柱子一下子收成一排。每一站占一个柱间：进得去的亮着灯，一眼望穿；
// 进不去的，柱子错出来把它堵死，灯是黑的。柱子立在哪儿见 colonnade.js，石头见 travertine.js。
import {BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, ShaderMaterial, Vector3} from '../vendor/three.js'; // prettier-ignore
import {makeBanks} from './banks.js';
import {Carving, circle, square} from './carve.js';
import {columns, plan} from './colonnade.js';
import {random} from './crowd.js';
import {COMMON} from './glsl.js';
import {carveSaints} from './saints.js';
import {makeTravertine} from './travertine.js';
import {clamp, mix, ramp, smooth} from './track.js';

const LENS = 40; // 镜头视角（度）
const CLOSE = 33; // 正对着一站时，凑近一点
const HORIZON = 0.115; // 镜头端平，画框往上移几成：柱子才根根笔直，天也留得多
const EYE = 2.05; // 站在圆盘上，眼睛离水面几米
const FLOOR = 0.8; // 廊子的地面高出水面几米
const TALL = 12.6; // 柱子连柱础、柱头多高
const TOP = FLOOR + TALL;
const FACE = 59; // 檐部朝里的那一面离圆心几米
const BRIDGE = -980; // 桥有多远
const MOON = 0.262; // 月亮多高（弧度）
const WALK = 5.2; // 从高处走到圆心要几秒

export function makePiazza(stage) {
  const {scene, camera, shared} = stage;
  const root = new Group();
  const stone = makeTravertine(shared);
  const banks = makeBanks(shared, [{city: 'Budapest', from: 330, to: -1080}], [BRIDGE]);
  // 说不准的那几间：柱间漫着一层雾，灯在雾里，看不到后面
  const veil = new Mesh(new BufferGeometry(), veilMaterial(shared));
  root.add(banks, new Mesh(disc(), stone.material), veil);
  root.visible = false;
  scene.add(root);

  let made = plan([]);
  let built = null; // 柱子、檐部、栏杆、圣人像。站再怎么换，柱廊还是那座柱廊；站多到装不下，才重搭一座密一点的
  let saints = null;
  const column = sides => new Carving().turn(SHAFT, circle(sides), shade).block(0, 0, 0, 2.72, 0.3, 2.72).block(0, 12.42, 0, 2.4, 0.18, 2.4).geometry(); // prettier-ignore
  // 最里面一排看得最清楚，凿细一点；后面三排藏着或者在暗处，粗一点就够
  const shapes = {round: column(40), rough: column(18), pier: new Carving().turn(PIER, square, shade).geometry(), post: new Carving().turn(POST, circle(12)).geometry()}; // prettier-ignore
  const row = (shape, count) => Object.assign(new InstancedMesh(shape, stone.material, count), {frustumCulled: false}); // prettier-ignore

  function load(stops) {
    const old = made.bay;
    made = plan(stops);
    if (!built || old !== made.bay) build();
    veil.geometry.dispose();
    veil.geometry = veils(made);
  }
  function build() {
    if (built) {
      root.remove(built.group);
      built.rail.geometry.dispose();
    }
    saints ??= carveSaints();
    const all = columns(made, []);
    const some = kind => row(shapes[kind], all.filter(one => shapeOf(one) === kind).length);
    built = {round: some('round'), rough: some('rough'), pier: some('pier'), rail: new Mesh(crown(made), stone.material)}; // prettier-ignore
    built.group = new Group();
    built.group.add(built.round, built.rough, built.pier, built.rail);
    built.group.add(posts(made, shapes.post, row), ...crowd(made, saints, row));
    root.add(built.group);
  }

  const [size, matrix] = [new Vector3(), new Matrix4()];
  function stand(order) {
    const next = {round: 0, rough: 0, pier: 0};
    for (const one of columns(made, order)) {
      const {angle, x, z, r} = one;
      const kind = shapeOf(one);
      matrix
        .makeRotationY(-angle)
        .scale(size.set(r, 1, r))
        .setPosition(x, FLOOR, z);
      built[kind].setMatrixAt(next[kind]++, matrix);
    }
    for (const kind in next) built[kind].instanceMatrix.needsUpdate = true;
  }

  // t：走进来第几秒；order：每一站的柱子归位了几成；power：每一站的灯亮几成；cold：有几成冷光；
  // turn：转头看哪边；near：凑近看几成；aside：离圆心偏了几米
  function show(t, {order, power, cold = power.map(() => 0), turn = 0, near = 0, aside = 0}) {
    root.visible = true;
    stage.setSky(-15.5, -0.4, t * 0.012);
    shared.uMoonDir.value.set(0, Math.sin(MOON), -Math.cos(MOON));
    shared.uMist.value = 0.0032;
    shared.uGaze.value = 0.55; // 天上多撒一层细星
    stage.grade.uFade.value = 1 - smooth(ramp(t, 0, 1.2));
    stage.grade.uShake.value = 0;
    stage.grade.uExposure.value = 1.2;
    stand(order);
    stone.light(made, power, cold);
    veil.material.uniforms.uPower.value = Math.max(
      0,
      ...power.filter((_, i) => made.bays[i].kind === 'mist'),
    );
    shared.uLanternCol.value.setRGB(0, 0, 0); // 别的幕里的河灯、碎银，都不在这儿
    stage.stars.show(false);
    stage.water.near.value = 15; // 脚跟前的水静下来，字才看得清
    walk(t, turn, near, aside);
  }

  const [spot, look] = [new Vector3(), new Vector3()];
  function walk(t, turn, close, aside) {
    const u = smooth(ramp(t, 0, WALK));
    const near = 1 - (1 - u) ** 1.5; // 最后几米放慢，看着它收拢
    camera.fov = mix(52, mix(LENS, CLOSE, close), near);
    camera.up.set(0, 1, 0);
    // 先在正中的高处看见两臂抱过来，再偏到一边绕下去：横着走，柱子才散得开、收得拢
    spot.set(15 * Math.sin(near * Math.PI) * (1 - near) ** 0.25, mix(46, 0, near ** 0.8) + EYE, mix(122, 0, near)); // prettier-ignore
    camera.position.copy(spot).add(look.set(Math.cos(turn) * aside, 0, Math.sin(turn) * aside));
    // 眼睛盯着第一排的同一个地方：人偏开几步，第一排不动，后面三排从它背后散出来
    camera.lookAt(look.set(Math.sin(turn) * 60, mix(2, EYE, near), -Math.cos(turn) * 60));
    const height = 1000;
    camera.setViewOffset(height * stage.aspect(), height, 0, -HORIZON * near * height, height * stage.aspect(), height); // prettier-ignore
  }

  // 每一站的门口在屏幕上哪儿，都是 0 到 1。seen：在不在镜头前面
  function places() {
    camera.updateMatrixWorld();
    return made.bays.map(({at}) => {
      spot.set(Math.sin(at) * 55.4, 0, -Math.cos(at) * 55.4).project(camera);
      return {x: (spot.x + 1) / 2, y: (1 - spot.y) / 2, seen: spot.z < 1 && Math.abs(spot.x) < 1.1};
    });
  }

  function hide() {
    if (root.visible) camera.clearViewOffset();
    root.visible = false;
  }
  return {load, show, hide, places, plan: () => made, place: stage.places.river, WALK};
}

// ---- 柱子。半径是几倍，高从廊子的地面算 ----

const shapeOf = ({end, row}) => (end ? 'pier' : row ? 'rough' : 'round');

const shade = y => 1 - 0.55 * smooth(ramp(y, 9.5, 12.6)) - 0.25 * smooth(ramp(y, 0.7, 0)); // 越往上越照不到天光
const TORUS = [[1.2, 0.3], [1.31, 0.33], [1.36, 0.42], [1.36, 0.5], [1.31, 0.59], [1.2, 0.62]]; // prettier-ignore
const SHAFT = [
  TORUS,
  [[1.2, 0.62], [1.2, 0.69]],
  [[1.17, 0.69], [1.06, 0.77], [1.005, 0.9], ...swell(0.9, 11.7), [0.83, 11.7]],
  [[0.83, 11.7], [0.91, 11.73], [0.935, 11.8], [0.91, 11.87], [0.83, 11.9]],
  [[0.83, 11.9], [0.83, 12.12]],
  [[0.89, 12.12], [0.89, 12.18]],
  [[0.92, 12.18], [1.02, 12.24], [1.1, 12.32], [1.14, 12.42]],
]; // prettier-ignore
// 收分：下面三分之一几乎一样粗，往上才慢慢收，看着才挺
function swell(from, to) {
  return Array.from({length: 11}, (_, i) => {
    const u = (i + 1) / 12;
    return [1.005 - 0.175 * clamp((u - 0.2) / 0.8) ** 1.7, mix(from, to, u)];
  });
}
// 两臂的头尾是方墩子
const PIER = [
  [[1.42, 0], [1.42, 0.3]],
  [[1.42, 0.3], [1.3, 0.36], [1.24, 0.5]],
  [[1.24, 0.5], [1.24, 0.62], [1.12, 0.7]],
  [[1.1, 0.7], [1.1, 11.72]],
  [[1.16, 11.72], [1.16, 11.88]],
  [[1.1, 11.88], [1.1, 12.12]],
  [[1.12, 12.12], [1.24, 12.26], [1.3, 12.42]],
  [[1.36, 12.42], [1.36, 12.6]],
]; // prettier-ignore

// ---- 檐部：横梁、光板、挑出来的檐口、栏杆的底座和扶手 ----

const EAVES = [
  [[81.6, TOP], [79, TOP]],
  [[79, TOP], [79, TOP + 0.75]],
  [[79, TOP + 0.75], [61.4, TOP + 0.75]], // 天花
  [[61.4, TOP + 0.75], [61.4, TOP]],
  [[61.4, TOP], [FACE + 0.1, TOP]],
  [[FACE + 0.1, TOP], [FACE + 0.1, TOP + 0.38]],
  [[FACE + 0.02, TOP + 0.38], [FACE + 0.02, TOP + 0.84]],
  [[FACE + 0.02, TOP + 0.84], [FACE - 0.08, TOP + 0.9], [FACE - 0.14, TOP + 0.98]],
  [[FACE - 0.14, TOP + 0.98], [FACE + 0.06, TOP + 1.0]],
  [[FACE + 0.06, TOP + 1.0], [FACE + 0.06, TOP + 1.88]], // 光板
  [[FACE + 0.06, TOP + 1.88], [FACE - 0.08, TOP + 1.96], [FACE - 0.14, TOP + 2.06]],
  [[FACE - 0.14, TOP + 2.06], [FACE - 0.14, TOP + 2.3]],
  [[FACE - 0.14, TOP + 2.3], [FACE - 0.9, TOP + 2.34]],
  [[FACE - 0.9, TOP + 2.34], [FACE - 0.9, TOP + 2.56]],
  [[FACE - 0.9, TOP + 2.56], [FACE - 0.96, TOP + 2.62], [FACE - 1.12, TOP + 2.74], [FACE - 1.16, TOP + 2.82]],
  [[FACE - 1.16, TOP + 2.82], [FACE + 0.02, TOP + 2.9]],
  [[FACE + 0.02, TOP + 2.9], [FACE + 0.02, TOP + 3.12]],
  [[FACE + 0.02, TOP + 3.12], [FACE + 1, TOP + 3.12]],
  [[FACE + 1, TOP + 3.12], [70, TOP + 4.6]], // 屋顶，从高处才看得见
  [[70, TOP + 4.6], [81, TOP + 3.1]],
  [[81, TOP + 3.1], [82.8, TOP + 2.82]],
  [[82.8, TOP + 2.82], [82.6, TOP + 2.3]],
  [[82.6, TOP + 2.3], [81.6, TOP + 2.2]],
  [[81.6, TOP + 2.2], [81.6, TOP]],
]; // prettier-ignore
const RAIL = TOP + 3.12 + 0.78; // 扶手的底有多高
const HANDRAIL = [
  [[FACE + 0.75, RAIL], [FACE + 0.1, RAIL]],
  [[FACE + 0.1, RAIL], [FACE + 0.1, RAIL + 0.06], [FACE + 0.02, RAIL + 0.16]],
  [[FACE + 0.02, RAIL + 0.16], [FACE + 0.02, RAIL + 0.24]],
  [[FACE + 0.02, RAIL + 0.24], [FACE + 0.8, RAIL + 0.24]],
]; // prettier-ignore
const STEPS = [
  ...[0, 1, 2, 3].flatMap(i => [
    [[55.6 + i * 0.45, i ? i * 0.2 : -2], [55.6 + i * 0.45, (i + 1) * 0.2]],
    [[55.6 + i * 0.45, (i + 1) * 0.2], [i < 3 ? 56.05 + i * 0.45 : 84, (i + 1) * 0.2]],
  ]),
  [[84, FLOOR], [84, -2]],
]; // prettier-ignore

function crown({lines, bay}) {
  const c = new Carving();
  for (const side of [-1, 1]) {
    const own = lines.filter(line => line.side === side).map(({at}) => at);
    const [a, b] = [Math.min(...own) - bay * 0.32, Math.max(...own) + bay * 0.32];
    const steps = 132;
    c.sweep(EAVES, a, b, steps)
      .sweep(HANDRAIL, a, b, steps)
      .sweep(STEPS, a - 0.012, b + 0.012, steps);
    const outline = EAVES.map(piece => piece[0]);
    c.cap(outline, a, -1).cap(outline, b, 1);
    const plinth = STEPS.map(piece => piece[0]);
    c.cap(plinth, a - 0.012, -1).cap(plinth, b + 0.012, 1);
    dentils(c, a, b);
  }
  for (const {at} of lines) pedestal(c, at);
  return c.geometry();
}
// 檐口底下一排小方块
function dentils(c, a, b) {
  const count = Math.round(((b - a) * FACE) / 0.46);
  for (let i = 0; i < count; i++) {
    const t = a + ((b - a) * (i + 0.5)) / count;
    const wide = 0.13 / FACE;
    c.sweep([[[FACE - 0.14, TOP + 2.08], [FACE - 0.32, TOP + 2.08]], [[FACE - 0.32, TOP + 2.08], [FACE - 0.32, TOP + 2.29]]], t - wide, t + wide, 1); // prettier-ignore
    c.cap([[FACE - 0.14, TOP + 2.08], [FACE - 0.32, TOP + 2.08], [FACE - 0.32, TOP + 2.29], [FACE - 0.14, TOP + 2.29]], t - wide, -1); // prettier-ignore
    c.cap([[FACE - 0.14, TOP + 2.08], [FACE - 0.32, TOP + 2.08], [FACE - 0.32, TOP + 2.29], [FACE - 0.14, TOP + 2.29]], t + wide, 1); // prettier-ignore
  }
}
// 每根柱子的正上方，栏杆里有一个方墩，圣人像站在上面
const PEDESTAL = [
  [[FACE - 0.12, TOP + 3.12], [FACE - 0.12, TOP + 3.3]],
  [[FACE - 0.06, TOP + 3.3], [FACE - 0.06, RAIL + 0.04]],
  [[FACE - 0.06, RAIL + 0.04], [FACE - 0.18, RAIL + 0.14]],
  [[FACE - 0.18, RAIL + 0.14], [FACE - 0.18, RAIL + 0.3]],
  [[FACE - 0.18, RAIL + 0.3], [FACE + 1, RAIL + 0.3]],
]; // prettier-ignore
function pedestal(c, at) {
  const wide = 0.62 / FACE;
  c.sweep(PEDESTAL, at - wide, at + wide, 2);
  const outline = [[FACE + 1, TOP + 3.12], ...PEDESTAL.map(piece => piece[0]), [FACE + 1, RAIL + 0.3]];
  c.cap(outline, at - wide, -1).cap(outline, at + wide, 1);
}

// 栏杆柱：两头细、肚子鼓
const POST = [
  [[0.105, 0], [0.105, 0.07]],
  [[0.07, 0.07], [0.075, 0.1], [0.115, 0.24], [0.12, 0.31], [0.1, 0.42], [0.062, 0.56], [0.055, 0.64]],
  [[0.09, 0.64], [0.09, 0.69]],
  [[0.105, 0.69], [0.105, 0.78]],
]; // prettier-ignore
function posts({lines, bay}, shape, row) {
  const each = Math.max(2, Math.round((bay * FACE - 1.3) / 0.5));
  const inner = lines.filter(({at, side}) => lines.some(one => one.side === side && one.at > at + bay / 2));
  const mesh = row(shape, inner.length * each);
  const matrix = new Matrix4();
  inner.forEach(({at}, k) => {
    for (let i = 0; i < each; i++) {
      const from = at + 0.75 / FACE;
      const t = from + ((bay - 1.5 / FACE) * (i + 0.5)) / each;
      matrix.makeRotationY(-t).setPosition(Math.sin(t) * (FACE + 0.42), TOP + 3.12, -Math.cos(t) * (FACE + 0.42)); // prettier-ignore
      mesh.setMatrixAt(k * each + i, matrix);
    }
  });
  return mesh;
}

// 每个方墩上站一尊圣人像，一共六种姿势，挨着的不重样，各自朝不同的方向侧一点
function crowd({lines}, shapes, row) {
  const next = random(140);
  const own = lines.map((_, i) => (i * 5 + Math.floor(next() * 2)) % shapes.length);
  return shapes.map((shape, kind) => {
    const mine = lines.filter((_, i) => own[i] === kind);
    const mesh = row(shape, mine.length);
    const matrix = new Matrix4();
    mine.forEach(({at}, i) => {
      matrix.makeRotationY(-at + (next() - 0.5) * 0.9);
      matrix.setPosition(Math.sin(at) * (FACE + 0.42), RAIL + 0.3, -Math.cos(at) * (FACE + 0.42));
      mesh.setMatrixAt(i, matrix);
    });
    return mesh;
  });
}

// ---- 圆心：水面上三级圆台 ----

function disc() {
  const ring = (r, y0, y1) => [[[r, y0], [r, y1]], [[r, y1], [0, y1]]]; // prettier-ignore
  return new Carving().turn([...ring(3.6, -2, 0.1), ...ring(2.9, 0.1, 0.2), ...ring(2.2, 0.2, 0.3)], circle(72)).geometry(); // prettier-ignore
}

// ---- 雾：在第一排和第二排柱子之间挂三层，一层比一层远 ----

function veils({bays, bay}) {
  const c = new Carving();
  for (const {at} of bays.filter(({kind}) => kind === 'mist'))
    for (const far of [61.4, 63, 64.4]) c.sweep([[[far, FLOOR], [far, TOP - 0.4]]], at - bay * 0.5, at + bay * 0.5, 6); // prettier-ignore
  return c.geometry();
}
function veilMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {...shared, uPower: {value: 0}},
    transparent: true,
    depthWrite: false,
    vertexShader: `
    varying vec3 vWorld;
    void main() {
      vWorld = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform float uPower, uMirror;
    varying vec3 vWorld;
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      float r = length(vWorld.xz);
      vec2 p = vec2(atan(vWorld.x, -vWorld.z) * r, vWorld.y);
      float drift = fbm(p * vec2(.32, .22) + vec2(uTime * .05 + r * 3.1, -uTime * .035)); // 慢慢往上翻
      float high = vWorld.y - ${FLOOR.toFixed(1)};
      float thick = smoothstep(.18, .62, drift) * smoothstep(11.6, 3., high) * .62;
      vec3 c = uMoonlight * vec3(.10, .13, .19)
        + vec3(1., .72, .44) * uPower * 1.1 / (1. + high * high * .06);
      gl_FragColor = vec4(c, thick);
    }
  `,
  });
}
