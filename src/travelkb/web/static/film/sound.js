// 声音。没有录音文件，全是现场合成的：开场是《钟》的 24 个音，低音铺底，开门是一组钟声，撞门是一声闷响。
// 整体很轻，默认是关的。
// 同一套代码也用来给录像配音，所以每个声音都写成「在第几秒响」。
export function makeSound(ctx, out = ctx.destination) {
  const master = ctx.createGain(),
    press = ctx.createDynamicsCompressor(),
    room = ctx.createConvolver(),
    wet = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(press);
  press.connect(out);
  room.connect(wet);
  wet.gain.value = 0.7;
  wet.connect(master);
  const rate = ctx.sampleRate,
    tail = ctx.createBuffer(2, rate * 3.4, rate),
    hiss = ctx.createBuffer(1, rate * 2, rate);
  let s = 1234567;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 1073741823.5 - 1;
  };
  for (let c = 0; c < 2; c++) {
    const d = tail.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * (1 - i / d.length) ** 2.6;
  }
  room.buffer = tail;
  {
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd();
  }

  function tone(
    freq,
    at,
    {len = 1.5, gain = 0.2, type = 'sine', attack = 0.005, slide = 0, dry = 1, echo = 0.5} = {},
  ) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(freq * slide, 12), at + len * 0.7);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g);
    send(g, dry, echo);
    o.start(at);
    o.stop(at + len + 0.05);
  }
  function air(
    at,
    {len = 1, gain = 0.2, from = 400, to = 2000, q = 1.2, attack = 0.3, kind = 'bandpass', echo = 0.5} = {},
  ) {
    const n = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    n.buffer = hiss;
    n.loop = true;
    f.type = kind;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + len * attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    n.connect(f);
    f.connect(g);
    send(g, 0.8, echo);
    n.start(at, (at * 0.37) % 1);
    n.stop(at + len + 0.05);
  }
  function send(node, dry, echo) {
    const a = ctx.createGain(),
      b = ctx.createGain();
    a.gain.value = dry;
    b.gain.value = echo;
    node.connect(a);
    a.connect(master);
    node.connect(b);
    b.connect(room);
  }
  const bell = (f, at, gain = 0.12, len = 3.2) =>
    [
      [1, 1],
      [2.0, 0.5],
      [2.76, 0.34],
      [4.1, 0.18],
      [5.4, 0.1],
    ].forEach(([k, g]) => tone(f * k, at, {len: len / Math.sqrt(k), gain: gain * g, echo: 0.9}));
  const KEY = 207.65; // 主音：升 G。开场弹的是升 g 小调的《钟》，别的声音都跟它一个调
  const chord = [1, 1.5, 2, 2.378, 3];
  let step = 0;

  const cue = {
    rise(at) {
      air(at, {len: 4.5, gain: 0.2, from: 60, to: 260, q: 0.7, kind: 'lowpass'});
      tone(36, at, {len: 5, gain: 0.34, attack: 1.4, slide: 1.4});
      for (let i = 0; i < 5; i++)
        tone((KEY * chord[i]) / 2, at + i * 0.42, {
          len: 3.8,
          gain: 0.05,
          type: 'triangle',
          attack: 0.5,
          echo: 0.9,
        });
    },
    near(at) {
      // 表针走过去的声音：四下，一下比一下慢
      for (let i = 0; i < 4; i++)
        air(at + 0.2 + (i / 4) ** 1.5 * 2.2, {
          len: 0.05,
          gain: 0.07,
          from: 3000,
          to: 1500,
          q: 4,
          attack: 0.1,
          echo: 0.4,
        });
    },
    open(at) {
      const k = [1, 1.125, 1.335, 1.5, 1.68][step++ % 5];
      tone(58, at, {len: 1.6, gain: 0.2, attack: 0.05, slide: 0.7});
      for (const [i, m] of [1, 1.5, 2, 3].entries()) bell(KEY * 2 * k * m, at + i * 0.12, 0.06, 4.5);
      air(at, {len: 2.2, gain: 0.06, from: 400, to: 2600, q: 0.8});
    },
    lock(at) {
      for (let i = 0; i < 3; i++)
        air(at + i * 0.06, {len: 0.07, gain: 0.14, from: 1300, to: 500, q: 3, attack: 0.05, echo: 0.3});
    },
    shut(at) {
      tone(64, at, {len: 2.2, gain: 0.5, attack: 0.01, slide: 0.45});
      air(at, {len: 0.7, gain: 0.22, from: 1800, to: 140, q: 0.5, attack: 0.02, kind: 'lowpass'});
      for (const f of [173, 259, 411]) tone(f, at, {len: 3.2, gain: 0.05, type: 'triangle', echo: 1}); // 远处一口大钟
    },
    leap(at) {
      air(at, {len: 2.4, gain: 0.1, from: 220, to: 1300, q: 0.9, attack: 0.5});
    },
    mist(at) {
      air(at, {len: 4.2, gain: 0.15, from: 900, to: 480, q: 0.6, attack: 0.5, echo: 1});
      for (const m of [1, 1.19, 1.5]) tone(KEY * m, at, {len: 4.4, gain: 0.05, attack: 1.4, echo: 1});
    },
    twin(at) {
      bell(KEY * 3, at, 0.09, 2);
      bell(KEY * 3.36, at + 0.5, 0.09, 2);
      bell(KEY * 3, at + 1.0, 0.05, 2);
    },
    ghost(at) {
      tone(KEY * 0.75, at, {len: 1.5, gain: 0.12, type: 'triangle', slide: 0.8, echo: 1});
      air(at, {len: 0.6, gain: 0.05, from: 1200, to: 700, q: 2});
    },
    night(at) {
      air(at, {len: 4.8, gain: 0.14, from: 140, to: 1100, q: 0.7, attack: 0.62});
      for (let i = 0; i < 5; i++) bell(KEY * [4, 6, 4.757, 8, 6][i], at + 0.6 + i * 0.8, 0.014, 3);
    },
    rest(at) {
      for (const m of [0.5, 1, 1.5, 2])
        tone(KEY * m, at, {len: 5, gain: 0.09, type: 'triangle', attack: 0.6, echo: 1});
    },
    finale(at) {
      tone(44, at, {len: 5, gain: 0.26, attack: 0.3, slide: 0.9});
      [0.5, 1, 1.5, 2, 2.52, 3, 4, 5.04].forEach((m, i) => {
        tone(KEY * m, at + i * 0.07, {len: 6.5, gain: 0.08, type: 'triangle', attack: 0.25, echo: 1});
        bell(KEY * 2 * m, at + 0.3 + i * 0.16, 0.05, 4);
      });
      air(at, {len: 6, gain: 0.07, from: 300, to: 3000, q: 0.5, attack: 0.5});
    },
    read(at) {
      air(at, {len: 2.2, gain: 0.07, from: 700, to: 3200, q: 1});
      [1, 1.5, 2, 3].forEach((m, i) => bell(KEY * 2 * m, at + i * 0.12, 0.04, 2));
    },
    pull(at) {
      air(at, {len: 2.4, gain: 0.16, from: 180, to: 2400, q: 0.7, attack: 0.9});
      tone(52, at, {len: 2.4, gain: 0.2, attack: 1.6, slide: 1.8});
    },
    turn(at) {
      air(at, {len: 0.07, gain: 0.05, from: 2200, to: 1100, q: 3, attack: 0.1, echo: 0.4});
    },
  };
  function bed(at, len) {
    // 垫在底下的长音
    for (const [f, g] of [
      [KEY / 4, 0.13],
      [(KEY / 4) * 1.004, 0.13],
      [KEY / 2, 0.05],
      [(KEY / 2) * 1.498, 0.032],
    ]) {
      const o = ctx.createOscillator(),
        l = ctx.createBiquadFilter(),
        v = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = f;
      l.type = 'lowpass';
      l.frequency.setValueAtTime(180, at);
      l.Q.value = 0.4;
      v.gain.setValueAtTime(0, at);
      v.gain.linearRampToValueAtTime(g, at + 3);
      v.gain.setValueAtTime(g, at + len - 3);
      v.gain.linearRampToValueAtTime(0, at + len);
      o.connect(l);
      l.connect(v);
      send(v, 0.8, 0.3);
      o.start(at);
      o.stop(at + len + 0.1);
    }
  }
  // ---- 开场的《钟》----

  // 一个旋律音，像小钢片琴；半拍以后，跟一声高音小铃
  function strike({notes: [note, high]}, at, half) {
    tone(note, at, {len: 1.8, gain: 0.24, type: 'triangle', attack: 0.004, echo: 0.8});
    tone(note * 2, at, {len: 1, gain: 0.08, echo: 0.8});
    tone(note * 5.02, at, {len: 0.16, gain: 0.03, attack: 0.002, echo: 0.5}); // 槌子碰上去那一下
    bell(high, at + half, 0.034, 1.2);
  }
  // 左手的和弦，竖琴从低到高拨过去。slow：慢慢划一把
  function harp({notes, slow}, at) {
    notes.forEach((note, i) => {
      const when = at + i * (slow ? 0.11 : 0.03);
      tone(note, when, {len: slow ? 4.2 : 2.4, gain: 0.1, type: 'triangle', attack: 0.003, echo: 0.9});
      tone(note * 2, when, {len: 1.1, gain: 0.03, attack: 0.002, echo: 0.9});
    });
  }
  // 没有词的和声，唱「啊」：锯齿波过三个共鸣峰，就有了嗓子的样子；两股差一点点，像不止一个人
  function voices({notes, long}, at) {
    for (const note of notes)
      for (const cents of [-7, 6]) {
        const [o, sway, depth, v] = [ctx.createOscillator(), ctx.createOscillator(), ctx.createGain(), ctx.createGain()]; // prettier-ignore
        o.type = 'sawtooth';
        o.frequency.value = note * 2 ** (cents / 1200);
        sway.frequency.value = 4.9 + cents * 0.02; // 颤音
        depth.gain.value = note * 0.004;
        sway.connect(depth);
        depth.connect(o.frequency);
        for (const [f, q, g] of [
          [740, 4, 1],
          [1180, 6, 0.55],
          [2650, 8, 0.2],
        ]) {
          // prettier-ignore
          const [mouth, part] = [ctx.createBiquadFilter(), ctx.createGain()];
          mouth.type = 'bandpass';
          mouth.frequency.value = f;
          mouth.Q.value = q;
          part.gain.value = g;
          o.connect(mouth);
          mouth.connect(part);
          part.connect(v);
        }
        const loud = (long > 5 ? 0.62 : 0.34) / Math.sqrt(notes.length); // 垫底的轻一点，最后那个长和弦放开
        v.gain.setValueAtTime(0, at);
        v.gain.linearRampToValueAtTime(loud, at + Math.min(1.1, long * 0.45));
        v.gain.setValueAtTime(loud, at + long * 0.75);
        v.gain.linearRampToValueAtTime(0, at + long + 1.2);
        send(v, 0.5, 1);
        for (const one of [o, sway]) {
          one.start(at);
          one.stop(at + long + 1.3);
        }
      }
  }
  const PARTS = {strike, harp, voices};
  return {
    perform: (one, at, half) => PARTS[one.kind](one, at, half),
    play(name, at = ctx.currentTime + 0.01) {
      cue[name]?.(at);
    },
    bed,
    volume(v) {
      master.gain.setTargetAtTime(v, ctx.currentTime, 0.12);
    },
  };
}
