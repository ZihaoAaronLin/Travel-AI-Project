// 柱廊的平面图：从正上方往下看，每根柱子一个点。放不动三维的机器上，第一屏用它。
// 站在圆心往外看：进得去的，视线穿过四排柱子一直出去；进不去的，被错出来的柱子挡住。
import {$, svg} from './dom.js';
import {ROWS, columns, plan} from './film/colonnade.js';

const BOX = [-140, -106, 280, 192]; // 画多大一片：左、上、宽、高（米）
const NAMES = 95; // 站名写在离圆心几米

// stops：摊平的每一站 {kind, dayIndex}
export function drawPlan(stops) {
  const made = plan(stops);
  const all = columns(made, []);
  const dot = ({x, z, r, angle, row, home}) =>
    svg('circle', {cx: x.toFixed(2), cy: z.toFixed(2), r: r.toFixed(2), class: row && Math.abs(angle - home) > 1e-6 ? 'stray' : ''}); // prettier-ignore
  const rows = ROWS.map((_, row) => {
    const ring = svg('g', {class: 'turning'}, ...all.filter(one => one.row === row).map(dot));
    ring.style.setProperty('--off', `${[0, 5.5, -7, 10][row]}deg`); // 一打开四排是错开的，转一转才对齐
    return ring;
  });
  // 廊子的边：一臂一圈细线，像刻出来的平面图
  const edge = side => {
    const own = made.lines.filter(line => line.side === side).map(({at}) => at);
    const [a, b] = [Math.min(...own) - made.bay * 0.4, Math.max(...own) + made.bay * 0.4];
    const [near, far] = [ROWS[0] - 3, ROWS[3] + 3];
    return svg('path', {d: `M${point(a, near)}A${near} ${near} 0 0 1 ${point(b, near)}L${point(b, far)}A${far} ${far} 0 0 0 ${point(a, far)}Z`, class: 'ring'}); // prettier-ignore
  };
  const point = (at, far) => `${(Math.sin(at) * far).toFixed(2)} ${(-Math.cos(at) * far).toFixed(2)}`;
  const ray = ({at, kind}) => {
    const blocked = kind === 'shut';
    const end = blocked ? ROWS[1] - 1 : ROWS[3] + 8;
    return svg('path', {d: `M${point(at, 3)}L${point(at, end)}`, class: blocked ? 'ray short' : 'ray'});
  };
  const board = $('drawing');
  board.setAttribute('viewBox', BOX.join(' '));
  board.replaceChildren(
    svg('g', {class: 'rays'}, ...made.bays.map(ray)),
    ...[-1, 1].map(edge),
    ...[2.2, 3.4].map(r => svg('circle', {r, class: 'ring'})),
    ...rows,
  );
  return made;
}

// 每一站的名字写在屏幕上哪儿，都是 0 到 1
export function placesOnPlan({bays}) {
  const {width, height} = $('vista').getBoundingClientRect();
  const scale = Math.min(width / BOX[2], height / BOX[3]);
  const [left, top] = [(width - BOX[2] * scale) / 2, (height - BOX[3] * scale) / 2];
  return bays.map(({at}) => ({
    x: (left + (Math.sin(at) * NAMES - BOX[0]) * scale) / width,
    y: (top + (-Math.cos(at) * NAMES - BOX[1]) * scale - 24) / height,
    seen: true,
  }));
}
