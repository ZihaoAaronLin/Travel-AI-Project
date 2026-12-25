// 《钟》（La campanella）的第一句。李斯特，《帕格尼尼大练习曲》第三首，S.141，1851 年，升 g 小调，6/8 拍，早已是公版。
// 取的是第 4 小节后半到第 8 小节右手的旋律：从弱起到重复之前，正好 24 个音，一个音一个钟点。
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
// 左手的和弦，用竖琴弹：第几个旋律音底下，按哪几个键
export const HARP = {
  5: ['G#3', 'D#4', 'B4'],
  8: ['B3', 'G#4', 'D#5'],
  11: ['D#4', 'A#4', 'Fx5'],
  14: ['Fx4', 'A#4'],
  17: ['G#4'],
  20: ['B3', 'Cx4', 'E#4'],
  23: ['D#4', 'Fx4'],
};

export const BEAT = 0.3; // 一个八分音符几秒
export const FIRST = 4.1; // 开场第几秒弹第一个音。之前留一会儿，让人看清江上那行谱
export const STRIKES = MELODY.map((_, i) => FIRST + i * BEAT); // 每个音落在钟上的时刻，第 1 个音落在 1 点

// 尾声，都是开场第几秒：rises 谱线飘起来，halo 钟顶亮起光环，gone 飘带散尽
export const CODA = {rises: 11.2, halo: 16.8, gone: 20.6};

// 垫在底下的人声，没有词。[从第几个旋律音起, 几拍, 哪几个音]：前四行照左手的和声，最后一行跟着飘带转亮，到 B 大调
const VOICES = [
  [5, 6, ['G#3', 'B3', 'D#4']],
  [11, 6, ['A#3', 'D#4', 'Fx4']],
  [17, 6, ['G#3', 'B3', 'D#4']],
  [23, 5, ['Fx3', 'A#3', 'D#4']],
  [28, 26, ['F#3', 'B3', 'D#4', 'F#4', 'B4']],
];
const LAST_CHORD = ['B2', 'F#3', 'B3', 'D#4', 'F#4', 'B4', 'D#5', 'F#5', 'B5']; // 光环亮起来的时候，竖琴从低到高划一把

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
  ...MELODY.map((note, i) => ({at: STRIKES[i], kind: 'strike', notes: [note, BELLS[i]]})),
  ...Object.entries(HARP).map(([n, notes]) => ({at: STRIKES[n - 1], kind: 'harp', notes})),
  ...VOICES.map(([n, beats, notes]) => ({
    at: FIRST + (n - 1) * BEAT,
    kind: 'voices',
    notes,
    long: beats * BEAT,
  })),
  {at: CODA.halo, kind: 'harp', notes: LAST_CHORD, slow: true},
]
  .map(sound => ({...sound, notes: sound.notes.map(frequency)}))
  .sort((a, b) => a.at - b.at);
