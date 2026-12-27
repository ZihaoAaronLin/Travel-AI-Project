// 柱廊里演什么：月下从高处走到圆心，转身正对某一站；模型改好以后，错开的柱子一根根滑回去，灯跟着亮；站一会儿，天就亮了。
// 柱子归位几成、灯亮几成，都只看「进来第几秒」，不另外记。哪一站开、哪一站关，是后台报告里写好的，天亮不亮都不改。
import {LASTS, SPARK} from './dawn.js';
import {clamp, mix, ramp, smooth} from './track.js';

const LAMP = {open: 1, twin: 0.7, mist: 0.36}; // 进得去的灯全亮；同名没选的半亮；说不准的只有一点光；其余是黑的
const COLD = {shut: 1}; // 堵死的那几间：冷冷的一点天光，看得见柱子挡在当中
const TURN = 3.2; // 转身多快
const GAZE = 2.6; // 走到圆心以后，在月下站几秒，天才开始亮

// piazza：布景；play：放声音；on：把每一站在屏幕上的位置告诉页面
export function makeVisit(piazza, play, on) {
  let stops = [];
  let t = 0; // 走进来第几秒
  let haste = 1; // 点一下就快步走到
  let mending = 0; // 从第几秒开始修
  let told = 0; // 修好的声音放过几下
  let rung = false; // 收拢的那一下响过没有
  let dawn = 0; // 天开始亮以后第几秒。换行程不会倒回去，走开了再回来已经是早晨
  let facing = null; // 正对着哪一站，null 是正前方
  const eye = {turn: 0, spin: 0, near: 0, push: 0, aside: 0};

  // list：摊平的每一站 {kind, dayIndex, mended}，mended 是原来进不去、现在改好了的；
  // from：far 从高处走过来，near 从旁边几步走过来，here 已经站在圆心了
  function open(list, from = 'far') {
    stops = list.map(stop => ({...stop, kind: stop.mended ? 'shut' : stop.kind}));
    piazza.load(stops);
    [facing, haste, told, rung] = [null, 1, 0, from === 'here'];
    if (from !== 'here') Object.assign(eye, {turn: 0, spin: 0, near: 0, push: 0, aside: 0});
    if (from === 'far') dawn = 0;
    if (from === 'near' && dawn > 0) dawn = LASTS;
    t = {far: 0, near: piazza.WALK - 2.2, here: piazza.WALK}[from];
    mending = piazza.WALK + (from === 'here' ? 0.3 : 0.9);
  }

  const queue = i => stops.slice(0, i).filter(one => one.mended).length; // 前面还排着几站要修
  const starts = i => mending + queue(i) * 0.75;
  const order = i => (stops[i].mended ? smooth(ramp(t, starts(i), starts(i) + 1.5)) : 0);
  function power(i) {
    const {kind, mended} = stops[i];
    if (mended) return smooth(ramp(t, starts(i) + 1.1, starts(i) + 2.2));
    const step = Math.min(0.28, 2.2 / stops.length); // 走过来的路上，一盏接一盏亮
    const breath = kind === 'twin' ? 0.78 + 0.22 * Math.sin(t * 1.9 + i) : 1;
    const flame = 1 + 0.035 * Math.sin(t * 7.3 + i * 2.1) * Math.sin(t * 3.1 + i);
    return (LAMP[kind] ?? 0) * breath * flame * smooth(ramp(t, 1 + i * step, 1.9 + i * step));
  }
  const cold = i => (COLD[stops[i].kind] ?? 0) * (1 - order(i)) * smooth(ramp(t, 1, 2.4));

  // moved：鼠标这一帧横着挪了多少。手一动，人就偏开一两步，柱子跟着散；手停下，又站回圆心，柱子收拢
  function show(dt, moved) {
    t += dt * haste;
    const goal = facing === null ? 0 : piazza.plan().bays[facing].at;
    eye.spin += ((goal - eye.turn) * TURN * TURN - eye.spin * 2 * TURN) * dt; // 有惯性地转过去，不冲过头
    eye.turn += eye.spin * dt;
    eye.near += ((facing === null ? 0 : 1) - eye.near) * (1 - Math.exp(-dt * 2.6));
    eye.push = clamp(eye.push * Math.exp(-dt * 2.4) + moved * 6, -4, 4);
    eye.aside = mix(eye.aside, t < piazza.WALK ? 0 : eye.push, 1 - Math.exp(-dt * 5));
    const list = stops.map((_, i) => i);
    daybreak(dt);
    piazza.show(t, {order: list.map(order), power: list.map(power), cold: list.map(cold), dawn, ...eye});
    const fixed = list.filter(i => stops[i].mended && t > starts(i) + 1.2).length;
    if (!rung && t > piazza.WALK - 0.9) play('rest'); // 四排收成一排的那一刻
    rung ||= t > piazza.WALK - 0.9;
    if (fixed > told) play('open');
    told = fixed;
    on.bays?.(piazza.places(), t >= piazza.WALK - 0.5, smooth(ramp(dawn, SPARK - 4, SPARK + 2)));
  }

  function daybreak(dt) {
    const before = dawn;
    if (dawn > 0 || t > piazza.WALK + GAZE) dawn += dt;
    if (before < SPARK && dawn >= SPARK && before > 0) play('finale'); // 第一缕光
  }

  return {
    ...{open, show},
    face: i => (facing = i),
    hurry: () => (haste = t < piazza.WALK ? 4 : 1),
  };
}
