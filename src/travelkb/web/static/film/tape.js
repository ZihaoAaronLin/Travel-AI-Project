// 胶片：灯帘上的光先画在这张长长的图上。横着是绕灯帘一圈，竖着是先后。
// 铜轮那头现在放到第几米（head），玻璃丝上离铜轮 s 米的一点就去读 head - s 那一行：
// 于是画在胶片上的任何东西都会从上往下流，流到地面再散开。只有光，没有字：字顺着丝往下淌，瘆人。
import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from '../vendor/three.js';
import {random} from './crowd.js';
import {THREADS} from './lamps.js';
import {clamp, smooth} from './track.js';

export const LOOP = 36; // 一卷胶片多长（米），放完从头接着用
export const TAIL = 2.4; // 光点的尾巴最长几米
const [W, H] = [512, 2048];
const DOWN = H / LOOP;
const [COLS, ROWS] = [128, 144]; // 点光源要的平均颜色：竖着分多少段算，每段横着看多少处

export function makeTape() {
  const canvas = Object.assign(document.createElement('canvas'), {width: W, height: H});
  const g = canvas.getContext('2d');
  const small = Object.assign(document.createElement('canvas'), {width: COLS, height: ROWS});
  const shrink = small.getContext('2d', {willReadFrequently: true});
  const texture = new CanvasTexture(canvas);
  Object.assign(texture, {flipY: false, colorSpace: '', wrapS: RepeatWrapping, wrapT: RepeatWrapping});
  Object.assign(texture, {
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
  });
  const average = new Float32Array(ROWS * 3);
  clear();

  function clear() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    done();
  }

  // 从第 at 米开始画。连着画两遍，隔一整卷：跨过卷尾的部分，第二遍正好落在卷头
  function paint(at, draw) {
    const y = (((at % LOOP) + LOOP) % LOOP) * DOWN;
    for (const shift of [0, -H]) {
      g.setTransform(1, 0, 0, 1, 0, y + shift);
      draw();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    done();
  }

  function done() {
    texture.needsUpdate = true;
    shrink.drawImage(canvas, 0, 0, COLS, ROWS);
    const {data} = shrink.getImageData(0, 0, COLS, ROWS);
    average.fill(0);
    for (let i = 0; i < data.length; i++) {
      if (i % 4 === 3) continue;
      const v = data[i] / 255; // 先换算成真正有多亮，再取平均：光点很稀，反过来算会差好几倍
      average[Math.floor(i / 4 / COLS) * 3 + (i % 4)] += (v * v * (1.1 + 3.4 * v * v)) / COLS;
    }
  }

  const blank = (at, length) =>
    paint(at, () => {
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, length * DOWN);
    });

  // 一阵光雨：一颗颗亮点顺着玻璃丝往下滑，头上最亮，后面拖一条尾巴。每颗只走一根丝。
  // hour：给了就只落在朝着几点的那几根丝上，流到地上正好指着几点
  function rain(at, length, ink, {drops, strength = 1, seed = 1, hour = null}) {
    const next = random(seed * 7919 + 11);
    const list = Array.from({length: drops}, () => {
      const turn = hour === null ? next() : (hour - 12) / 24 + (next() + next() - 1) * 0.05;
      const thread = Math.round(turn * THREADS);
      const bright = 0.35 + 0.65 * next() ** 2;
      return {
        x: ((((thread / THREADS + 0.5) % 1) + 1) % 1) * W,
        y: next() * length * DOWN,
        tail: (0.35 + 0.65 * next()) * bright * TAIL * DOWN,
        bright: bright * strength,
      };
    });
    paint(at, () => {
      g.globalCompositeOperation = 'lighter';
      for (const {x, y, tail, bright} of list) {
        const fade = g.createLinearGradient(0, y, 0, y + tail);
        const tone = (k, white = 0) => `rgb(${ink.map(c => Math.round(255 * Math.min(1, (c * k + white) * bright))).join()})`; // prettier-ignore
        fade.addColorStop(0, tone(1, 0.4));
        fade.addColorStop(0.06, tone(0.95, 0.15));
        fade.addColorStop(0.3, tone(0.5));
        fade.addColorStop(1, '#000');
        g.fillStyle = fade;
        g.fillRect(x - W / THREADS / 2, y, W / THREADS, tail);
      }
    });
  }

  // 一片很匀的光，没有边：慢慢亮起来，再慢慢暗下去。每根丝深浅差一点。
  // peak：走到几成最亮；hold：亮到几成才开始暗
  function veil(at, length, ink, {strength = 1, seed = 1, peak = 0.35, hold = peak}) {
    const next = random(seed * 104729 + 7);
    const each = Array.from({length: THREADS}, () => strength * (0.7 + 0.3 * next()));
    paint(at, () => {
      g.globalCompositeOperation = 'lighter';
      each.forEach((level, i) => {
        const fade = g.createLinearGradient(0, 0, 0, length * DOWN);
        for (let k = 0; k <= 16; k++) {
          const u = k / 16;
          const soft = smooth(clamp(u / peak)) * smooth(clamp((1 - u) / (1 - hold)));
          fade.addColorStop(
            u,
            `rgb(${ink.map(c => Math.round(255 * Math.min(1, c * level * soft))).join()})`,
          );
        }
        g.fillStyle = fade;
        g.fillRect((i / THREADS) * W, 0, W / THREADS, length * DOWN);
      });
    });
  }

  // 第 at 米的平均颜色：点光源用
  function glow(at, out) {
    const x = ((((at / LOOP) % 1) + 1) % 1) * ROWS - 0.5;
    const i = Math.floor(x);
    const f = x - i;
    const read = (row, k) => average[((row + ROWS) % ROWS) * 3 + k];
    const mixed = k => read(i, k) * (1 - f) + read(i + 1, k) * f;
    return out.setRGB(mixed(0), mixed(1), mixed(2));
  }

  return {texture, clear, blank, rain, veil, glow};
}
