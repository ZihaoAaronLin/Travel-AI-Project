// 柱廊里演什么：先放片头，再从穹顶俯冲下来，踏上石盘，四排柱子并成一排，灯一盏盏亮；转身能正对某一站；
// 模型改好以后，那一间的铁门落下去，灯才亮；站一会儿，天就亮了。每次点进来都从头放一遍，点一下可以跳过。
// 哪一站开、哪一站关，是后台报告里写好的，天亮不亮都不改。柱子永远不动，进不去的只关门。
import {COUNT, plan} from './arm.js';
import {LANDING} from './arrive.js';
import {LASTS, SPARK} from './dawn.js';
import {REEL} from './reel.js';
import {LENTO} from './score.js';
import {bump, clamp, mix, ramp, smooth} from './track.js';

const LAMP = {open: 1, twin: 0.7, mist: 0.36}; // 进得去的灯全亮；同名没选的半亮；说不准的只有一点光；其余是黑的
const TURN = 3.2; // 转身多快
const PLUNGE = 1.7; // 第几秒开始俯冲
const BELLS = [4.2, 3.4, 2.7, 2.1, 1.6, 1.18, 0.83, 0.54, 0.28]; // 收拢前几秒各敲一声小铃，越来越密
const LIGHT = 0.9; // 刚进来、刚上到穹顶，画面从全黑亮起来要几秒
export const NAMED = LANDING + 2.6; // 第几秒站名才出来
const GAZE = 8; // 站名出来以后，在夜里站几秒，天才开始亮

// set：布景，见 piazza.js；play：放一声提示（名字），或者弹一个音（见 score.js 的 LENTO）；on：把每一站在屏幕上的位置告诉页面
export function makeVisit(set, play, on) {
  let bays = []; // 每一站在哪一间，见 arm.js 的 plan
  let t = 0; // 第几秒。0 是从穹顶起飞，负的是前面的片头
  let born = 0; // 画面从第几秒亮起来
  let haste = 1; // 点一下就快进到落地
  let heard = 0; // 一路上该响的，响到第几个了
  let told = 0; // 落下去几扇门，声音放过几下
  let dawn = 0; // 天开始亮以后第几秒。原地换行程不会倒回去
  let facing = null; // 正对着哪一站，null 是正前方
  const eye = {turn: 0, spin: 0, zoom: 0, push: 0, aside: 0};
  // 三十二间，从西到东，每一间一个数：灯多亮，门关了几成
  let now = {power: dark(), shut: dark()};
  let was = null; // 原地换行程之前什么样。门和灯从那时的样子慢慢换过来，不许一下子跳过去
  let since = 0; // 第几秒换的

  // 走进来。list：摊平的每一站 {kind, dayIndex}；from：从第几秒放起，不说就是从片头
  function open(list, from = -REEL) {
    [t, born, dawn, haste, was] = [from, from, 0, 1, null];
    Object.assign(eye, {turn: 0, spin: 0, zoom: 0, push: 0, aside: 0});
    fill(list);
  }
  // 原地换一份行程：片子不停，天不倒回去，门和灯从现在的样子慢慢换过来
  function swap(list) {
    was = now;
    fill(list);
  }
  function fill(list) {
    bays = plan(list);
    [since, facing, told] = [t, null, 0];
    heard = cues.filter(([at]) => at < t).length;
  }

  // 这一间里最差的那一站说了算
  const kinds = slot => bays.filter(bay => bay.slot === slot).map(({kind}) => kind);
  const wantsGate = slot => kinds(slot).includes('shut');
  const wantsLight = slot => (kinds(slot).length ? Math.min(...kinds(slot).map(kind => LAMP[kind] ?? 0)) : 0);

  // 门从第几秒开始动。要落下去的，前面还排着几扇；要升起来的，等灯先灭
  const queue = slot => was.shut.filter((shut, k) => k < slot && shut > 0 && !wantsGate(k)).length;
  const moves = slot => since + (wantsGate(slot) ? 1 : 0.3 + queue(slot) * 0.75);
  function gate(slot) {
    const goal = wantsGate(slot) ? 1 : 0;
    if (!was || was.shut[slot] === goal) return goal;
    return mix(was.shut[slot], goal, smooth(ramp(t, moves(slot), moves(slot) + 1.5)));
  }
  // 灯。踏上石盘以后一盏接一盏亮；原地换行程时，该灭的先灭，该亮的等门落到底再亮
  function lamp(slot) {
    const flame = 1 + 0.03 * Math.sin(t * 7.3 + slot * 2.1) * Math.sin(t * 3.1 + slot);
    const goal = clamp(wantsLight(slot) * flame);
    const order = bays.findIndex(bay => bay.slot === slot);
    const turn = LANDING - 0.3 + order * Math.min(0.24, 2 / bays.length); // 第几秒轮到它
    if (!was) return goal * smooth(ramp(t, turn, turn + 0.8));
    // 差得不到一成，就是同一盏灯自己在晃，跟着晃过去就好
    if (goal < was.power[slot] + 0.1) return mix(was.power[slot], goal, smooth(ramp(t, since, since + 0.9)));
    const ready = Math.max(turn, was.shut[slot] > 0 ? moves(slot) + 1.4 : since + 0.9);
    return mix(was.power[slot], goal, smooth(ramp(t, ready, ready + 1.1)));
  }

  // moved：鼠标这一帧横着挪了多少。手一动，人微微偏开；手停下，又站回圆心
  function show(dt, moved) {
    t += dt * haste;
    if (t >= LANDING) haste = 1;
    const goal = facing === null ? 0 : bays[facing].at;
    eye.spin += ((goal - eye.turn) * TURN * TURN - eye.spin * 2 * TURN) * dt; // 有惯性地转过去，不冲过头
    eye.turn += eye.spin * dt;
    eye.zoom += ((facing === null ? 0 : 1) - eye.zoom) * (1 - Math.exp(-dt * 2.6));
    eye.push = clamp(eye.push * Math.exp(-dt * 2.4) + moved * 2, -1.2, 1.2);
    eye.aside = mix(eye.aside, t < LANDING ? 0 : eye.push, 1 - Math.exp(-dt * 5));
    daybreak(dt);
    now = {power: every(lamp), shut: every(gate)};
    const lit = t < 0 ? born : Math.max(born, 0); // 片头结束在黑里，穹顶那张重新亮一次
    set.show(t, {...now, ...eye, dawn, dt, fade: 1 - smooth(ramp(t, lit, lit + LIGHT))});
    ring();
    const words = bump(t, LANDING - 0.4, LANDING + 0.3, LANDING + 1.7, LANDING + 2.4); // 四排并成一排，那句话才出来
    on.bays?.(set.places(bays), t >= NAMED, smooth(ramp(dawn, SPARK - 4, SPARK + 2)), t < NAMED ? words : null); // prettier-ignore
  }

  // 片头弹一遍慢板；上到穹顶一声，俯冲时一阵风，滑过来的路上小铃越敲越密，四排收拢时一个和弦；落下去一扇门，响一声
  const gather = LANDING - 0.5;
  const tune = LENTO.map(note => [note.at - REEL, note]);
  const cues = [[-REEL, 'dark'], ...tune, [0.05, 'lift'], [PLUNGE, 'dive'], ...BELLS.map(one => [gather - one, 'bell']), [gather, 'rest']].sort(([a], [b]) => a - b); // prettier-ignore
  function ring() {
    if (heard < cues.length && t > cues[heard][0]) play(cues[heard++][1]);
    if (!was) return;
    const down = every(slot => was.shut[slot] > 0 && !wantsGate(slot) && t > moves(slot) + 1.2);
    const count = down.filter(Boolean).length;
    if (count > told && t > LANDING) play('open');
    told = count;
  }
  function daybreak(dt) {
    const before = dawn;
    if (dawn > 0 || t > NAMED + GAZE) dawn = Math.min(dawn + dt, LASTS + 1);
    if (before < SPARK && dawn >= SPARK) play('finale'); // 第一缕光
  }

  // 点一下：片头里就跳到穹顶，跳过去的那几声不补；飞的时候就快进到落地
  function hurry() {
    if (t >= 0) return (haste = t < LANDING ? 4 : 1);
    [t, born, heard] = [0, 0, cues.filter(([at]) => at < 0).length];
  }

  return {open, swap, show, hurry, face: i => (facing = i)};
}

const every = f => Array.from({length: COUNT * 2}, (_, slot) => f(slot));
const dark = () => every(() => 0);
