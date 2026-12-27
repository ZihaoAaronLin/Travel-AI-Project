// 柱廊那一幕。照贝尼尼圣彼得广场的样子，左右两臂立在月下的多瑙河上，中间望出去是链子桥和月亮。
// 飞下来落在圆心那块圆盘上，四排柱子一下子收成一排。每一站占一个柱间：进得去的亮着灯，一眼望穿；
// 进不去的，柱子错出来把它堵死，灯是黑的。
// 柱子立在哪儿见 colonnade.js，每样东西多大见 orders.js，石头和灯见 travertine.js，
// 怎么飞进来见 flight.js，天怎么亮见 dawn.js，先演什么后演什么见 visit.js。
import {Color, Group, InstancedMesh, Matrix4, Mesh, Vector2, Vector3} from '../vendor/three.js';
import {makeBanks} from './banks.js';
import {STONE, makeBeam} from './beam.js';
import {makeCity} from './city.js';
import {plan, stand} from './colonnade.js';
import {GLORY, dawnAt, wheel} from './dawn.js';
import {DUSK, LANDING, flightAt} from './flight.js';
import {FLOOR, OBELISK, column, crowd, crown, disc, obelisk, pier, post, posts, shapeOf} from './orders.js';
import {STATUE, preludeAt} from './prelude.js';
import {carveSaints} from './saints.js';
import {loadStatue} from './statue.js';
import {makeTravertine} from './travertine.js';
import {mix} from './track.js';
import {makeVeil} from './veil.js';

const CLOSE = 33; // 正对着一站时，凑近一点
const HORIZON = 0.115; // 镜头端平，画框往上移几成：柱子才根根笔直，天也留得多
const BRIDGE = -980; // 桥有多远
const MOON = 0.262; // 月亮多高（弧度）
const RAY = new Vector3(1, 0.62, 0.28); // 光芒的颜色

export function makePiazza(stage) {
  const {scene, camera, shared} = stage;
  const root = new Group();
  const beam = makeBeam();
  const stone = makeTravertine(shared, beam.uniforms);
  const banks = makeBanks(shared, [{city: 'Budapest', from: -150, to: -1080}], [BRIDGE]);
  const city = makeCity(shared);
  const veil = makeVeil(shared);
  const needle = new Mesh(obelisk(), stone.material);
  needle.position.z = -OBELISK.far;
  root.add(banks, city.points, new Mesh(disc(), stone.material), needle, ...veil.meshes);
  root.visible = false;
  scene.add(root);
  let statue = null; // 特写里的那尊像。载不进来也不碍事，就不放特写
  loadStatue(shared, beam.uniforms).then(
    mesh => {
      mesh.position.y = STATUE;
      root.add((statue = mesh));
    },
    () => {},
  );

  let made = plan([]);
  let built = null; // 柱子、檐部、栏杆、圣人像。站再怎么换，柱廊还是那座柱廊；站多到装不下，才重搭一座密一点的
  let saints = null;
  // 最里面一排看得最清楚，凿细一点；后面三排藏着或者在暗处，粗一点就够
  const shapes = {round: column(40), rough: column(18), pier: pier(), post: post()};
  const row = (shape, count) => Object.assign(new InstancedMesh(shape, stone.material, count), {frustumCulled: false}); // prettier-ignore

  function load(stops) {
    const old = made.bay;
    made = plan(stops);
    if (!built) city.sow(banks.children[0].geometry); // 撒灯要几十毫秒，第一次进来、天黑着的时候再撒
    if (!built || old !== made.bay) build();
    veil.hang(made);
  }
  function build() {
    if (built) {
      root.remove(built.group);
      built.rail.geometry.dispose();
    }
    saints ??= carveSaints();
    const all = stand(made, made.lines.map(() => 0)); // prettier-ignore
    const some = kind => row(shapes[kind], all.filter(one => shapeOf(one) === kind).length);
    built = {round: some('round'), rough: some('rough'), pier: some('pier'), rail: new Mesh(crown(made), stone.material)}; // prettier-ignore
    built.group = new Group();
    built.group.add(built.round, built.rough, built.pier, built.rail);
    built.group.add(posts(made, shapes.post, row), ...crowd(made, saints, row));
    built.group.traverse(one => one.layers.enable(STONE));
    root.add(built.group);
  }

  // 天色往某一刻的颜色靠过去几成
  const colours = look => Object.entries(look).map(([name, hex]) => [name, new Color(hex)]);
  const [glory, dusk] = [colours(GLORY), colours(DUSK)];
  const black = [...dusk.map(([name]) => name), 'uGlow', 'uSun'].map(name => [name, new Color(0, 0, 0)]);
  function paint(look, share) {
    for (const [name, color] of look) (shared[name]?.value ?? stage.look[name]).lerp(color, share);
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
  function arrange(loose) {
    const next = {round: 0, rough: 0, pier: 0};
    for (const one of stand(made, loose)) {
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

  // t：走进来第几秒；loose、power、cold：一条半径一个数，柱子错开几成、右手边那间的灯和冷光多亮；
  // turn：转头看哪边；near：凑近看几成；aside：离圆心偏了几米；dawn：天亮以后第几秒；
  // change：原地换行程，换过来几成了；dt：离上一帧多久；fade：画面还有几成是黑的
  function show(
    t,
    {loose, power, cold, turn = 0, near = 0, aside = 0, dawn = 0, change = 1, dt = 0, fade = 0},
  ) {
    root.visible = true;
    const [now, air] = [dawnAt(dawn), t < 0 ? preludeAt(t) : flightAt(t)];
    const landed = t >= LANDING;
    const world = air.world ?? 1; // 外面的世界亮着几成。特写里全黑，只有那盏灯
    const turned = landed ? now.turned : air.sky; // 天转到哪了：落地那一刻是 0
    // 飞进来的时候是黄昏，太阳在身后；落地以后往天亮走，太阳在前头
    stage.setSky(landed ? now.altitude : air.altitude, landed ? 0 : Math.PI, t * 0.012 - turned * 3.2); // 时间快进，云也跟着飞
    shared.uPole.value.set(...now.axis, turned);
    shared.uMoonDir.value.set(...wheel([0, Math.sin(MOON), -Math.cos(MOON)], turned));
    shared.uMoonlight.value.setRGB(0.8, 0.88, 1).multiplyScalar(now.moon * world);
    shared.uMist.value = 0.0016 + 0.0016 * air.level; // 高处看下去要透，站到水边才有雾
    shared.uGaze.value = 0.55 * now.moon * world; // 天上多撒一层细星
    if (landed) shared.uSunDir.value.set(0, Math.sin(now.high), -Math.cos(now.high)); // 就在月亮升起来的地方
    stone.shine(now.line, now.sun);
    stone.blush(landed ? 0 : air.dusk, world);
    paint(glory, now.glory);
    paint(dusk, landed ? 0 : air.dusk);
    paint(black, 1 - world);
    stage.stars.drift.uAmount.value = world;
    stage.grade.uFade.value = fade;
    stage.grade.uShake.value = 0;
    stage.grade.uExposure.value = landed ? now.exposure : air.exposure;
    arrange(loose);
    // 天亮以后，堵死的那几间是背着光的一块黑，不用再打冷光；灯也不如夜里显眼了
    stone.light(made, power.map(one => one * mix(1, 0.55, now.day)), cold.map(one => one * (1 - now.day))); // prettier-ignore
    veil.show(change * world, now.sun);
    city.evening.value = landed ? 1 - now.day * 1.6 : air.evening * world; // 天黑一片一片地亮，天亮一片一片地灭
    shared.uLanternCol.value.setRGB(0, 0, 0); // 别的幕里的河灯、碎银，都不在这儿
    stage.stars.show(false);
    stage.water.near.value = 15 * air.level; // 脚跟前的水静下来，字才看得清
    fly(air, turn, near, aside, 3 * now.day);
    stage.smear.follow(air.rush, dt);
    light(air);
    shine(t, now.sun * 0.55);
    if (t < 0 && fade > 0.99) rehearse();
  }

  // 雕像、影子、景深、动态模糊，头一次用到都要顿一下。趁开头这几帧全黑，先空跑一遍，切到那个镜头时就不卡了
  function rehearse() {
    statue.visible = true;
    beam.cast(stage.renderer, scene);
    for (const pass of [stage.smear, stage.focus, stage.rays]) pass.enabled = true; // 强弱都还是零，画面不变
  }
  // 特写里那盏会走的灯，和微距镜头的浅景深
  function light({lamp, focus, statue: near}) {
    if (statue) statue.visible = Boolean(near);
    if (!lamp) return beam.off();
    beam.aim(lamp);
    if (lamp.color[0] > 0) beam.cast(stage.renderer, scene);
    stage.focus.aim(focus.far, focus.open);
  }

  const [spot, look] = [new Vector3(), new Vector3()];
  // air：飞到哪了，见 flight.js；wide：天亮的时候画框放宽几度，两臂从左右围过来
  function fly(air, turn, close, aside, wide) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    camera.fov = mix(air.fov + wide, CLOSE, close);
    camera.up.set(Math.sin(air.roll), Math.cos(air.roll), 0);
    camera.position.set(...air.eye).add(look.set(cos * aside, 0, sin * aside));
    // 眼睛盯着第一排的同一个地方：人偏开几步，第一排不动，后面三排从它背后散出来
    const [x, y, z] = air.look;
    camera.lookAt(look.set(x * cos - z * sin, y, z * cos + x * sin));
    const [height, aspect] = [1000, stage.aspect()];
    camera.setViewOffset(height * aspect, height, 0, -HORIZON * air.level * height, height * aspect, height);
    camera.updateMatrixWorld();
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
  const ready = () => statue !== null;
  return {ready, load, show, hide, places, plan: () => made, place: stage.places.river, WALK: LANDING};
}
