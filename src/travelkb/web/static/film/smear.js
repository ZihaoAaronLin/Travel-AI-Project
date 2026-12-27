// 动态模糊。电影机每拍一格，快门要开五十分之一秒左右，这段时间里动得快的东西会拖出一道影子；没有它，俯冲看着就像一张张幻灯片。
// 做法：照深度算出每个像素是世界里的哪一点，再看这一点上一帧在画面哪儿，沿着两处的连线取几下平均。
import {FullScreenQuad, Matrix4, Pass, ShaderMaterial} from '../vendor/three.js';

const TAPS = 12;
const SHUTTER = 1 / 48; // 快门开多久（秒）：一秒二十四格，每格开一半

export class SmearPass extends Pass {
  constructor(camera, depth) {
    super();
    this.enabled = false;
    this.camera = camera;
    [this.now, this.before, this.inverse] = [new Matrix4(), new Matrix4(), new Matrix4()];
    this.quad = new FullScreenQuad(material(depth, this.inverse, this.before));
  }
  // strong：糊几成，0 就不开；dt：离上一帧多久
  follow(strong, dt) {
    this.before.copy(this.now);
    this.now.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.inverse.copy(this.now).invert();
    this.enabled = strong > 0.01 && dt > 0 && this.ready;
    this.ready = strong > 0.01; // 第一帧没有上一帧可比
    this.quad.material.uniforms.uShutter.value = this.enabled ? (strong * SHUTTER) / dt : 0;
  }
  render(renderer, writeBuffer, readBuffer) {
    this.quad.material.uniforms.uScene.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

const material = (depth, inverse, before) =>
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uScene: {value: null},
      uDepth: {value: depth},
      uInverse: {value: inverse},
      uBefore: {value: before},
      uShutter: {value: 0},
    },
    vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `,
    fragmentShader: `
    uniform sampler2D uScene, uDepth;
    uniform mat4 uInverse, uBefore;
    uniform float uShutter;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    void main() {
      vec4 world = uInverse * vec4(vec3(vUv, texture2D(uDepth, vUv).r) * 2. - 1., 1.);
      vec4 was = uBefore * vec4(world.xyz / world.w, 1.);
      vec2 moved = (vUv - (was.xy / was.w * .5 + .5)) * uShutter;
      moved *= min(1., .07 / max(length(moved), 1e-5)); // 再快也别糊成一片
      float jitter = hash(gl_FragCoord.xy) - .5; // 每个像素错开一点，糊得才匀
      vec3 sum = vec3(0.);
      for (int i = 0; i < ${TAPS}; i++) sum += texture2D(uScene, vUv
        + moved * ((float(i) + .5 + jitter) / ${TAPS}. - .5)).rgb;
      gl_FragColor = vec4(sum / ${TAPS}., 1.);
    }
  `,
  });
