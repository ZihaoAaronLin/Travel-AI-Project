// 柱廊那一幕。照贝尼尼圣彼得广场的样子，左右两臂立在月下的多瑙河上，中间望出去是链子桥和月亮。
// 走到圆心那块圆盘上，四排柱子一下子收成一排。每一站占一个柱间：进得去的亮着灯，一眼望穿；
// 进不去的，柱子错出来把它堵死，灯是黑的。
// 柱子立在哪儿见 colonnade.js，每样东西多大见 orders.js，石头和灯见 travertine.js，先演什么后演什么见 visit.js。
import {Color, Group, InstancedMesh, Matrix4, Mesh, Vector2, Vector3} from '../vendor/three.js';
import {makeBanks} from './banks.js';
import {columns, plan} from './colonnade.js';
import {GLORY, dawnAt, wheel} from './dawn.js';
import {FLOOR, OBELISK, column, crowd, crown, disc, obelisk, pier, post, posts, shapeOf} from './orders.js';
import {carveSaints} from './saints.js';
import {makeTravertine} from './travertine.js';
import {mix, ramp, smooth} from './track.js';
import {makeVeil} from './veil.js';

const LENS = 40; // 镜头视角（度）
const CLOSE = 33; // 正对着一站时，凑近一点
const HORIZON = 0.115; // 镜头端平，画框往上移几成：柱子才根根笔直，天也留得多
const EYE = 2.05; // 站在圆盘上，眼睛离水面几米
const BRIDGE = -980; // 桥有多远
const MOON = 0.262; // 月亮多高（弧度）
const WALK = 5.2; // 从高处走到圆心要几秒
const RAY = new Vector3(1, 0.62, 0.28); // 光芒的颜色

export function makePiazza(stage) {
  const {scene, camera, shared} = stage;
  const root = new Group();
  const stone = makeTravertine(shared);
  const banks = makeBanks(shared, [{city: 'Budapest', from: 330, to: -1080}], [BRIDGE]);
  const veil = makeVeil(shared);
  const needle = new Mesh(obelisk(), stone.material);
  needle.position.z = -OBELISK.far;
  root.add(banks, new Mesh(disc(), stone.material), needle, veil.mesh);
  root.visible = false;
  scene.add(root);

  let made = plan([]);
  let built = null; // 柱子、檐部、栏杆、圣人像。站再怎么换，柱廊还是那座柱廊；站多到装不下，才重搭一座密一点的
  let saints = null;
  // 最里面一排看得最清楚，凿细一点；后面三排藏着或者在暗处，粗一点就够
  const shapes = {round: column(40), rough: column(18), pier: pier(), post: post()};
  const row = (shape, count) => Object.assign(new InstancedMesh(shape, stone.material, count), {frustumCulled: false}); // prettier-ignore

  function load(stops) {
    const old = made.bay;
    made = plan(stops);
    if (!built || old !== made.bay) build();
    veil.hang(made);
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

  // 天色往日出那一刻的颜色靠过去几成
  const glory = Object.entries(GLORY).map(([name, hex]) => [name, new Color(hex)]);
  function paint(share) {
    for (const [name, color] of glory) (shared[name]?.value ?? stage.look[name]).lerp(color, share);
  }
  // 太阳落在画面的哪儿，光芒就从哪儿散出来
  const [sun, where] = [new Vector3(), new Vector2()];
  function shine(t, strong) {
    camera.updateMatrixWorld();
    sun.copy(shared.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
    where.set((sun.x + 1) / 2, (sun.y + 1) / 2);
    stage.rays.aim(where, sun.z < 1 ? strong : 0, RAY, t);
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
  function show(t, {order, power, cold = power.map(() => 0), turn = 0, near = 0, aside = 0, dawn = 0}) {
    root.visible = true;
    const now = dawnAt(dawn);
    stage.setSky(now.altitude, 0, t * 0.012 - now.turned * 3.2); // 一夜快进，云也跟着飞
    shared.uPole.value.set(...now.axis, now.turned);
    shared.uMoonDir.value.set(...wheel([0, Math.sin(MOON), -Math.cos(MOON)], now.turned));
    shared.uMoonlight.value.setRGB(0.8, 0.88, 1).multiplyScalar(now.moon);
    shared.uMist.value = 0.0032;
    shared.uGaze.value = 0.55 * now.moon; // 天上多撒一层细星
    shared.uSunDir.value.set(0, Math.sin(now.high), -Math.cos(now.high)); // 就在月亮升起来的地方
    stone.shine(now.line, now.sun);
    paint(now.glory);
    stage.grade.uFade.value = 1 - smooth(ramp(t, 0, 1.2));
    stage.grade.uShake.value = 0;
    stage.grade.uExposure.value = now.exposure;
    stand(order);
    // 天亮以后，堵死的那几间是背着光的一块黑，不用再打冷光；灯也不如夜里显眼了
    stone.light(made, power.map(one => one * mix(1, 0.55, now.day)), cold.map(one => one * (1 - now.day))); // prettier-ignore
    veil.power.value = Math.max(0, ...power.filter((_, i) => made.bays[i].kind === 'mist'));
    veil.day.value = now.sun;
    shared.uLanternCol.value.setRGB(0, 0, 0); // 别的幕里的河灯、碎银，都不在这儿
    stage.stars.show(false);
    stage.water.near.value = 15; // 脚跟前的水静下来，字才看得清
    walk(t, turn, near, aside, 3 * now.day);
    shine(t, now.sun * 0.55);
  }

  const [spot, look] = [new Vector3(), new Vector3()];
  // wide：天亮的时候画框放宽几度，两臂从左右围过来
  function walk(t, turn, close, aside, wide) {
    const u = smooth(ramp(t, 0, WALK));
    const near = 1 - (1 - u) ** 1.5; // 最后几米放慢，看着它收拢
    camera.fov = mix(52, mix(LENS + wide, CLOSE, close), near);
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
