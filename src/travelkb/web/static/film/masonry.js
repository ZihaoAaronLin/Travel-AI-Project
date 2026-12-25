// 砌石头的工具：往一个大模型里不停加方块和棱柱，最后一次画完。桥和钟楼都是它砌的。
// 每个顶点多带两样东西：墙面坐标（米，画石纹用）和材质编号。
import {BufferAttribute, BufferGeometry} from '../vendor/three.js';

export class Masonry {
  constructor() {
    this.position = [];
    this.normal = [];
    this.wall = [];
  }

  quad(a, b, c, d, kind, u = 0, v = 0) {
    // 逆时针四个点；a 到 b 是水平方向
    const flat = a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; // 圆锥的尖：a 和 b 是同一点，改用上面那条边
    const e = flat ? [c[0] - d[0], c[1] - d[1], c[2] - d[2]] : [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      l = Math.hypot(...n) || 1;
    const w = Math.hypot(...e),
      h = Math.hypot(...f);
    for (const [p, x, y] of [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [a, 0, 0],
      [c, w, h],
      [d, 0, h],
    ]) {
      this.position.push(...p);
      this.normal.push(n[0] / l, n[1] / l, n[2] / l);
      this.wall.push(u + x, v + y, kind);
    }
    return this;
  }
  box(x, y, z, w, h, d, kind, top = kind) {
    // x、z 是中心，y 是底
    const X = w / 2,
      Z = d / 2,
      p = (i, j, k) => [x + i * X, y + j * h, z + k * Z];
    this.quad(p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), kind);
    this.quad(p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), kind);
    this.quad(p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), kind);
    this.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), kind);
    return this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), top);
  }
  // 把一圈轮廓从 y0 拉高到 y1，上下棱角都削掉 cut 米：有了这道斜边，光才在边上勾出一条亮线。
  // ring(往里缩几米) 给出那一圈的点 [x, z]，从上往下看是逆时针
  rise(ring, y0, y1, cut, kind) {
    const levels = [[y0, cut], [y0 + cut, 0], [y1 - cut, 0], [y1, cut]].map(([y, inset]) => ring(inset).map(([x, z]) => [x, y, z])); // prettier-ignore
    const next = (points, i) => points[(i + 1) % points.length];
    for (let k = 0; k < 3; k++) {
      let u = 0; // 沿轮廓走了几米：石缝要接得上
      levels[k].forEach((p, i) => {
        const q = next(levels[k], i);
        this.quad(p, q, next(levels[k + 1], i), levels[k + 1][i], kind, u, p[1]);
        u += Math.hypot(q[0] - p[0], q[2] - p[2]);
      });
    }
    const [bottom, top] = [levels[0], levels[3]];
    for (let i = 1; i < top.length - 1; i++) {
      this.quad(top[0], top[i], top[i + 1], top[i + 1], kind);
      this.quad(bottom[0], bottom[i + 1], bottom[i], bottom[i], kind);
    }
    return this;
  }
  prism(x, y, z, r0, r1, h, sides, kind, turn = 0, from = 0) {
    // 棱柱、棱台、棱锥。from：每个面的花纹从第几米画起
    for (let i = 0; i < sides; i++) {
      const a = ((i + turn) / sides) * Math.PI * 2,
        b = ((i + 1 + turn) / sides) * Math.PI * 2;
      const p = (t, r, hh) => [x + Math.cos(t) * r, y + hh, z - Math.sin(t) * r];
      this.quad(p(a, r0, 0), p(b, r0, 0), p(b, r1, h), p(a, r1, h), kind, from);
    }
    return this;
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('aWall', new BufferAttribute(new Float32Array(this.wall), 3));
    g.computeBoundingSphere();
    return g;
  }
}
