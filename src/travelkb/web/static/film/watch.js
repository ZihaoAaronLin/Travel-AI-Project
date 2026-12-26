// 钟楼里演什么。只有光，字都在画面左边。两种演法：
//   replay  把核过的每一站重放一遍：落一阵光 → 地上亮出开放时段 → 光流向几点到 → 出结论
//   think   等模型想怎么改：银色的光雨一阵密一阵疏
// 这里只排先后，不下结论：每一站是开是关，都是后台报告里写好的。
import {clamp} from './track.js';

const INK = {OK: 'open', WARNING: 'open', BLOCKER: 'shut'}; // 其余的都是「说不准」
const MANY = 14; // 站多过这个数就放快，不然一遍要看好几分钟

// works：钟楼；play：放声音；on：演到哪了，告诉页面
export function makeWatch(works, play, on) {
  let acts = []; // 排好的事：[还要几秒, 做什么]
  let loop = null;

  const after = (seconds, act) => acts.push({left: seconds, act});
  function step(dt) {
    const due = [];
    for (const one of acts) if ((one.left -= dt) <= 0) due.push(one);
    acts = acts.filter(one => !due.includes(one));
    for (const {act} of due.sort((a, b) => a.left - b.left)) act();
    if (loop && works.waiting() < 0.6) loop();
  }
  function clear() {
    acts = [];
    loop = null;
  }

  // ---- 重放 ----

  // stops：摊平的每一站；from：从第几站开始，0 是从模型抄表格开始
  function replay(stops, from = 0) {
    clear();
    if (from) works.reset();
    works.state.speed = stops.length > MANY ? 6 : 3.6;
    if (from) return stopAt(stops, from - 1);
    on.watch?.({kind: 'model'});
    play('read');
    works.rain({length: 9, drops: 620});
    after(3.2, () => stopAt(stops, 0));
  }

  function stopAt(stops, i) {
    if (i >= stops.length) return after(0.6, () => on.watch?.({kind: 'end'}));
    const stop = stops[i];
    const ink = INK[stop.state] ?? 'mist';
    on.watch?.({kind: 'stop', i});
    play('near');
    if (stops.length <= MANY) works.rain({length: 3.4, drops: 150, strength: 0.8});
    const falls = works.waiting(); // 这阵光全部落出来还要几秒
    after(falls * 0.7, () => works.face(stop, ink));
    const lands = stop.hour === null ? falls + 0.9 : works.stream(stop.hour); // 没写几点的，光没地方可指
    after(lands, () => {
      works.flash();
      play(ink === 'open' ? 'open' : ink === 'shut' ? 'shut' : 'twin');
      on.watch?.({kind: 'verdict', i});
    });
    after(lands + clamp(24 / stops.length, 0.5, 1.5), () => stopAt(stops, i + 1));
  }

  // ---- 等模型 ----

  function think() {
    clear();
    works.state.speed = 2.4;
    let turn = 0;
    loop = () => {
      const heavy = turn++ % 3 === 0; // 一阵密，两阵疏
      works.rain({length: heavy ? 5.5 : 4, drops: heavy ? 420 : 130, strength: heavy ? 1 : 0.75});
    };
    loop();
  }

  // 想好了：光漫下来，地上的金圈画开。share：改成了几成；全改好了，圈才合上
  function conclude(share, done) {
    clear();
    works.state.speed = 4.2;
    const lands = works.flood(share);
    after(lands, () => {
      works.close(share);
      play(share === 1 ? 'finale' : 'rest');
    });
    after(lands + 2.4, done);
  }

  return {replay, think, conclude, step, clear};
}
