// 圣彼得广场北边那一臂柱廊，每样东西在哪儿。数字是从一张真照片里反推出来的：同一排柱子立在一道圆弧上、间隔相等，
// 照着这两条去凑，十八根柱子的边平均差不到一个像素。怎么推的见 vendor/rome/README.md。
// 原点是地上那块石盘，也就是四排柱子共同的圆心；正北是中间那座门廊，往东（右）为正。单位是米，高度从眼睛算起。
// 纯计算，不碰画图，tests/workflow/test_film_arm.py 单独拿出来测。
const degrees = n => (n * Math.PI) / 180;

export const ROWS = [70.3, 74.3, 80, 84]; // 四排柱子各离圆心多远
export const THICK = 0.72; // 柱子半腰的半径
export const FIRST = degrees(8.1348); // 门廊旁边第一根柱子在什么方向
export const BAY = degrees(3.6119); // 两根柱子隔多少
export const COUNT = 16; // 半边有几个柱间
export const LAMP = 77.15; // 灯挂在第二、三排之间那条过道的正中
export const FOOT = 1.35; // 柱础比站在圆心的人的眼睛高多少：广场中间低、四周高
export const TALL = 12.3; // 从柱础到横梁底面
export const ACROSS = 32.5; // 方尖碑在石盘南边多远。广场以它为轴，南边那一臂是北边的镜像

// 三十四条线，一条线上四根。ray：从西往东第几条；r：半腰多粗
export const columns = () =>
  Array.from({length: (COUNT + 1) * 2}, (_, ray) => {
    const k = ray - COUNT - 0.5; // 从正中往两边数，西边是负的
    const at = Math.sign(k) * (FIRST + (Math.abs(k) - 0.5) * BAY);
    return ROWS.map((far, row) => ({ray, row, at, x: Math.sin(at) * far, z: -Math.cos(at) * far, r: THICK}));
  }).flat();

// stops：摊平的每一站 {kind, dayIndex}。从左到右就是先后。slot：从西往东第几间；at：站名写在什么方向。
// 站不多就隔一间放一站，站名才排得开；三十二间都不够，就几站合用一间
export function plan(stops) {
  const left = share(stops);
  const most = Math.max(left, stops.length - left, 1);
  const every = most * 2 <= 8 ? 2 : 1;
  const crowd = Math.ceil(most / COUNT); // 几站合用一间
  return stops.map(({kind, dayIndex}, i) => {
    const side = i < left ? -1 : 1;
    const n = i < left ? left - 1 - i : i - left; // 从正中往外数第几站
    const k = Math.floor(n / crowd) * every;
    const off = (((n % crowd) + 0.5) / crowd - 0.5) * 0.8; // 合用的，站名左右错开
    return {
      i,
      kind,
      dayIndex,
      slot: side > 0 ? COUNT + k : COUNT - 1 - k,
      at: side * (FIRST + (k + 0.5 + off) * BAY),
    };
  });
}

// 西边放几站：两边差不多一样多；中间要是正好隔着两天，就从那儿分开
function share(stops) {
  const half = stops.length / 2;
  const cost = k => Math.abs(k - half) - (stops[k - 1]?.dayIndex !== stops[k]?.dayIndex ? 1.25 : 0);
  const cuts = Array.from({length: Math.max(stops.length - 1, 0)}, (_, i) => i + 1);
  return cuts.reduce((best, k) => (cost(k) < cost(best) ? k : best), Math.ceil(half));
}
