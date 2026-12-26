// 《钟》（La campanella）的主题。李斯特，《帕格尼尼大练习曲》第三首，S.141，1851 年，升 g 小调，6/8 拍，早已是公版。
// 前半句是第 4 小节后半到第 8 小节右手的旋律：从弱起到重复之前，正好 24 个音，一个音一个钟点，钟就是它拼起来的。
// 每个音后面，原谱都跟着一声高音升 D，那就是曲名里的「小铃铛」。x 是重升号。
export const MELODY = [
  ...['D#5', 'D#6', 'D#6', 'C#6'], // 弱起
  ...['B5', 'B5', 'A#5', 'G#5', 'Fx5', 'G#5'],
  ...['A#5', 'D#5', 'D#5', 'E5', 'D#5', 'C#5'],
  ...['B4', 'B4', 'A#4', 'G#4', 'Fx4', 'G#4'],
  ...['A#4', 'D#4'],
];
const OCTAVE = [6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5]; // 每一声铃在第几个八度
export const BELLS = OCTAVE.map(octave => `D#${octave}`);
export const BARS = [4, 10, 16, 22]; // 第几个音后面是小节线
// 左手的和弦：第几个旋律音底下，按哪几个键
export const HARP = {
  5: ['G#3', 'D#4', 'B4'],
  8: ['B3', 'G#4', 'D#5'],
  11: ['D#4', 'A#4', 'Fx5'],
  14: ['Fx4', 'A#4'],
  17: ['G#4'],
  20: ['B3', 'Cx4', 'E#4'],
  23: ['D#4', 'Fx4'],
};

// 旋律之前的引子：左右手隔着八度一问一答，全是升 D，原谱标着「轻」。原谱有三小节多，这里从第 2 小节后半弹起，
// 正好在谱子铺开的时候响。每一下：[离第一个旋律音还有几拍, 按哪两个键]
const [LEFT, RIGHT] = [['D#4', 'D#5'], ['D#6', 'D#7']]; // prettier-ignore
export const INTRO = [[10, RIGHT], [9, RIGHT], [8, RIGHT], [7, LEFT], [6, RIGHT], [5, RIGHT], [4, LEFT], [3, RIGHT], [2, RIGHT]]; // prettier-ignore

// 后半句，第 8 小节后半到第 12 小节：又是 24 个八分音符，光绕着钟面再走一圈，走回主音，主题才算说完。
// 每一拍：[正拍, 后半拍, 同时按下去的别的音]。多出来的最后一拍，是落稳以后往上走的尾巴
export const ANSWER = [
  ...[['D#5', 'D#6'], ['D#6', 'D#7'], ['D#6', 'D#7'], ['C#6', 'D#7']], // prettier-ignore
  ...[['B5', 'D#7', ['G#3', 'D#4', 'B4']], ['B5', 'D#7'], ['A#5', 'D#7'], ['G#5', 'D#7', ['B3', 'G#4', 'D#5']], ['Fx5', 'D#7'], ['G#5', 'D#7']], // prettier-ignore
  ...[['A#5', 'D#7', ['D#4', 'A#4', 'Fx5']], ['D#5', 'D#7'], ['D#5', 'D#6'], ['E5', 'D#6', ['Fx4', 'A#4']], ['D#5', 'D#6'], ['D#5', 'D#6', ['C#5']]], // prettier-ignore
  ...[['D#5', 'D#6', ['G#4', 'B4']], ['G#5', 'B5'], ['D#6', 'D#7'], ['D#5', 'D#6', ['D#4', 'Fx4', 'C#5']], ['Fx5', 'A#5'], ['D#6', 'D#7']], // prettier-ignore
  ...[['G#3', 'D#4'], ['B4', 'G#5'], ['D#5', 'D#6']], // prettier-ignore
];
const SINGS = 16; // 从第几拍起，后半拍不再是小铃，也成了旋律

export const BEAT = 0.3; // 一个八分音符几秒
export const FIRST = 4.1; // 开场第几秒弹第一个旋律音。之前留一会儿，让人看清江上那行谱
export const STRIKES = MELODY.map((_, i) => FIRST + i * BEAT); // 每个音落在钟上的时刻，第 1 个音落在 1 点

// 都是开场第几秒。rises：后半句一开始，谱线就飘起来；halo：本该是第 13 小节的第一拍，换成最后一个和弦，钟顶亮起光环；
// gone：飘带散尽
export const CODA = {rises: 11.2, halo: FIRST + 52 * BEAT, gone: 23.6};

// ---- 怎么弹 ----

// 每一拍多重，0 到 1，一行一个小节，前半句、后半句接着排。弱起轻，往句子中间渐强，句尾收：
// 几位钢琴家弹这一段都是这么走的
const TOUCH = [
  ...[0.44, 0.48, 0.5, 0.52],
  ...[0.6, 0.56, 0.58, 0.6, 0.62, 0.56],
  ...[0.64, 0.54, 0.54, 0.57, 0.5, 0.5],
  ...[0.58, 0.5, 0.54, 0.52, 0.48, 0.5],
  ...[0.46, 0.38],
  ...[0.46, 0.5, 0.52, 0.55],
  ...[0.62, 0.58, 0.6, 0.65, 0.63, 0.6],
  ...[0.66, 0.55, 0.58, 0.58, 0.52, 0.46],
  ...[0.6, 0.55, 0.58, 0.56, 0.5, 0.5],
  ...[0.46, 0.42, 0.38],
];
// 句尾和收束之前舍不得走，晚几十毫秒：第几拍（从 0 数）、晚几秒。画面还踩在拍子上，这点差别只听得出来，看不出来
const LINGER = {22: 0.02, 23: 0.035, 39: 0.03, 40: 0.05, 41: 0.03, 46: 0.03, 47: 0.05, 48: 0.08};
const [CLOSE, END] = [46, 52]; // 从第 46 拍落回主音起，踏板一直踩到第 52 拍，最后那个和弦
// 踏板半小节换一次：第 beat 拍弹下去的音，响到下一次换踏板
const held = beat => (beat < CLOSE ? 3 - ((beat + 2) % 3) : END - beat) * BEAT + 0.12;
const played = beat => ({loud: TOUCH[beat], hold: held(beat), late: LINGER[beat] ?? 0});

// 光环亮起来的时候，从最低的 B 一路滚上去。这个和弦是我们自己加的
const LAST_CHORD = ['B1', 'F#2', 'B2', 'F#3', 'B3', 'D#4', 'F#4', 'B4', 'D#5', 'F#5', 'B5'];

const LETTERS = {C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6};
const SEMITONES = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};
const parts = note => [note[0], {'#': 1, x: 2}[note[1]] ?? 0, Number(note.at(-1))]; // 音名、升几个半音、第几个八度

// 五线谱上的位置：最下面一条线是 0，往上每一格、每一线加 1
export function staffStep(note) {
  const [letter, , octave] = parts(note);
  return octave * 7 + LETTERS[letter] - (4 * 7 + LETTERS.E);
}

// 十二平均律，A4 是 440 赫兹
export function frequency(note) {
  const [letter, sharp, octave] = parts(note);
  return 440 * 2 ** ((octave * 12 + SEMITONES[letter] + sharp - (4 * 12 + SEMITONES.A)) / 12);
}

// 开场里会响的每一样，按先后排好。放映机只管到点了叫哪一个
export const SOUNDS = [
  ...INTRO.map(([beats, notes]) => ({at: FIRST - beats * BEAT, kind: 'intro', notes})),
  ...MELODY.map((note, i) => ({at: STRIKES[i], kind: 'strike', notes: [note, BELLS[i]], ...played(i)})),
  ...Object.entries(HARP).map(([n, notes]) => ({at: STRIKES[n - 1], kind: 'harp', notes, ...played(n - 1)})),
  ...ANSWER.map(([on, off, chord], i) => ({
    at: FIRST + (MELODY.length + i) * BEAT,
    kind: 'answer',
    notes: [on, off],
    chord: chord?.map(frequency),
    sings: i >= SINGS,
    ...played(MELODY.length + i),
  })),
  {at: CODA.halo, kind: 'harp', notes: LAST_CHORD, slow: true},
]
  .map(sound => ({...sound, notes: sound.notes.map(frequency)}))
  .sort((a, b) => a.at - b.at);
