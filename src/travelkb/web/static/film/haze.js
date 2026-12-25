// 体积雾。从镜头出发，沿每个像素的视线走三十来步，每一步问两件事：这里雾多浓，灯照到这里多亮。
// 光柱、贴地的雾、灯帘周围的光晕，全是这么算出来的，不是贴图。
// 先用一半的分辨率算，再照着深度放大回去，这样省四分之三的时间，物体边缘也不会糊。
import {
  Data3DTexture,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
} from '../vendor/three.js';
import {FullScreenQuad, Pass} from '../vendor/three.js';
import {COMMON} from './glsl.js';
import {LAMPS, LIGHT} from './lamps.js';

const STEPS = 34;
const FAR = 30; // 最远走多少米

const SCREEN = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `;

export class HazePass extends Pass {
  constructor(shared, camera) {
    super();
    this.enabled = false;
    this.camera = camera;
    this.half = new WebGLRenderTarget(4, 4, {type: HalfFloatType, minFilter: LinearFilter});
    this.inverse = new Matrix4();
    const depth = {uDepth: {value: null}, uInverse: {value: this.inverse}, uPixel: {value: new Vector2()}};
    this.march = new FullScreenQuad(marchMaterial(shared, depth));
    this.blend = new FullScreenQuad(blendMaterial(depth, this.half.texture));
  }

  setSize(width, height) {
    this.half.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    this.march.material.uniforms.uPixel.value.set(1 / this.half.width, 1 / this.half.height);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.inverse.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
    this.march.material.uniforms.uDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.half);
    this.march.render(renderer);
    this.blend.material.uniforms.uScene.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.blend.render(renderer);
  }
}

// 一小块会首尾相接的三维噪声，雾的浓淡从里面取
function noiseVolume(size = 48) {
  const cells = 8;
  const value = (x, y, z) => {
    const n = Math.sin((((x + cells) % cells) * 127.1 + ((y + cells) % cells) * 311.7 + ((z + cells) % cells) * 74.7) * 1.31) * 43758.5; // prettier-ignore
    return n - Math.floor(n);
  };
  const ease = t => t * t * (3 - 2 * t);
  const sample = (x, y, z) => {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
    let sum = 0;
    for (const [a, b, c] of [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ])
      // prettier-ignore
      sum += value(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
    return sum;
  };
  const data = new Uint8Array(size ** 3);
  for (let z = 0, at = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        data[at++] = 255 * sample((x / size) * cells, (y / size) * cells, (z / size) * cells);
  const texture = new Data3DTexture(data, size, size, size);
  Object.assign(texture, {
    format: RedFormat,
    type: UnsignedByteType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
  Object.assign(texture, {
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    wrapR: RepeatWrapping,
    unpackAlignment: 1,
  });
  texture.needsUpdate = true;
  return texture;
}

function marchMaterial(shared, depth) {
  return new ShaderMaterial({
    uniforms: {...shared, ...depth, uNoise: {value: noiseVolume()}},
    depthTest: false,
    depthWrite: false,
    vertexShader: SCREEN,
    fragmentShader: `
    ${COMMON}
    ${LIGHT}
    precision highp sampler3D;
    uniform sampler2D uDepth;
    uniform sampler3D uNoise;
    uniform mat4 uInverse;
    varying vec2 vUv;

    float cloud(vec3 p) {
      float slow = uTime * .035;
      float a = texture(uNoise, p * vec3(.066, .13, .066) + vec3(slow * .5, 0., slow * .3)).r;
      vec3 q = p + vec3(a, 0., -a) * .9; // 用大团的噪声去推小团的，边缘才会卷起来
      float b = texture(uNoise, q * vec3(.17, .30, .17) + vec3(-slow, slow * .5, slow * .7)).r;
      float c = texture(uNoise, q * .52 + vec3(slow * 1.6, -slow, 0.)).r;
      return a * .46 + b * .34 + c * .20;
    }
    // 雾多浓：整间屋子薄薄一层，贴着地面厚，一团一团地翻
    float density(vec3 p) {
      float r = length(p.xz - vec2(.4, .6));
      float top = .55 + 1.1 * texture(uNoise, vec3(p.xz * .055 + uTime * .006, .3)).r; // 雾顶高高低低
      // 镜头跟前留清楚，雾都在灯帘两边和后面
      float low = smoothstep(top * 2., top * .3, p.y) * smoothstep(7.5, 2., r) * smoothstep(3.6, .2, p.z);
      float puff = smoothstep(.50, .66, cloud(p));
      return .0024 + low * (.010 + puff) * .15;
    }
    void main() {
      float z = texture(uDepth, vUv).r;
      vec4 far = uInverse * vec4(vec3(vUv, z) * 2. - 1., 1.);
      vec3 to = far.xyz / far.w - cameraPosition;
      float reach = min(length(to), ${FAR.toFixed(1)});
      vec3 ray = normalize(to);
      // 每个像素起步错开一点，不然会看到一层一层的台阶
      float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      vec3 glow = vec3(0.);
      float clear = 1.;
      for (int i = 0; i < ${STEPS}; i++) {
        float u0 = (float(i) + start) / ${STEPS.toFixed(1)};
        float t = reach * u0, dt = reach / ${STEPS.toFixed(1)};
        vec3 p = cameraPosition + ray * t;
        float fog = density(p);
        // 雾团自己也被屋里的散光照着
        vec3 light = mix(vec3(.008, .010, .015), vec3(.050, .056, .076), smoothstep(.004, .06, fog));
        for (int k = 0; k < ${LAMPS}; k++) {
          vec3 d = uLampPos[k] - p;
          light += uLampCol[k] / (dot(d, d) * 1.7 + 1.) * .13;
        }
        light += moonlight(p, 1.5) * .30; // 光柱里能看见钟面数字的影子
        // 地上流着的光和金弧，把贴地的雾照亮
        float r = length(p.xz);
        if (p.y < 1.6) light += vec3(1., .56, .20) * arcAt(hourAt(p.xz)) * exp(-p.y * 2.4)
          * smoothstep(4.6, 5.4, r) * smoothstep(6.8, 5.8, r) * .10;
        if (p.y < 1.2) light += tape(atan(p.x, p.z) / 6.2831853, alongFloor(r), 6.) * exp(-p.y * 3.2)
          * smoothstep(1.2, 2.6, r) * smoothstep(6.4, 3.4, r) * .22;
        float pass = exp(-fog * dt);
        glow += clear * (1. - pass) * light;
        clear *= pass;
      }
      gl_FragColor = vec4(glow, clear);
    }
  `,
  });
}

function blendMaterial(depth, haze) {
  return new ShaderMaterial({
    uniforms: {...depth, uScene: {value: null}, uHaze: {value: haze}},
    depthTest: false,
    depthWrite: false,
    vertexShader: SCREEN,
    fragmentShader: `
    uniform sampler2D uScene, uHaze, uDepth;
    uniform vec2 uPixel;
    uniform mat4 uInverse;
    varying vec2 vUv;
    float away(vec2 uv) { // 这个像素离镜头多远
      vec4 p = uInverse * vec4(vec3(uv, texture(uDepth, uv).r) * 2. - 1., 1.);
      return length(p.xyz / p.w - uInverse[3].xyz / uInverse[3].w);
    }
    void main() {
      vec4 near = vec4(0.);
      float total = 0., mine = away(vUv);
      // 周围 16 个半分辨率的点取平均，离得太远的不算：雾不会从石柱后面漏到前面来
      for (int x = -2; x < 2; x++) {
        for (int y = -2; y < 2; y++) {
          vec2 uv = vUv + (vec2(x, y) + .5) * uPixel;
          float w = 1. / (.05 + abs(away(uv) - mine));
          near += texture(uHaze, uv) * w;
          total += w;
        }
      }
      near /= total;
      gl_FragColor = vec4(texture(uScene, vUv).rgb * near.a + near.rgb, 1.);
    }
  `,
  });
}
