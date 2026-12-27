// 一夜走过去，天亮。站在圆心朝东看：月亮从正前方升起来，升出画框，满天的星跟着转；然后东边发白，
// 太阳从月亮升起的老地方出来，第一缕光先点着方尖碑的尖，再从圣人像、檐口、柱子上一路滑到水面。
// 全是「天开始亮以后第几秒」的函数，不记状态，也不碰画图。
import {Track, clamp, ramp, smooth} from './track.js';

const degrees = n => (n * Math.PI) / 180;
const TURN = degrees(78); // 这一夜，天转过去多少
const LATITUDE = degrees(47.5); // 布达佩斯的纬度：天绕着北极星转，北极星就有这么高
// 朝东站着，左手是北。天轴从左下斜着指向左上，所以东边升起来的东西都往右上方走
const AXIS = [-Math.cos(LATITUDE), Math.sin(LATITUDE), 0];

export const LASTS = 17; // 从月下到太阳升稳，一共几秒
export const SPARK = 9.4; // 第一缕光点着方尖碑的尖
const FLOOD = 13.6; // 光滑到水面

const altitude = new Track([[0, -15.5], [3.2, -14.5], [6, -8], [8.4, -2.6], [SPARK, -0.6], [12, 1.4], [LASTS, 2.7]]); // prettier-ignore
const high = new Track([[SPARK - 1.6, -2.2], [SPARK, -0.6], [FLOOD, 2.4], [LASTS, 3.7]]); // prettier-ignore
const exposure = new Track([[0, 1.2], [4.4, 1.2], [SPARK - 0.8, 0.8], [LASTS, 0.78]]); // prettier-ignore
const line = new Track([[SPARK - 0.6, 46], [SPARK, 41], [10.6, 24], [11.6, 17], [FLOOD, -3]]); // prettier-ignore

// 绕天轴转 angle：正着转是从西往东，天是反过来的，所以调用时给负的
export function wheel([x, y, z], angle) {
  const [a, b, c] = AXIS;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const along = (a * x + b * y + c * z) * (1 - cos);
  return [
    x * cos + (b * z - c * y) * sin + a * along,
    y * cos + (c * x - a * z) * sin + b * along,
    z * cos + (a * y - b * x) * sin + c * along,
  ];
}

// 日出那一刻的颜色。平时的天色都压着饱和度，这里放开：天顶还是夜里的蓝，往下是玫瑰，贴着天边是金
export const GLORY = {
  uZenith: '#123a74',
  uMid: '#58709a',
  uHorizon: '#d99a6c',
  uGlow: '#ffa347',
  uSun: '#ffcf8c',
  uAmbient: '#3a4160',
  uFog: '#8a6e6c',
  cloudLit: '#f5a878',
  cloudDark: '#4d4f70',
  deep: '#0a1424',
};

// s：天开始亮以后第几秒，还在月下就是 0
export function dawnAt(s) {
  const turned = TURN * smooth(ramp(s, 0, 8.6));
  return {
    axis: AXIS,
    turned: -turned, // 天转过了多少
    moon: 1 - smooth(ramp(turned, degrees(24), degrees(66))), // 月光还剩几成
    altitude: altitude.at(s), // 太阳多高（度）
    line: line.at(s), // 光滑到多高（米），这条线以上是亮的
    high: degrees(high.at(s)), // 太阳在画面里离天边多高
    sun: smooth(ramp(s, SPARK - 0.7, FLOOD + 1)), // 阳光多强
    glory: smooth(ramp(s, 5.4, SPARK + 2.6)), // 天色换成日出那一刻的，换了几成
    exposure: exposure.at(s), // 镜头开多大。天快亮时收小，第一缕光才显得出来
    day: clamp(ramp(s, 4.5, LASTS - 1)), // 从夜到早晨走了几成
  };
}
