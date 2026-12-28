// 第一屏柱廊上的字。每一站的时刻和名字写在它那个柱间跟前的地上；底下写的是正对着的那一站，正前方写的是整份行程的总结。
// 结论全部来自后台，这里只管写在哪儿、什么时候写。
import {$, el} from './dom.js';
import {drawPlan, placesOnPlan} from './drawing.js';
import {flatten} from './film/script.js';
import {alias, button, dayLine, source, stay} from './lines.js';
import {LABEL, fitting, span, summary, verdictOnFix} from './words.js';

// acts：点了什么交给谁办。face(i) 转身正对第 i 站，null 是正前方
export function makeVista(acts) {
  let stops = [];
  let bays = []; // 每一站的站名，都是按钮
  let facing = null;
  let now = {}; // 现在写的是哪一份：{audit, view, trouble}
  let flat = null; // 平面图上柱子怎么排的。有它就是没有三维画面

  // audit：后台给的这一份核验，还没有就是 null；trouble：上一次改行程出了什么错；still：不用三维，画平面图
  function draw(audit, view, {trouble = null, still = false} = {}) {
    now = {audit, view, trouble};
    const report = audit && (view === 'after' ? audit.improved.report : audit.report);
    stops = report ? flatten(report) : [];
    bays = stops.map((stop, i) =>
      el(
        'button',
        {class: 'bay', 'data-state': stop.state, title: LABEL[stop.state], onclick: () => face(i)},
        el('b', {}, stop.arrive ?? '--:--'),
        el('span', {}, stop.name),
      ),
    );
    $('bays').replaceChildren(...bays);
    flat = still ? drawPlan(stops) : null;
    if (flat) place(placesOnPlan(flat), true);
    face(facing !== null && facing < stops.length ? facing : null);
  }

  // places：每一站的门口在屏幕上哪儿（0 到 1）；near：人走到圆心了，字可以出来了；day：天亮了几成；
  // said：片头还没放完，那句话淡出来几成。放完了就是 null
  function place(places, near, day = 0, said = null) {
    $('vista').classList.toggle('near', near);
    document.body.toggleAttribute('data-flying', !near); // 还没有字，画面上那层压暗就不要
    $('vista').classList.toggle('prelude', said !== null);
    $('motto').style.setProperty('--said', (said ?? 0).toFixed(3));
    document.body.style.setProperty('--day', day.toFixed(3)); // 天亮以后，画面上头那层压暗要让开
    const {innerWidth: width, innerHeight: height} = window;
    const across = places.filter(({seen}) => seen).map(({x}) => x * width).sort((a, b) => a - b); // prettier-ignore
    const apart = Math.min(...across.slice(1).map((x, i) => x - across[i]), 200); // 挨得最近的两站隔多远
    $('bays').classList.toggle('tight', apart < 122 || height < 700); // 柱间窄或者窗口矮，站名排不开
    const wide = Math.max(52, Math.min(156, apart - 2));
    const fits = fitting(places.map(({x}, i) => [x * width, stops[i]?.state]));
    places.forEach(({x, y, seen}, i) => {
      const {style} = bays[i] ?? {style: {}};
      style.transform = `translate(${(x * width).toFixed(1)}px, ${(y * height).toFixed(1)}px)`;
      style.width = `${wide}px`;
      style.marginLeft = `${-wide / 2}px`;
      style.visibility = seen && fits[i] ? 'visible' : 'hidden';
    });
  }

  function face(i) {
    facing = i;
    bays.forEach((bay, k) => bay.setAttribute('aria-current', String(k === i)));
    acts.face(i);
    if (i === null) return sum();
    const stop = stops[i];
    const options = stop.options.map(option =>
      button(option.name, () => acts.choose(stop.key, option.poi_id)),
    );
    write(
      stop.state,
      [
        el('h3', {}, stay(stop)),
        el('p', {class: 'line'}, el('b', {}, LABEL[stop.state]), el('span', {}, dayLine(stop))),
      ],
      [
        el('h3', {}, stop.name),
        el('p', {class: 'why'}, stop.notes[0] ?? '', alias(stop)),
        options.length > 0 ? el('div', {class: 'row'}, options) : source(stop),
      ],
    );
  }

  // 正前方：整份行程一句话
  function sum() {
    const {audit, view, trouble} = now;
    if (!audit) return write(null, [el('h3', {}, '每一站占一个柱间')], [el('p', {class: 'why'}, '进得去的亮着灯，一眼望穿；'), el('p', {class: 'why'}, '进不去的，落着铁门。')]); // prettier-ignore
    const {improved} = audit;
    const after = view === 'after' && improved;
    const report = after ? improved.report : audit.report;
    const [worst, rest] = summary(report);
    const dates = report.days.map(day => day.date).filter(Boolean);
    const small = trouble
      ? `这次没改成：${trouble}`
      : after
        ? `现在 ${[worst, rest].filter(Boolean).join('，')}`
        : rest;
    const buttons = [
      !improved && report.counts.BLOCKER > 0 && button('让模型试着改', acts.improve, true),
      improved && button(after ? '看原来的' : '看改过的', acts.other),
    ].filter(Boolean);
    write(
      null,
      [el('h3', {}, after ? verdictOnFix(improved) : worst), el('p', {class: 'why'}, span(dates))],
      [small && el('p', {class: 'why'}, small), buttons.length > 0 && el('div', {class: 'row'}, buttons)],
    );
  }

  // 左右两排，中间空着的是月光（或者正对着的那个柱间）
  function write(state, left, right) {
    const board = $('epigraph');
    if (state) board.dataset.state = state;
    else delete board.dataset.state;
    board.replaceChildren(...[left, right].map(side => el('div', {}, side)));
  }

  // 等模型的时候，底下只写等了多久
  const wait = (doing, ms) =>
    write(null, [el('h3', {}, doing)], [el('p', {class: 'why'}, `已经 ${Math.round(ms / 1000)} 秒`), el('p', {class: 'why'}, '改完由代码重新核，一站都不会删。')]); // prettier-ignore

  // 左右键：总结、第 1 站、第 2 站……最后一站，再回到总结
  function step(by) {
    const many = stops.length + 1;
    const next = ((facing === null ? 0 : facing + 1) + by + many) % many;
    face(next === 0 ? null : next - 1);
  }

  $('toward').addEventListener('click', () => {
    const first = $('board').querySelector('h2');
    first.focus({preventScroll: true});
    $('vista').nextElementSibling.scrollIntoView({behavior: 'smooth'});
  });
  $('skip').addEventListener('click', () => acts.hurry());
  // 按住往左右拖，转到下一站；点一下空的地方，回到正前方，还在路上就快进
  let grab = null;
  $('vista').addEventListener('pointerdown', event => {
    grab = event.target.closest('button, a') ? null : event.clientX;
  });
  $('vista').addEventListener('pointerup', event => {
    if (grab === null) return;
    const moved = event.clientX - grab;
    grab = null;
    if (Math.abs(moved) > 50) return step(moved < 0 ? 1 : -1);
    acts.hurry();
    if (facing !== null && Math.abs(moved) < 6 && !getSelection().toString()) face(null);
  });
  addEventListener('resize', () => flat && $('vista').offsetHeight && place(placesOnPlan(flat), true));

  return {draw, place, face, step, wait, home: () => (facing = null)};
}
