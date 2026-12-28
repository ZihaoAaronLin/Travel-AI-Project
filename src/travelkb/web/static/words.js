// 页面上到处要用的词：结论叫什么、星期怎么写、日期怎么写。
export const LABEL = {
  BLOCKER: '必须改',
  UNKNOWN: '无法核验',
  WARNING: '提醒',
  AMBIGUOUS: '要你选',
  NOT_FOUND: '未收录',
  NOT_IN_TEXT: '原文没有',
  OK: '没问题',
};
export const WEEK = {
  MON: '周一',
  TUE: '周二',
  WED: '周三',
  THU: '周四',
  FRI: '周五',
  SAT: '周六',
  SUN: '周日',
};

export function shortDate(iso) {
  const [, month, date] = iso.split('-').map(Number);
  return `${month} 月 ${date} 日`;
}

// 行程从哪天到哪天。dates 是报告里写着的日期，可能一天都没有
export function span(dates) {
  if (!dates.length) return '日期不明';
  const [first, last] = [shortDate(dates[0]), shortDate(dates.at(-1))];
  return first === last ? first : `${first}　至　${last}`;
}

// 罗马数字：第几天、哪一年
const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; // prettier-ignore
export function roman(n) {
  let [left, out] = [n, ''];
  for (const [worth, letters] of ROMAN) while (left >= worth) [left, out] = [left - worth, out + letters];
  return out;
}

const ORDER = ['BLOCKER', 'AMBIGUOUS', 'UNKNOWN', 'WARNING', 'NOT_FOUND', 'NOT_IN_TEXT', 'OK']; // 从重到轻

// 一份报告的总结，按轻重排：最重的那一类放大写，其余的一行小字
export function summary(report) {
  const total = Object.values(report.counts).reduce((a, b) => a + b, 0);
  const [worst, ...rest] = ORDER.filter(state => report.counts[state]).map(
    state => `${report.counts[state]} 处${LABEL[state]}`,
  );
  if (!worst) return ['没有要核验的景点'];
  if (!rest.length) return [`${total} 站，全是${worst.split('处')[1]}`];
  return [`${total} 站，${worst}`, `另外 ${rest.join('，')}`];
}

// 站名挤在一起的时候写哪几个：要改的先占位置，其余按先后，和写上的挨得太近就不写。spots：[横着在第几个像素, 结论]
const APART = 54; // 一个时刻加上左右一点空当有这么宽
export function fitting(spots) {
  const byWeight = spots.map((_, i) => i).sort((a, b) => ORDER.indexOf(spots[a][1]) - ORDER.indexOf(spots[b][1]) || a - b); // prettier-ignore
  const shown = [];
  for (const i of byWeight) if (shown.every(k => Math.abs(spots[k][0] - spots[i][0]) >= APART)) shown.push(i);
  return spots.map((_, i) => shown.includes(i));
}

// 让模型改过之后的一句话
export function verdictOnFix({blockers_before: total, report, rounds}) {
  const left = report.counts.BLOCKER;
  if (left === 0) return `原来有 ${total} 处必须改，都改好了。`;
  if (left === total) return `原来有 ${total} 处必须改，试了 ${rounds} 轮，一处都没改成，留给你定。`;
  return `原来有 ${total} 处必须改，改好 ${total - left} 处，还剩 ${left} 处没改成，留给你定。`;
}

export const seconds = ms => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} 秒` : `${ms} 毫秒`);
