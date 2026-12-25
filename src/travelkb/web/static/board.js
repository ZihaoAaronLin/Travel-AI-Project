// 时刻表：黄底黑字的核验报告。这里只管画，点了什么交给 acts 里的函数去办。
import {$, el} from './dom.js';
import {LABEL, WEEK, seconds, shortDate, verdictOnFix} from './words.js';

// audit：后台给的这一份核验；view：before 原来的，after 改过的
export function drawBoard(audit, view, acts) {
  const {improved} = audit;
  const after = view === 'after' && improved;
  const report = after ? improved.report : audit.report;
  $('board').replaceChildren(
    ...[
      head(report, after ? improved.markdown : audit.markdown, acts.back),
      improved && tabs(view, acts.view),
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

// 左边贴的行程：把认出来的地名标上颜色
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

function head(report, markdown, back) {
  const dates = report.days
    .map(day => day.date)
    .filter(Boolean)
    .map(shortDate);
  const title = !dates.length
    ? '日期不明'
    : dates[0] === dates.at(-1)
      ? dates[0]
      : `${dates[0]}到 ${dates.at(-1)}`;
  return el(
    'div',
    {class: 'head'},
    el('h2', {tabIndex: -1}, title),
    el(
      'div',
      {class: 'row'},
      el('button', {onclick: event => copy(event.target, markdown)}, '复制报告'),
      back && el('button', {onclick: back}, '回到画面'),
    ),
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
  return el(
    'ul',
    {class: 'counts'},
    Object.entries(report.counts)
      .filter(([, n]) => n)
      .map(([state, n]) => el('li', {'data-state': state}, el('b', {}, String(n)), LABEL[state])),
  );
}

function offer(n, improve) {
  return el(
    'div',
    {class: 'act'},
    el(
      'p',
      {},
      `有 ${n} 处必须改。模型可以试着挪时间、换天，或者换成开着的景点。改完由代码重新核，一站都不会删。`,
    ),
    el('button', {class: 'main', onclick: improve}, '让模型试着改'),
  );
}

function outcome(improved) {
  return [
    el('p', {class: 'act'}, verdictOnFix(improved)),
    improved.changes.length > 0 &&
      el(
        'ol',
        {class: 'changes'},
        improved.changes.map(change =>
          el(
            'li',
            {},
            el('div', {}, el('s', {}, change.before)),
            el('div', {}, change.after),
            el('p', {}, `模型写的理由：${change.reason}`),
          ),
        ),
      ),
  ];
}

function day(d, choose) {
  return el(
    'section',
    {class: 'day'},
    el(
      'h3',
      {},
      `第 ${d.day} 天`,
      el('span', {}, d.date ? `${shortDate(d.date)} ${WEEK[d.weekday]}` : '日期不明'),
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
  return el(
    'li',
    {class: 'stop', 'data-state': s.state},
    el(
      'div',
      {class: 'time'},
      s.arrive ? el('b', {}, s.arrive) : el('small', {}, '没写几点'),
      s.leave && el('small', {}, `到 ${s.leave}`),
    ),
    el(
      'div',
      {class: 'what'},
      el('h4', {}, s.name, s.place && s.place !== s.name && el('small', {}, ` 按「${s.place}」核验`)),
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
      s.source_url &&
        el(
          'p',
          {class: 'from'},
          el('a', {href: s.source_url, target: '_blank', rel: 'noreferrer'}, '官网'),
          `，${s.verified_at} 核验`,
        ),
    ),
    el('span', {class: 'tag', 'data-state': s.state}, LABEL[s.state]),
  );
}

function extra(title, items) {
  return (
    items.length > 0 &&
    el(
      'section',
      {class: 'extra'},
      el('h3', {}, title),
      el(
        'ul',
        {},
        items.map(item => el('li', {}, item)),
      ),
    )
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
  return el(
    'details',
    {},
    el('summary', {}, `它是怎么核的：模型 ${model.length} 次，代码 ${list.length - model.length} 次`),
    el(
      'ol',
      {class: 'steps'},
      list.map(step =>
        el(
          'li',
          {'data-by': step.by},
          el('b', {}, step.by === 'model' ? '模型' : '代码'),
          el('span', {}, step.what),
          el('span', {}, seconds(step.ms)),
        ),
      ),
    ),
  );
}
