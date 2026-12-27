// 柱廊的每一样东西多大、什么轮廓。柱子是一条轮廓线转一圈，檐部和台阶是一条轮廓线沿着圆弧拖过去，
// 工具在 carve.js 里。尺寸是照着样子定的，没有量过圣彼得广场的原件。
import {Matrix4} from '../vendor/three.js';
import {Carving, circle, square} from './carve.js';
import {random} from './crowd.js';
import {clamp, mix, ramp, smooth} from './track.js';

export const FLOOR = 0.8; // 廊子的地面高出水面几米
const TALL = 12.6; // 柱子连柱础、柱头多高
export const TOP = FLOOR + TALL;
const FACE = 59; // 檐部朝里的那一面离圆心几米

// ---- 柱子。半径是几倍，高从廊子的地面算 ----

export const shapeOf = ({end, row}) => (end ? 'pier' : row ? 'rough' : 'round');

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
// 两臂的头尾是方墩子
const PIER = [
  [[1.42, 0], [1.42, 0.3]],
  [[1.42, 0.3], [1.3, 0.36], [1.24, 0.5]],
  [[1.24, 0.5], [1.24, 0.62], [1.12, 0.7]],
  [[1.1, 0.7], [1.1, 11.72]],
  [[1.16, 11.72], [1.16, 11.88]],
  [[1.1, 11.88], [1.1, 12.12]],
  [[1.12, 12.12], [1.24, 12.26], [1.3, 12.42]],
  [[1.36, 12.42], [1.36, 12.6]],
]; // prettier-ignore

// sides：凿成多少个面，越多越圆
export const column = sides =>
  new Carving()
    .turn(SHAFT, circle(sides), shade)
    .block(0, 0, 0, 2.72, 0.3, 2.72) // 柱础的方底座
    .block(0, 12.42, 0, 2.4, 0.18, 2.4) // 柱头上的方板
    .geometry();
export const pier = () => new Carving().turn(PIER, square, shade).geometry();

// ---- 檐部：横梁、光板、挑出来的檐口、栏杆的底座和扶手 ----

const EAVES = [
  [[81.6, TOP], [79, TOP]],
  [[79, TOP], [79, TOP + 0.75]],
  [[79, TOP + 0.75], [61.4, TOP + 0.75]], // 天花
  [[61.4, TOP + 0.75], [61.4, TOP]],
  [[61.4, TOP], [FACE + 0.1, TOP]],
  [[FACE + 0.1, TOP], [FACE + 0.1, TOP + 0.38]],
  [[FACE + 0.02, TOP + 0.38], [FACE + 0.02, TOP + 0.84]],
  [[FACE + 0.02, TOP + 0.84], [FACE - 0.08, TOP + 0.9], [FACE - 0.14, TOP + 0.98]],
  [[FACE - 0.14, TOP + 0.98], [FACE + 0.06, TOP + 1.0]],
  [[FACE + 0.06, TOP + 1.0], [FACE + 0.06, TOP + 1.88]], // 光板
  [[FACE + 0.06, TOP + 1.88], [FACE - 0.08, TOP + 1.96], [FACE - 0.14, TOP + 2.06]],
  [[FACE - 0.14, TOP + 2.06], [FACE - 0.14, TOP + 2.3]],
  [[FACE - 0.14, TOP + 2.3], [FACE - 0.9, TOP + 2.34]],
  [[FACE - 0.9, TOP + 2.34], [FACE - 0.9, TOP + 2.56]],
  [[FACE - 0.9, TOP + 2.56], [FACE - 0.96, TOP + 2.62], [FACE - 1.12, TOP + 2.74], [FACE - 1.16, TOP + 2.82]],
  [[FACE - 1.16, TOP + 2.82], [FACE + 0.02, TOP + 2.9]],
  [[FACE + 0.02, TOP + 2.9], [FACE + 0.02, TOP + 3.12]],
  [[FACE + 0.02, TOP + 3.12], [FACE + 1, TOP + 3.12]],
  [[FACE + 1, TOP + 3.12], [70, TOP + 4.6]], // 屋顶，从高处才看得见
  [[70, TOP + 4.6], [81, TOP + 3.1]],
  [[81, TOP + 3.1], [82.8, TOP + 2.82]],
  [[82.8, TOP + 2.82], [82.6, TOP + 2.3]],
  [[82.6, TOP + 2.3], [81.6, TOP + 2.2]],
  [[81.6, TOP + 2.2], [81.6, TOP]],
]; // prettier-ignore
const RAIL = TOP + 3.12 + 0.78; // 扶手的底有多高
const HANDRAIL = [
  [[FACE + 0.75, RAIL], [FACE + 0.1, RAIL]],
  [[FACE + 0.1, RAIL], [FACE + 0.1, RAIL + 0.06], [FACE + 0.02, RAIL + 0.16]],
  [[FACE + 0.02, RAIL + 0.16], [FACE + 0.02, RAIL + 0.24]],
  [[FACE + 0.02, RAIL + 0.24], [FACE + 0.8, RAIL + 0.24]],
]; // prettier-ignore
const STEPS = [
  ...[0, 1, 2, 3].flatMap(i => [
    [[55.6 + i * 0.45, i ? i * 0.2 : -2], [55.6 + i * 0.45, (i + 1) * 0.2]],
    [[55.6 + i * 0.45, (i + 1) * 0.2], [i < 3 ? 56.05 + i * 0.45 : 84, (i + 1) * 0.2]],
  ]),
  [[84, FLOOR], [84, -2]],
]; // prettier-ignore

export function crown({lines, bay}) {
  const c = new Carving();
  for (const side of [-1, 1]) {
    const own = lines.filter(line => line.side === side).map(({at}) => at);
    const [a, b] = [Math.min(...own) - bay * 0.32, Math.max(...own) + bay * 0.32];
    const steps = 132;
    c.sweep(EAVES, a, b, steps)
      .sweep(HANDRAIL, a, b, steps)
      .sweep(STEPS, a - 0.012, b + 0.012, steps);
    const outline = EAVES.map(piece => piece[0]);
    c.cap(outline, a, -1).cap(outline, b, 1);
    const plinth = STEPS.map(piece => piece[0]);
    c.cap(plinth, a - 0.012, -1).cap(plinth, b + 0.012, 1);
    dentils(c, a, b);
  }
  for (const {at} of lines) pedestal(c, at);
  return c.geometry();
}
// 檐口底下一排小方块
const TOOTH = [[FACE - 0.14, TOP + 2.08], [FACE - 0.32, TOP + 2.08], [FACE - 0.32, TOP + 2.29], [FACE - 0.14, TOP + 2.29]]; // prettier-ignore
function dentils(c, a, b) {
  const count = Math.round(((b - a) * FACE) / 0.46);
  const wide = 0.13 / FACE;
  for (let i = 0; i < count; i++) {
    const t = a + ((b - a) * (i + 0.5)) / count;
    c.sweep([TOOTH.slice(0, 2), TOOTH.slice(1, 3)], t - wide, t + wide, 1);
    c.cap(TOOTH, t - wide, -1).cap(TOOTH, t + wide, 1);
  }
}
// 每根柱子的正上方，栏杆里有一个方墩，圣人像站在上面
const PEDESTAL = [
  [[FACE - 0.12, TOP + 3.12], [FACE - 0.12, TOP + 3.3]],
  [[FACE - 0.06, TOP + 3.3], [FACE - 0.06, RAIL + 0.04]],
  [[FACE - 0.06, RAIL + 0.04], [FACE - 0.18, RAIL + 0.14]],
  [[FACE - 0.18, RAIL + 0.14], [FACE - 0.18, RAIL + 0.3]],
  [[FACE - 0.18, RAIL + 0.3], [FACE + 1, RAIL + 0.3]],
]; // prettier-ignore
function pedestal(c, at) {
  const wide = 0.62 / FACE;
  c.sweep(PEDESTAL, at - wide, at + wide, 2);
  const outline = [[FACE + 1, TOP + 3.12], ...PEDESTAL.map(piece => piece[0]), [FACE + 1, RAIL + 0.3]];
  c.cap(outline, at - wide, -1).cap(outline, at + wide, 1);
}

// 栏杆柱：两头细、肚子鼓
const POST = [
  [[0.105, 0], [0.105, 0.07]],
  [[0.07, 0.07], [0.075, 0.1], [0.115, 0.24], [0.12, 0.31], [0.1, 0.42], [0.062, 0.56], [0.055, 0.64]],
  [[0.09, 0.64], [0.09, 0.69]],
  [[0.105, 0.69], [0.105, 0.78]],
]; // prettier-ignore
export const post = () => new Carving().turn(POST, circle(12)).geometry();
// 栏杆柱和圣人像都是同一个模型摆很多遍。row(模型, 几个) 给一排，这里只管摆在哪儿
export function posts({lines, bay}, shape, row) {
  const each = Math.max(2, Math.round((bay * FACE - 1.3) / 0.5));
  const inner = lines.filter(({at, side}) => lines.some(one => one.side === side && one.at > at + bay / 2));
  const mesh = row(shape, inner.length * each);
  const matrix = new Matrix4();
  inner.forEach(({at}, k) => {
    for (let i = 0; i < each; i++) {
      const from = at + 0.75 / FACE;
      const t = from + ((bay - 1.5 / FACE) * (i + 0.5)) / each;
      matrix.makeRotationY(-t).setPosition(Math.sin(t) * (FACE + 0.42), TOP + 3.12, -Math.cos(t) * (FACE + 0.42)); // prettier-ignore
      mesh.setMatrixAt(k * each + i, matrix);
    }
  });
  return mesh;
}

// 每个方墩上站一尊圣人像，一共六种姿势，挨着的不重样，各自朝不同的方向侧一点
export function crowd({lines}, shapes, row) {
  const next = random(140);
  const own = lines.map((_, i) => (i * 5 + Math.floor(next() * 2)) % shapes.length);
  return shapes.map((shape, kind) => {
    const mine = lines.filter((_, i) => own[i] === kind);
    const mesh = row(shape, mine.length);
    const matrix = new Matrix4();
    mine.forEach(({at}, i) => {
      matrix.makeRotationY(-at + (next() - 0.5) * 0.9);
      matrix.setPosition(Math.sin(at) * (FACE + 0.42), RAIL + 0.3, -Math.cos(at) * (FACE + 0.42));
      mesh.setMatrixAt(i, matrix);
    });
    return mesh;
  });
}

// ---- 圆心：水面上三级圆台 ----

export function disc() {
  const ring = (r, y0, y1) => [[[r, y0], [r, y1]], [[r, y1], [0, y1]]]; // prettier-ignore
  return new Carving().turn([...ring(3.6, -2, 0.1), ...ring(2.9, 0.1, 0.2), ...ring(2.2, 0.2, 0.3)], circle(72)).geometry(); // prettier-ignore
}

// ---- 方尖碑。照圣彼得广场那一根：碑身 25.36 米，底座 8.25 米，连十字架将近 40 米 ----

export const OBELISK = {far: 176, top: 40}; // 立在离圆心多远的江心；尖顶多高
// 横截面是方的，四个角倒圆：朝着光的那条棱才勾得出金边
const [FLAT, BEND] = [0.86, 4]; // 平的部分占几成；一个角分几段转过去
const needle = [0, 1, 2, 3].flatMap(k => {
  const point = (u, v, turn) => {
    const [c, s] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)];
    const [nx, nz] = [Math.sin(turn), Math.cos(turn)];
    return {x: u * c + v * s, z: v * c - u * s, nx: nx * c + nz * s, nz: nz * c - nx * s};
  };
  const corner = i => {
    const turn = (i / BEND) * (Math.PI / 2);
    return point(FLAT + (1 - FLAT) * Math.sin(turn), FLAT + (1 - FLAT) * Math.cos(turn), turn);
  };
  const bends = Array.from({length: BEND}, (_, i) => [corner(i), corner(i + 1)]);
  return [[point(-FLAT, 1, 0), point(FLAT, 1, 0)], ...bends];
});
export function obelisk() {
  const c = new Carving();
  const steps = [[[5.6, -3], [5.6, 0.5]], [[5.6, 0.5], [4.9, 0.5]], [[4.9, 0.5], [4.9, 1.0]], [[4.9, 1.0], [2.7, 1.0]]]; // prettier-ignore
  const base = [
    [[2.7, 1.0], [2.7, 1.6]],
    [[2.7, 1.6], [2.45, 1.8], [2.35, 2.1]],
    [[2.2, 2.1], [2.2, 6.2]],
    [[2.25, 6.2], [2.5, 6.4], [2.75, 6.6]],
    [[2.75, 6.6], [2.75, 6.95]],
    [[2.75, 6.95], [1.9, 7.05]],
    [[1.9, 7.05], [1.9, 9.25]],
  ]; // prettier-ignore
  c.turn([...steps, ...base, [[1.42, 9.25], [0.93, 32.2]], [[0.93, 32.2], [0.04, 34.6]]], needle); // prettier-ignore
  c.kind = -1; // 顶上是铜的：几座小山托着一颗星，再上面是十字架
  c.turn([[[0.1, 34.2], [0.42, 34.7], [0.36, 35.2], [0.1, 35.7]], [[0.1, 35.6], [0.1, 40]]], circle(10)); // prettier-ignore
  c.block(0, 38.3, 0, 1.7, 0.22, 0.2);
  return c.geometry();
}
