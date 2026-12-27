// 数日子。这里的一天就是「几年几月几号」这几个字，写成 2027-01-02，不带钟点，也就没有时区。
// 要加减时借 UTC 来算：UTC 没有夏令时，每天都整整 24 小时。
const DAY = 86400000;
const NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const two = n => String(n).padStart(2, '0');

const toMs = iso => Date.parse(`${iso}T00:00:00Z`);
const toIso = ms => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso, n) => toIso(toMs(iso) + n * DAY);
export const weekdayOf = iso => NAMES[new Date(toMs(iso)).getUTCDay()];

// 这台电脑上今天是几号
export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

// 这一天所在的那个月，一天不落
export function monthOf(iso) {
  const first = `${iso.slice(0, 8)}01`;
  const [year, month] = iso.split('-').map(Number);
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate(); // 下个月的第 0 天，就是这个月最后一天
  return Array.from({length: count}, (_, i) => addDays(first, i));
}

// 往前往后翻 n 个月。1 月 31 日翻到 2 月，没有 31 日就落在月底
export function addMonths(iso, n) {
  const [year, month, day] = iso.split('-').map(Number);
  const days = monthOf(toIso(Date.UTC(year, month - 1 + n, 1)));
  return days[Math.min(day, days.length) - 1];
}

// 行程里第一个写明的日期，月历先翻到那天。只认「5 月 1 日」「2027-05-01」；「5/1」分不清是哪天，不猜。
// 没写年份就指今天以后最近的那一天，和后台算日期的规矩一样
export function dateIn(text, today) {
  const found = /(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]|(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!found) return null;
  const [year, month, day] = [found[1] ?? found[4], found[2] ?? found[5], found[3] ?? found[6]].map(Number);
  const real = y => {
    const iso = `${y}-${two(month)}-${two(day)}`;
    return monthOf(`${y}-${two(month)}-01`).includes(iso) ? iso : null;
  };
  if (month < 1 || month > 12) return null;
  if (year) return real(year);
  const now = Number(today.slice(0, 4));
  const soon = real(now);
  return soon && soon >= today ? soon : real(now + 1);
}
