// 那天晚上的月亮：走到一个月的几成。0 是新月，0.25 上弦，0.5 满月，0.75 下弦。
// 算法是 Meeus《天文算法》里的简式：先当月亮匀速走，再补上几项最大的快慢。和另一个天文库对过，差不到三小时。
const DAY = 86400000;
const J2000 = Date.parse('2000-01-01T12:00:00Z');
const sin = degrees => Math.sin((degrees * Math.PI) / 180);

export function moonPhase(when) {
  const t = (new Date(when) - J2000) / DAY / 36525; // 从 2000 年起过了几个世纪
  const apart = 297.8501921 + 445267.1114034 * t; // 月亮平均领先太阳多少度
  const sun = 357.5291092 + 35999.0502909 * t; // 太阳、月亮各自离自己最近的那一点多少度
  const moon = 134.9633964 + 477198.8675055 * t;
  const real =
    apart +
    6.289 * sin(moon) - // 月亮的轨道是椭圆，近处走得快：最大的一项
    2.1 * sin(sun) +
    1.274 * sin(2 * apart - moon) +
    0.658 * sin(2 * apart) +
    0.214 * sin(2 * moon) +
    0.11 * sin(apart);
  return (((real / 360) % 1) + 1) % 1;
}

const TURNS = ['新月', '上弦月', '满月', '下弦月']; // 正好走到四分之几的那一天
const BETWEEN = ['蛾眉月', '盈凸月', '亏凸月', '残月']; // 两个之间的日子

// 晚上八点（世界时）的月相，欧洲正是夜里。名字按中欧的日子算，夏令时差的那一小时不管
export function moonOn(iso) {
  const start = Date.parse(`${iso}T00:00:00+01:00`);
  const [from, to] = [moonPhase(start) * 4, moonPhase(start + DAY) * 4];
  const turned = Math.floor(from) !== Math.floor(to); // 这一天里跨过了四分之几的线
  const name = turned ? TURNS[Math.floor(to)] : BETWEEN[Math.floor(from)];
  return {phase: moonPhase(`${iso}T20:00:00Z`), name};
}
