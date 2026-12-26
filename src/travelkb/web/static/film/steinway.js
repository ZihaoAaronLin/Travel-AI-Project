// 一架施坦威 B 型三角琴：用得到的每个键，一条真的录音。wood 是一小块木头，当表针的滴答。
// 来历和许可见 vendor/steinway/README.md。
// 这里只管把录音拿来、解开；怎么弹在 sound.js。
const ONCE = 'G#1 B1 D2 D#2 F#2 G#2 B2 D#3 F#3 G#3 A#3 B3 C#4 D4 E4 F4 F#4 G4 A#4 C#5 E5 G5 C#6 E6 F#6 B6';
const TWICE = 'D#4 G#4 B4 D#5 F#5 G#5 A#5 B5 D#6 G#6 D#7 wood'; // 连着响得多的备两条，轮着用
const FOLDER = '../vendor/steinway/';

const twice = TWICE.split(' ');
const takesOf = key => (twice.includes(key) ? [`${key}a`, `${key}b`] : [`${key}a`]);
const KEYS = [...ONCE.split(' '), ...twice];
export const RECORDINGS = KEYS.flatMap(takesOf);

// 返回一张表：键名 → 它的几条录音
export async function loadSteinway(ctx) {
  const open = async key => [key, await Promise.all(takesOf(key).map(name => decode(ctx, name)))];
  return new Map(await Promise.all(KEYS.map(open)));
}

async function decode(ctx, name) {
  const reply = await fetch(new URL(`${FOLDER}${name.replace('#', 's')}.mp3`, import.meta.url));
  if (!reply.ok) throw new Error(`没有 ${name} 的录音`);
  const buffer = await ctx.decodeAudioData(await reply.arrayBuffer());
  return {buffer, from: onset(buffer)};
}

// 压成 mp3 以后，开头会多出几十毫秒的空白，各家浏览器还不一样长。找到真正出声的那一刻，从那儿放起，才踩得准拍子
function onset(buffer) {
  const wave = buffer.getChannelData(0);
  const near = wave.subarray(0, buffer.sampleRate / 2);
  const peak = near.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  const first = near.findIndex(v => Math.abs(v) > peak * 0.03);
  return Math.max(0, first / buffer.sampleRate - 0.001);
}
