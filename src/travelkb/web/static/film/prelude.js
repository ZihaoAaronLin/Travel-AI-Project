// 俯冲之前的几个特写。全黑的场子里只有一盏灯在走：先是柱子的边，再是头巾的褶子、托腮的手、一张脸，
// 最后是圆心那块圆盘上刻的字；字上面淡出一句话，然后一下拉开到高空，正好接上 flight.js 的第一帧。
// 动的是灯，镜头几乎不动；每个镜头从黑里亮起来，又暗回黑里，所以怎么切都看不出剪口。
// 全是「第几秒」的函数，俯冲从 0 秒开始，这里都是负的。tests/workflow/test_film_prelude.py 单独拿出来测。
import {flightAt} from './flight.js';
import {mix, ramp, smooth} from './track.js';

export const STATUE = 200; // 雕像立在多高的地方：离柱廊远远的，灯照着它，别的什么也照不到
const IVORY = [1, 0.94, 0.85]; // 灯的颜色

// 两种报位置的办法：绕着柱廊的圆心，第几度、多远、多高；在雕像旁边，左右、高低、前后
const round = (degrees, far, high) => [Math.sin((degrees * Math.PI) / 180) * far, high, -Math.cos((degrees * Math.PI) / 180) * far]; // prettier-ignore
const beside = (x, y, z) => [x, y + STATUE, z];

// 每个镜头：几秒；eye 机位、look 看哪儿、lamp 灯，都是 [从, 到]；to 灯照着哪儿、照多宽（度）；power 灯多亮；
// focus 对焦在几米远；open 光圈；slit 灯前面挡了一道缝，只放过这么高的一条光：[从多高, 到多高, 缝多宽]
const SHOTS = [
  {
    long: 2.1,
    eye: [round(29.8, 44, 6.1), round(30.3, 44, 6.4)],
    look: [round(32.6, 60, 6.3), round(33.1, 60, 6.6)],
    fov: 15,
    lamp: [round(28.5, 85, 8), round(35.5, 85, 8)],
    ...{to: round(32, 62, 6.5), wide: 60, power: 330, slit: [4.6, 8.6, 1.5]},
    ...{focus: 16.6, open: 0.03},
  },
  {
    long: 0.95,
    eye: [beside(0.92, 2.1, -2), beside(0.8, 2.12, -2.04)],
    look: [beside(0.14, 1.97, -0.15), beside(0.12, 1.98, -0.15)],
    fov: 19,
    lamp: [beside(-0.5, 3, -1.7), beside(-1.8, 2.8, -0.4)],
    ...{to: beside(0.18, 1.95, 0), wide: 62, power: 2.6},
    ...{focus: 1.86, open: 0.03},
  },
  {
    long: 0.95,
    eye: [beside(-0.97, 2.27, 1.35), beside(-0.9, 2.29, 1.35)],
    look: [beside(-0.35, 2.21, 0.12), beside(-0.33, 2.22, 0.12)],
    fov: 15,
    lamp: [beside(-0.35, 3.2, -1.5), beside(-1.25, 2.9, -0.9)],
    ...{to: beside(-0.2, 2.2, 0), wide: 62, power: 2.4},
    ...{focus: 1.3, open: 0.03},
  },
  {
    long: 2.2,
    eye: [beside(-0.5, 2.35, 2.75), beside(-0.38, 2.38, 2.7)],
    look: [beside(-0.24, 2.33, 0.2), beside(-0.18, 2.35, 0.2)],
    fov: 23,
    lamp: [186, 268].map(degrees => circle(degrees, 1.95, 3.05)),
    ...{to: beside(-0.1, 2.25, 0), wide: 62, power: 4.2},
    ...{focus: 2.5, open: 0.03},
  },
];
// 灯绕着雕像转：0 度在它正前方，180 度在它背后
function circle(degrees, far, high) {
  const a = (degrees * Math.PI) / 180;
  return beside(-0.1 + Math.sin(a) * far, high, Math.cos(a) * far);
}

// 最后一个镜头：圆盘。灯从左到右滑过那一圈字，然后拉开
const DISC = {
  long: 2.3,
  eye: [[0.42, 1.2, -0.2], [0.3, 1.24, -0.16]], // prettier-ignore
  look: [[0.06, 0.56, -2], [0.02, 0.57, -2]], // prettier-ignore
  fov: 24,
  lamp: [[-2, 0.72, -3.1], [1.5, 0.72, -3.1]], // prettier-ignore
  ...{to: [0, 0.2, -1.6], wide: 110, power: 1.5},
  ...{focus: 1.98, open: 0.03},
};
const PULL = 1.4; // 拉开要几秒
const WORDS = [0, 0.3, -1.98]; // 圆盘上那行字的正中

const ALL = [...SHOTS, DISC];
const starts = ALL.map((_, i) => ALL.slice(0, i).reduce((sum, {long}) => sum + long, 0));
export const PRELUDE = starts.at(-1) + DISC.long + PULL; // 一共几秒

const between = ([a, b], u) => a.map((v, i) => mix(v, b[i], u));

function shoot(shot, s) {
  const u = Math.min(s / shot.long, 1);
  const last = shot === DISC;
  const lit = smooth(ramp(u, 0, last ? 0.25 : 0.32)) * (1 - (last ? 0 : smooth(ramp(u, 0.72, 1))));
  return {
    eye: between(shot.eye, u),
    look: between(shot.look, u),
    fov: shot.fov,
    lamp: {
      at: between(shot.lamp, u),
      ...{to: shot.to, wide: shot.wide},
      color: IVORY.map(one => one * shot.power * lit),
      slit: shot.slit && [mix(shot.slit[0], shot.slit[1], u), shot.slit[2]],
    },
    focus: {far: shot.focus, open: shot.open},
  };
}

// t：离俯冲还有几秒，负的
export function preludeAt(t) {
  const s = t + PRELUDE;
  const shot = starts.findLastIndex(start => s >= start - 1e-9);
  const own = s - starts[shot];
  const start = flightAt(0); // 天色、灯火都是起飞那一刻的，拉开的时候慢慢透出来
  const now = {...start, ...shoot(ALL[shot], own), shot, world: 0, line: 0, rush: 0, statue: shot > 0 && shot < SHOTS.length}; // prettier-ignore
  if (ALL[shot] !== DISC) return now;
  const pulled = ramp(own, DISC.long, DISC.long + PULL);
  now.line = smooth(ramp(own, 0.35, 0.95)) * (1 - smooth(ramp(pulled, 0, 0.3)));
  return pulled > 0 ? pull(now, start, pulled) : now;
}

// 一下拉开，从圆盘上的特写退到起飞的地方。pulled：拉开了几成
function pull(now, start, pulled) {
  const u = pulled ** 3 * (pulled * (pulled * 6 - 15) + 10); // 两头都是慢慢起、慢慢停
  const eye = recede(now.eye, start.eye, u);
  const dimmer = 1 - smooth(ramp(pulled, 0.1, 0.62));
  return {
    ...now,
    ...{eye, look: hold(now, start, eye, u)},
    fov: mix(now.fov, start.fov, u),
    lamp: {...now.lamp, color: now.lamp.color.map(one => one * dimmer)},
    world: smooth(ramp(pulled, 0, 0.85)),
    rush: smooth(ramp(pulled, 0, 0.15)),
    focus: {
      far: now.focus.far * (size(eye) / size(now.eye)),
      open: now.focus.open * (1 - smooth(ramp(pulled, 0, 0.35))),
    },
  };
}
// 从 a 退到 b。离圆心的远近按倍数涨，不按米数涨，看着才是匀匀地往后退，不是先慢后快地弹出去
function recede(a, b, u) {
  const far = Math.exp(mix(Math.log(size(a)), Math.log(size(b)), u));
  const way = between([a, b].map(v => v.map(one => one / size(v))), u); // prettier-ignore
  return way.map(one => (one * far) / size(way));
}
// 镜头一路咬住圆盘上那行字：字离画面正中偏多少，从特写里的样子慢慢换成起飞时的样子。返回该看着哪一点
function hold(now, start, eye, u) {
  const off = ({eye: from, look}) => less(angles(less(look, from)), angles(less(WORDS, from)));
  const words = angles(less(WORDS, eye));
  const [yaw, pitch] = between([off(now), off(start)], u).map((v, i) => v + words[i]);
  const ahead = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const reach = mix(size(less(now.look, now.eye)), size(less(start.look, start.eye)), u);
  return eye.map((v, i) => v + ahead[i] * reach);
}
const size = v => Math.hypot(...v);
const less = (a, b) => a.map((v, i) => v - b[i]);
const angles = ([x, y, z]) => [Math.atan2(x, -z), Math.atan2(y, Math.hypot(x, z))]; // 往右偏多少，往上抬多少

// 哪一刻响哪一声：每个镜头亮起来的时候一个低音，拉开时一阵风。声音见 sound.js
export const CUES = [
  [0.1, 'dark'],
  [starts[1], 'fold'],
  [starts[2], 'hand'],
  [starts[3], 'face'],
  [starts[4], 'word'],
  [starts[4] + DISC.long - 0.2, 'lift'],
].map(([at, name]) => [at - PRELUDE, name]);
