// 分镜。把一份核验结果排成一部短片的时间表：钟立在哪、每一站几秒到、天色几点、几秒响什么声音。
// 某一秒镜头和钟具体是什么样，由 shots.js 算；画出来在 film.js。
import {shot} from './shots.js';
import {Track, clamp, mix} from './track.js';

const SPACING = 170; // 同一天的两站隔多远（米）
const NIGHT = 460; // 隔一夜的两站隔多远
const TRAVEL = {day: 1.7, night: 5.8}; // 两站之间，路上几秒。过夜要从铁链桥底下穿过去，留够看月亮的时间
const APPROACH = 2.2; // 飞近一座钟要几秒
const JUDGE = 1.7; // 到了以后，判定要几秒

// 报告里的结论，对应哪种演法
const KIND = {
  OK: 'open', // 光圈旋开，飞过去
  WARNING: 'open',
  BLOCKER: 'shut', // 撞上去，火花，从上面翻过去
  UNKNOWN: 'mist', // 钟里只有雾
  AMBIGUOUS: 'twin', // 一站变成好几座钟，等人选
  NOT_FOUND: 'ghost', // 没有钟，只有一圈虚线
  NOT_IN_TEXT: 'ghost',
};

// report：后台给的报告；skies：每天每半小时的太阳高度；before：改之前的报告，给了就是第二部片子
export function makeScript(report, skies, before = null) {
  const stops = flatten(report);
  const z = place(stops);
  const pace = clamp(56 / (8 + stops.length * 8), 0.34, 1) * (before ? 0.85 : 1); // 站多就放快一点，整部一分钟出头
  const intro = before ? 7.6 : 7; // 第几秒到第一站
  const beats = timetable(stops, intro, pace);
  const end = beats.at(-1).to;
  const solved = before !== null && beats.every(beat => beat.stop.kind !== 'shut'); // 必须改的全改好了
  const duration = end + (solved ? 13.4 : 8); // 全改好了，结尾多留几秒放烟花
  const plan = {stops, z, last: z[stops.at(-1).key], pace, intro, beats, end, solved, duration, before};

  plan.old = before && place(flatten(before));
  plan.moved = before ? movedKeys(stops, flatten(before), plan) : [];
  plan.distance = new Track(route(plan));
  plan.time = new Track(hands(plan));
  plan.altitude = hour => altitudeAt(skies, hour);
  plan.splashes = splashes(plan);
  plan.cues = cues(plan);
  plan.spans = spans(plan);
  plan.bridges = bridges(plan);
  plan.at = (t, idle = 0) => shot(plan, t, idle); // idle：片子停在同名那一站，等人选了几秒
  return plan;
}

// 柱廊里的每一站。before：改之前的那一份报告，给了就记下哪几站是原来进不去、现在改好了的，好演柱子滑回去
export function bays(report, before = null) {
  const shut = before ? flatten(before).filter(({kind}) => kind === 'shut') : [];
  const was = new Set(shut.map(({key}) => key));
  return flatten(report).map(stop => ({...stop, mended: stop.kind !== 'shut' && was.has(stop.key)}));
}

// 报告是一天一天的，片子是一站一站的：摊平，顺手把时刻换成小数
export function flatten(report) {
  return report.days.flatMap((day, dayIndex) =>
    day.stops.map(stop => ({
      options: [],
      notes: [],
      ...stop,
      dayIndex,
      dayNote: day.note ?? null, // 这一天要说明的话，比如「行程写的是 1 月 1 日，按你选的挪了」
      day: day.day,
      date: day.date,
      weekday: day.weekday,
      kind: KIND[stop.state] ?? 'ghost',
      // 「提醒」里有一种是到早了还没开门：那一刻确实进不去，但等一等就开，光圈慢半拍再开
      early: stop.state === 'WARNING' && stop.status === 'CLOSED',
      hour: toHours(stop.arrive),
      openAt: toHours(stop.open),
      closeAt: toHours(stop.close),
      lastEntry: toHours(stop.last_entry),
    })),
  );
}

function toHours(clock) {
  if (!clock) return null;
  const [h, m] = clock.split(':').map(Number);
  return h + m / 60;
}

// 每座钟立在哪。镜头往 -z 飞，第一座在原点
function place(stops) {
  const z = {};
  let at = 0;
  stops.forEach((stop, i) => {
    if (i) at -= stop.dayIndex === stops[i - 1].dayIndex ? SPACING : NIGHT;
    z[stop.key] = at;
  });
  return z;
}

// 第二部片子里要飞起来的钟：换了位置、换了时刻，或者换了地方
function movedKeys(stops, before, {z, old}) {
  const was = Object.fromEntries(before.map(stop => [stop.key, stop]));
  const changed = ({key, arrive, poi_id}) =>
    old[key] !== z[key] || was[key].arrive !== arrive || was[key].poi_id !== poi_id;
  return stops.filter(changed).map(stop => stop.key);
}

// 每一站的几个时刻：from 开始靠近，near 到跟前，verdict 出结论，hit 撞上，over 翻过去，to 离开，still 定格取哪一刻
function timetable(stops, intro, pace) {
  let t = intro;
  return stops.map((stop, i) => {
    const sameDay = i === 0 || stop.dayIndex === stops[i - 1].dayIndex;
    if (i) t += (sameDay ? TRAVEL.day : TRAVEL.night) * Math.max(pace, 0.6);
    const verdict = t + (APPROACH + JUDGE) * pace;
    const beat = {stop, i, from: t, near: t + APPROACH * pace, verdict, side: i % 2 ? 1 : -1};
    Object.assign(beat, ending(stop.kind, verdict, pace));
    t = beat.to;
    return beat;
  });
}

function ending(kind, verdict, pace) {
  const after = seconds => verdict + seconds * pace;
  if (kind === 'shut') return {hit: after(0.34), over: after(2.7), to: after(5.1), still: after(1.5)};
  if (kind === 'twin') return {over: after(3), to: after(5), still: after(0.3)};
  if (kind === 'mist') return {to: after(3.4), still: after(0.5)};
  return {to: after(2.6), still: after(kind === 'open' ? 0.9 : 0.2)};
}

// 镜头沿航线走了多远：[第几秒, 几米]。第一座钟是 0
function route({beats, z, last, pace, intro, end, solved, duration, before}) {
  const run = before ? [[0, -165], [intro * 0.55, -150]] : [[0, -420], [intro * 0.55, -300]]; // prettier-ignore
  for (const {stop, from, near, verdict, hit, over, to} of beats) {
    const d = -z[stop.key];
    run.push([from, d - 74], [near, d - 39], [verdict, d - 32]);
    if (stop.kind === 'shut') run.push([hit + 0.5 * pace, d - 39], [over, d - 37], [to, d + 44]);
    else if (stop.kind === 'twin') run.push([over, d - 28], [to, d + 38]);
    else run.push([to, d + 36]);
  }
  run.push([end + 3.6, 104 - last], [duration, (solved ? 142 : 122) - last]);
  return run;
}

// 片子里的钟点：[第几秒, 第一天零点起第几个小时]。到一站，钟点就停在它的到达时刻
function hands({beats, end, solved, duration}) {
  const clock = beats.map(({stop}) => (stop.hour === null ? null : stop.dayIndex * 24 + stop.hour));
  clock.forEach((hour, i) => {
    if (hour === null) clock[i] = guess(clock, i, beats[i].stop.dayIndex * 24);
  });
  const late = clock.at(-1) + 1.4;
  const evening = Math.floor(clock.at(-1) / 24) * 24 + 19.5; // 放烟花得等天黑
  return [
    [0, clock[0] - 2.4],
    ...beats.flatMap((beat, i) => [[beat.from + 0.35, clock[i]], [beat.to - 0.1, clock[i] + 0.02], ...overnight(beat, beats[i + 1], clock[i], clock[i + 1])]), // prettier-ignore
    [end + (solved ? 2.6 : 4.2), solved ? Math.max(late, evening) : late],
    [duration + 1, solved ? Math.max(late, evening) : late],
  ];
}

// 过夜：黄昏和清晨走得快，中间那段深夜走得慢，桥和月亮都在深夜里
function overnight(beat, next, hour, later) {
  if (!next || next.stop.dayIndex === beat.stop.dayIndex) return [];
  const dusk = Math.max(hour + 0.5, beat.stop.dayIndex * 24 + 19);
  const dawn = Math.min(later - 0.5, next.stop.dayIndex * 24 + 5);
  const at = part => mix(beat.to - 0.1, next.from + 0.35, part);
  return dusk < dawn ? [[at(0.25), dusk], [at(0.75), dawn]] : []; // prettier-ignore
}

// 行程没写几点的站，天色取前后两站中间。只影响天色：站牌上照样写「行程没写几点」
function guess(clock, i, midnight) {
  const earlier = clock.slice(0, i).findLast(hour => hour !== null) ?? midnight + 10;
  const later = clock.slice(i + 1).find(hour => hour !== null) ?? earlier + 3;
  return midnight + clamp((earlier + later) / 2 - midnight, 9, 19);
}

function altitudeAt(skies, hour) {
  const day = clamp(Math.floor(hour / 24), 0, skies.length - 1);
  const x = clamp((hour - day * 24) * 2, 0, 48); // 每半小时一个数，中间的取两头平均
  const i = Math.min(Math.floor(x), 47);
  return mix(skies[day].altitude[i], skies[day].altitude[i + 1], x - i);
}

// 水面上荡开的圈：[第几秒, 哪座钟, 往前偏几米, 按多深]
function splashes({beats, pace, before, moved}) {
  const rings = [];
  for (const {stop, i, verdict, hit} of beats) {
    if (!before) rings.push([1.4 + i * 0.4, stop.key, 0, 0.7]);
    if (stop.kind === 'open') rings.push([verdict + 0.6 * pace, stop.key, 0, 0.5]);
    if (stop.kind === 'shut') rings.push([hit, stop.key, 12, 0.7]);
  }
  moved.forEach((key, i) => rings.push([3.9 + i * 0.35, key, 0, 0.9]));
  return rings;
}

// 声音：[第几秒, 哪一种]
function cues({beats, end, solved, before}) {
  const list = [[before ? 0.9 : 0.7, 'rise'], [end + 0.3, solved ? 'finale' : 'rest']]; // prettier-ignore
  beats.forEach(({stop, from, near, verdict, hit, over, to}, i) => {
    list.push([from, 'near']);
    if (stop.kind === 'open') list.push([verdict, 'open']);
    if (stop.kind === 'shut') list.push([verdict - 0.1, 'lock'], [hit, 'shut'], [over, 'leap']);
    if (stop.kind === 'mist') list.push([near, 'mist']);
    if (stop.kind === 'twin') list.push([verdict, 'twin']);
    if (stop.kind === 'ghost') list.push([near, 'ghost']);
    if (beats[i + 1] && beats[i + 1].stop.dayIndex !== stop.dayIndex) list.push([to, 'night']);
  });
  return list.sort((a, b) => a[0] - b[0]);
}

// 哪一段河岸搭哪座城市的布景。不知道在哪座城市的站，跟着前一站
function spans({stops, z, last}) {
  let city = stops.find(stop => stop.city)?.city ?? 'Budapest';
  const list = [];
  stops.forEach((stop, i) => {
    city = stop.city ?? city;
    if (list.at(-1)?.city === city) return;
    const border = i ? (z[stops[i - 1].key] + z[stop.key]) / 2 : 200;
    if (list.length) list.at(-1).to = border;
    list.push({city, from: border});
  });
  list.at(-1).to = last - 420;
  return list;
}

// 每过一夜，从一座桥底下穿过去
function bridges({stops, z}) {
  const nights = stops.slice(1).filter((stop, i) => stop.dayIndex !== stops[i].dayIndex);
  return nights.map(stop => z[stop.key] + NIGHT / 2);
}
