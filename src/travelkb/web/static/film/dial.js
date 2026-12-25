// 表盘和表圈用到的两张图，都是代码画的：数字和小星，表圈上的雕花。
import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from '../vendor/three.js';
import {NUMERALS} from './fonts.js';
import {mix} from './track.js';

// 钟的几个尺寸，都是离钟心几米
export const RADIUS = 11; // 光圈的边
export const DIAL_IN = 11.72; // 表盘的里沿
export const DIAL_OUT = 14.5; // 表盘的外沿
const NUMBER = 12.92; // 数字排在离钟心几米的一圈上
const FINE = {magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, anisotropy: 16};

const TAU = Math.PI * 2;

// 整张表盘摊平了画。红通道是数字，绿通道是半点钟的小星
export function dialTexture(size = 4096) {
  const canvas = Object.assign(document.createElement('canvas'), {width: size, height: size});
  const g = canvas.getContext('2d');
  const k = size / 2 / DIAL_OUT;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.setTransform(k, 0, 0, k, size / 2, size / 2); // 从这儿起，单位是米
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.globalCompositeOperation = 'lighter';
  const at = (hour, r, draw) => {
    g.save();
    g.rotate((hour / 24 - 0.5) * TAU);
    g.translate(0, -r);
    draw();
    g.restore();
  };
  g.fillStyle = '#f00';
  g.font = `400 1.3px ${NUMERALS}`;
  for (let hour = 1; hour <= 24; hour++) at(hour, NUMBER, () => g.fillText(String(hour), 0, 0.02));
  g.fillStyle = '#0f0';
  for (let hour = 0.5; hour < 24; hour++) at(hour, NUMBER, () => spark(g));
  return Object.assign(new CanvasTexture(canvas), FINE);
}

// 半点钟的位置：一颗四角星，上下各一粒小珠
function spark(g) {
  const [far, near] = [0.3, 0.055];
  g.beginPath();
  for (let i = 0; i <= 8; i++) {
    const [r, a] = [i % 2 ? near : i % 4 ? far * 0.62 : far, (i / 8) * TAU - Math.PI / 2];
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (const y of [-0.46, 0.46]) {
    g.moveTo(0.03, y);
    g.arc(0, y, 0.03, 0, TAU);
  }
  g.fill();
}

// 表圈上的雕花：一小时一格，首尾相接绕一圈。越亮的地方越高，着色器拿它算出凹凸
export function scrollTexture() {
  const [W, H] = [1024, 160];
  const canvas = Object.assign(document.createElement('canvas'), {width: W, height: H});
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const beads = vine(W, H);
  const layers = 14;
  // 每一粒从大到小、从暗到亮叠着画，连起来就是圆鼓鼓的浮雕。左右各多画一遍，接缝才对得上
  for (let i = 0; i < layers; i++) {
    const u = i / (layers - 1);
    const grey = Math.round(30 + 225 * Math.sqrt(1 - (1 - u) ** 2));
    g.fillStyle = `rgb(${grey},${grey},${grey})`;
    g.beginPath();
    for (const [x, y, r] of beads)
      for (const shift of [-W, 0, W]) {
        if (x + shift < -H || x + shift > W + H) continue;
        g.moveTo(x + shift + r * (1 - u), y);
        g.arc(x + shift, y, Math.max(r * (1 - u), 0.6), 0, TAU);
      }
    g.fill();
  }
  const texture = Object.assign(new CanvasTexture(canvas), FINE);
  texture.wrapS = RepeatWrapping;
  return texture;
}

// 卷草纹：一条波浪形的藤，每个弯里分出一枝，越卷越细，卷成一个涡；藤上生着尖叶。返回一串 [x, y, 半径]
function vine(W, H) {
  const beads = [];
  const wave = x => H * (0.5 + 0.17 * Math.sin((x / W) * TAU * 2));
  for (let x = 0; x < W; x += 2) beads.push([x, wave(x), H * 0.05]);
  for (let n = 0; n < 4; n++) {
    const side = n % 2 ? -1 : 1; // 藤往下弯，涡就在上面；往上弯，就在下面
    const [cx, cy] = [((n + 0.5) / 4) * W, H * (0.5 - side * 0.1)];
    curl(beads, cx, cy, side, H);
    // 每个弯里四片叶：[从涡心左右几格长出来, 往哪边歪, 多长]
    for (const [from, lean, long] of [
      [-0.95, -0.5, 0.34],
      [-0.62, 0.55, 0.26],
      [0.7, 0.9, 0.36],
      [1.02, -0.15, 0.26],
    ]) {
      // prettier-ignore
      const root = cx + from * H;
      leaf(beads, root, wave(root), side * (from * lean < 0 ? 1 : -1), lean, long * H);
    }
  }
  return beads;
}

function curl(beads, cx, cy, side, H) {
  for (let u = 0; u <= 1; u += 0.004) {
    const a = 2.7 - u * TAU * 1.5; // 从左下方分出来，贴着藤往右，再往上卷
    const r = H * mix(0.42, 0.045, u ** 0.72);
    beads.push([cx + Math.cos(a) * r * 1.12, cy + side * Math.sin(a) * r, H * mix(0.05, 0.026, u)]);
  }
  beads.push([cx, cy, H * 0.062]); // 涡心一粒珠
}

// 一片叶：从藤上斜着长出去，中间鼓，两头尖
function leaf(beads, x, y, side, lean, long) {
  for (let u = 0; u <= 1; u += 0.02) {
    const bend = lean * u + 0.35 * Math.sin(u * 2);
    beads.push([
      x + bend * long,
      y - side * u * long * 0.82,
      Math.max(Math.sin(u * Math.PI) ** 0.8 * long * 0.17, 1),
    ]);
  }
}
