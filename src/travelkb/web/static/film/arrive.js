// 从穹顶飞进柱廊，一镜到底：先站在拍照的人站的地方，慢慢往前；掠过大教堂正面那排圣像的头顶，扎向广场，贴地拉平，
// 再慢慢滑向石盘。四排柱子一路像一堵发光的墙，踏上石盘的那一刻并成一排，全打开了。
// 全是「起飞以后第几秒」的函数，不记状态，也不碰画图，tests/workflow/test_film_arrive.py 单独拿出来测。
import {Track, mix, ramp, smooth} from './track.js';

export const LANDING = 9.4; // 第几秒踏上石盘
export const LENS = 44; // 落地以后镜头的视角（度）
export const SHIFT = 0.1; // 落地以后画框往上移几成：柱子才根根笔直，天也留得多

const x = new Track([[0, -333.8], [1.6, -322], [2.5, -262], [3.2, -186], [3.9, -112], [4.6, -67], [5.4, -43]]); // prettier-ignore
const y = new Track([[0, 118.3], [1.6, 114], [2.5, 92], [3.2, 72], [3.9, 40], [4.6, 13], [5.4, 2.2], [6.6, 0.3], [LANDING, 0]]); // prettier-ignore
const z = new Track([[0, 35.6], [1.6, 35.4], [2.5, 33.5], [3.2, 29], [3.9, 20], [4.6, 11.4], [5.4, 6]]); // prettier-ignore
const yaw = new Track([[0, 1.575], [1.6, 1.565], [2.5, 1.53], [3.2, 1.43], [3.9, 1.16], [4.6, 0.86], [5.4, 0.66]]); // prettier-ignore
const pitch = new Track([[0, -0.272], [1.6, -0.276], [2.5, -0.31], [3.2, -0.35], [3.9, -0.31], [4.6, -0.13], [5.4, -0.01], [6, 0]]); // prettier-ignore
const fov = new Track([[0, 26.4], [1.6, 28], [2.5, 38], [3.2, 50], [4.6, 58], [5.4, 56]]); // prettier-ignore
const roll = new Track([[0, 0], [2.4, 0], [3.5, -0.16], [4.5, -0.05], [5.2, 0]]); // prettier-ignore
const air = new Track([[0, 1], [3.8, 1], [4.9, 0], [LANDING, 0]]); // prettier-ignore

// 拉平以后：走得越来越慢，稳稳停在石盘上
const glide = t => (1 - ramp(t, 5.4, LANDING)) ** 2.7;
export function arriveAt(t) {
  const left = t < 5.4 ? 1 : glide(t);
  const settle = smooth(ramp(t, 5.4, LANDING));
  return {
    eye: [x.at(Math.min(t, 5.4)) * left, y.at(t), z.at(Math.min(t, 5.4)) * left],
    yaw: yaw.at(Math.min(t, 5.4)) * left ** 0.8,
    pitch: pitch.at(t),
    fov: t < 5.4 ? fov.at(t) : mix(56, LENS, settle),
    roll: roll.at(t),
    shift: SHIFT * smooth(ramp(t, 4.4, 7)),
    air: air.at(t),
    gold: 1 - smooth(ramp(t, 4.6, LANDING - 0.6)),
    rush: smooth(ramp(t, 1.4, 2.6)) * (1 - smooth(ramp(t, 5, 7.4))), // 飞得有多急，动态模糊看它
  };
}
