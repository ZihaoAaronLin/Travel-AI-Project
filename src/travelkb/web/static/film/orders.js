// 柱子：一条轮廓线转一圈。照圣彼得广场那种托斯卡纳柱，高 12.6 米，半径按 1 算，立起来的时候再放大。
import {Carving, circle} from './carve.js';
import {clamp, mix, ramp, smooth} from './track.js';

const shade = y => 1 - 0.55 * smooth(ramp(y, 9.5, 12.6)) - 0.25 * smooth(ramp(y, 0.7, 0)); // 越往上越照不到天光
const TORUS = [[1.2, 0.3], [1.31, 0.33], [1.36, 0.42], [1.36, 0.5], [1.31, 0.59], [1.2, 0.62]]; // prettier-ignore
const SHAFT = [
  TORUS,
  [[1.2, 0.62], [1.2, 0.69]],
  [[1.17, 0.69], [1.06, 0.77], [1.005, 0.9], ...swell(0.9, 11.7), [0.83, 11.7]],
  [[0.83, 11.7], [0.91, 11.73], [0.935, 11.8], [0.91, 11.87], [0.83, 11.9]],
  [[0.83, 11.9], [0.83, 12.12]],
  [[0.89, 12.12], [0.89, 12.18]],
  [[0.92, 12.18], [1.02, 12.24], [1.1, 12.32], [1.14, 12.42]],
]; // prettier-ignore
// 收分：下面三分之一几乎一样粗，往上才慢慢收，看着才挺
function swell(from, to) {
  return Array.from({length: 11}, (_, i) => {
    const u = (i + 1) / 12;
    return [1.005 - 0.175 * clamp((u - 0.2) / 0.8) ** 1.7, mix(from, to, u)];
  });
}
// sides：凿成多少个面，越多越圆
export const column = sides =>
  new Carving()
    .turn(SHAFT, circle(sides), shade)
    .block(0, 0, 0, 2.72, 0.3, 2.72) // 柱础的方底座
    .block(0, 12.42, 0, 2.4, 0.18, 2.4) // 柱头上的方板
    .geometry();
