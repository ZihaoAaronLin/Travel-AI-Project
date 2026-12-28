// 总调度：和后台说话，决定现在是哪一幕。画面交给 film/player.js，画面上的字交给 hud.js；
// 时刻表那一页，第一屏的柱廊交给 vista.js，往下的报告交给 board.js。
// 所有结论都来自后台；这个文件里没有任何一处判断景点开不开。
import {longDate, makeAlmanac, moonIcon} from './almanac.js';
import {drawBoard, gather, markText} from './board.js';
import {setUpControls} from './controls.js';
import {dateIn, todayIso} from './dates.js';
import {FADE, makeCover} from './cover.js';
import {ask, editing, say, setUpDesk, textArea} from './desk.js';
import {$} from './dom.js';
import {makePlayer} from './film/player.js';
import {makeHud} from './hud.js';
import {moonOn} from './moon.js';
import {makeVista} from './vista.js';

let audit = null; // 后台给的这一份核验。放在网上时后台什么都不记，它写在 audit.ticket 上，每次带回去；本机没有这一项
let view = 'before'; // before：原来的；after：改过的
let busy = false; // 正在等后台
let player = null; // 没有就是这台机器画不了三维
let still = false; // 时刻表那一页的柱廊不用三维，画成平面图
let hud = null;
let cover = null; // 封面上那段自己拍的片子，没有就是 null
let playing = null; // 放映机里装的是哪一份报告
let trouble = null; // 上一次改行程出了什么错，写在总结里
let notice = ''; // 画面放不动时要说的那句话，等手上的事做完再说
let loud = false;
let firstDay = null; // 自己选的第 1 天。没选就是 null，照行程里写的

const intro = [...$('board').childNodes]; // 还没核验时，报告那儿放的说明
const scene = () => document.body.dataset.scene;
const report = () => (view === 'after' ? audit.improved.report : audit.report);
const wait = ms => new Promise(done => setTimeout(done, ms));

async function call(path, body, doing) {
  setBusy(true);
  try {
    return await ask(path, body, doing, ms => {
      if (scene() === 'reading' || scene() === 'works') hud.waited(ms);
      if (scene() === 'board' && ms > 400) vista.wait(doing, ms);
    });
  } finally {
    setBusy(false);
  }
}

function setBusy(on) {
  busy = on;
  for (const button of document.querySelectorAll('main button, #sign button, #ask button'))
    button.disabled = on;
  hud?.tools(scene(), loud, busy);
}

// ---- 三个动作 ----

async function start() {
  if (busy) return;
  const text = $('text').value;
  const filming = scene() === 'landing' && text.trim() !== '';
  if (filming) {
    setBusy(true); // 刚翻完月历的话，先等镜头低下来
    await player.level();
    player.read(text, textArea());
    go('reading');
    hud.waiting('模型正在抄行程', [
      '它手里没有工具，只能照抄。抄错的地名会被代码拦下来。',
      '抄完以后，代码逐个认地名、算日期、核开放时间。',
      '每个结论都带官网链接，查不到就说查不到。',
    ]);
  }
  const body = {text, start_date: firstDay};
  const answer = await call('/api/audits', body, '模型正在把行程抄成表格');
  if (answer) {
    audit = answer;
    view = 'before';
    trouble = null;
  }
  if (!filming) return answer && showBoard();
  hud.clearSign();
  const watching = scene() === 'reading'; // 等的时候画面可能放不动，已经退回时刻表了
  if (watching && answer && audit.report.days.some(day => day.stops.length)) return roll(text);
  player.giveUp(); // 出错了，一站都没抄出来，或者已经不在画面里：没什么可放的
  if (answer) showBoard();
  else if (watching) go('landing');
}

async function choose(key, poi_id, index = 0) {
  if (busy) return;
  const from = scene();
  if (from === 'film') {
    player.pickClock(key, index); // 选中的那座钟先长大，后台同时在核
    hud.ask(null);
  }
  const [answer] = await Promise.all([
    call(`/api/audits/${audit.id}/choices`, {key, poi_id, ticket: audit.ticket}, '正在重新核'),
    from === 'film' && wait(950),
  ]);
  if (!answer) {
    if (from === 'film') player.goOn();
    return showBoard(false); // 出错的那句话写在时刻表左边
  }
  audit = answer;
  view = 'before';
  if (scene() === 'board') return showBoard(false);
  playing = report();
  if (from === 'film') player.reload(report(), audit.skies, key);
  else player.refresh(report(), audit.skies);
}

async function improve() {
  if (busy) return;
  const filming = scene() === 'hall';
  trouble = null;
  const arrived = filming && thinking();
  const answer = await call(`/api/audits/${audit.id}/improve`, {ticket: audit.ticket}, '模型正在想怎么改，最多试 3 轮'); // prettier-ignore
  await arrived; // 模型答得再快，也等镜头进了钟楼再往下演
  if (!answer) {
    trouble = $('status').textContent;
    if (scene() === 'board') return showBoard(false);
    return filming && player.gallery();
  }
  audit = answer;
  view = 'after';
  if (scene() === 'board') return showBoard();
  const {blockers_before: total, report: fixed} = audit.improved;
  hud.concluded(audit.improved);
  await player.conclude(1 - fixed.counts.BLOCKER / Math.max(total, 1));
  roll();
}

// 等模型想的时候，到钟楼里看光流。进到钟楼里才算完
function thinking() {
  hud.noStrip();
  hud.waiting('模型正在想怎么改', [
    '最多试 3 轮。改完由代码重新核，一站都不会删。',
    '它只能交一张改动单：挪时间、换天，或者换成开着的景点。',
    '必须改的站真的变少了，才算改成。',
  ]);
  return player.think();
}

// ---- 月历：自己选第 1 天 ----

const almanac = makeAlmanac({
  look: iso => player?.showMoon(moonOn(iso).phase),
  pick(iso) {
    firstDay = iso;
    showFirstDay();
    setTimeout(closeAlmanac, almanac.isOpen() && scene() === 'landing' ? 480 : 0); // 让人看清选的是哪天，再低头
  },
  leave: closeAlmanac,
});

function openAlmanac() {
  if (busy || almanac.isOpen()) return;
  cover?.leave(); // 要抬头看月亮了
  const now = firstDay ?? dateIn($('text').value, todayIso()) ?? todayIso(); // 先翻到选过的，或者行程里写的那天
  const drawn = scene() === 'board';
  document.body.dataset.picking = '';
  document.querySelector('main').inert = $('hud').inert = true;
  almanac.open({now, picked: firstDay, drawn});
  if (!drawn) player.lookUp(almanac.moonRadius() / innerHeight);
}

function closeAlmanac() {
  if (!almanac.isOpen()) return;
  almanac.close();
  player?.lookUp(null);
  delete document.body.dataset.picking;
  document.querySelector('main').inert = $('hud').inert = false;
  $('start').focus({preventScroll: true});
}

function showFirstDay() {
  const icon = firstDay && moonIcon(moonOn(firstDay).phase);
  $('start').replaceChildren(...[icon, firstDay ? longDate(firstDay) : '照行程里写的'].filter(Boolean));
  $('unset').hidden = !firstDay;
  $('starthint').hidden = Boolean(firstDay);
}

// ---- 换幕 ----

function go(next) {
  if (next !== scene()) closeAlmanac(); // 正翻着月历就换幕（比如画面放不动了），先收起来
  if (next !== 'board') scrollTo({top: 0, behavior: 'instant'}); // 滚到报告里再走的，回来时画面要在原位
  document.body.dataset.scene = next;
  if (next !== 'landing') cover?.leave(next === 'reading' ? undefined : 0); // 去别处就马上收走
  rest();
  hud?.tools(next, loud, busy);
}

// 平面的柱廊不用画三维；滚下去看报告的时候，柱廊在屏幕外面，也不用画；封面放片子的时候，开场先在底下等着
const rest = () => player?.run(!covering && (scene() !== 'board' || (!still && scrollY < innerHeight)));
addEventListener('scroll', rest, {passive: true});

// 放片子。text：原文，给了就先演「字被吸进钟里」
function roll(text = null) {
  playing = report();
  if (view === 'after') player.screen(report(), audit.skies, {before: audit.report});
  else player.screen(report(), audit.skies, {text});
}

// 时刻表那一页。jump：是刚翻到这一页，还是原地换一份
function showBoard(jump = true) {
  if (still || !player) return layOut(jump);
  player.square(audit && report(), () => layOut(jump)); // 画面先换成柱廊，天黑的那一刻再换字
}

function layOut(jump) {
  go('board');
  document.body.toggleAttribute('data-flat', still || !player);
  document.body.toggleAttribute('data-done', audit !== null);
  if (notice && !busy) say(notice, true);
  if (!busy) notice = '';
  editing(audit === null);
  $('vista').hidden = (still || !player) && !audit; // 一站都没有的平面图没什么可看
  if (jump) vista.home();
  vista.draw(audit, view, {trouble, still: still || !player});
  const main = document.querySelector('main');
  if (jump) scrollTo({top: 0, behavior: 'instant'});
  if (!audit) {
    main.insertBefore($('desk'), $('board')); // 还没核验，先贴行程；核验过了，原文放到最后
    $('board').replaceChildren(...intro);
    return gather($('board'));
  }
  main.append($('desk'));
  markText($('text').value, audit.report.days.flatMap(day => day.stops)); // prettier-ignore
  drawBoard(audit, view, {choose, improve, back: player && toShow, view: switchTo});
  if (jump) gather($('board'));
}

function switchTo(which) {
  view = which;
  showBoard(false);
}

function toShow() {
  if (audit && playing !== report()) {
    go('film'); // 在时刻表里换过一份，重新放
    return roll();
  }
  player.leave(() => {
    const {mode, back, next} = player.state;
    const to = mode === 'piazza' ? back : mode;
    go(to === 'landing' && next ? 'reading' : to); // 开场还没演完，接着演
  });
}

function home() {
  audit = playing = trouble = null;
  view = 'before';
  editing(true);
  say('');
  hud.clearSign();
  hud.noStrip();
  player.home();
}

// ---- 画面 ----

// 布达佩斯现在几点。只给开场那座钟用，和核验无关
const budapest = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Budapest',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
function budapestHour() {
  const [h, m] = budapest.format(new Date()).split(':').map(Number);
  return h + m / 60;
}

// 表单左边空着的地方，占窗口宽的几成。窄窗口里表单排在下面，左边没有空地，就当整个窗口都能用
function roomLeft() {
  const share = $('desk').getBoundingClientRect().left / window.innerWidth;
  return share > 0.3 ? share : 1;
}

// ---- 封面 ----

let covering = false; // 片子正占着画面，三维先歇着
// tick：左上角那块时间牌换一次
function raiseCover(tick) {
  if (!('cover' in document.body.dataset) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection?.saveData) return; // 开着省流量，就不下载片子了
  const film = $('city');
  const lay = () => film.style.setProperty('--room', roomLeft());
  cover = makeCover(film, seconds => {
    setCovering(false);
    player.begin(FADE - seconds); // 片子淡得快，开场就亮得快
    tick();
  });
  film.src = document.body.dataset.cover || '/cover'; // 没写网址的，是放在 photos/ 里的那段
  lay();
  addEventListener('resize', lay);
  // 点一下画面，不看了，直接去开场
  addEventListener('pointerup', event => event.target.closest('#desk, #hud, #almanac') || cover.leave());
  cover.start();
  setTimeout(() => cover.holds() && setCovering(true), 500); // 先让开场在底下画几帧，把要用的都备好，换过去时不卡
}
function setCovering(on) {
  covering = on;
  document.body.toggleAttribute('data-covering', on);
  rest();
}

const vista = makeVista({
  ...{choose, improve},
  face: i => player?.visit.face(i),
  hurry: () => player?.visit.hurry(),
  other: () => switchTo(view === 'after' ? 'before' : 'after'),
});

function makeShow() {
  let card = () => {}; // 作品集转到第几张时，换站牌
  let step = () => {}; // 钟楼里演到哪一步时，换站牌
  let hour = budapestHour();
  hud = makeHud({
    ...{home, choose, improve},
    board: () => showBoard(),
    show: () => toShow(),
    sound() {
      cover?.leave(); // 要听《钟》了
      loud = !loud;
      player.setSound(loud);
      hud.tools(scene(), loud, busy);
    },
    pause: () => player.pause(),
    seek: t => player.seek(t),
    later: () => player.goOn(),
    gallery: () => player.gallery(),
    turn: by => player.turn(by),
    turnTo: i => player.turnTo(i),
    dive: i => player.dive(i),
    explain: () => player.explain(player.film.script.stops),
    jump: i => player.watch.replay(player.film.script.stops, i + 1),
    other() {
      view = view === 'after' ? 'before' : 'after';
      roll();
    },
  });
  player = makePlayer($('screen'), $('curtain'), {
    hour: () => hour,
    room: roomLeft,
    city: open => cover?.glow(open) ?? null,
    mode(mode) {
      if (mode === 'works' && !busy) step = hud.works(player.film.script.stops, audit);
      if (scene() !== 'board') go(mode); // 已经切到时刻表了，放映机那边换幕就别再抢回来
    },
    film: script => hud.film(script, script.before && audit.improved),
    frame: (shot, t, script) => hud.frame(shot, t, script, player.state.paused),
    ask: beat => hud.ask(beat, beat ? player.film.places(beat.stop.key) : []),
    hall: stops => (card = hud.hall(stops, audit, view, trouble)),
    card: i => card(i),
    dive: () => hud.clearSign(), // 钻进卡片时字先退下去，进了片子再写新的
    watch: event => step(event),
    photoless: () => fallBack('实景照片没载进来，先看平面的柱廊和报告。刷新页面可以再试一次'),
    tooSlow: () => fallBack('这台电脑放画面太吃力，先看平面的柱廊和报告。想看还可以点「回到画面」'),
    moon: ({x, y}) => almanac.place(x * innerWidth, y * innerHeight),
    bays: (...now) => vista.place(...now),
    lost: () => fallBack('显卡停了一下，先看平面的柱廊和报告。刷新页面可以回到画面'),
  });
  const tick = () => {
    hour = budapestHour();
    if (scene() !== 'landing') return;
    const live = !cover?.holds(); // 片子是以前拍的，不能写成「现在」
    hud.setClock(live ? budapest.format(new Date()) : '');
    hud.setWhen(live ? '布达佩斯现在' : '布达佩斯，从黄昏到入夜');
  };
  setInterval(tick, 1000);
  go('landing');
  raiseCover(tick);
  tick();
  player.play();
}

let complained = false; // 说过一次放不动，就不再说了
function fallBack(message) {
  if (complained) return;
  complained = true;
  notice = message;
  still = true;
  showBoard();
}

setUpDesk(start);
$('start').addEventListener('click', openAlmanac);
$('unset').addEventListener('click', () => {
  firstDay = null;
  showFirstDay();
});
showFirstDay();
try {
  makeShow();
  // 系统里开了「减少动态效果」的人，先看平面的，想看画面自己点
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    still = true;
    showBoard();
  }
} catch (error) {
  console.warn('画不了三维，柱廊画成平面图：', error);
  player = null;
  showBoard();
}
setUpControls(player, vista, scene, () => busy);
