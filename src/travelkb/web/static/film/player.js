// 放映机：管现在演哪一幕、放到第几秒、什么时候切。页面只跟它说话，不直接碰画面。
//   landing  开场：月下的江面，碎银聚成钟。模型在抄行程时也是这里
//   film     片子：沿多瑙河一站一站飞过去
//   hall     旋转作品集：每一站的定格
//   works    钟楼里：看它是怎么核的；等模型想怎么改时也在这里
//   piazza   柱廊：整份行程一眼看全，每一站占一个柱间
import {Quaternion, Vector3} from '../vendor/three.js';
import {drawCard} from './card.js';
import {makeClarity} from './clarity.js';
import {makeFilm} from './film.js';
import {makeHall} from './hall.js';
import {makeLanding} from './landing.js';
import {makePiazza} from './piazza.js';
import {BEAT, CODA, SLOW, SOUNDS} from './score.js';
import {flatten} from './script.js';
import {makeSound} from './sound.js';
import {makeStage} from './stage.js';
import {loadSteinway} from './steinway.js';
import {clamp, mix, ramp, smooth} from './track.js';
import {makeVisit} from './visit.js';
import {makeWatch} from './watch.js';
import {makeWorks} from './works.js';

const OUT = 2.55; // 模型回来以后，字被吸进钟里要几秒
const AHEAD = 0.25; // 开场的音提前几秒排给声卡
const QUIET = 2; // 画面动起来几秒以后，去拿柱廊要用的照片
const CALM = 9; // 几秒以后开场放稳了，再一点一点搬进显卡

// canvas：画在哪；curtain：盖在画面上的黑幕；on：发生了什么就叫哪个
export function makePlayer(canvas, curtain, on) {
  const stage = makeStage(canvas);
  const film = makeFilm(stage);
  const hall = makeHall(stage);
  const landing = makeLanding(stage);
  const works = makeWorks(stage);
  const piazza = makePiazza(stage);
  const S = {
    mode: 'landing',
    clock: 0, // 打开以后过了几秒。水、星星、灯光都跟着它走，暂停也不停
    pointer: {x: 0, y: 0},
    touched: {x: 0, y: 0}, // 上一帧鼠标在哪
    look: {x: 0, y: 0}, // 镜头跟着鼠标走，但慢半拍：直接跟的话，手一动画面就抖
    // 开场：从第几秒算起、等模型等了几秒、模型回来几秒、然后做什么
    ...{since: 0, busy: null, done: null, next: null},
    // 抬头看月亮：抬起来几成、要抬到几成、月亮占多大；月相、要变到哪个月相
    ...{up: 0, upTo: 0, big: 0.1, phase: 0.5, phaseTo: 0.5},
    // 片子：第几秒、停没停、停在哪一站等人选、等了几秒、选过到第几站、放到第几个声音、镜头正从哪儿接过来
    ...{t: 0, paused: false, hold: null, idle: 0, held: -1, cue: 0, blend: null},
    // 作品集：转到第几张、要转到第几张、放大了多少、要放大到多少、正钻进第几张
    ...{scroll: 0, target: 0, zoom: 0, zoomTo: 0, diving: null},
    entered: 0, // 钟楼：第几秒进来的
    back: 'landing', // 去柱廊之前在哪一幕
  };
  let running = true;
  warm();
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    running = false;
    on.lost?.();
  });

  // 后面几幕要用的着色器先在后台编译好，免得切过去的时候卡一下。
  // 做法是装一份每种结论各一站的假行程，一帧都不放
  function warm() {
    const states = ['OK', 'BLOCKER', 'AMBIGUOUS', 'UNKNOWN', 'NOT_FOUND'];
    const stops = states.map((state, i) => ({key: String(i), state, options: [{}, {}]}));
    film.load({days: [{stops}]}, [{altitude: Array(49).fill(0)}]);
    hall.open([Object.assign(document.createElement('canvas'), {width: 16, height: 9})], 16 / 9);
    stage.renderer.compileAsync(stage.scene, stage.camera).catch(() => {}); // 编译不了也没关系，用到时会再试
    film.hide();
  }

  // ---- 清晰度 ----

  const size = {width: 0, height: 0};
  const dots = window.devicePixelRatio || 1; // 页面上一个点，屏幕用几个真像素去显示
  const clarity = makeClarity(dots);
  let stale = false; // 换了档，下一帧开画之前要重新备纸
  function resize() {
    stale = false;
    size.width = window.innerWidth;
    size.height = window.innerHeight;
    clarity.fit(size.width, size.height);
    stage.resize(size.width, size.height, clarity.ratio, dots);
  }
  window.addEventListener('resize', resize);
  resize();

  // 显卡是接了活慢慢干的，画完马上看表不准。从画面上读回一个像素，它就只好先把活干完
  const dot = new Uint8Array(4);
  function finish() {
    const gl = stage.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  }
  // 掐着表画一帧，看有没有富余画得更细
  function timed(dt) {
    finish();
    const from = performance.now();
    draw(dt);
    finish();
    stale = clarity.cost(performance.now() - from);
  }

  // ---- 声音：浏览器要等人点过一下才准出声 ----

  let sound = null;
  let context = null;
  let loud = false;
  let ringing = false; // 开场这一遍要不要把《钟》弹出声
  const play = name => loud && sound?.play(name);
  const sing = note => loud && sound?.perform(note, context.currentTime + 0.01, SLOW / 2); // 片头里的一个音
  async function setSound(wanted) {
    loud = wanted;
    if (wanted && !context) {
      try {
        context = new AudioContext();
        sound = makeSound(context, await loadSteinway(context)); // 第一次点，先把琴搬来，不到一秒
      } catch (error) {
        console.warn('没有声音：', error); // 没有声卡、琴没搬来，画面都照样放
      }
    }
    if (loud !== wanted) return; // 搬琴的时候又点了一下，听后来那下的
    if (wanted) context?.resume();
    sound?.volume(wanted ? 0.8 : 0);
    ringing = false;
    if (wanted && S.mode === 'landing' && S.busy === null) cut(encore);
  }

  // 在开场打开声音：从江上那行谱重来一遍，这回真的响
  function encore() {
    S.since = S.clock - 0.4;
    ringing = loud;
  }

  // 开场从第 from 秒走到第 to 秒，这一小段里该响的音。提前 0.25 秒排好：画面掉几帧，拍子也不会乱；
  // 装饰音和左手抢在拍子前面，也来得及
  function chime(from, to) {
    if (!ringing || !sound || S.busy !== null) return;
    for (const one of SOUNDS) {
      const wait = one.at - to;
      if (one.at > from + AHEAD && wait <= AHEAD)
        sound.perform(one, context.currentTime + Math.max(wait, 0), BEAT / 2);
    }
  }
  const watch = makeWatch(works, play, on);
  const visit = makeVisit(piazza, one => (one.kind ? sing(one) : play(one)), on);

  // ---- 换幕 ----

  // 先落黑幕，换好景再拉开
  function cut(change, seconds = 0.45) {
    curtain.style.transition = `opacity ${seconds}s`;
    curtain.style.opacity = 1;
    setTimeout(
      () => {
        change();
        requestAnimationFrame(() => (curtain.style.opacity = 0));
      },
      seconds * 1000 + 30,
    );
  }

  function enter(mode) {
    S.mode = mode;
    S.blend = null;
    S.up = S.upTo = 0;
    stand(mode);
    if (mode === 'landing') stage.camera.clearViewOffset();
    on.mode?.(mode);
  }
  // 五套布景共用一个舞台，一次只立一套
  function stand(mode) {
    if (mode === 'film') film.reveal();
    else film.hide();
    if (mode !== 'hall') hall.hide();
    if (mode !== 'works') works.hide();
    if (mode !== 'landing') landing.hide();
    if (mode !== 'piazza') piazza.hide();
  }

  // ---- 开场 ----

  function home() {
    cut(() => {
      S.busy = S.done = S.next = null;
      S.since = S.clock - CODA.gone - 1; // 已经看过一遍，不用再等钟拼起来
      enter('landing');
    });
  }
  // 开场从头演，头几秒算已经演过了
  const begin = head => (S.since = S.clock - head);
  function read(text, area) {
    play('read');
    landing.glyphs.set(text, area, size, stage.camera);
    S.busy = 0;
    S.done = null;
  }
  function giveUp() {
    S.busy = S.done = S.next = null;
  }

  // ---- 片子 ----

  const cueAfter = t => film.script.cues.filter(([at]) => at <= t).length;

  function start(report, skies, before) {
    film.load(report, skies, before);
    Object.assign(S, {t: 0, cue: 0, paused: false, hold: null, idle: 0, held: -1, busy: null, done: null});
    enter('film');
    on.film?.(film.script);
  }

  // text：原文。给了就先演一段「字被吸进钟里」，没给就直接切
  function screen(report, skies, {before = null, text = null} = {}) {
    if (text === null) return cut(() => start(report, skies, before));
    landing.glyphs.highlight(text, report.days.flatMap(day => day.stops.map(stop => stop.name))); // prettier-ignore
    play('pull');
    S.done = 0;
    S.next = () => {
      curtain.style.transition = 'none';
      curtain.style.opacity = 1;
      start(report, skies, before);
      requestAnimationFrame(() => {
        curtain.style.transition = 'opacity .5s';
        curtain.style.opacity = 0;
      });
    };
  }

  // 选完同名、重新核过：换上新的结论，镜头从现在的位置平滑接过去，接着往下放
  function reload(report, skies, key) {
    const {camera} = stage;
    const from = {position: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov};
    film.load(report, skies);
    const beat = film.script.beats.find(({stop}) => stop.key === key);
    const t = beat.near + 0.15;
    Object.assign(S, {t, cue: cueAfter(t), hold: null, idle: 0, held: beat.i, paused: false});
    S.blend = {...from, at: S.clock};
    on.film?.(film.script);
  }

  function seek(t) {
    S.t = clamp(t, 0, film.script.duration - 0.6);
    S.cue = cueAfter(S.t);
    S.hold = null;
    S.idle = 0;
    S.held = film.script.beats.findLastIndex(beat => S.t >= (beat.over ?? beat.verdict));
    on.ask?.(null);
  }

  // 上一站、下一站
  function skip(step) {
    const {beats} = film.script;
    const next = beats.findLastIndex(beat => S.t >= beat.from) + step;
    if (step > 0 && !beats[next]) return gallery();
    seek(next >= 0 ? beats[next].from + 0.02 : 0);
  }

  // 同名先不选，接着放
  function goOn() {
    if (S.hold === null) return;
    S.held = S.hold;
    S.hold = null;
    on.ask?.(null);
  }
  function pickClock(key, index) {
    play('open');
    film.pick(key, index, S.clock);
  }

  // ---- 作品集 ----

  const aspect = () => clamp(size.width / size.height, 1.2, 2.4);

  // 每一站取一张定格，最后一张是整部片子的结尾
  function stills() {
    stand('film'); // 从作品集或钟楼里过来时，先把它们收走，不然会被拍进卡片
    const moments = [...film.script.beats.map(beat => beat.still), film.script.duration - 0.05];
    return moments.map(t => {
      film.show(t, S.clock);
      stage.render(S.clock);
      return drawCard(canvas, aspect());
    });
  }

  // close：从正面那张里慢慢退出来
  function openHall(index, close) {
    hall.open(stills(), aspect(), film.script.stops);
    S.scroll = S.target = clamp(index ?? last(), 0, last());
    Object.assign(S, {zoom: close ? 1 : 0, zoomTo: 0, diving: null, hold: null});
    enter('hall');
    on.hall?.(film.script.stops);
    on.card?.(S.scroll);
  }
  const last = () => hall.count - 1;
  const gallery = (index = null) => cut(() => openHall(index, true), 0.3);

  // 作品集里选了同名：换上新结论，重拍卡片，留在原地
  function refresh(report, skies) {
    const index = Math.round(S.target);
    cut(() => {
      film.load(report, skies);
      openHall(index, false);
    }, 0.25);
  }

  // 钻进这张卡片，回到片子里的那一刻接着放。最后一张是总结，没有那一刻可回：落黑幕，从头放
  function dive(index) {
    if (S.diving !== null) return;
    S.diving = index;
    play('leap');
    on.dive?.();
    if (!film.script.beats[index]) return cut(surface);
    S.target = index;
    S.zoomTo = 1;
  }
  function surface() {
    const beat = film.script.beats[S.diving];
    S.diving = null;
    enter('film');
    on.film?.(film.script);
    seek(beat ? beat.still : 0);
    if (beat) S.held = Math.max(S.held, beat.i);
    S.paused = false;
  }
  const turnTo = i => (S.target = clamp(i, 0, last()));
  const turn = step => turnTo(Math.round(S.target) + step);
  const settle = () => turnTo(Math.round(S.target));
  const scrollBy = x => (S.target = clamp(S.target + x, -0.3, last() + 0.3));

  // ---- 钟楼 ----

  // 返回的 Promise 等到真的进了钟楼、开始演了才算完：模型答得太快的话，要等到这一刻再接后面的
  function enterWorks(run) {
    return new Promise(arrived =>
      cut(() => {
        works.reset();
        S.entered = S.clock;
        enter('works');
        run();
        arrived();
      }, 0.4),
    );
  }
  const explain = stops => enterWorks(() => watch.replay(stops)); // 把核过的每一站重放一遍
  const think = () => enterWorks(() => watch.think()); // 模型在想怎么改，光雨一阵一阵地落
  const conclude = share => new Promise(done => watch.conclude(share, done)); // 想好了：share 是改成了几成

  // ---- 柱廊 ----

  // report：给哪一份报告，还没核验就是 null；change：页面要换什么。
  // 落黑幕，从片头放起，每次点进来都一样。已经站在里面的，就地换：门落下去，灯跟着换过去
  function square(report, change) {
    const stops = report ? flatten(report) : [];
    if (S.mode === 'piazza') {
      visit.swap(stops);
      return change();
    }
    cut(() => {
      change();
      S.back = S.mode;
      visit.open(stops);
      piazza.load(true);
      away = true; // 头一次搭广场要顿一下，那一帧不算慢
      enter('piazza');
    });
  }
  // 从柱廊回到去之前的那一幕
  function leave(change) {
    cut(() => {
      change();
      if (S.mode === 'piazza') enter(S.back);
    });
  }

  // ---- 每一帧 ----

  function drawLanding(dt) {
    if (S.busy !== null) S.busy += dt;
    if (S.done !== null) S.done += dt;
    if (S.done > OUT && S.next) {
      const next = S.next;
      S.next = null;
      next();
      return draw(0);
    }
    const wide = clamp((size.width / size.height - 0.9) / 0.8);
    gaze(dt);
    const now = {
      hour: on.hour?.() ?? 12,
      room: on.room?.() ?? 1,
      city: open => on.city?.(open) ?? null,
      busy: S.busy,
      done: S.done,
      pointer: S.look,
      wide,
      up: glideUp(S.up),
      phase: S.phase,
      big: S.big,
    };
    chime(S.clock - S.since - dt, S.clock - S.since);
    landing.show(S.clock - S.since, now);
    stage.render(S.clock);
    if (S.up > 0) on.moon?.(landing.moonOnScreen());
  }

  // ---- 抬头看月亮：翻月历的时候 ----

  // big：月亮的半径要占窗口高的几成；null 是低头回到江面
  function lookUp(big) {
    S.upTo = big ? 1 : 0;
    if (big) S.big = big;
  }
  // 等镜头低到底。贴的字要从原位飞起来，镜头没到位就飞不准
  const level = () =>
    new Promise(done => {
      const look = () => (S.up === 0 ? done() : requestAnimationFrame(look));
      look();
    });
  const showMoon = phase => (S.phaseTo = phase); // 换一天，天上的月亮跟着变
  const glideUp = u => u * u * u * (u * (u * 6 - 15) + 10); // 起步和停下都很轻
  function gaze(dt) {
    S.up = clamp(S.up + (S.upTo > S.up ? 1 : -1) * Math.min(dt / 1.5, Math.abs(S.upTo - S.up)));
    const gap = ((S.phaseTo - S.phase + 1.5) % 1) - 0.5; // 新月两头是接着的，走近的那边
    S.phase = (S.phase + gap * (1 - Math.exp(-dt * 6)) + 1) % 1;
  }

  function drawFilm(dt) {
    const {script} = film;
    waitForChoice(script, dt);
    if (S.hold !== null) S.idle += dt;
    else if (!S.paused) S.t = Math.min(S.t + dt, script.duration);
    for (; S.cue < script.cues.length && script.cues[S.cue][0] <= S.t; S.cue++) play(script.cues[S.cue][1]);

    const shot = film.show(S.t, S.clock, S.idle);
    if (S.blend) glide();
    stage.render(S.clock);
    on.frame?.(shot, S.t, script);
    if (S.t >= script.duration) openHall(null, true); // 最后一帧就是最后一张卡片，直接往后退，不用黑幕
  }

  // 同名：片子停在那几座钟前面，等人选。改过的那一遍不再问
  function waitForChoice(script, dt) {
    if (script.before || S.hold !== null || S.paused) return;
    const reached = ({stop, i, over}) => stop.kind === 'twin' && i > S.held && S.t + dt >= over - 0.05;
    const beat = script.beats.find(reached);
    if (!beat) return;
    S.hold = beat.i;
    S.t = beat.over - 0.05;
    film.show(S.t, S.clock, 0);
    on.ask?.(beat);
  }

  const spot = new Vector3();
  const facing = new Quaternion();
  function glide() {
    const {camera} = stage;
    const u = smooth(ramp(S.clock, S.blend.at, S.blend.at + 1.1));
    spot.copy(camera.position);
    facing.copy(camera.quaternion);
    camera.position.lerpVectors(S.blend.position, spot, u);
    camera.quaternion.slerpQuaternions(S.blend.turn, facing, u);
    camera.fov = mix(S.blend.fov, camera.fov, u);
    camera.updateProjectionMatrix();
    if (u >= 1) S.blend = null;
  }

  function drawHall(dt) {
    const was = S.scroll;
    S.scroll += (S.target - S.scroll) * (1 - Math.exp(-dt * 6.5));
    if (Math.abs(S.target - S.scroll) < 0.0005) S.scroll = S.target;
    // 每一帧走掉剩下路程的几成，永远差一点点到不了头；所以另外补一小步，让卡片正好撑满画面再切
    const gap = S.zoomTo - S.zoom;
    const stride = Math.abs(gap) * (1 - Math.exp(-dt * (S.zoomTo ? 5.5 : 1.9))) + dt * 0.12;
    S.zoom += Math.sign(gap) * Math.min(Math.abs(gap), stride);
    if (Math.round(was) !== Math.round(S.scroll)) {
      play('turn');
      if (S.diving === null) on.card?.(clamp(Math.round(S.scroll), 0, last()));
    }
    const speed = clamp(((S.scroll - was) / Math.max(dt, 0.001)) * 0.16, -1, 1);
    hall.show(S.scroll, speed, smooth(clamp(S.zoom)), S.clock, S.look);
    stage.render(S.clock, stage.places.hall);
    if (S.diving !== null && S.zoom === 1) surface();
  }

  function drawWorks(dt) {
    watch.step(dt);
    works.show(S.clock - S.entered, dt, S.look, clamp((size.width / size.height - 1) / 0.6));
    stage.render(S.clock, works.place);
  }

  function drawPiazza(dt) {
    if (piazza.broken()) return on.photoless?.();
    if (!piazza.ready()) return piazza.wait(); // 照片还没载完，黑着等一下，片头不往前走
    visit.show(dt, S.pointer.x - S.touched.x);
    stage.render(S.clock, piazza.place());
  }

  const DRAW = {landing: drawLanding, film: drawFilm, hall: drawHall, works: drawWorks, piazza: drawPiazza};
  function draw(dt) {
    S.clock += dt;
    prepare();
    const soft = 1 - Math.exp(-dt * 1.8);
    S.look = {x: mix(S.look.x, S.pointer.x, soft), y: mix(S.look.y, S.pointer.y, soft)};
    if (['landing', 'film'].includes(S.mode)) stage.stroke(S.touched, S.pointer); // 划过水面，漾开一圈
    DRAW[S.mode](dt);
    S.touched = S.pointer;
  }

  // 封面在放片子的时候，这里一帧都不画，S.clock 也停着：显卡只管片子，别的活一点都不给
  function prepare() {
    if (S.clock > QUIET) piazza.fetch();
    if (S.clock > CALM) piazza.load();
  }

  let before = 0;
  let away = true; // 第一帧之前也没有「上一帧」可比
  document.addEventListener('visibilitychange', () => (away = true));
  function loop(now) {
    requestAnimationFrame(loop);
    const ms = now - before;
    before = now;
    if (!running) return;
    if (away) return (away = false); // 刚切回这个标签页，隔了很久，不算慢
    const told = clarity.took(ms);
    if (told === 'stuck') on.tooSlow?.(); // 退到底了还是一秒不到十张：这台机器放不动
    if (told === 'changed' || stale) resize();
    if (clarity.due()) timed(Math.min(ms / 1000, 0.1));
    else draw(Math.min(ms / 1000, 0.1));
  }

  // 鼠标：x、y 从 -1 到 1
  const point = (x, y) => (S.pointer = {x, y});

  return {
    ...{state: S, stage, film, hall, landing, works, piazza, watch},
    play: () => requestAnimationFrame(loop),
    run: wanted => (running = wanted),
    pause: wanted => (S.paused = wanted ?? !S.paused),
    ...{
      lookUp,
      level,
      showMoon,
      point,
      home,
      begin,
      read,
      giveUp,
      screen,
      reload,
      seek,
      skip,
      goOn,
      pickClock,
    },
    ...{gallery, refresh, dive, turn, turnTo, scrollBy, settle},
    ...{explain, think, conclude, setSound, draw, resize},
    ...{square, leave, visit},
  };
}
