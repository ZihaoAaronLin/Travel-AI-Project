// 柱廊里演什么：先是几个黑场特写，再从高空俯冲下来落到圆心，转身正对某一站；模型改好以后，错开的柱子一根根滑回去，灯跟着亮；站一会儿，天就亮了。
// 哪一站开、哪一站关，是后台报告里写好的，天亮不亮都不改。
import {LASTS, SPARK} from './dawn.js';
import {CUES, PRELUDE, preludeAt} from './prelude.js';
import {clamp, mix, ramp, smooth} from './track.js';

const LAMP = {open: 1, twin: 0.7, mist: 0.36}; // 进得去的灯全亮；同名没选的半亮；说不准的只有一点光；其余是黑的
const TURN = 3.2; // 转身多快
const PLUNGE = 1.1; // 第几秒开始俯冲
const BELLS = [4.2, 3.4, 2.7, 2.1, 1.6, 1.18, 0.83, 0.54, 0.28]; // 收拢前几秒各敲一声小铃，越来越密
const LIGHT = 1.2; // 画面从全黑亮起来要几秒
const GAZE = 2.6; // 落到圆心以后，在月下站几秒，天才开始亮

// piazza：布景；play：放声音；on：把每一站在屏幕上的位置告诉页面
export function makeVisit(piazza, play, on) {
  let stops = [];
  let t = 0; // 第几秒。0 是开始俯冲，负的是前面的特写
  let born = 0; // 画面从第几秒亮起来
  let haste = 1; // 点一下就快进到落地
  let told = 0; // 收回去几间，声音放过几下
  let heard = 0; // 进来的路上该响的，响到第几个了
  let lapse = 0; // 时间快进的时候，水比平时多流了几秒
  let dawn = 0; // 天开始亮以后第几秒。换行程不会倒回去，走开了再回来已经是早晨
  let facing = null; // 正对着哪一站，null 是正前方
  const eye = {turn: 0, spin: 0, near: 0, push: 0, aside: 0};
  // 柱廊现在什么样。下面三样都是一条半径一个数，说的是它和它右手边那一间：柱子错开几成、灯多亮、冷光多亮
  let now = {loose: [], power: [], cold: []};
  let was = null; // 原地换行程之前什么样。柱子和灯从那时的样子慢慢换过来，不许一下子跳过去
  let since = 0; // 第几秒换的

  // list：摊平的每一站 {kind, dayIndex}；
  // from：far 从特写和高空开始，near 只走最后几步，here 就在原地换一份
  function open(list, from = 'far') {
    stops = list;
    piazza.load(stops);
    const same = now.loose.length === piazza.plan().lines.length; // 站多到柱廊重搭过，就对不上号了
    was = from === 'here' && same ? now : null;
    [facing, haste, told] = [null, 1, 0];
    if (from !== 'here') Object.assign(eye, {turn: 0, spin: 0, near: 0, push: 0, aside: 0});
    if (from === 'far') dawn = 0;
    if (from === 'near' && dawn > 0) dawn = LASTS;
    // 特写里的雕像是单独的文件，没载进来就直接起飞
    if (!was) t = {far: piazza.ready() ? -PRELUDE : 0, near: piazza.WALK - 2.4, here: piazza.WALK}[from];
    [since, born] = [t, from === 'far' ? t : t - LIGHT]; // 走回来、原地换，画面本来就亮着
    heard = cues.filter(([at]) => at < t).length;
  }

  const kindAt = ({bay}) => stops[bay]?.kind;
  // 这条半径上的柱子要收回去，前面还排着几条
  const queue = n =>
    piazza.plan().lines.slice(0, n).filter((line, k) => was.loose[k] > 0 && kindAt(line) !== 'shut').length; // prettier-ignore
  // 柱子从第几秒开始滑。要堵上的，等灯先灭
  const slides = (line, n) => since + (kindAt(line) === 'shut' ? 1 : 0.3 + queue(n) * 0.75);

  function loosen(line, n) {
    const goal = kindAt(line) === 'shut' ? 1 : 0;
    if (!was || was.loose[n] === goal) return goal;
    return mix(was.loose[n], goal, smooth(ramp(t, slides(line, n), slides(line, n) + 1.5)));
  }
  // 灯。走过来的路上一盏接一盏亮；原地换行程时，该灭的先灭，该亮的等柱子归了位再亮
  function lamp(line, n) {
    const i = line.bay;
    const kind = kindAt(line);
    const breath = kind === 'twin' ? 0.78 + 0.22 * Math.sin(t * 1.9 + i) : 1;
    const flame = 1 + 0.035 * Math.sin(t * 7.3 + i * 2.1) * Math.sin(t * 3.1 + i);
    const goal = (LAMP[kind] ?? 0) * breath * flame;
    if (!was) {
      const step = Math.min(0.28, 2.2 / stops.length);
      return goal * smooth(ramp(t, 1 + i * step, 1.9 + i * step));
    }
    // 差得不到一成，就是同一盏灯自己在晃，跟着晃过去就好
    if (goal < was.power[n] + 0.1) return mix(was.power[n], goal, smooth(ramp(t, since, since + 0.9)));
    const ready = was.loose[n] > 0 ? slides(line, n) + 1.1 : since + 0.9;
    return mix(was.power[n], goal, smooth(ramp(t, ready, ready + 1.1)));
  }
  function look() {
    const {lines} = piazza.plan();
    const loose = lines.map(loosen);
    const seen = smooth(ramp(t, 1, 2.4));
    return {loose, power: lines.map(lamp), cold: loose.map(one => one * seen)};
  }

  // moved：鼠标这一帧横着挪了多少。手一动，人就偏开一两步，柱子跟着散；手停下，又站回圆心，柱子收拢
  function show(dt, moved) {
    t += dt * haste;
    if (t >= piazza.WALK) haste = 1;
    lapse += dt * 2.4 * hurried();
    const goal = facing === null ? 0 : piazza.plan().bays[facing].at;
    eye.spin += ((goal - eye.turn) * TURN * TURN - eye.spin * 2 * TURN) * dt; // 有惯性地转过去，不冲过头
    eye.turn += eye.spin * dt;
    eye.near += ((facing === null ? 0 : 1) - eye.near) * (1 - Math.exp(-dt * 2.6));
    eye.push = clamp(eye.push * Math.exp(-dt * 2.4) + moved * 6, -4, 4);
    eye.aside = mix(eye.aside, t < piazza.WALK ? 0 : eye.push, 1 - Math.exp(-dt * 5));
    daybreak(dt);
    now = look();
    const change = was ? smooth(ramp(t, since, since + 1.4)) : 1;
    const fade = 1 - smooth(ramp(t, born, born + LIGHT));
    piazza.show(t, {...now, ...eye, dawn, change, dt, fade});
    ring();
    const said = t < 0 ? preludeAt(t).line : null; // 特写里那句话淡出来几成
    on.bays?.(piazza.places(), t >= piazza.WALK - 0.5, smooth(ramp(dawn, SPARK - 4, SPARK + 2)), said);
  }

  // 现在时间走得有多急：飞进来的一路上，和天亮的那十几秒里
  function hurried() {
    if (t < piazza.WALK)
      return smooth(ramp(t, -1, 0)) * (1 - smooth(ramp(t, piazza.WALK - 1.2, piazza.WALK)));
    return smooth(ramp(dawn, 0, 1.5)) * (1 - smooth(ramp(dawn, LASTS - 5, LASTS - 1)));
  }

  // 特写一个镜头一个低音，俯冲时一阵风，冲过来的路上小铃越敲越密，四排收拢时一个和弦；收回去一间，响一声
  const close = piazza.WALK - 0.9;
  const bells = BELLS.map(before => [close - before, 'bell']);
  const cues = [...CUES, [PLUNGE, 'dive'], ...bells, [close, 'rest']].sort(([a], [b]) => a - b); // prettier-ignore
  function ring() {
    if (heard < cues.length && t > cues[heard][0]) play(cues[heard++][1]);
    const back = (line, n) => was?.loose[n] > 0 && kindAt(line) !== 'shut' && t > slides(line, n) + 1.2;
    const count = piazza.plan().lines.filter(back).length;
    if (count > told) play('open');
    told = count;
  }
  function daybreak(dt) {
    const before = dawn;
    if (dawn > 0 || t > piazza.WALK + GAZE) dawn += dt;
    if (before < SPARK && dawn >= SPARK && before > 0) play('finale'); // 第一缕光
  }

  // 点一下：特写里就跳到起飞，跳过去的那几声不补；飞的时候就快进到落地
  function hurry() {
    if (t >= 0) return (haste = t < piazza.WALK ? 4 : 1);
    [t, born, heard] = [0, 0, cues.filter(([at]) => at < 0).length];
  }

  return {
    ...{open, show},
    face: i => (facing = i),
    lapse: () => lapse,
    hurry,
  };
}
