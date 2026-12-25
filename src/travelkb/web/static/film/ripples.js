// 涟漪。镜头前面一块方格水面，512 × 512 格，每格记两个数：现在多高，上一步多高。
// 每一步，每格往四邻的平均高度靠过去；惯性让它冲过头，于是一圈一圈往外传，越传越弱，碰上别的圈会叠在一起。
import {FullScreenQuad, HalfFloatType, LinearFilter, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget} from '../vendor/three.js'; // prettier-ignore

const CELLS = 512;
const WIDE = 120; // 这块水面多宽（米）
const STEP = 1 / 60; // 每一步是几秒
const SPEED = 2.6; // 波往外走多快（米每秒）
const MOST = 24; // 一步里最多落几下
// 手指点一下水，水面不是只陷下去一次，会上下弹几回，所以荡出来的是一圈套一圈：[过几秒, 多大劲]
const BOUNCE = [[0, 1], [0.21, -0.72], [0.45, 0.44], [0.73, -0.24], [1.06, 0.11]]; // prettier-ignore

export function makeRipples() {
  const make = () => new WebGLRenderTarget(CELLS, CELLS, {type: HalfFloatType, minFilter: LinearFilter, depthBuffer: false}); // prettier-ignore
  let [now, next] = [make(), make()];
  const shared = {uRipples: {value: now.texture}, uPatch: {value: new Vector3(0, 0, WIDE)}}; // 给水面用
  const material = stepMaterial(shared);
  const quad = new FullScreenQuad(material);
  let waiting = []; // 等着落下去的：{还有几秒, 落在哪}
  let left = 0; // 攒着不够一步的时间

  // 在 (x, z) 按一下水面：r 按多大一片（米），push 按下去多深（米）
  const drop = (x, z, r, push) =>
    waiting.length < 300 && // 划得太快就少落几下，不能越攒越多、越落越晚
    waiting.push(...BOUNCE.map(([wait, part]) => ({wait, spot: new Vector4(x, z, r * (1 + wait * 0.35), push * part)}))); // prettier-ignore

  // 镜头往前走，这块水面也跟着走。每次整格整格地挪，已有的波纹才不会糊
  function follow(x, z) {
    const cell = WIDE / CELLS;
    const [cx, cz] = [Math.round(x / cell) * cell, Math.round(z / cell) * cell];
    const {uPatch} = shared;
    material.uniforms.uShift.value.set((cx - uPatch.value.x) / WIDE, (cz - uPatch.value.y) / WIDE);
    uPatch.value.set(cx, cz, WIDE);
  }

  function step(renderer, dt, x, z) {
    left = Math.min(left + dt, STEP * 4); // 卡住过也只追四步，不然越追越慢
    if (left < STEP) return;
    follow(x, z);
    for (; left >= STEP; left -= STEP) {
      const drops = material.uniforms.uDrops.value;
      const due = waiting.filter(one => (one.wait -= STEP) <= 0).slice(0, MOST);
      waiting = waiting.filter(one => !due.includes(one));
      drops.forEach((slot, i) => (due[i] ? slot.copy(due[i].spot) : slot.set(0, 0, 1, 0)));
      material.uniforms.uNow.value = now.texture;
      renderer.setRenderTarget(next);
      quad.render(renderer);
      [now, next] = [next, now];
      material.uniforms.uShift.value.set(0, 0); // 挪一次就够
    }
    renderer.setRenderTarget(null);
    shared.uRipples.value = now.texture;
  }
  return {shared, drop, step};
}

function stepMaterial(shared) {
  return new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uNow: {value: null},
      uShift: {value: new Vector2()},
      uPatch: shared.uPatch,
      uDrops: {value: Array.from({length: MOST}, () => new Vector4(0, 0, 1, 0))},
    },
    vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `,
    fragmentShader: `
    uniform sampler2D uNow;
    uniform vec2 uShift;
    uniform vec3 uPatch;
    uniform vec4 uDrops[${MOST}];
    varying vec2 vUv;
    vec2 water(vec2 at) {
      vec2 inside = step(vec2(0.), at) * step(at, vec2(1.));
      return texture2D(uNow, at).xy * inside.x * inside.y;
    }
    void main() {
      vec2 at = vUv + uShift, e = vec2(${(1 / CELLS).toFixed(8)}, 0.), here = water(at);
      float around = (water(at + e.xy).x + water(at - e.xy).x + water(at + e.yx).x + water(at - e.yx).x)
        * .25;
      float pull = ${(4 * ((SPEED * STEP * CELLS) / WIDE) ** 2).toFixed(5)}; // 邻居把它往回拉多少
      float height = here.x + (here.x - here.y) * .992 + (around - here.x) * pull;
      vec2 p = (vUv - .5) * uPatch.z + uPatch.xy;
      for (int i = 0; i < ${MOST}; i++) {
        vec2 d = (p - uDrops[i].xy) / uDrops[i].z;
        height -= uDrops[i].w * exp(-dot(d, d) * 3.);
      }
      // 靠近边上慢慢压平，波走出去就不会弹回来
      vec2 edge = smoothstep(0., .06, vUv) * smoothstep(0., .06, 1. - vUv);
      gl_FragColor = vec4(height * .9992 * mix(.9, 1., edge.x * edge.y), here.x, 0., 1.);
    }
  `,
  });
}
