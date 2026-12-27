// 报告。所有东西都对着一条中轴线排成两排：左边是什么时候、谁、原来怎样，右边是哪里、做什么、改成怎样。
// 这里只管画，点了什么交给 acts 里的函数去办。
import {$, el} from './dom.js';
import {source} from './lines.js';
import {LABEL, WEEK, roman, seconds, shortDate, span, verdictOnFix} from './words.js';

// audit：后台给的这一份核验；view：before 原来的，after 改过的
export function drawBoard(audit, view, acts) {
  const {improved} = audit;
  const after = view === 'after' && improved;
  const report = after ? improved.report : audit.report;
  $('board').replaceChildren(
    ...[
      head(report, after ? improved.markdown : audit.markdown, acts.back, improved && tabs(view, acts.view)),
      counts(report),
      after
        ? outcome(improved)
        : !improved && report.counts.BLOCKER > 0 && offer(report.counts.BLOCKER, acts.improve),
      ...report.days.map(d => day(d, acts.choose)),
      extra('没有核验的内容', report.skipped),
      extra('数据可能过时', merged(report.warnings)),
      steps(audit.steps),
    ]
      .flat()
      .filter(Boolean),
  );
}

// 贴的行程：把认出来的地名标上颜色
export function markText(text, stops) {
  const parts = [];
  let from = 0;
  for (const stop of stops) {
    const at = text.indexOf(stop.name, from);
    if (at < 0) continue;
    parts.push(
      text.slice(from, at),
      el('mark', {'data-state': stop.state, title: LABEL[stop.state]}, stop.name),
    );
    from = at + stop.name.length;
  }
  $('marked').replaceChildren(...parts, text.slice(from));
}

// 走到跟前，两排字才从两边滑过来，对齐在轴上。和柱廊是一个道理：站对了地方，散着的东西才排成两排
export function gather(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const seen = new IntersectionObserver(
    list => {
      for (const {target, isIntersecting} of list)
        if (isIntersecting) {
          target.classList.remove('apart');
          seen.unobserve(target);
        }
    },
    {rootMargin: '0px 0px -8% 0px'},
  );
  root.querySelectorAll('.pair').forEach((pair, i) => {
    pair.style.setProperty('--off', `${-26 - ((i * 37) % 60)}px`); // 每一行错开得不一样多
    pair.classList.add('apart');
    seen.observe(pair);
  });
}

// 对着中轴的一行
const pair = (props, left, right) =>
  el('li', {...props, class: ['pair', props.class].filter(Boolean).join(' ')}, left, right);

function head(report, markdown, back, switches) {
  const dates = report.days.map(d => d.date).filter(Boolean);
  return el(
    'div',
    {class: 'head'},
    dates.length > 0 && el('p', {class: 'roman', 'aria-hidden': 'true'}, roman(Number(dates[0].slice(0, 4)))),
    el('h2', {tabIndex: -1}, span(dates)),
    el(
      'div',
      {class: 'row'},
      el('button', {class: 'quiet', onclick: event => copy(event.target, markdown)}, '复制报告'),
      back && el('button', {class: 'quiet', onclick: back}, '回到画面'),
    ),
    switches,
  );
}

async function copy(button, markdown) {
  try {
    await navigator.clipboard.writeText(markdown);
    button.textContent = '复制好了';
  } catch {
    button.textContent = '浏览器不让复制';
  }
  setTimeout(() => (button.textContent = '复制报告'), 2000);
}

function tabs(view, switchTo) {
  const tab = (which, label) =>
    el('button', {'aria-pressed': String(view === which), onclick: () => switchTo(which)}, label);
  return el('div', {class: 'tabs'}, tab('before', '原来的'), tab('after', '改过的'));
}

function counts(report) {
  const some = Object.entries(report.counts).filter(([, n]) => n);
  return el(
    'ul',
    {class: 'counts'},
    some.map(([state, n]) => el('li', {'data-state': state}, el('b', {}, String(n)), LABEL[state])),
  );
}

function offer(n, improve) {
  const words = `有 ${n} 处必须改。模型可以试着挪时间、换天，或者换成开着的景点。改完由代码重新核，一站都不会删。`;
  return el(
    'div',
    {class: 'act'},
    el('p', {}, words),
    el('button', {class: 'main', onclick: improve}, '让模型试着改'),
  );
}

function outcome(improved) {
  const {changes} = improved;
  const row = change =>
    pair({}, el('s', {}, change.before), [
      el('div', {}, change.after, el('p', {}, `模型写的理由：${change.reason}`)),
    ]);
  return [
    el('p', {class: 'act'}, verdictOnFix(improved)),
    changes.length > 0 && el('ol', {class: 'axis changes'}, changes.map(row)),
  ];
}

function day(d, choose) {
  return el(
    'section',
    {class: 'axis day'},
    el(
      'h3',
      {},
      el('span', {class: 'roman', 'aria-hidden': 'true'}, roman(d.day)),
      `第 ${d.day} 天　${d.date ? `${shortDate(d.date)}　${WEEK[d.weekday]}` : '日期不明'}`,
    ),
    d.note && el('p', {class: 'daynote'}, d.note),
    d.stops.length
      ? el(
          'ol',
          {},
          d.stops.map(s => stop(s, choose)),
        )
      : el('p', {class: 'empty'}, '这一天没有要核验的景点'),
  );
}

function stop(s, choose) {
  const when = s.arrive
    ? el('b', {}, s.arrive, s.leave && el('small', {}, `到 ${s.leave}`))
    : el('span', {class: 'none'}, '没写几点');
  const left = el(
    'div',
    {class: 'time'},
    when,
    el('span', {class: 'tag', 'data-state': s.state}, LABEL[s.state]),
  );
  const right = el(
    'div',
    {},
    el('h4', {}, s.name, s.place && s.place !== s.name && el('small', {}, `按「${s.place}」核验`)),
    el(
      'ul',
      {},
      s.notes.map(note => el('li', {}, note)),
    ),
    s.options.length > 0 &&
      el(
        'div',
        {class: 'options'},
        s.options.map(option => el('button', {onclick: () => choose(s.key, option.poi_id)}, option.name)),
      ),
    source(s),
  );
  return pair({class: 'stop', 'data-state': s.state}, left, right);
}

function extra(title, items) {
  if (!items.length) return null;
  return el(
    'section',
    {class: 'list'},
    el('h3', {}, title),
    el(
      'ul',
      {},
      items.map(item => el('li', {}, item)),
    ),
  );
}

// 「甲：数据于…」「乙：数据于…」说的是同一句话，合成「甲、乙：数据于…」
function merged(warnings) {
  const places = new Map();
  for (const warning of warnings) {
    const cut = warning.indexOf('：');
    const said = warning.slice(cut + 1);
    places.set(said, [...(places.get(said) ?? []), warning.slice(0, cut)]);
  }
  return [...places].map(([said, names]) => `${names.join('、')}：${said}`);
}

function steps(list) {
  const model = list.filter(step => step.by === 'model');
  const row = ({by, what, ms}) =>
    pair(
      {'data-by': by},
      el('b', {}, by === 'model' ? '模型' : '代码'),
      el('span', {}, what, el('small', {}, seconds(ms))),
    );
  return el(
    'details',
    {},
    el('summary', {}, `它是怎么核的：模型 ${model.length} 次，代码 ${list.length - model.length} 次`),
    el('ol', {class: 'axis steps'}, list.map(row)),
  );
}
