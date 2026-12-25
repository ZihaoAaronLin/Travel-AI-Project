// 片子放到第 T 秒，镜头在哪、每座钟什么样、彗星飞到哪。
// 全是 T 的函数，不记任何东西：所以进度条能随便拖，也能一帧一帧录下来。
import {bump, clamp, easeOut, mix, ramp, smooth} from './track.js';

export const HEIGHT = 5.5; // 钟心离水面几米

// 航线左右微微弯着走：河面上 z 处，航线偏到哪、朝哪边斜
export const bend = z => 20 * Math.sin(z * 0.0061) + 8 * Math.sin(z * 0.0147 + 1.3);
export const yaw = z => Math.atan((bend(z + 1) - bend(z - 1)) / 2);

export function shot(plan, T, idle) {
  const {beats, z, solved, end, before} = plan;
  const hour = plan.time.at(T);
  const now = beats.findLast(beat => T >= beat.from - 0.25) ?? null; // 演到哪一站
  const active = now && T < now.to + 0.3 ? now : null; // 正在演，不是在路上
  const camera = cameraAt(plan, T, active);
  const barred = beats.find(beat => beat.stop.kind === 'shut' && T < beat.over + 0.4); // 前面第一座进不去的钟
  return {
    ...camera,
    now,
    hour,
    altitude: plan.altitude(hour),
    heading: (((hour % 24) - 12) / 8.5) * 0.95 - 0.22, // 太阳从左边走到右边
    comet: cometAt(plan, T, idle, active, camera),
    gates: beats.map(beat => [beat.stop.key, gateAt(plan, beat, T)]),
    rings: plan.splashes
      .filter(([start]) => T >= start && T < start + 6)
      .slice(-6) // 水面的着色器一次最多画六圈
      .map(([start, key, ahead, size]) => ({x: bend(z[key]), z: z[key] + ahead, age: T - start, size})),
    sparks: beats
      .filter(beat => beat.hit && T >= beat.hit && T < beat.hit + 3.2)
      .map(({stop, hit}) => ({key: stop.key, x: bend(z[stop.key]), z: z[stop.key], age: T - hit})),
    fade: 1 - smooth(ramp(T, 0, before ? 0.5 : 1.2)),
    // 星路铺到前面第一座进不去的钟为止；全改好了，整条变成金色
    path: smooth(ramp(T, before ? 4.2 : 2.4, before ? 6 : 4.4)),
    stop: barred ? -z[barred.stop.key] : 1e6,
    gold: solved ? smooth(ramp(T, end - 1, end + 1)) : 0,
    feast: solved ? T - end - 1.2 : -1, // 烟花放了几秒
    party: {x: bend(plan.last + 260), z: plan.last + 150},
  };
}

// ---- 镜头 ----

function cameraAt(plan, T, active) {
  const {beats, end, solved, distance} = plan;
  const d = distance.at(T);
  const Z = -d;
  const speed = (distance.at(T + 0.05) - distance.at(T - 0.05)) / 0.1;
  const rush = clamp(Math.abs(speed) / 95); // 飞得快，视野就拉宽一点点
  const dive = diving(plan, T);
  const away = smooth(ramp(T, end + 0.1, end + 3.6)); // 最后一站之后往上拉
  const back = smooth(ramp(T, end + 0.2, end + 3.8)); // 然后转过身来
  const {lift, aside, near} = sidestep(plan, T, dive, away);

  const eye = {x: bend(Z) + aside * Math.cos(yaw(Z)), y: HEIGHT + 0.3 + lift, z: Z};
  const aim = Z - mix(mix(58, 46, near), 330, dive); // 平时看前面五十来米，俯冲时看远处
  const look = {x: bend(aim), y: mix(HEIGHT + 2.5 + near * 1.2 + lift * 0.24, 14, dive), z: aim};
  if (back > 0) lookBack(look, eye, back, plan.last, solved);
  if (active) {
    const gate = placeAt(plan, active.stop.key, T).z;
    look.x = mix(look.x, bend(gate), near * 0.85); // 到了跟前就盯着钟看
    look.z = mix(look.z, gate, near * 0.85);
  }

  const hits = beats.filter(beat => beat.hit && T > beat.hit);
  return {
    eye,
    look,
    lift,
    dive,
    away,
    back,
    rush,
    d,
    shake: hits.reduce((sum, beat) => sum + Math.exp(-(T - beat.hit) * 3.4), 0), // 撞上那一下，镜头沉一沉，很快就停
    fov: 46 + rush * 6 * (1 - back) + dive * 4 - back * 4,
    roll: -aside * 0.0012 * (1 - back),
  };
}

// 开头从高处俯冲下来：1 在高处，0 已经贴着水面
function diving({before, intro}, T) {
  return 1 - smooth(before ? ramp(T, 4.4, intro - 0.1) : ramp(T, 2.6, intro - 0.15));
}

// 镜头离开航线多远：俯冲时在高处，到一站就往旁边让一步，进不去的从上面翻过去
function sidestep({beats, pace, before}, T, dive, away) {
  let lift = dive * (before ? 34 : 74) + away * 21;
  let aside = dive * 30 - away * 34;
  let near = 0; // 离正在演的那座钟有多近，0 到 1
  for (const {stop, side, from, near: there, verdict, over, to} of beats) {
    if (over) lift += 25.5 * Math.sin(Math.PI * ramp(T, over - 0.35 * pace, to)) ** 1.1;
    const leave = over ? verdict + (over - verdict) * 0.8 : verdict;
    const w = bump(T, from - 0.3, there, leave, over ?? verdict + 0.32 * pace);
    if (stop.kind !== 'twin') aside += side * 11 * w; // 分成几座的要正对着看
    near = Math.max(near, w);
  }
  return {lift, aside, near};
}

// 结尾转身，回头看一眼走过的所有钟
function lookBack(look, eye, back, last, solved) {
  const target = last + 210;
  const full = (Math.atan2(eye.x - bend(target), eye.z - target) + Math.PI * 2) % (Math.PI * 2);
  const angle = back * full;
  look.x = mix(look.x, eye.x - Math.sin(angle) * 60, Math.min(back * 4, 1));
  look.z = eye.z - Math.cos(angle) * 60;
  look.y = mix(look.y, eye.y + (solved ? 2.6 : -2), back); // 有烟花就往上抬一点
}

// ---- 彗星：在镜头前面带路 ----

function cometAt(plan, T, idle, active, {d, rush, away, dive, lift}) {
  const power = smooth(ramp(T, plan.intro - 2.2, plan.intro - 0.6)) * (1 - away);
  const cruising = {at: d + 30 - rush * 4, swirl: 0.7, power};
  const {at, swirl, power: bright} = active ? meet(plan, T, active, cruising) : cruising;
  const turn = T * 1.7 + idle * 0.8;
  const hover = smooth(ramp(idle, 0, 1.5)) * Math.sin(idle * 0.45) * 13; // 等人选的时候，在几座钟之间慢慢来回
  const hurt = active?.stop.kind === 'shut' && T > active.hit; // 撞过之后跟着镜头从上面过
  const over = hurt ? 2 + (T < active.over ? 0 : lift * 0.9) : 0;
  return {
    x: bend(-at) + Math.cos(turn) * swirl + hover,
    y: HEIGHT + 0.6 + Math.sin(turn) * swirl + over + dive * 12,
    z: -at,
    power: bright,
  };
}

// 到了一站：先绕着打转，等结论；开着就冲过去，关着就撞上去
function meet({z, pace}, T, {stop, from, near, verdict, hit, over}, {at, swirl, power}) {
  const gate = -z[stop.key];
  const hold = gate - 15;
  const waiting = bump(T, near - 0.5 * pace, near, verdict - 0.02, verdict + 0.24 * pace);
  const wide = swirl + waiting * 1.3;
  if (T < verdict) return {at: mix(at, Math.min(at, hold), smooth(ramp(T, from, near))), swirl: wide, power};
  if (stop.kind !== 'shut') {
    const after = T - verdict;
    const dash = easeOut(ramp(after, 0, 0.8 * pace));
    return {
      at: mix(hold, Math.max(at, gate + 26), dash),
      swirl: wide * (1 - bump(after, 0, 0.12, 0.3, 0.7)),
      power,
    };
  }
  const closing = ramp(T, verdict, hit);
  if (T < hit) return {at: mix(hold, gate - 1.2, closing ** 2), swirl: 0.7 * (1 - closing), power};
  const recover = smooth(ramp(T, hit + 0.5 * pace, over + 0.4));
  return {at: mix(gate - 6, at, recover), swirl: 0.7, power: power * mix(0.12, 1, ramp(T, hit + 0.2, over))};
}

// ---- 钟 ----

// 第二部片子开头，改过的钟从水里拔起来，飞到新位置。landed：落定了多少，0 到 1
function placeAt({before, old, z, moved}, key, T) {
  if (!before || !(key in old)) return {z: z[key], lift: 0, landed: 1, moving: false};
  const turn = moved.indexOf(key);
  const go = turn >= 0;
  const start = go ? 0.9 + turn * 0.35 : 1.5; // 没改过的也要跟着挪开，一起动身
  return {
    z: mix(old[key], z[key], smooth(ramp(T, start + 0.7, start + 2.6))),
    lift: go ? 46 * bump(T, start, start + 1, start + 2.3, start + 3.2) : 0,
    landed: go ? ramp(T, start + 2.6, start + 3.2) : 1,
    moving: go && T > start - 0.4 && T < start + 3.4,
  };
}

function gateAt(plan, beat, T) {
  const {stop, i, from, near, verdict} = beat;
  const {z, lift, landed, moving} = placeAt(plan, stop.key, T);
  const risen = plan.before ? 1 : smooth(ramp(T, 0.6 + i * 0.4, 4.2 + i * 0.4)); // 开头从水里慢慢升起来
  const gate = {
    z,
    y: HEIGHT + lift - 36 * (1 - risen),
    kind: stop.kind,
    tone: 'yellow',
    spin: T * 0.03 + smooth(ramp(T - from, 0.1, 3)) * 0.5, // 外圈的齿转了多少
    hand: 0, // 指针露出多少
    arrive: stop.hour ?? 12, // 指针指着几点
    reveal: 0, // 开放时段那道黄弧画出多少
    aperture: 0, // 光圈开了多少
    twist: 0,
    alarm: 0, // 叶片缝里的红光
    flash: 0,
    mist: 0,
  };
  // 正在搬家的钟：缝里透一点白光。红光只留给进不去的那一站
  if (moving) Object.assign(gate, {alarm: 0.35 * (1 - landed), tone: 'white', spin: gate.spin + lift * 0.02});
  if (stop.hour !== null) {
    gate.hand = smooth(ramp(T - from, 0.2, 1));
    gate.arrive = stop.hour - 4 * (1 - easeOut(ramp(T - from, 0.2, 2.4 * plan.pace + 0.3)));
  }
  if (stop.openAt !== null) gate.reveal = smooth(ramp(T, near - 0.9 * plan.pace, verdict - 0.1));
  return Object.assign(gate, VERDICT[stop.kind]?.(T, beat, plan, gate));
}

// 出结论的那一刻，每种结论各自的样子。v：结论出来几秒了
const VERDICT = {
  open(T, {stop, verdict}, {solved, end}) {
    const v = T - verdict;
    const wait = stop.early ? 0.6 : 0;
    const glow = solved ? 0.3 * ramp(T, end, end + 2) : 0; // 全改好了，结尾一起亮着
    return {
      aperture: smooth(ramp(v, wait, wait + 1.5)) * 0.97, // 慢慢旋开，像相机的光圈
      flash: Math.max(bump(v, 0, 0.5, 0.7, 3.4), glow),
      twist: Math.max(v, 0) * 0.03,
    };
  },
  shut(T, {verdict, hit}, _plan, {alarm}) {
    const v = Math.max(T - verdict, 0);
    const h = T - hit; // 撞上几秒了
    return {
      tone: 'red',
      alarm: Math.max(alarm, smooth(ramp(v, 0, 0.5))), // 叶片缝里透出一线红，亮了就不闪
      flash: h > 0 ? Math.exp(-h * 2.6) : 0,
      twist: h > 0 ? Math.sin(h * 24) * 0.012 * Math.exp(-h * 4) : 0, // 叶片被撞得轻轻一颤
    };
  },
  mist(T, {from, near, verdict}) {
    const v = T - verdict;
    return {
      tone: 'white',
      mist: easeOut(ramp(T, from + 0.1, near + 0.3)),
      flash: v > 0 ? 0.25 * Math.exp(-v * 1.2) : 0,
    };
  },
  twin: () => ({tone: 'white'}), // 几座钟轮流亮，由 film.js 按真实时间算：停下来等人时也要亮
};
