// 一站的结论怎么写成字：几点到几点、按哪儿核的、出处。片子、作品集、柱廊里共用。
import {el} from './dom.js';
import {WEEK, shortDate} from './words.js';

export const button = (label, act, main = false) =>
  el('button', {class: main ? 'main' : null, onclick: act}, label);

export const stay = ({arrive, leave}) =>
  !arrive ? '行程没写几点' : leave ? `${arrive} 到 ${leave}` : arrive;

export const alias = ({place, name}) => place && place !== name && el('span', {}, `按「${place}」核验`);

export const dayLine = ({day, date, weekday}) =>
  date ? `第 ${day} 天　${shortDate(date)}　${WEEK[weekday]}` : `第 ${day} 天　日期不明`;

export function source({source_url: url, verified_at: at}) {
  if (!url) return null;
  const link = el('a', {href: url, target: '_blank', rel: 'noreferrer'}, '官网');
  return el('p', {class: 'from'}, link, `　${at} 核验`);
}
