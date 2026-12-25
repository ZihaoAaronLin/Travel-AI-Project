// 胶片：灯帘上放什么，先画在这张长长的图上。横着是绕灯帘一圈，竖着是先后。
// 铜轮那头现在放到第几米（head），玻璃丝上离铜轮 s 米的一点就去读 head - s 那一行：
// 于是画在胶片上的任何东西都会从上往下流，流到地面再散开。
import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from '../vendor/three.js';
import {SERIF} from './fonts.js';
import {COLUMN} from './lamps.js';

export const LOOP = 36; // 一卷胶片多长（米），放完从头接着用
const [W, H] = [512, 2048];
const ACROSS = W / (2 * Math.PI * COLUMN.radius); // 横着一米是几个像素
const DOWN = H / LOOP;
const ROWS = 144; // 点光源要的平均颜色，分多少段算

export function makeTape() {
  const canvas = Object.assign(document.createElement('canvas'), {width: W, height: H});
  const g = canvas.getContext('2d');
  const small = Object.assign(document.createElement('canvas'), {width: 1, height: ROWS});
  const shrink = small.getContext('2d', {willReadFrequently: true});
  const texture = new CanvasTexture(canvas);
  Object.assign(texture, {flipY: false, colorSpace: '', wrapS: RepeatWrapping, wrapT: RepeatWrapping});
  Object.assign(texture, {
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
  });
  let average = new Uint8ClampedArray(ROWS * 4);
  clear();

  function clear() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    done();
  }

  // 从第 at 米开始画一段。先把旧的擦掉；跨过卷尾的部分在卷头再画一遍
  function paint(at, length, draw) {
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
    shrink.drawImage(canvas, 0, 0, 1, ROWS);
    average = shrink.getImageData(0, 0, 1, ROWS).data;
  }

  const wipe = (from, length) => {
    g.fillStyle = '#000';
    g.fillRect(0, from * DOWN, W, length * DOWN);
  };

  const blank = (at, length) => paint(at, length, () => wipe(0, length));

  // 一道光幕：前沿参差不齐、最亮，后面慢慢暗下去，像极光
  function curtain(at, length, [r, g_, b], {seed = 1, strength = 1} = {}) {
    const wave = x => {
      const a = (x / W) * Math.PI * 2;
      return (
        0.5 +
        0.2 * Math.sin(a * 2 + seed) +
        0.17 * Math.sin(a * 5 + seed * 2.7) +
        0.13 * Math.sin(a * 11 + seed * 5.1)
      );
    };
    paint(at, length + 1.4, () => {
      wipe(0, length + 1.4);
      for (let x = 0; x < W; x++) {
        const noise = Math.abs(Math.sin((x * 12.9898 + seed * 78.233) * 1.7) * 43758.5453) % 1;
        const front = wave(x) * 1.3 * DOWN;
        const reach = length * (0.35 + 0.65 * noise) * DOWN;
        const level = strength * (0.3 + 0.7 * noise ** 1.4);
        const fade = g.createLinearGradient(0, front, 0, front + reach);
        const ink = (k, white = 0) => `rgb(${[r, g_, b].map(c => Math.round(255 * Math.min(1, c * k * level + white * level))).join()})`; // prettier-ignore
        fade.addColorStop(0, '#000');
        fade.addColorStop(0.02, ink(1.1, 0.42));
        fade.addColorStop(0.09, ink(1, 0.1));
        fade.addColorStop(0.4, ink(0.55));
        fade.addColorStop(1, '#000');
        g.fillStyle = fade;
        g.fillRect(x, front, 1, reach);
      }
      // 再盖几百道长短不一的暗纹：光幕里才有影像的感觉，不是一块均匀的蓝
      for (let i = 0; i < 420; i++) {
        const dice = n => Math.abs(Math.sin((i + 1) * 12.9898 * n + seed * 7.7) * 43758.5453) % 1;
        g.fillStyle = `rgba(0,0,0,${0.12 + 0.5 * dice(1.1)})`;
        g.fillRect(
          dice(2.3) * W,
          (0.1 + dice(3.7) * length) * DOWN,
          2 + dice(4.9) * 9,
          (0.2 + dice(5.3) * 1.6) * DOWN,
        );
      }
    });
  }

  // 一道窄光，只走 hour 那个方向：流到地上，就是一根指着几点的光做的指针
  function beam(at, length, hour, [r, g_, b], {wide = 0.022, strength = 1} = {}) {
    const x = (((hour - 12) / 24 + 0.5) % 1) * W;
    paint(at, length, () => {
      wipe(0, length);
      for (const [k, level] of [
        [3.4, 0.16],
        [1.7, 0.42],
        [1, 1],
      ]) {
        const half = wide * k * W;
        const fade = g.createLinearGradient(0, 0, 0, length * DOWN);
        const ink = v => `rgb(${[r, g_, b].map(c => Math.round(255 * Math.min(1, c * v * strength * level + (k === 1 ? 0.25 * v : 0)))).join()})`; // prettier-ignore
        fade.addColorStop(0, '#000');
        fade.addColorStop(0.04, ink(1));
        fade.addColorStop(0.55, ink(0.7));
        fade.addColorStop(1, '#000');
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = fade;
        g.fillRect(x - half, 0, half * 2, length * DOWN);
      }
      g.globalCompositeOperation = 'source-over';
    });
  }

  // 竖着写一行字。光往下流，所以最后一个字先出来，整行都落下来以后，从上往下读才是对的
  function words(at, text, [r, g_, b], {strength = 1} = {}) {
    const letters = [...text];
    const size = Math.min(1.45, 4.9 / letters.length);
    const length = letters.length * size;
    paint(at, length + 0.6, () => {
      wipe(0, length + 0.6);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 100px ${SERIF}`;
      g.fillStyle = `rgb(${[r, g_, b].map(c => Math.round(255 * c * strength)).join()})`;
      const base = g.getTransform();
      letters.forEach((letter, i) => {
        const y = 0.3 + (letters.length - 1 - i + 0.5) * size;
        g.setTransform(
          (size * 0.94 * ACROSS) / 100,
          0,
          0,
          (-size * 0.94 * DOWN) / 100,
          W / 2,
          base.f + y * DOWN,
        );
        g.fillText(letter, 0, 0);
      });
      g.setTransform(base);
    });
    return length + 0.6;
  }

  // 第 at 米的平均颜色：点光源用
  function glow(at, out) {
    const x = ((((at / LOOP) % 1) + 1) % 1) * ROWS - 0.5;
    const i = Math.floor(x);
    const f = x - i;
    const read = (row, k) => {
      const v = average[((row + ROWS) % ROWS) * 4 + k] / 255;
      return v * v * (1.1 + 3.4 * v * v);
    };
    const mixed = k => read(i, k) * (1 - f) + read(i + 1, k) * f;
    return out.setRGB(mixed(0), mixed(1), mixed(2));
  }

  return {texture, clear, blank, curtain, beam, words, glow};
}
