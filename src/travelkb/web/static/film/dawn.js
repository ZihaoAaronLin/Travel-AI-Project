// 一夜走过去，天亮。站在石盘上朝北看：满天的星绕着正前方的北极星转，东边（右手）先发白；
// 第一缕光先点着圣人像的头顶，再从檐口、柱子上一路滑到地面，给每样东西朝东的那条边镀上金。
// 全是「天开始亮以后第几秒」的函数，不记状态，也不碰画图。
import {Track, clamp, ramp, smooth} from './track.js';

const degrees = n => (n * Math.PI) / 180;
const TURN = degrees(78); // 这一夜，天转过去多少
const LATITUDE = degrees(41.9); // 罗马的纬度：北极星就有这么高

export const LASTS = 17; // 从夜里到太阳升稳，一共几秒
export const SPARK = 9.4; // 第一缕光点着圣人像的头顶
const FLOOD = 13.6; // 光滑到地面

const altitude = new Track([[0, -15.5], [3.2, -14.5], [6, -8], [8.4, -2.6], [SPARK, -0.6], [12, 1.4], [LASTS, 2.7]]); // prettier-ignore
const line = new Track([[SPARK - 0.6, 28], [SPARK, 24], [10.6, 18], [11.8, 12], [FLOOD, -1]]); // prettier-ignore

// 日出那一刻的颜色：天顶还是夜里的蓝，往下是玫瑰，贴着天边是金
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
};
// 夜里：灯火通明的城，天是墨蓝的，看不见银河
export const NIGHT = {
  uZenith: '#05070f',
  uMid: '#0a0e1b',
  uHorizon: '#161a28',
  uGlow: '#000000',
  uSun: '#000000',
  cloudLit: '#121726',
  cloudDark: '#05070e',
};

// s：天开始亮以后第几秒，还在夜里就是 0
export function dawnAt(s) {
  return {
    axis: [0, Math.sin(LATITUDE), -Math.cos(LATITUDE)], // 天绕哪根轴转：指着北极星，就在正前方
    turned: -TURN * smooth(ramp(s, 0, 8.6)), // 天转过了多少
    altitude: altitude.at(s), // 太阳多高（度）
    line: line.at(s), // 光滑到多高（米），这条线以上是亮的
    sun: smooth(ramp(s, SPARK - 0.7, FLOOD + 1)), // 阳光多强
    night: 1 - smooth(ramp(s, 1.5, 5.5)), // 夜色还剩几成
    glory: smooth(ramp(s, 5.4, SPARK + 2.6)), // 天色换成日出那一刻的，换了几成
    day: clamp(ramp(s, 4.5, LASTS - 1)), // 从夜到早晨走了几成
  };
}
