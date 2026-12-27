// 檐上的圣人像。圣彼得广场的柱廊顶上站着一百四十来尊，这里每根柱子上站一尊。
// 每尊先写成一个「离身体表面还有多远」的函数：几节躯干和四肢揉在一起，再压上衣褶；
// 然后在一格一格的空间里找出函数过零的地方，连成网面。一共捏六尊，换着角度站。
import {BufferAttribute, BufferGeometry} from '../vendor/three.js';
import {random} from './crowd.js';
import {clamp, mix, ramp, smooth} from './track.js';

const CELL = 0.055; // 一格多大（米）
const LOW = [-1.05, 0, -0.62]; // 盒子的一角
const COUNT = [38, 60, 24]; // 横、竖、深各几格
const BLOCK = 4; // 先隔四格粗看一遍，离表面远的整块跳过

// ---- 揉泥巴的工具 ----

const near = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k; // 两块碰到的地方抹平
  return Math.min(a, b) - (h * h * k) / 4;
};
// 从 a 到 b 一节，两头粗细不同
function limb([x, y, z], a, b, r0, r1) {
  const [ex, ey, ez] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const h = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez));
  return Math.hypot(px - ex * h, py - ey * h, pz - ez * h) - mix(r0, r1, h);
}
function egg([x, y, z], c, r) {
  const [px, py, pz] = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]];
  const k = Math.hypot(px, py, pz);
  return (k * (k - 1)) / Math.max(Math.hypot(px / r[0], py / r[1], pz / r[2]), 1e-6);
}

// ---- 六种姿势。s 是重心压在哪条腿上；手各在哪；拿不拿东西 ----

// [右肘, 右手, 左肘, 左手]，都按「面朝观众、右手在画面左边」写
const REACH = {
  bless: [[-0.56, 2.12, 0.2], [-0.72, 2.58, 0.34], [0.5, 1.92, 0.04], [0.2, 1.98, 0.3]],
  staff: [[-0.6, 2.06, 0.1], [-0.76, 2.4, 0.24], [0.52, 1.9, -0.04], [0.3, 1.66, 0.2]],
  book: [[-0.5, 1.94, 0.02], [-0.1, 1.98, 0.32], [0.52, 1.92, 0.04], [0.14, 1.86, 0.32]],
  point: [[-0.62, 2.2, 0.16], [-0.98, 2.44, 0.3], [0.5, 1.9, 0.0], [0.26, 1.72, 0.22]],
  sword: [[-0.5, 1.9, 0.1], [-0.42, 1.5, 0.32], [0.5, 1.92, 0.06], [0.12, 2.16, 0.28]],
  look: [[-0.5, 1.92, 0.04], [-0.16, 2.12, 0.28], [0.62, 2.14, 0.08], [0.82, 2.5, 0.2]],
}; // prettier-ignore

function body(pose, s, seed, hat) {
  const [re, rh, le, lh] = REACH[pose];
  const next = random(seed);
  const [folds, phase, wander, sway] = [8 + Math.floor(next() * 4), next() * 6, next() * 6, s * 0.09];
  const head = [sway * -0.3 + (next() - 0.5) * 0.06, 2.77, 0.05];
  // 返回 [离表面多远, 衣褶凹下去多少]
  return p => {
    const [x, y, z] = p;
    const hip = sway * smooth(ramp(y, 0.4, 1.5)) * (1 - 0.8 * smooth(ramp(y, 1.6, 2.4))); // 身子扭成一个 S
    const q = [x - hip, y, z];
    let d = limb([q[0], y, z / 0.82], [0, 1.6, 0], [0, 0.2, 0], 0.235, 0.36); // 袍子
    d = near(d, limb(q, [-s * 0.13, 1.5, 0.02], [-s * 0.19, 0.98, 0.24], 0.2, 0.15), 0.16); // 松着的那条腿，膝盖顶起来
    d = near(d, limb(q, [-s * 0.19, 0.98, 0.24], [-s * 0.26, 0.22, 0.06], 0.14, 0.17), 0.14);
    d = near(d, egg(q, [0, 1.92, 0], [0.29, 0.5, 0.205]), 0.12);
    d = near(d, limb(p, [-0.27, 2.33, 0], [0.27, 2.33, 0], 0.14, 0.14), 0.12);
    for (const [elbow, hand, side] of [
      [re, rh, -1],
      [le, lh, 1],
    ]) {
      // prettier-ignore
      d = near(d, limb(p, [side * 0.33, 2.32, 0], elbow, 0.135, 0.12), 0.07);
      d = near(d, limb(p, elbow, hand, 0.115, 0.055), 0.05);
      const wrist = elbow.map((v, i) => mix(v, hand[i], 0.4)); // 袖子从小臂上垂下来，贴回身上
      d = near(d, limb(p, wrist, [wrist[0] * 0.62, wrist[1] - 0.7, 0.04], 0.09, 0.15), 0.12);
    }
    d = near(d, limb(q, [-s * 0.26, 2.34, 0.06], [s * 0.26, 1.5, 0.17], 0.13, 0.15), 0.07); // 斜搭在肩上的披风
    d = near(d, limb(q, [s * 0.3, 1.52, 0.1], [s * 0.4, 0.62, 0.04], 0.13, 0.2), 0.1); // 垂到膝盖的那一头
    d = near(d, egg(q, [-s * 0.34, 1.15, -0.2], [0.2, 0.85, 0.16]), 0.14); // 身后被风吹起来的一片
    const cloth = smooth(ramp(y, 2.4, 1.2)) * smooth(ramp(y, 0.02, 0.3));
    const turn = Math.atan2(q[0], z + 0.05);
    const wave = Math.sin(turn * folds + phase + 1.1 * Math.sin(y * 2.3 + wander)) * 0.6 + Math.sin(turn * (folds * 1.7) - phase + y * 1.4) * 0.4; // prettier-ignore
    const slant = Math.sin((q[0] * s * 0.75 + y) * 19 + wander) * smooth(ramp(y, 1.35, 1.7)) * smooth(ramp(y, 2.45, 2.2)); // prettier-ignore
    d -= 0.042 * cloth * wave + 0.013 * slant;
    let bare = limb(p, [head[0], 2.34, 0], [head[0], 2.62, 0.02], 0.135, 0.105);
    bare = near(bare, egg(p, head, [0.122, 0.16, 0.145]), 0.04);
    bare = near(bare, egg(p, [head[0], 2.73, -0.035], [0.168, 0.205, 0.155]), 0.03); // 头发，垂到肩上
    bare = near(bare, egg(p, [head[0], 2.61, 0.12], [0.1, 0.15, 0.085]), 0.05); // 胡子
    if (hat) bare = near(bare, Math.max(egg(p, [head[0], 2.93, 0], [0.15, 0.3, 0.11]), 2.86 - y), 0.02); // 主教的高帽子
    for (const hand of [rh, lh]) bare = Math.min(bare, egg(p, hand, [0.062, 0.075, 0.062]));
    d = near(d, bare, 0.04);
    const foot = Math.max(Math.abs(x) - 0.44, Math.abs(z) - 0.4, Math.abs(y - 0.06) - 0.08); // 脚下的石板
    return [near(d, foot, 0.05), cloth * wave + 0.5 * slant];
  };
}

// ---- 在格子里找过零的面 ----

function cast(shape) {
  const [nx, ny, nz] = COUNT;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const spot = (i, j, k) => [LOW[0] + i * CELL, LOW[1] + j * CELL, LOW[2] + k * CELL];
  const field = new Float32Array(nx * ny * nz).fill(1);
  const reach = BLOCK * CELL * 1.5; // 这一块的中心离表面比这还远，里面就不会有表面
  for (let k = 0; k < nz; k += BLOCK)
    for (let j = 0; j < ny; j += BLOCK)
      for (let i = 0; i < nx; i += BLOCK) {
        const half = (BLOCK - 1) / 2;
        const far = shape(spot(i + half, j + half, k + half))[0];
        for (let c = k; c < Math.min(k + BLOCK, nz); c++)
          for (let b = j; b < Math.min(j + BLOCK, ny); b++)
            for (let a = i; a < Math.min(i + BLOCK, nx); a++)
              field[at(a, b, c)] = Math.abs(far) > reach ? far : shape(spot(a, b, c))[0];
      }
  return skin(field, at, spot, shape);
}

// 每个跨过表面的格子放一个点，摆在各条棱过零处的正中；相邻四格的点连成一片
const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]; // prettier-ignore
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]; // prettier-ignore
function skin(field, at, spot, shape) {
  const [nx, ny, nz] = COUNT;
  const made = {position: [], normal: [], stone: [], index: []};
  const point = new Int32Array(nx * ny * nz).fill(-1);
  for (let k = 0; k + 1 < nz; k++)
    for (let j = 0; j + 1 < ny; j++)
      for (let i = 0; i + 1 < nx; i++) {
        const v = CORNERS.map(([a, b, c]) => field[at(i + a, j + b, k + c)]);
        const cuts = EDGES.filter(([a, b]) => v[a] < 0 !== v[b] < 0);
        if (!cuts.length) continue;
        const middle = [0, 0, 0];
        for (const [a, b] of cuts) {
          const u = v[a] / (v[a] - v[b]);
          for (let n = 0; n < 3; n++) middle[n] += mix(CORNERS[a][n], CORNERS[b][n], u) / cuts.length;
        }
        const p = spot(i + middle[0], j + middle[1], k + middle[2]);
        const [d, fold] = shape(p);
        const n = [0, 1, 2].map(m => shape(p.map((w, o) => w + (o === m ? 0.02 : 0)))[0] - d);
        const l = Math.hypot(...n) || 1;
        point[at(i, j, k)] = made.position.length / 3;
        made.position.push(...p);
        made.normal.push(n[0] / l, n[1] / l, n[2] / l);
        made.stone.push(clamp(0.72 + 0.34 * fold, 0.3, 1), 0); // 褶子凹进去的地方暗
      }
  // 一条棱两头一个在里一个在外，绕着它的四格就连成一片
  const link = (i, j, k, step, inside) => {
    const [a, b] = step;
    const four = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([m, n]) => point[at(i - m * a[0] - n * b[0], j - m * a[1] - n * b[1], k - m * a[2] - n * b[2])]); // prettier-ignore
    if (four.some(one => one < 0)) return;
    const [p, q, r, s] = inside ? four : [...four].reverse();
    made.index.push(p, q, r, p, r, s);
  };
  const [X, Y, Z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; // prettier-ignore
  for (let k = 1; k + 1 < nz; k++)
    for (let j = 1; j + 1 < ny; j++)
      for (let i = 1; i + 1 < nx; i++) {
        const here = field[at(i, j, k)] < 0;
        if (here !== field[at(i + 1, j, k)] < 0) link(i, j, k, [Y, Z], here);
        if (here !== field[at(i, j + 1, k)] < 0) link(i, j, k, [Z, X], here);
        if (here !== field[at(i, j, k + 1)] < 0) link(i, j, k, [X, Y], here);
      }
  return made;
}

// ---- 手里的东西：太细，格子装不下，另外加上去 ----

function rod(made, a, b, r) {
  const long = b.map((v, i) => v - a[i]);
  const l = Math.hypot(...long);
  const t = long.map(v => v / l);
  const e = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const s = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]];
  const u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
  const from = made.position.length / 3;
  for (let i = 0; i < 6; i++) {
    const [c, w] = [Math.cos((i / 6) * Math.PI * 2), Math.sin((i / 6) * Math.PI * 2)];
    const n = s.map((v, k) => v * c + u[k] * w);
    for (const end of [a, b]) {
      made.position.push(...end.map((v, k) => v + n[k] * r));
      made.normal.push(...n);
      made.stone.push(1, 0);
    }
    const [p, q] = [from + i * 2, from + ((i + 1) % 6) * 2];
    made.index.push(p, p + 1, q, q, p + 1, q + 1);
  }
}
const HOLD = {
  staff(made, [x, , z]) {
    rod(made, [x, 0.1, z - 0.04], [x, 3.5, z + 0.02], 0.026);
    rod(made, [x - 0.24, 3.12, z + 0.02], [x + 0.24, 3.12, z + 0.02], 0.026);
  },
  sword: (made, [x, , z]) => rod(made, [x, 1.62, z], [x - 0.04, 0.12, z + 0.02], 0.03),
  look: (made, _, [x, , z]) => rod(made, [x + 0.02, 0.1, z - 0.06], [x, 3.4, z + 0.02], 0.024),
};

// 六尊，每尊一个形状。捏一次大约几十毫秒，用到柱廊时才捏
export function carveSaints() {
  return Object.keys(REACH).map((pose, i) => {
    const made = cast(body(pose, i % 2 ? 1 : -1, 1667 + i * 31, pose === 'look'));
    HOLD[pose]?.(made, REACH[pose][1], REACH[pose][3]);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(made.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(made.normal), 3));
    g.setAttribute('aStone', new BufferAttribute(new Float32Array(made.stone), 2));
    return g.setIndex(made.index);
  });
}
