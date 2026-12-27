// 黑场特写里的那尊像：珀涅罗珀，等奥德修斯出门二十年回家的人。真雕像的扫描，从哪儿来、怎么做成这两个小文件，见 vendor/penelope/README.md。
// 网格只有轮廓；每一道褶子朝哪边、有多暗，都在贴图里。
import {BufferAttribute, BufferGeometry, CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, ShaderMaterial} from '../vendor/three.js'; // prettier-ignore
import {BEAM, STONE} from './beam.js';
import {COMMON} from './glsl.js';

export async function loadStatue(shared, lamp, folder = '/static/vendor/penelope') {
  const [shape, skin] = await Promise.all([
    fetch(`${folder}/penelope.bin`).then(answer => answer.arrayBuffer()),
    fetch(`${folder}/penelope.jpg`).then(answer => answer.blob()).then(blob => createImageBitmap(blob, {colorSpaceConversion: 'none'})), // prettier-ignore
  ]);
  const mesh = new Mesh(unpack(shape), marble(shared, lamp, texture(skin)));
  mesh.layers.enable(STONE);
  mesh.frustumCulled = false; // 只在它自己的镜头里才摆出来，见 piazza.js
  return mesh;
}

// 文件里先是点数和面数，再是盒子的一角和大小；后面每个点五个数：在盒子里的位置，贴图上的位置；最后是每个面的三个点
function unpack(buffer) {
  const [points, faces] = new Uint32Array(buffer, 0, 2);
  const [x, y, z, w, h, d] = new Float32Array(buffer, 8, 6);
  const place = new Uint16Array(buffer, 32, points * 3);
  const skin = new Uint16Array(buffer, 32 + points * 6, points * 2);
  const Index = points < 65536 ? Uint16Array : Uint32Array;
  const position = Float32Array.from(place, (v, i) => [x, y, z][i % 3] + (v / 65535) * [w, h, d][i % 3]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute(
    'uv',
    new BufferAttribute(
      Float32Array.from(skin, v => v / 65535),
      2,
    ),
  );
  return g.setIndex(new BufferAttribute(new Index(buffer, 32 + points * 10, faces * 3), 1));
}

function texture(image) {
  const map = new CanvasTexture(image);
  map.flipY = false; // 文件里存的就是显卡要的上下顺序
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 8;
  return map;
}

const marble = (shared, lamp, skin) =>
  new ShaderMaterial({
    uniforms: {...shared, ...lamp, uSkin: {value: skin}},
    vertexShader: `
    varying vec3 vWorld;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vWorld = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${BEAM}
    uniform sampler2D uSkin;
    uniform mat4 modelMatrix;
    varying vec3 vWorld;
    varying vec2 vUv;
    void main() {
      vec3 skin = texture2D(uSkin, vUv).rgb;
      vec2 p = (skin.xy * 2. - 1.) * 2.; // 朝向是从球面摊平了存的，这里卷回去
      vec3 N = normalize(mat3(modelMatrix) * vec3(2. * p, 1. - dot(p, p)));
      vec3 V = normalize(cameraPosition - vWorld);
      // 大理石：很淡的灰纹，和一点一点的晶粒
      vec2 at = vWorld.xy * 3. + vWorld.z * vec2(1.7, -2.3);
      float vein = fbm(at + 2.2 * vec2(fbm(at * 1.3), fbm(at * 1.3 + 7.)));
      vec3 own = mix(vec3(.80, .78, .74), vec3(.60, .60, .61), smoothstep(.50, .78, vein) * .5);
      gl_FragColor = vec4(beam(own, .42, vWorld, N, V) * mix(.25, 1., skin.b), 1.);
    }
  `,
  });
