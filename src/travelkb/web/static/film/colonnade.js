// 柱子立在哪儿。照贝尼尼圣彼得广场的柱廊：四排柱子立在同一个圆心的四道弧上。这里越往外越粗，粗细正好和远近抵消。
// 站到圆心，同一条半径上的四根互相藏住，四排看着就是一排；走开几步，立刻散成一片林子。
// 真的广场左右两臂各有各的圆心，这里让两臂共用一个：一走到点位，两臂同时收拢。
// 每一站占一个柱间，从左到右就是先后。能进去的一眼望穿；进不去的，后面三排错出来，把那一间堵死。
// 纯计算，不碰画图，tests/workflow/test_film_colonnade.py 单独拿出来测。
const degrees = n => (n * Math.PI) / 180;

export const ROWS = [60, 65.6, 74, 80]; // 四排各离圆心几米。中间那条过道宽一点
export const SLIM = 0.0122; // 柱子的半径是它离圆心多远的几成。四排都一样，所以看着一样宽
const GATE = degrees(8.4); // 两臂在正前方各让开多少，中间望出去是江、桥和月亮
const ARM = degrees(108); // 一臂多长
const BAYS = 29; // 一臂几个柱间
const STRAY = [0, 0.25, 0.5, 0.75]; // 进不去的那一间，后面三排各错出来几成，正好把空当填满

// 正前方是 0，往右为正。lines：柱子立在哪几条半径上，from 是它往右错的话，错进哪一站（没有就是 -1）
export function plan(stops) {
  const left = share(stops);
  const most = Math.max(left, stops.length - left);
  const count = Math.max(BAYS, most); // 站再多也有地方：每间窄一点，多立几根
  const bay = ARM / count;
  const every = most * 2 <= count ? 2 : 1; // 站不多就隔一间放一站，站名才排得开
  const bays = stops.map(({kind, dayIndex}, i) => {
    const side = i < left ? -1 : 1;
    const slot = (i < left ? left - 1 - i : i - left) * every; // 从正前方往外数第几间
    return {i, kind, dayIndex, at: side * (GATE + (slot + 0.5) * bay)};
  });
  const lines = [-1, 1].flatMap(side =>
    Array.from({length: count + 1}, (_, k) => {
      const at = side * (GATE + k * bay);
      const next = bays.findIndex(one => Math.abs(one.at - at - bay / 2) < bay / 4);
      return {at, side, bay: next, end: k === 0 || k === count};
    }),
  );
  return {bays, lines, bay, gate: GATE};
}

// 左臂放几站：两边差不多一样多；中间要是正好隔着两天，就从那儿分开
function share(stops) {
  const half = stops.length / 2;
  const cost = k => Math.abs(k - half) - (stops[k - 1]?.dayIndex !== stops[k]?.dayIndex ? 0.75 : 0);
  const cuts = Array.from({length: Math.max(stops.length - 1, 0)}, (_, i) => i + 1);
  return cuts.reduce((best, k) => (cost(k) < cost(best) ? k : best), Math.ceil(half));
}

// 每条半径上的柱子错开几成。order：每一站的柱子归位了几成，1 就是藏好了
export const strays = ({bays, lines}, order = []) =>
  lines.map(({bay}) => (bays[bay]?.kind === 'shut' ? 1 - (order[bay] ?? 0) : 0));
export const columns = (plan, order) => stand(plan, strays(plan, order));

// 每根柱子的位置和粗细，home 是它本来该在的方向。loose：每条半径上的柱子错开几成，0 是藏好了，1 是把右手边那一间堵死
export function stand({lines, bay}, loose) {
  return lines.flatMap(({at, end}, n) =>
    ROWS.map((far, row) => {
      const angle = at + STRAY[row] * bay * loose[n];
      return {row, end, home: at, angle, x: Math.sin(angle) * far, z: -Math.cos(angle) * far, r: SLIM * far}; // prettier-ignore
    }),
  );
}
