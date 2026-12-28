// 柱廊的平面图：从正上方往下看圣彼得广场北边那一臂，每根柱子一个点。放不动三维的机器上，第一屏用它。
// 站在石盘上往外看：四排柱子总是并成一排，进得去的，视线一直望出去；进不去的，关着门，视线到门口为止。
import {$, svg} from './dom.js';
import {BAY, COUNT, FIRST, ROWS, columns, plan} from './film/arm.js';

const BOX = [-106, -100, 212, 122]; // 画多大一片：左、上、宽、高（米），石盘在 (0, 0)
const NAMES = 93; // 站名写在离石盘几米

const point = (at, far) => `${(Math.sin(at) * far).toFixed(2)} ${(-Math.cos(at) * far).toFixed(2)}`;
const bend = (a, b, far, way = 1) => `A${far} ${far} 0 0 ${way} ${point(way ? b : a, far)}`;

// stops：摊平的每一站 {kind, dayIndex}
export function drawPlan(stops) {
  const bays = plan(stops);
  const all = columns();
  const dot = ({x, z, r}) => svg('circle', {cx: x.toFixed(2), cy: z.toFixed(2), r: r.toFixed(2)});
  const rows = ROWS.map((_, row) => {
    const ring = svg('g', {class: 'turning'}, ...all.filter(one => one.row === row).map(dot));
    ring.style.setProperty('--off', `${[0, 5.5, -7, 10][row]}deg`); // 一打开四排是错开的，转一转才对齐
    return ring;
  });
  // 廊子的边：左右各一圈细线，像刻出来的平面图
  const edge = side => {
    const [a, b] = [FIRST - BAY * 0.4, FIRST + BAY * (COUNT + 0.4)]
      .map(one => one * side)
      .sort((p, q) => p - q);
    const [near, far] = [ROWS[0] - 3, ROWS[3] + 3];
    return svg('path', {d: `M${point(a, near)}${bend(a, b, near)}L${point(b, far)}${bend(a, b, far, 0)}Z`, class: 'ring'}); // prettier-ignore
  };
  // 合用一间的，有一站进不去，这一间就关着
  const shut = slot => bays.some(bay => bay.slot === slot && bay.kind === 'shut');
  const ray = ({at, slot}) => svg('path', {d: `M${point(at, 3)}L${point(at, shut(slot) ? ROWS[0] - 1 : ROWS[3] + 6)}`, class: shut(slot) ? 'ray short' : 'ray'}); // prettier-ignore
  const gate = ({at}) => svg('path', {d: `M${point(at - BAY * 0.36, ROWS[0])}${bend(0, at + BAY * 0.36, ROWS[0])}`, class: 'gate'}); // prettier-ignore
  const board = $('drawing');
  board.setAttribute('viewBox', BOX.join(' '));
  board.replaceChildren(
    svg('g', {class: 'rays'}, ...bays.map(ray), ...bays.filter(({slot}) => shut(slot)).map(gate)),
    ...[-1, 1].map(edge),
    ...[1.6, 2.6].map(r => svg('circle', {r, class: 'ring'})), // 石盘
    ...[2.6, 5.9].map(r => svg('circle', {r, cy: -30, class: 'ring'})), // 喷泉
    ...rows,
  );
  return bays;
}

// 每一站的名字写在屏幕上哪儿，都是 0 到 1
export function placesOnPlan(bays) {
  const {width, height} = $('vista').getBoundingClientRect();
  const scale = Math.min(width / BOX[2], height / BOX[3]);
  const [left, top] = [(width - BOX[2] * scale) / 2, (height - BOX[3] * scale) / 2];
  return bays.map(({at}) => ({
    x: (left + (Math.sin(at) * NAMES - BOX[0]) * scale) / width,
    y: (top + (-Math.cos(at) * NAMES - BOX[1]) * scale - 24) / height,
    seen: true,
  }));
}
