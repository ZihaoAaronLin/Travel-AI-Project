// 片头：夜里从台伯河走进圣彼得广场。圣天使堡的倒影，圣天使桥，贝尼尼的天使，大教堂正面，中殿的拱顶，仰头看柱廊，
// 最后是地上那块石盘；然后上到穹顶，接 arrive.js 的俯冲。全是真照片，谁拍的见 vendor/rome/README.md。
// 每张照片按它自己的透视搭成一个盒子（地面、天花、两边、尽头），镜头往里走，近处远处自然错开，见 plates.js。
// 全是「第几秒」的函数，起飞是 0，这里都是负的。tests/workflow/test_film_reel.py 单独拿出来测。
import {mix, ramp, smooth} from './track.js';

// photo：哪张；long：几秒；at：盒子有多大（米）：眼睛离地 low、离天花 high、离两边 side、离尽头 far；
// eye：人从哪儿走到哪儿 [右, 上, 前]；turn：头往右、往上转多少（度）；fov、roll：视角和侧倾（度），都是 [从, 到]；
// settle：头转到位以后慢慢停住，不写就是匀速；light：照片调多亮；sweep：黑里一道光从哪儿扫到哪儿（画面宽的几成），没有就是整张都亮
const SHOTS = [
  {
    photo: 'river',
    long: 5,
    at: {low: 5, far: 60},
    eye: [[-1, 0.6, 0], [0.4, 0.2, 5]],
    turn: [[1.3, -4.2], [0.8, 6.4]],
    settle: true,
    fov: [28.5, 28.5],
    light: 1.1,
  },
  {
    photo: 'bridge',
    long: 3.2,
    at: {low: 1.65, side: 5.5, far: 22},
    eye: [[0, 0.5, 0.7], [0, 0.1, 5.8]],
    turn: [[0, 1.5], [0, 2.5]],
    fov: [44, 43],
    light: 1.05,
  },
  {
    photo: 'angel',
    long: 3,
    at: {far: 10},
    eye: [[0.5, -1.7, 4], [0.1, 0.75, 4.4]],
    turn: [[0, 0], [0, 0]],
    fov: [30, 27],
    roll: [-1.5, 1],
    light: 0.9,
    sweep: [-0.75, 0.8],
  },
  {
    photo: 'front',
    long: 2.8,
    at: {low: 1.7, far: 90},
    eye: [[0, 0.2, -1], [0, 0.6, 11]],
    turn: [[0, 10.4], [0, 13.2]],
    fov: [32, 31],
    light: 0.62,
  },
  {
    photo: 'nave',
    long: 3,
    at: {far: 10},
    eye: [[0, -3.4, 1], [0, 3.1, 1.6]],
    turn: [[0, 0], [0, 0]],
    fov: [28, 27],
    roll: [0, 5],
    light: 0.85,
  },
  {
    photo: 'above',
    long: 2.8,
    at: {far: 10},
    eye: [[0, 0, 5.6], [0, 0, 1.9]],
    turn: [[0, 0], [0, 0]],
    fov: [47, 47],
    roll: [-34, 6],
    light: 2.1,
  },
  {
    photo: 'disc',
    long: 3.2,
    at: {far: 10},
    eye: [[-1.5, 1.4, 5.2], [-0.12, 0.05, 1.3]],
    turn: [[0, 0], [0, 0]],
    fov: [38, 38],
    roll: [16, 0],
    light: 1,
    sweep: [-0.9, 0.9],
  },
]; // prettier-ignore

const starts = SHOTS.map((_, i) => SHOTS.slice(0, i).reduce((sum, {long}) => sum + long, 0));
export const REEL = starts.at(-1) + SHOTS.at(-1).long; // 一共几秒
export const PHOTOS = SHOTS.map(({photo}) => photo);

const between = ([a, b], u) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], u)) : mix(a, b, u));

// t：离起飞还有几秒，负的
export function reelAt(t) {
  const s = Math.min(Math.max(t + REEL, 0), REEL - 1e-6);
  const shot = starts.findLastIndex(start => s >= start);
  const {photo, long, at, eye, turn, fov, roll = [0, 0], light, sweep, settle} = SHOTS[shot];
  const u = (s - starts[shot]) / long;
  const shown = smooth(ramp(u * long, 0, 0.7)) * (1 - smooth(ramp(u * long, long - 0.45, long))); // 每个镜头从黑里亮起来，又暗回黑里
  return {
    ...{shot, photo, at},
    eye: between(eye, u),
    turn: between(turn, settle ? smooth(u) : u),
    fov: between(fov, u),
    roll: between(roll, u),
    light: light * shown,
    sweep: sweep ? between(sweep, smooth(ramp(u, 0.02, 0.98))) : null,
  };
}

// 每个镜头亮起来的时候响一声。声音见 sound.js
const SOUNDS = ['dark', 'fold', 'hand', 'face', 'fold', 'hand', 'word'];
export const CUES = starts.map((start, i) => [start - REEL + 0.15, SOUNDS[i]]);
