// 天色。只由太阳高度决定（度，地平线以下为负），高度是后台按日期、时刻和城市算出来的。
// 整体压着饱和度：夜是蓝，光是黄铜金。太阳落下去以后就没有直射光了，钟只剩天光勾出来的轮廓。
import {Color} from '../vendor/three.js';

// prettier-ignore
const KEYS = [
  // 高度, 天顶, 中段, 地平线, 太阳那一侧的晕, 太阳光, 环境光, 雾, 水底, 夜（0 白天 1 深夜）, 云的亮面, 云的暗面
  [-18, '#03060d', '#070d18', '#0e1724', '#0c1220', '#66738f', '#0c121d', '#0a101a', '#02040a', 1.0, '#131a28', '#05070c'],
  [-10, '#050b19', '#0f192e', '#222d44', '#2c2c3e', '#5f6b84', '#121a2b', '#151d2d', '#03060d', 0.95, '#2a3146', '#0a0e18'],
  [-5, '#0b1730', '#293249', '#6b5b5e', '#9c6a45', '#6f7180', '#252c40', '#323a4d', '#050a14', 0.8, '#8c6c64', '#1b2031'],
  [-1, '#1a3150', '#575f73', '#b88c69', '#c08a54', '#a08c7c', '#3a4252', '#6a6a72', '#08121c', 0.5, '#c29c80', '#3b404f'],
  [4, '#2a496c', '#7a828b', '#c9aa89', '#c89055', '#f6c28a', '#606a77', '#9a948e', '#0c1c28', 0.15, '#dcc4a9', '#6b6d76'],
  [12, '#365e88', '#7a95a8', '#c4bcac', '#a88256', '#fbdfb2', '#71808e', '#95a1a9', '#0f2430', 0.0, '#f0e9dc', '#828d97'],
  [35, '#3c6894', '#82a0b4', '#b8c3c6', '#a88c62', '#fdeed4', '#7d8f9c', '#9eabb2', '#122a36', 0.0, '#f6f4ef', '#96a2ab'],
];
const NAMES = ['zenith', 'mid', 'horizon', 'glow', 'sun', 'ambient', 'fog', 'deep'];
const table = KEYS.map(key => ({
  altitude: key[0],
  night: key[9],
  cloudLit: new Color(key[10]),
  cloudDark: new Color(key[11]),
  ...Object.fromEntries(NAMES.map((name, i) => [name, new Color(key[i + 1])])),
}));

export function paletteAt(altitude, out) {
  let i = 0;
  while (i < table.length - 2 && altitude > table[i + 1].altitude) i++;
  const a = table[i],
    b = table[i + 1];
  const u = Math.min(1, Math.max(0, (altitude - a.altitude) / (b.altitude - a.altitude)));
  for (const name of [...NAMES, 'cloudLit', 'cloudDark'])
    (out[name] ??= new Color()).copy(a[name]).lerp(b[name], u);
  out.night = a.night + (b.night - a.night) * u;
  return out;
}
