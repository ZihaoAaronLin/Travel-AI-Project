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

export const BEAT = 0.3; // 一个八分音符几秒
export const FIRST = 4.1; // 开场第几秒弹第一个音。之前留一会儿，让人看清江上那行谱
export const STRIKES = MELODY.map((_, i) => FIRST + i * BEAT); // 每个音落在钟上的时刻，第 1 个音落在 1 点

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
