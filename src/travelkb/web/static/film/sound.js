// 声音。音乐和带音高的提示，都弹在一架真的施坦威上，每个键是一条录音，见 steinway.js；
// 表针、门闩、翻卡片是一小块木头，也是录音。只有风声是噪声滤出来的。
// 整体很轻，默认是关的。每个声音都有头有尾，响完就静：铺一层不停的低音，听着就是电流声。
// 同一套代码也用来给录像配音，所以每个声音都写成「在第几秒响」。
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MISSING = [{buffer: null, from: 0}]; // 没有这个键的录音，就当没弹

// 多少赫兹是哪个键。重升 F 和 G 写法不同，在琴上是同一个键，换成赫兹就一样了
const keyAt = hz => {
  const number = Math.round(69 + 12 * Math.log2(hz / 440));
  return `${NAMES[number % 12]}${Math.floor(number / 12) - 1}`;
};

// piano：键名 → 它的几条录音
export function makeSound(ctx, piano = new Map()) {
  const master = ctx.createGain();
  const lid = ctx.createDynamicsCompressor(); // 好几个键叠在一起时，把最响的那一下收住一点
  lid.threshold.value = -12;
  lid.ratio.value = 2.5;
  lid.attack.value = 0.012;
  lid.release.value = 0.3;
  master.gain.value = 0.8;
  master.connect(lid);
  lid.connect(ctx.destination);

  let seed = 1234567;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1; // 每次打开都一样的随机数
  const hall = ctx.createConvolver();
  const door = ctx.createBiquadFilter(); // 低音不进大厅，不然一片浑
  door.type = 'highpass';
  door.frequency.value = 190;
  hall.buffer = echo();
  door.connect(hall);
  hall.connect(master);
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  hiss.getChannelData(0).forEach((_, i, wave) => (wave[i] = noise()));

  // 音乐厅的余响：一片越来越稀的回声。高的声音先被墙和座椅吸掉，所以越往后越暗
  function echo() {
    const length = Math.round(ctx.sampleRate * 2.8);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (const side of [0, 1]) {
      const wave = buffer.getChannelData(side);
      let soft = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        soft += (noise() - soft) * (0.42 * (1 - t) ** 3 + 0.03); // 跟得越慢，声音越暗
        wave[i] = soft * Math.exp(-8.2 * t) * Math.min(1, t * 90); // 头三十毫秒慢慢起来，不和琴声的起音抢
      }
    }
    return buffer;
  }

  function send(node, wet) {
    const room = ctx.createGain();
    room.gain.value = wet;
    node.connect(master);
    node.connect(room);
    room.connect(door);
  }

  // ---- 琴 ----

  const strings = {}; // 每个键：弹过几次、手里正响着的那一声
  // 按一个键。loud 多重，0 到 1；hold 踏板踩几秒，抬起来以后制音器落下，弦很快就不响了；wet 有几成传进大厅；
  // rate 放快几倍，只给木块用
  function press(key, at, {loud = 0.5, hold = 2, wet = 0.37, rate = 1} = {}) {
    const takes = piano.get(key) ?? MISSING;
    const last = strings[key] ?? {times: 0};
    const {buffer, from} = takes[last.times % takes.length]; // 连着弹同一个键，两条录音轮着用，不然一模一样，像机器
    at += 0.004 * noise(); // 人手没有那么准：时间差几毫秒，轻重差一点点
    loud *= 1 + 0.04 * noise();
    const [string, felt, hand] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    string.buffer = buffer;
    string.playbackRate.value = rate;
    felt.type = 'lowpass'; // 弹得轻，槌子碰得软，高的泛音就少
    felt.Q.value = 0.4;
    felt.frequency.value = 2600 + 17000 * loud ** 1.3;
    hand.gain.setValueAtTime(2 * 10 ** (1.3 * (loud - 1)), at);
    hand.gain.setTargetAtTime(0, at + hold, 0.14);
    last.hand?.gain.setTargetAtTime(0, at, 0.03); // 同一根弦又敲一下，原来那一声就断了
    strings[key] = {times: last.times + 1, hand};
    string.connect(felt);
    felt.connect(hand);
    send(hand, wet);
    string.start(at, from);
    string.stop(at + hold + 1.1);
  }
  // 从下往上一个接一个滚过去，踏板踩着，最后一起松开。gap：隔几秒；swell：越往上越重多少
  function roll(keys, at, {gap = 0.1, loud = 0.4, hold = 3, swell = 0, wet = 0.41} = {}) {
    keys.split(' ').forEach((key, i) => {
      press(key, at + i * gap, {loud: loud + i * swell, hold: hold - i * gap, wet});
    });
  }

  // ---- 开场的《钟》。每样怎么弹写在这里，弹哪些键、多重、踏板踩多久由 score.js 给 ----

  const BELL = {loud: 0.3, hold: 1.8, wet: 0.6}; // 高音的小铃。琴上最高那一段本来就没有制音器，由着它响完
  const PARTS = {
    // 引子里的八度，两手隔着水面一问一答
    intro({notes}, at) {
      notes.forEach(hz => press(keyAt(hz), at, {loud: 0.31, hold: 0.8, wet: 0.64}));
    },
    // 前半句：一个旋律音，半拍以后跟一声小铃
    strike({notes: [note, high], loud, hold}, at, half) {
      press(keyAt(note), at, {loud, hold});
      press(keyAt(high), at + half, BELL);
    },
    // 后半句的一拍：快收尾时，后半拍也唱起来
    answer({notes: [on, off], chord, sings, loud, hold}, at, half) {
      press(keyAt(on), at, {loud, hold});
      if (off && sings) press(keyAt(off), at + half, {loud: loud - 0.08, hold: hold - half});
      else if (off) press(keyAt(off), at + half, BELL);
      if (chord) PARTS.harp({notes: chord, hold}, at);
    },
    // 第二遍：装饰音抢在拍子前面，一眨眼弹掉
    again({grace = [], ...rest}, at, half) {
      const early = i => (grace.length - i) * 0.062;
      grace.forEach((hz, i) => press(keyAt(hz), at - early(i), {loud: rest.loud - 0.14, hold: 0.08}));
      PARTS.answer(rest, at, half);
    },
    // 左手的和弦。真人的左手是滚着按下去的，比旋律早一点点，旋律才浮得出来。slow：收尾的大和弦，慢慢滚上去
    harp({notes, hold, slow}, at) {
      notes.forEach((hz, i) => {
        if (slow) press(keyAt(hz), at + i * 0.11, {loud: 0.46 + i * 0.016, hold: 6.4 - i * 0.11, wet: 0.51});
        else press(keyAt(hz), at - 0.035 + i * 0.018, {loud: 0.38, hold});
      });
    },
  };

  // ---- 片子、作品集、钟楼里的提示 ----

  // 一阵风：噪声过一道滤波，从低扫到高
  function air(
    at,
    {len = 1, gain = 0.2, from = 400, to = 2000, q = 1.2, attack = 0.3, kind = 'bandpass'} = {},
  ) {
    const [wind, filter, swell] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
    wind.buffer = hiss;
    wind.loop = true;
    filter.type = kind;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + len);
    swell.gain.setValueAtTime(0.0001, at);
    swell.gain.linearRampToValueAtTime(gain, at + len * attack);
    swell.gain.exponentialRampToValueAtTime(0.0001, at + len);
    wind.connect(filter);
    filter.connect(swell);
    send(swell, 0.4);
    wind.start(at, (at * 0.37) % 1);
    wind.stop(at + len + 0.05);
  }
  const knock = (at, loud, rate) => press('wood', at, {loud, hold: 0.25, wet: 0.25, rate});

  // 门开的那一声，每次往上换一组
  const DOORS = ['G#4 D#5 G#5 D#6', 'B4 F#5 B5 F#6', 'C#5 G#5 C#6 E6', 'D#5 A#5 D#6 F#6', 'E5 B5 E6 G#6'];
  let opened = 0;
  const CUES = {
    // 开片，钟从水里升起来
    rise(at) {
      air(at, {len: 4.5, gain: 0.12, from: 60, to: 260, q: 0.7, kind: 'lowpass'});
      roll('G#1 D#2 G#2 D#3 G#3 B3 D#4 G#4', at, {gap: 0.32, loud: 0.3, hold: 5, swell: 0.012});
    },
    // 表针走过去：滴、答、滴、答，一下比一下慢
    near(at) {
      for (let i = 0; i < 4; i++) knock(at + 0.2 + (i / 4) ** 1.5 * 2.2, 0.4, i % 2 ? 0.84 : 1);
    },
    open(at) {
      roll(DOORS[opened++ % DOORS.length], at, {gap: 0.12, loud: 0.42, hold: 3});
      air(at, {len: 2.2, gain: 0.04, from: 400, to: 2600, q: 0.8});
    },
    lock(at) {
      for (let i = 0; i < 3; i++) knock(at + i * 0.07, 0.5, 0.6 - i * 0.05);
    },
    // 门撞死：最低那一段砸下去，马上闷住
    shut(at) {
      for (const key of ['G#1', 'D2', 'G#2']) press(key, at, {loud: 0.5, hold: 0.9, wet: 0.55});
      air(at, {len: 0.7, gain: 0.18, from: 1400, to: 120, q: 0.5, attack: 0.02, kind: 'lowpass'});
    },
    leap(at) {
      air(at, {len: 2.4, gain: 0.2, from: 220, to: 1300, q: 0.9, attack: 0.5});
    },
    mist(at) {
      air(at, {len: 4.2, gain: 0.1, from: 900, to: 480, q: 0.6, attack: 0.5});
      roll('G#3 B3 D#4', at, {gap: 0.5, loud: 0.26, hold: 4, wet: 0.83});
    },
    // 同名：两个挨着的音来回问
    twin(at) {
      press('D#6', at, {loud: 0.38, hold: 1.5});
      press('E6', at + 0.5, {loud: 0.38, hold: 1.4});
      press('D#6', at + 1, {loud: 0.3, hold: 1.8});
    },
    // 没收录：往下半音，空的
    ghost(at) {
      press('B3', at, {loud: 0.34, hold: 0.5, wet: 0.74});
      press('A#3', at + 0.5, {loud: 0.27, hold: 1.4, wet: 0.74});
    },
    // 过夜：几颗星
    night(at) {
      air(at, {len: 4.8, gain: 0.09, from: 140, to: 1100, q: 0.7, attack: 0.62});
      roll('G#5 D#6 B5 G#6 D#6', at + 0.6, {gap: 0.8, loud: 0.24, hold: 6, wet: 0.74});
    },
    // 黑场特写：一个镜头一个低音，踩着踏板，余响拖得很长。低音往上走，停在一个没完的和弦上，留给落地那一下去收
    dark(at) {
      air(at, {len: 3, gain: 0.07, from: 50, to: 130, q: 0.7, kind: 'lowpass', attack: 0.4});
      roll('G#1 G#2', at, {gap: 0.02, loud: 0.34, hold: 3.4, wet: 0.7});
    },
    fold: at => roll('B1 F#2', at, {gap: 0.02, loud: 0.3, hold: 1.8, wet: 0.7}),
    hand: at => roll('D#2 A#3', at, {gap: 0.02, loud: 0.3, hold: 1.8, wet: 0.7}),
    face: at => roll('G#1 D#3 B3 D#4', at, {gap: 0.24, loud: 0.3, hold: 3.6, wet: 0.7}),
    // 灯滑过那一圈字，金的字一个一个闪一下
    word(at) {
      roll('F#2 A#3 C#4', at, {gap: 0.05, loud: 0.3, hold: 3.6, wet: 0.7});
      roll('C#6 F#6 A#5 C#6', at + 0.6, {gap: 0.38, loud: 0.17, hold: 3, wet: 0.85});
    },
    // 一下拉开：风从低往高扫，手也一路滚上去
    lift(at) {
      air(at, {len: 2.2, gain: 0.2, from: 120, to: 2400, q: 0.7, attack: 0.6});
      roll('D#2 D#3 A#3 D#4 A#4 D#5 A#5 D#6 D#7', at + 0.1, {gap: 0.13, loud: 0.26, swell: 0.018, hold: 3.2});
    },
    // 俯冲：一阵大风，底下一个很低的八度托着
    dive(at) {
      air(at, {len: 4.6, gain: 0.62, from: 80, to: 760, q: 0.5, attack: 0.5});
      roll('G#1 D#2 G#2', at + 0.3, {gap: 0.05, loud: 0.34, hold: 4.4, wet: 0.6});
    },
    // 《钟》里那个高音升 D，上下八度一起，很轻
    bell: at => roll('D#6 D#7', at, {gap: 0.012, loud: 0.22, hold: 1.6, wet: 0.66}),
    rest(at) {
      roll('G#2 D#3 B3 D#4 G#4', at, {gap: 0.09, loud: 0.42, hold: 5});
    },
    finale(at) {
      roll('B1 F#2 B2 F#3 B3 D#4 F#4 B4 D#5 F#5 B5', at, {gap: 0.07, loud: 0.54, hold: 6.4});
      roll('D#6 F#6 B6', at + 1.3, {gap: 0.24, loud: 0.36, hold: 4, wet: 0.64});
    },
    // 按下「核验」，字飞起来
    read(at) {
      air(at, {len: 2.2, gain: 0.05, from: 700, to: 3200, q: 1});
      roll('G#4 D#5 G#5 D#6', at, {gap: 0.12, loud: 0.38, hold: 2});
    },
    // 字被吸进钟心：一把划上去
    pull(at) {
      air(at, {len: 2.4, gain: 0.12, from: 180, to: 2400, q: 0.7, attack: 0.9});
      roll('G#3 B3 D#4 G#4 B4 D#5 G#5 B5 D#6', at + 0.2, {gap: 0.2, loud: 0.28, hold: 2.3, swell: 0.025});
    },
    turn(at) {
      knock(at, 0.28, 1.35);
    },
  };

  return {
    perform: (one, at, half) => PARTS[one.kind](one, at + (one.late ?? 0), half),
    play: (name, at = ctx.currentTime + 0.01) => CUES[name]?.(at),
    volume: v => master.gain.setTargetAtTime(v, ctx.currentTime, 0.12),
  };
}
