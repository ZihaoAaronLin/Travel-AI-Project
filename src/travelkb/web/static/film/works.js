// 钟楼里：核验是怎么一步步做出来的。每一步都变成一段光，从头顶的铜轮垂下来，流到地上散开。
// 地板是一圈 24 小时：官网写的开放时段亮成金弧，光流向几点，就是行程写的几点到。
// 顺着玻璃丝往下走的永远是银光；落到地上，那圈钟点里才分金和红：金的是进得去，红的是进不去。
import {Group} from '../vendor/three.js';
import {makeDust} from './dust.js';
import {COLUMN, FLOOR_AT, FLOOR_FROM} from './lamps.js';
import {makeStrips} from './strips.js';
import {TAIL, makeTape} from './tape.js';
import {RING, makeTower} from './tower.js';
import {clamp, mix, smooth} from './track.js';

export const INK = {
  silver: [0.62, 0.7, 0.86], // 顺着玻璃丝往下走的光
  open: [0.95, 0.68, 0.36], // 进得去
  gold: [0.86, 0.72, 0.5], // 改完了，漫下来的香槟金
  shut: [0.95, 0.24, 0.16], // 进不去
  mist: [0.66, 0.7, 0.76], // 说不准：没有依据，或者要人来选
};
const HEIGHTS = [0.55, 1.7, 2.85, 4, 5.1]; // 灯帘上五盏点光源各在多高
const RINGS = [0.6, 1.8, 3]; // 光落地以后往外流，沿路再放三盏：流了几米

export function makeWorks(stage) {
  const {scene, camera, shared} = stage;
  const root = new Group();
  const tape = makeTape();
  shared.uTape.value = tape.texture;
  const tower = makeTower(shared);
  const strips = makeStrips(shared);
  root.add(tower.group, strips.mesh, makeDust(shared));
  root.visible = false;
  scene.add(root);
  stage.addMirror(tower.floor.mirror);

  const S = {
    speed: 2.6, // 光每秒往下流几米
    head: 6, // 胶片放到第几米
    until: 6, // 排到第几米了
    clean: 26, // 擦干净到第几米。刚装上的一整卷都是干净的
    seed: 1, // 每道光幕换一个花样
    stop: null, // 地上那圈钟点正在说哪一站
    since: 0, // 说了几秒
    pace: 0.9, // 金弧几秒画完
    glow: 0, // 出结论那一下，金弧亮一亮
    hour: 12, // 背后那面钟指着几点
    drive: 0, // 铜轮转了多少
    calm: 0, // 灯帘上现在有多亮
    sway: 0, // 跟着鼠标晃了多少
  };

  // ---- 往灯帘上放东西 ----

  // 接在前面的后头；返回从现在起再过几秒，它的头才从顶上露出来
  function queue(length) {
    const at = Math.max(S.until, S.head + 0.15);
    S.until = at + length;
    return at;
  }
  // 胶片是一圈，放完从头接着用：往上画之前先把上一圈留下的擦干净，一直擦到第 to 米
  function wipe(to) {
    if (to <= S.clean) return;
    tape.blank(S.clean, to - S.clean);
    S.clean = to;
  }
  const later = at => (at - S.head) / S.speed;
  const lands = at => later(at) + (FLOOR_AT + RING.from - FLOOR_FROM) / S.speed; // 几秒以后流到地上的钟点圈
  // 一阵银色的光雨，底下衬一层很淡的光，屋里才跟着亮一亮
  function rain({length, drops, strength = 1}) {
    const at = queue(length * 0.9);
    wipe(at + length + TAIL);
    tape.veil(at, length, INK.silver, {strength: 0.34 * strength, seed: ++S.seed});
    tape.rain(at, length, INK.silver, {drops, strength, seed: S.seed});
  }
  // 一股流向几点的银光
  function stream(hour) {
    const at = queue(2.2);
    wipe(at + 3.2 + TAIL);
    tape.rain(at, 3.2, INK.silver, {drops: 40, hour, seed: ++S.seed});
    return lands(at);
  }
  // 改完了：金光从顶上漫下来，改得越全越亮。一处都没改成就没什么好庆祝的，还是银的
  function flood(share) {
    const at = S.head + 0.15; // 不等前面排着的，直接叠上去
    const ink = share > 0 ? INK.gold : INK.silver;
    const bright = 0.38 + 0.3 * share;
    S.until = at + 23;
    wipe(S.until);
    tape.veil(at, 22, ink, {strength: bright, seed: ++S.seed, peak: 0.14, hold: 0.74});
    tape.rain(at, 18, ink, {drops: Math.round(800 * share + 90), strength: 0.85, seed: S.seed});
    return lands(at + 0.8);
  }
  // 地上的金圈画开：改成了几成就画几成，全改好了才合上
  const close = share => {
    face({hour: null, openAt: 0, closeAt: 24 * share, lastEntry: 99}, 'open', 1.7);
    flash();
  };

  // 地上那圈钟点换成这一站的：stop 里有 hour、openAt、closeAt、lastEntry
  function face(stop, ink = 'mist', pace = 0.9) {
    S.stop = stop;
    S.since = 0;
    S.pace = pace;
    tower.dial.uTone.value = INK[ink].map(c => c * 0.6 + 0.4 * (ink === 'shut' ? c : 1));
  }
  const flash = () => (S.glow = 1);
  const waiting = () => Math.max(0, S.until - S.head) / S.speed; // 排着的还要几秒放完
  function reset() {
    tape.clear();
    Object.assign(S, {until: S.head, clean: S.head + 20, stop: null, glow: 0}); // 刚擦过一整卷
  }

  // ---- 每一帧 ----

  function show(t, dt, pointer = {x: 0, y: 0}, wide = 1) {
    root.visible = true;
    S.head += dt * S.speed;
    if (S.head + 4 > S.clean) wipe(S.head + 7); // 没排东西也得接着擦
    S.since += dt;
    S.glow *= Math.exp(-dt * 1.1);
    S.drive += dt * (0.05 + 0.14 * S.calm); // 光流得越旺，齿轮转得越快
    S.sway = mix(S.sway, pointer.x, 1 - Math.exp(-dt * 1.4));
    shared.uHead.value = S.head;
    strips.uniforms.uSway.value = S.sway;
    light();
    rest(dt);
    dial(dt);
    aim(t, pointer, wide);
    const {grade, bloom} = stage;
    grade.uFade.value = grade.uShake.value = 0;
    grade.uExposure.value = 1.3;
    grade.uTint.value = 1;
    bloom.strength = 0.09;
  }

  // 灯帘多亮，就给点光源多亮：灯帘上五盏，地上三盏
  function light() {
    const {uLampPos, uLampCol} = shared;
    const put = (k, y, s, power) => {
      uLampPos.value[k].set(0, y, 0);
      const c = tape.glow(S.head - s, uLampCol.value[k]);
      c.multiplyScalar(power / (1 + 1.5 * Math.max(c.r, c.g, c.b))); // 太亮的压住，不然一屋子都糊成一个颜色
    };
    HEIGHTS.forEach((y, i) => put(i, y, COLUMN.top - y, 1.1));
    RINGS.forEach((r, i) => put(HEIGHTS.length + i, 0.24, FLOOR_AT + r, 0.24 * (FLOOR_FROM + r)));
  }

  // 有东西在放的时候，玻璃丝自己的光暗下去让一让，字才读得清
  function rest(dt) {
    const busy = Math.max(
      ...shared.uLampCol.value.slice(0, HEIGHTS.length).map(c => Math.max(c.r, c.g, c.b)),
    );
    S.calm = mix(S.calm, busy, 1 - Math.exp(-dt * 5));
    strips.uniforms.uIdle.value = mix(0.55, 0.2, clamp(S.calm * 1.3));
  }

  function dial(dt) {
    const {stop, since} = S;
    const known = stop?.openAt !== null && stop?.openAt !== undefined;
    shared.uArc.value.set(
      known ? stop.openAt : -1,
      known ? stop.closeAt : -1,
      stop?.lastEntry ?? 99,
      smooth(clamp(since / S.pace)),
    );
    const hour = stop?.hour ?? null;
    tower.dial.uAt.value = [hour ?? 12, hour === null ? 0 : smooth(clamp((since - 0.5) / 0.5))];
    tower.dial.uBlaze.value = S.glow;
    S.hour = mix(S.hour, hour ?? 12, 1 - Math.exp(-dt * 2.2)); // 背后那面钟的指针跟着走
    tower.turn(S.drive, S.hour);
  }

  // 镜头架高一点，看得见地上的钟点；慢慢往前推，跟着鼠标左右看一点。右边留给灯帘，左边留给字
  function aim(t, pointer, wide) {
    const angle = 0.06 * Math.sin(t * 0.09) + pointer.x * 0.09;
    const far = 15.4 - 1.3 * smooth(clamp(t / 40));
    camera.fov = 41;
    camera.up.set(0, 1, 0);
    camera.position.set(
      Math.sin(angle) * far,
      4.15 - pointer.y * 0.5 + 0.08 * Math.sin(t * 0.21),
      Math.cos(angle) * far,
    );
    camera.lookAt(0, 2.75, 0);
    const aspect = stage.aspect();
    camera.setViewOffset(aspect, 1, -0.12 * wide * aspect, 0, aspect, 1);
  }

  return {
    state: S,
    show,
    ...{rain, stream, flood, close, face, flash},
    waiting,
    reset,
    place: {outdoors: false, haze: true, floor: tower.floor},
    hide: () => (root.visible = false),
  };
}
