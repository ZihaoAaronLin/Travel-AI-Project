// 画面上的字：左上角几点，左下角这一站的结论，底下一条细细的进度线，同名时的选项。
// 内容全部来自后台给的报告，这里不下任何结论，只决定什么时候亮出来。
import {$, el} from './dom.js';
import {LABEL, WEEK, seconds, shortDate, summary, verdictOnFix} from './words.js';

const two = n => String(Math.floor(n)).padStart(2, '0');
const button = (label, act, main = false) => el('button', {class: main ? 'main' : null, onclick: act}, label);

// 模型和代码各做了几次、一共多少毫秒
function effort(steps) {
  const sum = list => ({times: list.length, ms: list.reduce((total, step) => total + step.ms, 0)});
  const of = by => sum(steps.filter(step => step.by === by));
  return {model: of('model'), code: of('code')};
}

// 模型和代码各花了多久，按真实比例画两条线
function share(model, code) {
  const row = (name, ms) => {
    const line = el('i');
    line.style.width = `${Math.max((ms / Math.max(model, code, 1)) * 100, 0.4)}%`;
    return el(
      'div',
      {},
      el('span', {}, name),
      el('span', {class: 'line'}, line),
      el('span', {}, seconds(ms)),
    );
  };
  return el('div', {class: 'share'}, row('模型', model), row('代码', code));
}

export function makeHud(acts) {
  let shown = null; // 左下角写的是哪一站
  let judged = false; // 这一站的结论亮出来没有
  let marks = [];
  let bar = null;
  let pause = null;

  // ---- 左上角 ----

  const write = (id, text) => {
    if ($(id).textContent !== text) $(id).textContent = text;
  };
  const setClock = text => write('clock', text);
  // note：这一天要说明的话，比如行程写的是哪天、按你选的挪到了哪天
  const setWhen = (text, note = null) => {
    write('when', text);
    write('daynote', note ?? '');
  };
  const dayLine = ({day, date, weekday}) =>
    date ? `第 ${day} 天　${shortDate(date)}　${WEEK[weekday]}` : `第 ${day} 天　日期不明`;
  const setDay = stop => setWhen(dayLine(stop), stop.dayNote);
  function waited(ms) {
    setClock(`${two(ms / 60000)}:${two((ms / 1000) % 60)}`);
    setWhen('已经等了');
  }

  // ---- 右上角 ----

  function tools(scene, loud, busy) {
    const leave = scene === 'film' || scene === 'hall' || scene === 'works';
    const list = [
      button(loud ? '关声音' : scene === 'landing' ? '听李斯特的《钟》' : '开声音', acts.sound),
      scene !== 'reading' && button('时刻表', acts.board),
      leave && button('换一份行程', acts.home),
    ].filter(Boolean);
    list.slice(1).forEach(node => (node.disabled = busy)); // 等模型的时候别走开，声音照样能开关
    $('tools').replaceChildren(...list);
  }

  // ---- 左下角 ----

  // 换字：旧的先淡出去，新的再淡进来，不许硬切
  function sign(...parts) {
    const board = $('sign');
    board.querySelector('.old')?.remove();
    const old = el('div', {class: 'old'}, ...(board.className ? board.childNodes : []));
    board.className = 'on';
    delete board.dataset.state;
    board.replaceChildren(...parts.flat().filter(Boolean), old);
    setTimeout(() => old.remove(), 260);
  }
  function clearSign() {
    shown = null;
    $('sign').className = '';
  }

  const stay = ({arrive, leave}) => (!arrive ? '行程没写几点' : leave ? `${arrive} 到 ${leave}` : arrive);
  function source({source_url: url, verified_at: at}) {
    if (!url) return null;
    return el(
      'p',
      {class: 'from'},
      el('a', {href: url, target: '_blank', rel: 'noreferrer'}, '官网'),
      `　${at} 核验`,
    );
  }
  const alias = ({place, name}) => place && place !== name && el('span', {}, `按「${place}」核验`);

  // 先只写名字，结论等镜头里判完再亮出来
  function stopSign(stop, extra = [], buttons = null) {
    shown = stop.key;
    judged = false;
    sign(
      el('p', {class: 'line'}, el('b', {}, '核对中'), el('span', {}, stay(stop)), alias(stop)),
      el('h3', {}, stop.name),
      el('div', {class: 'after'}, el('p', {class: 'why'}, stop.notes[0] ?? ''), extra, source(stop), buttons),
    );
  }
  function judge(stop) {
    judged = true;
    $('sign').dataset.state = stop.state;
    $('sign').classList.add('judged');
    $('sign').querySelector('.line b').textContent = LABEL[stop.state];
  }
  function message(name, why, buttons = []) {
    shown = null;
    const lines = why.map(line => (typeof line === 'string' ? el('p', {class: 'why'}, line) : line));
    const choices = buttons.length > 0 && el('div', {class: 'row'}, buttons);
    sign(el('h3', {}, name), el('div', {class: 'after now'}, lines, choices));
  }

  // 等模型的时候，底下那行字隔几秒换一句
  function waiting(name, lines) {
    message(name, [lines[0]]);
    const line = $('sign').querySelector('.why');
    let i = 0;
    const timer = setInterval(() => {
      if (!line.isConnected) return clearInterval(timer);
      line.textContent = lines[++i % lines.length];
      line.animate([{opacity: 0}, {opacity: 1}], 900);
    }, 6500);
  }

  const concluded = improved => message(verdictOnFix(improved), []); // 改完了，结果就用平常的字写

  // ---- 底下的细线：片子里是时间，作品集和钟楼里是第几站 ----

  // points：[{at: 在哪（0 到 1）, state, label, go}]
  function strip(points, left, right, seek) {
    marks = points.map(({at, state, label, go}) => {
      const mark = el('button', {
        class: 'mark',
        'data-state': state,
        'aria-label': label,
        title: label,
        onclick: go,
      });
      mark.style.left = `${at * 100}%`;
      return mark;
    });
    bar = el('div', {class: 'done'});
    const track = el('div', {class: 'track'}, bar, marks);
    if (seek) drag(track, seek);
    $('strip').replaceChildren(left, track, right);
  }
  function drag(track, seek) {
    const to = event => {
      const box = track.getBoundingClientRect();
      seek((event.clientX - box.left) / box.width);
    };
    track.addEventListener('pointerdown', event => {
      if (event.target.closest('.mark')) return;
      track.setPointerCapture(event.pointerId);
      to(event);
    });
    track.addEventListener('pointermove', event => {
      if (track.hasPointerCapture(event.pointerId)) to(event);
    });
  }
  // 一站一格地排，each 说每一格点了做什么
  function row(stops, left, right, each) {
    const n = stops.length;
    const label = stop => stop?.name ?? '总结';
    strip(stops.map((stop, i) => ({at: (i + 0.5) / n, state: stop?.state ?? 'END', label: label(stop), go: () => each(i)})), left, right); // prettier-ignore
  }
  function here(i) {
    marks.forEach((mark, k) => mark.setAttribute('aria-current', String(k === i)));
    bar.style.transform = `scaleX(${(i + 0.5) / marks.length})`;
  }
  function clear() {
    clearSign();
    $('ask').replaceChildren();
    pause = null;
  }

  // ---- 片子 ----

  function film(script, improved) {
    clear();
    pause = button('暂停', acts.pause);
    const {beats, duration} = script;
    const points = beats.map(({stop, from}) => ({
      at: from / duration,
      state: stop.state,
      label: `${stay(stop)} ${stop.name}`,
      go: () => acts.seek(from + 0.02),
    }));
    strip(points, pause, button('作品集', acts.gallery), u => acts.seek(u * duration));
    if (!improved) return;
    const changes = improved.changes.map(change => `${change.before}，改成${change.after}`);
    message(`模型改了 ${changes.length} 处`, changes);
  }

  function frame(shot, t, script, paused) {
    const beat = shot.now;
    bar.style.transform = `scaleX(${t / script.duration})`;
    marks.forEach((mark, i) => mark.classList.toggle('known', t >= script.beats[i].verdict));
    pause.textContent = paused ? '接着放' : '暂停';
    const today = script.stops.find(stop => stop.dayIndex === Math.floor(shot.hour / 24));
    setDay(today ?? beat?.stop ?? script.stops[0]);
    const untimed = beat && !beat.stop.arrive && t < beat.to; // 行程没写几点，就不编一个
    const hour = ((shot.hour % 24) + 24) % 24;
    setClock(untimed ? '--:--' : `${two(hour)}:${two((hour % 1) * 60)}`);
    if (!beat) return;
    if (t > beat.to + 0.5 || t < beat.from) return $('sign').className && clearSign(); // 在路上：什么字都不留
    if (shown !== beat.stop.key) stopSign(beat.stop);
    if (!judged && t >= beat.verdict) judge(beat.stop);
  }

  // 同名：每座钟上一个选项。places 是钟在屏幕上的位置，0 到 1
  function ask(beat, places) {
    if (!beat) return $('ask').replaceChildren();
    const {stop} = beat;
    const answers = stop.options.map((option, i) => {
      const node = button(option.name, () => acts.choose(stop.key, option.poi_id, i));
      node.className = 'option';
      if (places[i]) Object.assign(node.style, {left: `${places[i].x * 100}%`, top: `${places[i].y * 100}%`});
      return node;
    });
    const question = el('h2', {}, `「${stop.name}」有 ${stop.options.length} 处，你去哪一处？`);
    const later = el('div', {class: 'later'}, button('先不选，接着放', acts.later));
    $('ask').replaceChildren(question, ...answers, later);
  }

  // ---- 作品集 ----

  // trouble：上一次改行程出的错。返回一个函数：转到第几张，换什么字
  function hall(stops, audit, view, trouble) {
    clear();
    row(
      [...stops, null],
      button('上一张', () => acts.turn(-1)),
      button('下一张', () => acts.turn(1)),
      acts.turnTo,
    );
    marks.forEach(mark => mark.classList.add('known'));
    return i => (i < stops.length ? cardSign(stops[i], audit, view, i) : totalSign(audit, view, trouble));
  }

  function cardSign(stop, audit, view, i) {
    here(i);
    setClock(stop.arrive ?? '--:--');
    setDay(stop);
    const change = view === 'after' && audit.improved.changes.find(({key}) => key === stop.key);
    const was = change && el('p', {class: 'why'}, `原来是${change.before}。模型写的理由：${change.reason}`);
    const options = stop.options.map((option, k) =>
      button(option.name, () => acts.choose(stop.key, option.poi_id, k), true),
    );
    const buttons = [...(view === 'before' ? options : []), button('看这一段', () => acts.dive(i))];
    stopSign(stop, [was], el('div', {class: 'row'}, buttons));
    judge(stop);
  }

  function totalSign(audit, view, trouble) {
    here(marks.length - 1);
    const {improved} = audit;
    const after = view === 'after' && improved;
    const report = after ? improved.report : audit.report;
    const [worst, rest] = summary(report);
    const {model, code} = effort(audit.steps);
    setClock('');
    setWhen(`${report.days.length} 天行程`);
    const lines = [
      after ? `现在 ${[worst, rest].filter(Boolean).join('，')}` : rest,
      trouble && `这次没改成：${trouble}`,
      `模型用了 ${model.times} 次，${seconds(model.ms)}。代码查了 ${code.times} 次，${seconds(code.ms)}。`,
    ];
    const buttons = [
      !improved && report.counts.BLOCKER > 0 && button('让模型试着改', acts.improve, true),
      improved && button(after ? '看原来的' : '看改过的', acts.other),
      button('它是怎么核的', acts.explain),
      button('再放一遍', () => acts.dive(marks.length - 1)),
    ];
    message(after ? verdictOnFix(improved) : worst, lines.filter(Boolean), buttons.filter(Boolean));
  }

  // ---- 钟楼里：它是怎么核的 ----

  // 返回一个函数：演到哪一步，换什么字
  function works(stops, audit) {
    clear();
    row(stops, button('回作品集', acts.gallery), button('从头再看', acts.explain), acts.jump);
    const {model, code} = effort(audit.steps);
    const copying = audit.steps.find(step => step.by === 'model');
    const on = {
      model() {
        setClock('');
        setWhen('第一步');
        message('模型把行程抄成表格', [
          `${copying?.what ?? '抄表格'}，${seconds(copying?.ms ?? 0)}。整个过程里它只做这一件事。`,
          '接下来认地名、算日期、核时刻，全是代码。',
        ]);
      },
      stop(i) {
        here(i);
        setClock(stops[i].arrive ?? '--:--');
        setDay(stops[i]);
        stopSign(stops[i], [codeStep(stops[i], audit.steps)]);
      },
      verdict(i) {
        marks[i].classList.add('known');
        judge(stops[i]);
      },
      end() {
        setClock('');
        setWhen('核完了');
        message('结论全部由代码给', [share(model.ms, code.ms)]);
      },
    };
    return ({kind, i}) => on[kind](i);
  }
  // 代码认这一站的名字用了多久
  function codeStep(stop, steps) {
    const mine = steps.filter(({by, what}) => by === 'code' && what.includes(`「${stop.name}」`)).at(-1);
    return mine && el('p', {class: 'by'}, `代码　${mine.what}，${seconds(mine.ms)}`);
  }

  const noStrip = () => $('strip').replaceChildren();
  return {
    setClock,
    setWhen,
    waited,
    tools,
    waiting,
    concluded,
    clearSign,
    film,
    frame,
    ask,
    hall,
    works,
    noStrip,
  };
}
