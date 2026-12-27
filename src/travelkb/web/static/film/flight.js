// 进柱廊的那一镜，一镜到底：黄昏，从教堂顶上往下看，两臂抱着广场；俯冲下来，贴着水面拉平；然后是希区柯克变焦，
// 人往前冲，镜头同时往外拉，两臂之间那道门一直一样大，门后面的桥、远山和月亮急速退远，两臂从画面外面围过来；
// 落在圆心的那一刻，四排柱子正好并成一排。一路上是移动延时：天在黑，月亮在升，落地时刚好坐上方尖碑的尖。
// 全是「第几秒」的函数，不记状态，也不碰画图，tests/workflow/test_film_flight.py 单独拿出来测。
import {Track, mix, ramp, smooth} from './track.js';

const degrees = n => (n * Math.PI) / 180;

export const LANDING = 9; // 第几秒落在圆心
export const EYE = 2.05; // 站在圆盘上，眼睛离水面几米
export const LENS = 40; // 落地以后镜头的视角（度）
const GATE = 59; // 门离圆心几米
const LEVEL = 4.8; // 第几秒拉平，开始直直地往前冲
const RUSH = 97; // 拉平的时候离圆心还有几米

// 俯冲：在广场后面偏右的高处停一停，往左下方扎下去，收到中轴线上
const x = new Track([[0, 70], [1, 66.5], [2.1, 45], [3, 23], [3.8, 8], [LEVEL, 0]]); // prettier-ignore
const y = new Track([[0, 128], [1, 126], [1.9, 101], [2.7, 57], [3.3, 27], [3.9, 10], [4.5, 3.5], [5.4, EYE], [LANDING, EYE]]); // prettier-ignore
const z = new Track([[0, 302], [1, 296], [2, 262], [2.8, 219], [3.4, 180], [4.1, 131], [LEVEL, RUSH]]); // prettier-ignore
// 转弯时往里侧一侧；镜头放宽，才显得快
const roll = new Track([[0, 0], [1.2, 0], [2.4, -0.2], [3.7, 0.08], [LEVEL, 0]]); // prettier-ignore
const wide = new Track([[0, 38], [1, 39], [2.9, 70], [LEVEL, 70]]); // prettier-ignore
// 眼睛看着哪儿：先望过整座广场，扎下去时盯着圆盘，拉平以后平视前方
const lookY = new Track([[0, 8], [1, 8], [2.5, 4], [LEVEL, EYE], [LANDING, EYE]]); // prettier-ignore
const lookZ = new Track([[0, -300], [1, -280], [2.7, -40], [3.8, -42], [LEVEL, -60], [LANDING, -60]]); // prettier-ignore

// 移动延时：天还差多少度转到落地那一刻；太阳落到多低；两岸的灯亮到几成；镜头开多大
const sky = new Track([[0, 25], [5, 11.5], [7.8, 2.6], [LANDING - 0.3, 0.2], [LANDING, 0]]); // prettier-ignore
const altitude = new Track([[0, -4.4], [2.4, -7.8], [5.8, -13.6], [LANDING, -15.5]]); // prettier-ignore
const evening = new Track([[0, 0.3], [3.4, 0.9], [5, 1], [LANDING, 1]]); // prettier-ignore
const exposure = new Track([[0, 0.8], [2.4, 0.95], [5.8, 1.2], [LANDING, 1.2]]); // prettier-ignore

// 出发那一刻的颜色，蓝调时刻：人朝东，太阳在背后刚落下去，天边一抹玫瑰，地是深蓝的
export const DUSK = {
  uZenith: '#16285c',
  uMid: '#5b5c98',
  uHorizon: '#b27f7a',
  uAmbient: '#22305a',
  uFog: '#2a3a6a',
  cloudLit: '#e0a088',
  cloudDark: '#3a4170',
  deep: '#070f24',
};

// 冲到门前多远，镜头就得多宽，门才一直一样大
const keepsGate = far => (Math.tan(degrees(LENS / 2)) * GATE) / (GATE + far);

export function flightAt(t) {
  const last = ramp(t, LEVEL, LANDING);
  const far = t < LEVEL ? z.at(t) : RUSH * (1 - last) ** 2; // 越近越慢，稳稳停住
  const zoom = smooth(ramp(t, 3.6, LEVEL + 0.2)); // 从俯冲的宽镜头一下推成长焦
  const open = Math.exp(mix(Math.log(Math.tan(degrees(wide.at(t) / 2))), Math.log(keepsGate(far)), zoom));
  return {
    eye: [x.at(t), y.at(t), far],
    look: [0, lookY.at(t), lookZ.at(t)],
    fov: (Math.atan(open) * 360) / Math.PI,
    roll: roll.at(t),
    level: smooth(ramp(t, 4, 6)), // 画框往上移了几成，见 piazza.js 的 HORIZON
    sky: degrees(sky.at(t)),
    altitude: altitude.at(t),
    dusk: 1 - smooth(ramp(t, 1, 6)), // 蓝调时刻还剩几成
    evening: evening.at(t),
    exposure: exposure.at(t),
    rush: 1 - smooth(ramp(t, LANDING - 1.2, LANDING)), // 飞得有多急：动态模糊、水和云跑多快，都看它
  };
}
