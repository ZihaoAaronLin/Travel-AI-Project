// 凿石头的工具：把一条轮廓线转一圈（柱子、栏杆），或者沿着圆弧拖过去（檐部、台阶）。
// 轮廓分成一段一段，段里是圆滑的，段和段之间留着棱。每个点另外带两样：照得到几成天光、是哪一块石头。
import {BufferAttribute, BufferGeometry} from '../vendor/three.js';

export class Carving {
  constructor() {
    this.position = [];
    this.normal = [];
    this.stone = [];
    this.kind = 0; // 是哪一块石头；-1 是铜
  }

  // 三个或四个角，逆时针；n 是每个角的朝向，只给一个就是平的
  face(points, n, open = 1) {
    const order = points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    for (const i of order) {
      this.position.push(...points[i]);
      this.normal.push(...(Array.isArray(n[0]) ? n[i] : n));
      this.stone.push(Array.isArray(open) ? open[i] : open, this.kind);
    }
    return this;
  }

  // 四四方方一块，x、z 是中心，y 是底
  block(x, y, z, w, h, d) {
    const p = (i, j, k) => [x + (i * w) / 2, y + j * h, z + (k * d) / 2];
    this.face([p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1)], [0, 0, 1]);
    this.face([p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1)], [0, 0, -1]);
    this.face([p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1)], [1, 0, 0]);
    this.face([p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1)], [-1, 0, 0]);
    this.face([p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], [0, 1, 0]);
    return this.face([p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)], [0, -1, 0]);
  }

  // 转一圈。pieces 从下往上：[[半径, 高], ...]；outline：横截面，见 circle 和 square
  turn(pieces, outline, open = () => 1) {
    for (const piece of pieces)
      for (let k = 0; k + 1 < piece.length; k++) {
        const [low, high] = [piece[k], piece[k + 1]];
        const [a, b] = [lean(piece, k), lean(piece, k + 1)];
        for (const [from, to] of outline) {
          const at = ({x, z}, [r, y]) => [x * r, y, z * r];
          const out = ({nx, nz}, [up, side]) => [nx * up, -side, nz * up]; // 轮廓往上走，朝外
          this.face(
            [at(from, low), at(to, low), at(to, high), at(from, high)],
            [out(from, a), out(to, a), out(to, b), out(from, b)],
            [open(low[1]), open(low[1]), open(high[1]), open(high[1])],
          );
        }
      }
    return this;
  }

  // 沿着圆弧从 a 拖到 b（弧度，正前方是 0）。pieces 是 [[离圆心几米, 高], ...]，左手边是石头，右手边是空气
  sweep(pieces, a, b, steps, open = 1) {
    const at = (t, [r, y]) => [Math.sin(t) * r, y, -Math.cos(t) * r];
    for (const piece of pieces)
      for (let k = 0; k + 1 < piece.length; k++) {
        const [p, q] = [piece[k], piece[k + 1]];
        const [m, n] = [lean(piece, k), lean(piece, k + 1)];
        const out = (t, [up, side]) => [-Math.sin(t) * up, side, Math.cos(t) * up]; // 轮廓往上走，朝着圆心
        for (let i = 0; i < steps; i++) {
          const [s, t] = [a + ((b - a) * i) / steps, a + ((b - a) * (i + 1)) / steps];
          this.face(
            [at(s, p), at(t, p), at(t, q), at(s, q)],
            [out(s, m), out(t, m), out(t, n), out(s, n)],
            Array.isArray(open) ? [open[0], open[0], open[1], open[1]] : open,
          );
        }
      }
    return this;
  }

  // 弧的两头切平：把一整圈轮廓填成一个面。to：朝哪边（1 顺着角度，-1 逆着）
  cap(outline, t, to) {
    const middle = [0, 1].map(i => outline.reduce((sum, p) => sum + p[i], 0) / outline.length);
    const at = ([r, y]) => [Math.sin(t) * r, y, -Math.cos(t) * r];
    const n = [Math.cos(t) * to, 0, Math.sin(t) * to];
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length];
      this.face(to > 0 ? [at(middle), at(q), at(p)] : [at(middle), at(p), at(q)], n);
    });
    return this;
  }

  geometry() {
    const g = new BufferGeometry();
    const put = (name, list, size) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
    put('position', this.position, 3);
    put('normal', this.normal, 3);
    put('aStone', this.stone, 2);
    return g;
  }
}

// 轮廓在第 i 点往哪个方向走：[往上几成, 往外几成]。前后两点连起来算，段里就是圆滑的
function lean(piece, i) {
  const [a, b] = [piece[Math.max(i - 1, 0)], piece[Math.min(i + 1, piece.length - 1)]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[1] - a[1]) / l, (b[0] - a[0]) / l];
}

// 横截面：一圈小段，每段两头各带位置和朝向，半径是 1
export function circle(sides) {
  const at = i => {
    const a = (i / sides) * Math.PI * 2;
    return {x: Math.sin(a), z: Math.cos(a), nx: Math.sin(a), nz: Math.cos(a)};
  };
  return Array.from({length: sides}, (_, i) => [at(i), at(i + 1)]);
}
export const square = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
].map(([nx, nz]) => [
  // prettier-ignore
  {x: nx - nz, z: nz + nx, nx, nz},
  {x: nx + nz, z: nz - nx, nx, nz},
]);
