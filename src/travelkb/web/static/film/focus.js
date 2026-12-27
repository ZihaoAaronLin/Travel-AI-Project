// 浅景深。微距镜头只有薄薄一层是清楚的，前后都化开，亮的地方化成一个个柔的圆斑；没有它，特写看着就像缩小的模型。
// 做法分三步：先缩一张小图，每一点记下颜色和离镜头多远；再从每一点出发转着圈往外看几十眼，谁糊开的圆盖得到我，谁就算进来；
// 最后和原图合起来，清楚的那一层仍旧用原图。转着圈看几十眼的办法是 Dennis Gustafsson 想出来的。
import {FullScreenQuad, HalfFloatType, LinearFilter, Pass, ShaderMaterial, Vector2, WebGLRenderTarget} from '../vendor/three.js'; // prettier-ignore

const TAPS = 84;
const MOST = 0.03; // 最多糊成多大一个圆，是画面高的几成
const target = () => new WebGLRenderTarget(4, 4, {type: HalfFloatType, minFilter: LinearFilter, depthBuffer: false}); // prettier-ignore

export class FocusPass extends Pass {
  constructor(camera, depth) {
    super();
    this.enabled = false;
    [this.small, this.soft] = [target(), target()];
    const shared = {
      uScene: {value: null},
      uDepth: {value: depth},
      uFocus: {value: 1}, // 对焦在几米远
      uOpen: {value: 0}, // 光圈多大：无穷远处糊成多大一个圆，是画面高的几成
      uAspect: {value: 1.7},
      uCell: {value: new Vector2()}, // 小图的一格有多大
      uNear: {value: camera.near},
      uFar: {value: camera.far},
    };
    this.shared = shared;
    this.steps = [
      [quad(shared, SHRINK), this.small],
      [quad({...shared, uSmall: {value: this.small.texture}}, GATHER), this.soft],
      [quad({...shared, uSoft: {value: this.soft.texture}}, JOIN), null],
    ];
  }
  aim(far, open) {
    this.enabled = open > 0;
    this.shared.uFocus.value = far;
    this.shared.uOpen.value = open;
  }
  setSize(width, height) {
    const [w, h] = [Math.ceil(width * 0.75), Math.ceil(height * 0.75)];
    this.small.setSize(w, h);
    this.soft.setSize(w, h);
    this.shared.uCell.value.set(1 / w, 1 / h);
    this.shared.uAspect.value = width / height;
  }
  render(renderer, writeBuffer, readBuffer) {
    this.shared.uScene.value = readBuffer.texture;
    for (const [step, into] of this.steps) {
      renderer.setRenderTarget(into ?? (this.renderToScreen ? null : writeBuffer));
      step.render(renderer);
    }
  }
}

const quad = (uniforms, fragmentShader) =>
  new FullScreenQuad(new ShaderMaterial({uniforms, vertexShader: VERTEX, fragmentShader: COMMON + fragmentShader, depthTest: false, depthWrite: false})); // prettier-ignore
const VERTEX = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `;
const COMMON = `
    uniform sampler2D uScene, uDepth, uSmall, uSoft;
    uniform float uFocus, uOpen, uAspect, uNear, uFar;
    uniform vec2 uCell;
    varying vec2 vUv;
    float away(vec2 at) { // 这一点离镜头几米
      return uNear * uFar / (uFar - texture2D(uDepth, at).r * (uFar - uNear));
    }
    vec4 small(vec2 at) { // 小图上那一格。不许和旁边的格子掺匀：前后两样东西的远近一平均，就成了哪儿都不是
      return texelFetch(uSmall, ivec2(clamp(at, 0., .9999) / uCell), 0);
    }
    float circle(float z) { // 该化成多大一个圆
      return min(uOpen * abs(1. - uFocus / z), ${MOST});
    }
  `;

// 轮廓边上的像素，颜色一半是前面的、一半是后面的。远近照周围最近的那个算，不然前面的光会跟着后面一起糊开，亮边外头多出一圈影子
const SHRINK = `
    void main() {
      float z = 1e6;
      for (int i = 0; i < 9; i++) z = min(z, away(vUv + (vec2(i % 3, i / 3) - 1.) * uCell));
      gl_FragColor = vec4(texture2D(uScene, vUv).rgb, z);
    }
  `;
const GATHER = `
    void main() {
      float here = away(vUv), own = circle(here), all = .02, cover = 0.;
      vec3 behind = small(vUv).rgb * all, front = vec3(0.);
      for (int i = 1; i <= ${TAPS}; i++) {
        // 靠近自己的地方看得密一些，小圆才不会漏。area：这一眼管多大一片，整个大圆是 1
        float u = float(i) / ${TAPS}., a = float(i) * 2.399963, r = pow(u, .8) * ${MOST};
        float area = 1.6 * pow(u, .6) / ${TAPS}.;
        vec4 it = small(vUv + r * vec2(cos(a) / uAspect, sin(a)));
        float size = max(circle(it.a), .0012);
        if (it.a < here * .985) { // 前面的东西：糊成多大一个圆，光就摊薄成几成，盖在我上面
          float share = smoothstep(r - .0010, r + .0010, size) * area * ${MOST * MOST} / (size * size);
          front += it.rgb * share;
          cover += share;
        } else { // 后面的、一样远的：糊得再大，也盖不到前面来，最多跟我一样糊
          float share = smoothstep(r - .0016, r + .0016, min(size, own)) * area;
          behind += it.rgb * share;
          all += share;
        }
      }
      float over = min(cover, 1.);
      gl_FragColor = vec4(mix(behind / all, front / max(cover, 1e-4), over), over); // 第四个数：前面的东西盖住了我几成
    }
  `;
const JOIN = `
    void main() {
      vec4 blurred = texture2D(uSoft, vUv);
      float share = max(smoothstep(.0008, .0030, circle(away(vUv))), blurred.a);
      gl_FragColor = vec4(mix(texture2D(uScene, vUv).rgb, blurred.rgb, share), 1.);
    }
  `;
