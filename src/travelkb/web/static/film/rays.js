// 晨光的光芒。太阳在后面，柱子和圣人像挡在前面，没挡住的光穿过来，一道一道往外散。
// 做法：每个像素朝着太阳的方向一路看过去，路上看得见多少亮着的天，它就分到多少光。
// 看两遍：第一遍每一眼比上一眼近一成多，第二遍把相邻两眼之间的空当补匀。这样只取四十次样，光芒就很细，也不会一格一格的。
import {FullScreenQuad, HalfFloatType, LinearFilter, Pass, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget} from '../vendor/three.js'; // prettier-ignore

const TAPS = 20;
const REACH = 0.05; // 最后一眼看到离太阳只剩这么一点路
const SHRINK = REACH ** (1 / TAPS); // 每一眼离太阳的路是上一眼的几成
const FAR = 0.998; // 深度比这还大的都算天：方尖碑、桥和远山不挡光，只有柱廊和圣人像挡
const SCREEN = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `;
const target = () => new WebGLRenderTarget(4, 4, {type: HalfFloatType, minFilter: LinearFilter, depthBuffer: false}); // prettier-ignore

export class RaysPass extends Pass {
  constructor() {
    super();
    this.enabled = false;
    [this.first, this.second] = [target(), target()];
    const value = v => ({value: v});
    this.shared = {
      uAt: value(new Vector2(0.5, 0.5)), // 太阳在画面哪儿，0 到 1
      uAspect: value(1.7),
      uTime: value(0),
    };
    this.look = new FullScreenQuad(gather(this.shared));
    this.smooth = new FullScreenQuad(again(this.shared, this.first.texture));
    this.blend = new FullScreenQuad(blend(this.shared, this.second.texture));
  }
  // at：太阳的方向在画面哪儿；strong：多强；color：什么颜色
  aim(at, strong, color, time) {
    this.enabled = strong > 0.001;
    this.shared.uAt.value.copy(at);
    this.shared.uTime.value = time;
    this.blend.material.uniforms.uColor.value.copy(color).multiplyScalar(strong);
  }
  setSize(width, height) {
    const [w, h] = [Math.ceil(width / 2), Math.ceil(height / 2)];
    this.first.setSize(w, h);
    this.second.setSize(w, h);
    this.shared.uAspect.value = width / height;
  }
  render(renderer, writeBuffer, readBuffer) {
    this.look.material.uniforms.uDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.first);
    this.look.render(renderer);
    renderer.setRenderTarget(this.second);
    this.smooth.render(renderer);
    this.blend.material.uniforms.uScene.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.blend.render(renderer);
  }
}

const quad = (uniforms, fragmentShader) =>
  new ShaderMaterial({uniforms, vertexShader: SCREEN, fragmentShader, depthTest: false, depthWrite: false});

// 第一遍：从这个像素走到太阳，隔一段看一眼。天没被挡住，又离太阳近，才算亮
const gather = shared =>
  quad(
    {...shared, uDepth: {value: null}},
    `
    uniform sampler2D uDepth;
    uniform vec2 uAt;
    uniform float uAspect;
    varying vec2 vUv;
    void main() {
      vec2 from = vUv - uAt;
      float sum = 0., all = 0., left = 1.;
      for (int i = 0; i < ${TAPS}; i++) {
        vec2 away = from * left * vec2(uAspect, 1.);
        float open = step(${FAR}, texture2D(uDepth, uAt + from * left).r);
        sum += open * exp(-dot(away, away) * 14.) * left; // 走得越远的那几眼，管的路越长
        all += left;
        left *= ${SHRINK.toFixed(6)};
      }
      gl_FragColor = vec4(vec3(sum / all), 1.);
    }
  `,
  );
// 第二遍：把第一遍两眼之间的空当补上
const again = (shared, first) =>
  quad(
    {...shared, uFirst: {value: first}},
    `
    uniform sampler2D uFirst;
    uniform vec2 uAt;
    varying vec2 vUv;
    void main() {
      vec2 from = vUv - uAt;
      float sum = 0., left = 1.;
      for (int i = 0; i < ${TAPS}; i++) {
        sum += texture2D(uFirst, uAt + from * left).r;
        left *= ${(SHRINK ** (1 / TAPS)).toFixed(6)};
      }
      gl_FragColor = vec4(vec3(sum / ${TAPS}.), 1.);
    }
  `,
  );
const blend = (shared, rays) =>
  quad(
    {...shared, uScene: {value: null}, uRays: {value: rays}, uColor: {value: new Vector3()}},
    `
    uniform sampler2D uScene, uRays;
    uniform vec3 uColor;
    uniform vec2 uAt;
    uniform float uAspect, uTime;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
        mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      vec2 away = (vUv - uAt) * vec2(uAspect, 1.);
      float far = length(away);
      vec2 way = away / max(far, 1e-4);
      // 光芒有粗有细，慢慢地变，像贝尼尼雕在圣座上头的那片金光。沿着圆周取噪声，转一圈接得上，不会裂一道缝
      float beams = noise(way * 9. + uTime * .04 + 40.) * .6 + noise(way * 24. - uTime * .06 + 90.) * .4;
      float rays = texture2D(uRays, vUv).r * mix(1., .55 + .9 * beams, smoothstep(.02, .22, far));
      rays *= mix(.22, 1., smoothstep(-.16, .02, vUv.y - uAt.y)); // 水面上少一点，倒影才清楚，字也压得住
      gl_FragColor = vec4(texture2D(uScene, vUv).rgb + uColor * rays, 1.);
    }
  `,
  );
