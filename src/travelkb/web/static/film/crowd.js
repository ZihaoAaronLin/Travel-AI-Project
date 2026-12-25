// 一大群同样的小东西：星星、火花、浮尘。每个只带四个随机数，在哪、多亮全由着色器按「第几秒」算，
// 不记状态，所以片子能随便往前往后拖。
import {BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Points} from '../vendor/three.js'; // prettier-ignore

// 固定的随机数：同一个种子每次出来都一样，画面每次打开就都一样
export function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const seeds = (count, seed) => {
  const next = random(seed);
  return Float32Array.from({length: count * 4}, next);
};

// count 个点
export function dots(count, seed, material) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aSeed', new BufferAttribute(seeds(count, seed), 4));
  const points = new Points(g, material);
  points.frustumCulled = false;
  return points;
}

// count 根细线。每根是一个长方形：x 是 0 的那头摆在「刚才」的位置，1 的那头摆在「现在」，就成了一道划痕
export function streaks(count, seed) {
  const g = new InstancedBufferGeometry();
  const corners = new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0]);
  g.setAttribute('position', new BufferAttribute(corners, 3));
  g.setAttribute('aSeed', new InstancedBufferAttribute(seeds(count, seed), 4));
  g.instanceCount = count;
  return g;
}
