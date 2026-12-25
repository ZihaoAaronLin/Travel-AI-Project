// 刻音符。谱号、音符、升号、休止符都是用代码画的，不借任何字体；画在一张大图上，一格一个。
// 每格宽高都是 8「间」（五线谱两条线之间叫一间），正中是原点，y 朝上。
import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter} from '../vendor/three.js';
import {NUMERALS} from './fonts.js';

export const GRID = 4; // 4 × 4 格
export const SPAN = 8; // 一格是几间
export const CLEF = 0.75; // 谱号的 G 线在格子正中往下几间
const CELL = 192;

// 笔画：沿着一串 [x, y, 粗细] 描过去，中间平滑地过渡，像蘸水笔
function brush(g, points) {
  const at = i => points[Math.min(Math.max(i, 0), points.length - 1)];
  g.beginPath();
  for (let i = 0; i < points.length - 1; i++)
    for (let u = 0; u < 1; u += 0.02) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const [x, y, wide] = [0, 1, 2].map(
        k =>
          0.5 *
          (2 * b[k] +
            (c[k] - a[k]) * u +
            (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u ** 2 +
            (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3),
      );
      g.moveTo(x, y);
      g.arc(x, y, Math.max(wide, 0.04) / 2, 0, Math.PI * 2);
    }
  g.fill();
}
const bar = (g, x, y, wide, high) => g.fillRect(x - wide / 2, y - high / 2, wide, high);
function shape(g, start, ...curves) {
  g.beginPath();
  g.moveTo(...start);
  curves.forEach(curve => (curve.length === 2 ? g.lineTo(...curve) : g.bezierCurveTo(...curve)));
  g.fill();
}

function head(g, x = 0, y = 0) {
  g.beginPath();
  g.ellipse(x, y, 0.64, 0.45, 0.38, 0, Math.PI * 2);
  g.fill();
}
const flagUp = (g, top) => shape(g, [0.5, top], [0.62, top - 0.85, 1.62, top - 1.2, 1.42, top - 2.5], [1.34, top - 1.6, 0.86, top - 1.1, 0.5, top - 0.95]); // prettier-ignore
const flagDown = (g, low) => shape(g, [-0.62, low], [-0.5, low + 0.85, 0.5, low + 1.2, 0.3, low + 2.5], [0.22, low + 1.6, -0.26, low + 1.1, -0.62, low + 0.95]); // prettier-ignore

function sharp(g) {
  bar(g, -0.23, -0.06, 0.1, 2.7);
  bar(g, 0.23, 0.06, 0.1, 2.7);
  for (const y of [-0.5, 0.5]) shape(g, [-0.55, y - 0.26], [0.55, y], [0.55, y + 0.26], [-0.55, y]);
}
function doubleSharp(g) {
  for (const side of [-1, 1]) {
    brush(g, [[-0.42, -0.42 * side, 0.14], [0, 0, 0.1], [0.42, 0.42 * side, 0.14]]); // prettier-ignore
    for (const end of [-1, 1]) bar(g, 0.4 * end, 0.4 * end * side, 0.26, 0.26);
  }
}
function trebleClef(g) {
  brush(g, [
    ...[[-0.1, -0.42, 0.1], [-0.42, 0.02, 0.16], [-0.12, 0.6, 0.24], [0.6, 0.62, 0.3], [1.02, -0.08, 0.34]], // 中间那个圈
    ...[[0.72, -0.86, 0.26], [-0.1, -1.08, 0.18], [-0.98, -0.72, 0.28], [-1.3, 0.12, 0.42], [-0.88, 1.12, 0.36]], // 绕到左边最粗的地方
    ...[[-0.1, 2.1, 0.26], [0.5, 3.0, 0.24], [0.6, 3.82, 0.16], [0.3, 4.3, 0.1]], // 往右上走
    ...[[-0.08, 3.7, 0.12], [-0.12, 2.7, 0.14], [0.08, 1.0, 0.15], [0.36, -1.0, 0.15], [0.46, -2.0, 0.17]], // 翻过顶，一竖下来
    ...[[0.12, -2.66, 0.18], [-0.46, -2.7, 0.24], [-0.72, -2.3, 0.4]], // 底下的钩
  ]); // prettier-ignore
  g.beginPath();
  g.arc(-0.56, -2.22, 0.34, 0, Math.PI * 2);
  g.fill();
}
const rest = g => brush(g, [[-0.3, 1.45, 0.08], [0.3, 0.72, 0.42], [-0.12, 0.16, 0.34], [0.42, -0.62, 0.12], [-0.26, -0.52, 0.32], [-0.3, -1.02, 0.2], [0.14, -1.42, 0.06]]); // prettier-ignore
function digit(g, text) {
  g.save();
  g.scale(1, -1);
  g.font = `700 2.7px ${NUMERALS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 0, 0.08);
  g.restore();
}

// 名字 → 怎么画。顺序就是在大图里的格子
const DRAW = {
  up(g) {
    head(g);
    bar(g, 0.56, 1.82, 0.13, 3.4);
    flagUp(g, 3.5);
  },
  down(g) {
    head(g);
    bar(g, -0.56, -1.82, 0.13, 3.4);
    flagDown(g, -3.5);
  },
  clef(g) {
    g.translate(0, -CLEF); // 谱号比一格高，往下挪一点才画得全
    trebleClef(g);
  },
  sharp,
  doubleSharp,
  rest,
  pair(g) {
    head(g, -1.3, -1.5);
    head(g, 1.0, -1.1);
    bar(g, -0.74, 0.12, 0.13, 3.1);
    bar(g, 1.56, 0.5, 0.13, 3.1);
    shape(g, [-0.8, 1.7], [1.62, 2.08], [1.62, 1.6], [-0.8, 1.22]);
  },
  sixteenth(g) {
    head(g);
    bar(g, 0.56, 1.82, 0.13, 3.4);
    flagUp(g, 3.5);
    flagUp(g, 2.75);
  },
  head,
  six: g => digit(g, '6'),
  eight: g => digit(g, '8'),
  dash: g => bar(g, 0, 0, 2.1, 0.13), // 加线
  barline: g => bar(g, 0, 0, 0.13, 4),
  star: g => shape(g, [0, 3.6], [0.22, 0.6, 0.6, 0.22, 3.6, 0], [0.6, -0.22, 0.22, -0.6, 0, -3.6], [-0.22, -0.6, -0.6, -0.22, -3.6, 0], [-0.6, 0.22, -0.22, 0.6, 0, 3.6]), // prettier-ignore
};
const NAMES = Object.keys(DRAW);
export const cellOf = name => [NAMES.indexOf(name) % GRID, Math.floor(NAMES.indexOf(name) / GRID)];

// 一张图大家共用，只画一次
let made = null;
export const engrave = () => (made ??= draw());

function draw() {
  const canvas = Object.assign(document.createElement('canvas'), {width: GRID * CELL, height: GRID * CELL});
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#fff';
  for (const name of NAMES) {
    const [column, row] = cellOf(name);
    g.save();
    g.translate((column + 0.5) * CELL, (row + 0.5) * CELL);
    g.scale(CELL / SPAN, -CELL / SPAN);
    DRAW[name](g);
    g.restore();
  }
  const texture = new CanvasTexture(canvas);
  return Object.assign(texture, {
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: 8,
  });
}
