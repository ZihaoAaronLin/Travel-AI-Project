// 地标。照着真的样子搭，比例大致对，细节是简化的：这是布景，不是测绘。
// 每个函数往砌墙工具里加东西，正面朝 +z，单位是米。
import {COPPER, GOTHIC, IRON, Masonry, PLAIN, ROOF, STONE} from './masonry.js';

export function parliament() {
  // 布达佩斯，国会大厦：正中一个尖穹顶，两翼对称，满墙小尖塔
  const m = new Masonry();
  m.box(0, 0, 0, 262, 5, 66, PLAIN);
  for (const s of [-1, 1]) {
    m.box(s * 66, 5, 0, 66, 23, 44, GOTHIC).hip(s * 66, 28, 0, 68, 15, 46, 0.35);
    m.box(s * 28, 5, 0, 16, 34, 54, GOTHIC).hip(s * 28, 39, 0, 17, 17, 55, 0.9);
    m.box(s * 108, 5, 0, 26, 31, 58, GOTHIC).hip(s * 108, 36, 0, 27, 16, 59, 0.7);
    for (const z of [-27, 27]) for (const x of [20, 36]) m.spire(s * x, 5, z, 2.6, 41, 17, 8, GOTHIC);
    for (const z of [-29, 29]) for (const x of [96, 120]) m.spire(s * x, 5, z, 2.9, 38, 17, 8, GOTHIC);
    for (let i = 0; i < 9; i++)
      for (const z of [-23, 23]) {
        m.box(s * (36 + i * 7.6), 5, z, 1.5, 23, 1.8, PLAIN);
        m.pinnacle(s * (36 + i * 7.6), 28, z, 1, 9);
      }
    for (let i = 0; i < 6; i++) m.pinnacle(s * (42 + i * 9), 42, 0, 0.7, 6);
  }
  m.box(0, 5, 0, 42, 32, 66, GOTHIC).hip(0, 37, 0, 42, 12, 66, 0.5);
  m.prism(0, 34, 0, 18, 17, 19, 16, GOTHIC);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    m.pinnacle(Math.cos(a) * 18.6, 38, Math.sin(a) * 18.6, 1.4, 24);
    m.box(Math.cos(a) * 18.4, 30, Math.sin(a) * 18.4, 1.6, 16, 1.6, PLAIN);
  }
  m.lathe(
    0,
    53,
    0,
    [
      [16.4, 0],
      [16.2, 4],
      [14.6, 9.5],
      [11.6, 15],
      [7.8, 20],
      [4.4, 24],
      [3.1, 26],
    ],
    16,
    ROOF,
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a);
    m.pinnacle(c * 14.6, 62, s * 14.6, 0.5, 4);
    m.pinnacle(c * 9.6, 70, s * 9.6, 0.4, 3);
  }
  return m.prism(0, 79, 0, 3.4, 3.2, 6, 8, GOTHIC).prism(0, 85, 0, 4, 0, 17, 8, PLAIN).geometry();
}

export function chainBridge(width) {
  // 链子桥：两座石头凯旋门，铁链垂下来吊着桥面。沿 x 横跨河面
  const m = new Masonry(),
    tower = width * 0.29,
    deck = 15;
  for (const s of [-1, 1]) {
    const x = s * tower;
    m.box(x, -4, 0, 16, 17, 26, PLAIN);
    for (const z of [-9, 9]) m.box(x, 13, z, 9.5, 25, 7, PLAIN);
    m.box(x, 33, 0, 9.5, 9, 25, PLAIN).box(x, 42, 0, 11.5, 2.6, 27, PLAIN).box(x, 44.6, 0, 8, 2.2, 22, PLAIN);
    for (const z of [-5.2, 5.2]) m.box(x, 29, z, 9.5, 4, 3, PLAIN);
  }
  m.box(0, deck, 0, width * 1.12, 1.7, 13, IRON, IRON);
  for (const z of [-6.4, 6.4]) m.box(0, deck + 1.7, z, width * 1.12, 1.1, 0.25, IRON);
  const y = x => {
    const a = Math.abs(x);
    return a <= tower
      ? deck + 3.5 + (a / tower) ** 2 * 21
      : deck + 24.5 * Math.max(0, 1 - (a - tower) / (width * 0.56 - tower)) ** 1.25 + 2;
  };
  const step = 4;
  for (const z of [-6.6, 6.6])
    for (let x = -width * 0.54; x < width * 0.54; x += step) {
      const y0 = y(x),
        y1 = y(x + step);
      m.quad([x, y0, z], [x + step, y1, z], [x + step, y1 + 0.95, z], [x, y0 + 0.95, z], IRON);
      m.quad([x + step, y1, z], [x, y0, z], [x, y0 + 0.95, z], [x + step, y1 + 0.95, z], IRON);
      m.quad(
        [x, y0 + 0.95, z - 0.3],
        [x, y0 + 0.95, z + 0.3],
        [x + step, y1 + 0.95, z + 0.3],
        [x + step, y1 + 0.95, z - 0.3],
        IRON,
      );
      if (y0 > deck + 2.5) m.box(x, deck + 1.7, z, 0.22, y0 - deck - 1.7, 0.22, IRON);
    }
  return m.geometry();
}

export function castle() {
  // 布达城堡：山上一长条宫殿，中间一个铜绿的圆顶
  const m = new Masonry();
  m.box(0, -30, 0, 330, 30, 62, PLAIN);
  for (const s of [-1, 1]) {
    m.box(s * 88, 0, 0, 132, 21, 34, STONE).hip(s * 88, 21, 0, 134, 11, 36, 0.5, COPPER);
    m.box(s * 152, 0, 0, 22, 27, 44, STONE).hip(s * 152, 27, 0, 23, 13, 45, 0.8, COPPER);
    m.box(s * 30, 0, 2, 20, 27, 40, STONE).hip(s * 30, 27, 2, 21, 11, 41, 0.8, COPPER);
  }
  m.box(0, 0, 4, 42, 27, 42, STONE);
  for (let i = -3; i <= 3; i++) m.prism(i * 5.4, 4, 27, 0.9, 0.8, 19, 10, PLAIN);
  m.box(0, 23, 26, 40, 3, 6, PLAIN);
  return m
    .prism(0, 27, 0, 12.5, 12, 11, 16, STONE)
    .lathe(
      0,
      38,
      0,
      [
        [13, 0],
        [12.4, 4],
        [10, 9.5],
        [6, 14],
        [2.6, 16.5],
      ],
      20,
      COPPER,
    )
    .prism(0, 54, 0, 2.4, 2.2, 5, 8, PLAIN)
    .prism(0, 59, 0, 2.8, 0, 8, 8, COPPER)
    .geometry();
}

export function bastion() {
  // 渔人堡和身后的马加什教堂：七座圆锥顶的白塔
  const m = new Masonry();
  m.box(0, -22, 0, 150, 26, 26, PLAIN);
  for (const [x, r, h] of [
    [-66, 5, 11],
    [-43, 4.4, 9],
    [-20, 5, 12],
    [4, 7.4, 17],
    [29, 5, 12],
    [50, 4.4, 9],
    [68, 5, 11],
  ])
    m.prism(x, 4, 6, r, r * 0.96, h, 14, GOTHIC).prism(x, 4 + h, 6, r * 1.16, 0, r * 2.3, 14, PLAIN);
  for (let i = -8; i < 8; i++) m.box(i * 8.6 + 4, 4, 11, 6.8, 4.4, 1.6, PLAIN);
  m.box(20, 0, -44, 58, 22, 24, GOTHIC).hip(20, 22, -44, 60, 19, 25, 0.3);
  m.box(-16, 0, -36, 13, 44, 13, GOTHIC)
    .prism(-16, 44, -36, 6.4, 6, 9, 8, GOTHIC)
    .prism(-16, 53, -36, 7, 0, 29, 8, PLAIN);
  for (const [x, z] of [
    [-22, -30],
    [-10, -30],
    [-22, -42],
    [-10, -42],
  ])
    m.pinnacle(x, 42, z, 1.3, 12);
  return m.geometry();
}

export function stephansdom() {
  // 维也纳，斯蒂芬大教堂：一边高塔，屋顶又陡又长
  const m = new Masonry();
  m.box(0, 0, 0, 92, 30, 36, GOTHIC).hip(0, 30, 0, 94, 38, 37, 0.3);
  for (let i = -5; i <= 5; i++)
    for (const z of [-19, 19]) {
      m.box(i * 9, 0, z, 2, 30, 3, PLAIN);
      m.pinnacle(i * 9, 30, z, 1.2, 10);
    }
  m.box(-6, 0, 26, 20, 62, 20, GOTHIC);
  for (const [x, z] of [
    [-16, 16],
    [4, 16],
    [-16, 36],
    [4, 36],
  ])
    m.pinnacle(x, 58, z, 2, 26);
  m.prism(-6, 62, 26, 9.5, 7, 26, 8, GOTHIC).prism(-6, 88, 26, 7.4, 0, 49, 8, PLAIN);
  for (const x of [-42, -50]) m.spire(x, 0, x === -42 ? 14 : -14, 5, 44, 24, 8, GOTHIC, PLAIN);
  return m.geometry();
}

export function hradcany() {
  // 布拉格，城堡和圣维特大教堂
  const m = new Masonry();
  m.box(0, -26, 0, 340, 28, 60, PLAIN)
    .box(-70, 0, 0, 190, 21, 30, STONE)
    .hip(-70, 21, 0, 192, 9, 31, 0.5)
    .box(110, 0, 4, 110, 19, 28, STONE)
    .hip(110, 19, 4, 112, 9, 29, 0.5);
  m.box(22, 0, -26, 104, 38, 32, GOTHIC).hip(22, 38, -26, 106, 17, 33, 0.3, COPPER);
  for (let i = -6; i <= 6; i++) for (const z of [-44, -8]) m.pinnacle(22 + i * 8, 34, z, 1.3, 17);
  m.box(6, 0, -2, 17, 66, 17, GOTHIC).lathe(
    6,
    66,
    -2,
    [
      [9.4, 0],
      [9.6, 5],
      [6, 10],
      [6.2, 15],
      [3.4, 19],
      [1.2, 30],
      [0, 36],
    ],
    8,
    COPPER,
  );
  for (const z of [-38, -14]) m.spire(-32, 0, z, 6, 56, 27, 8, GOTHIC, PLAIN);
  return m.geometry();
}

export function duomo() {
  // 米兰大教堂：正面像一片白色的刺
  const m = new Masonry(),
    front = 34;
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 17,
      h = 56 - Math.abs(i - 2) * 13;
    m.box(x, 0, 0, 17, h, 120, GOTHIC);
  }
  for (let i = 0; i <= 5; i++) {
    const h = [38, 48, 60, 60, 48, 38][i];
    for (let k = 0; k < 9; k++) {
      m.box((i - 2.5) * 17, 0, 60 - k * 15, 2.6, h, 2.6, PLAIN);
      m.pinnacle((i - 2.5) * 17, h, 60 - k * 15, 1.6, 21);
    }
  }
  for (let i = -8; i <= 8; i++) m.pinnacle(i * 5, 58 - Math.abs(i) * 3.3, 61, 0.8, 9);
  return m
    .prism(0, 54, -20, 10, 7, 14, 8, GOTHIC)
    .prism(0, 68, -20, 6, 0, 40, 8, PLAIN)
    .box(0, 0, front - 34 + 61, 7, 20, 2, PLAIN)
    .geometry();
}

export function eiffel() {
  // 巴黎铁塔：四条弯腿，三层平台，全是斜撑
  const m = new Masonry(),
    half = y => 62 * Math.exp(-y / 74) + 1.6 * (1 - y / 330);
  const bar = (a, b, w) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d),
      side = Math.abs(d[1]) > l * 0.9 ? [w, 0, 0] : [0, w, 0];
    const c = [
        (d[1] * side[2] - d[2] * side[1]) / l,
        (d[2] * side[0] - d[0] * side[2]) / l,
        (d[0] * side[1] - d[1] * side[0]) / l,
      ],
      p = (o, s, t) => [
        o[0] + side[0] * s + c[0] * t,
        o[1] + side[1] * s + c[1] * t,
        o[2] + side[2] * s + c[2] * t,
      ];
    for (const [s0, t0, s1, t1] of [
      [-1, -1, 1, -1],
      [1, -1, 1, 1],
      [1, 1, -1, 1],
      [-1, 1, -1, -1],
    ])
      m.quad(p(a, s0, t0), p(a, s1, t1), p(b, s1, t1), p(b, s0, t0), IRON);
  };
  const levels = [0, 14, 28, 42, 57, 72, 88, 115, 140, 165, 190, 215, 240, 262, 276];
  for (let k = 0; k + 1 < levels.length; k++) {
    const y0 = levels[k],
      y1 = levels[k + 1],
      h0 = half(y0),
      h1 = half(y1),
      w0 = y0 < 115 ? Math.min(h0 * 0.4, 13) : h0,
      w1 = y1 < 115 ? Math.min(h1 * 0.4, 13) : h1,
      t = 0.85 - k * 0.035;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const q = (h, w, y, i, j) => [sx * (h - w * i), y, sz * (h - w * j)];
        for (const [i, j] of y0 < 115
          ? [
              [0, 0],
              [1, 0],
              [0, 1],
              [1, 1],
            ]
          : [[0, 0]])
          bar(q(h0, w0, y0, i, j), q(h1, w1, y1, i, j), t);
        bar(q(h0, w0, y0, 0, 0), q(h1, w1, y1, 1, 0), t * 0.55);
        bar(q(h0, w0, y0, 1, 0), q(h1, w1, y1, 0, 0), t * 0.55);
        bar(q(h0, w0, y0, 0, 0), q(h1, w1, y1, 0, 1), t * 0.55);
        bar(q(h0, w0, y0, 0, 1), q(h1, w1, y1, 0, 0), t * 0.55);
      }
  }
  for (const [y, w, h] of [
    [57, 34, 5],
    [115, 19, 5],
    [276, 7, 7],
  ])
    m.box(0, y, 0, w * 2, h, w * 2, IRON, IRON);
  return m.prism(0, 283, 0, 3, 0, 38, 6, IRON).geometry();
}

export function lakeside() {
  // 哈尔施塔特：湖边一座细尖塔的小教堂，山脚挤着几排木屋
  const m = new Masonry();
  m.box(0, 0, 0, 30, 11, 13, STONE)
    .hip(0, 11, 0, 31, 10, 14, 0.1)
    .box(-18, 0, 0, 7.5, 27, 7.5, STONE)
    .prism(-18, 27, 0, 6, 0, 31, 4, ROOF, 0.5);
  for (let i = 0; i < 26; i++) {
    const row = i % 3,
      x = (i - 13) * 7.6 + (i > 11 ? 26 : -26),
      h = 8 + ((i * 7) % 5) + row * 5;
    m.box(x, 0, -8 - row * 13, 8.6, h, 9, STONE).hip(x, h, -8 - row * 13, 9.6, 6.5, 10.5, 0.15);
  }
  return m.geometry();
}

export function house() {
  return new Masonry().box(0, 0, 0, 1, 1, 1, STONE).geometry();
} // 普通楼房和屋顶，拉伸成各种大小用
export function roof() {
  return new Masonry().hip(0, 0, 0, 1.04, 1, 1.04, 0.75).geometry();
}
