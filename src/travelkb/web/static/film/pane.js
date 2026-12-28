// 钟心里的城。光圈旋开以后，里面不是空的：是封面那段片子的夜景。
// 城在很远的地方，不是贴在钟上的画：镜头一动，它就和钟框错开一点，像隔着一扇圆窗望出去。
// 片子的每一帧先画进一块小画布，再交给显卡。放到头跳回去的时候，新旧两幅慢慢叠过去，看不出接口。
import {CanvasTexture, CircleGeometry, LinearFilter, Mesh, ShaderMaterial, Vector3} from '../vendor/three.js';

const SIZE = 1024;
const CUT = {x: 0.57, y: 0.315, r: 0.43}; // 从片子里裁哪一块圆：圆心在横竖几成处，半径是片子宽的几成
const DEEP = 1.1; // 城离钟有多深，是洞口半径的几倍

// radius：光圈开到最大时，洞口多大；heart：钟心在哪
export function makePane(shared, radius, heart) {
  const paper = Object.assign(document.createElement('canvas'), {width: SIZE, height: SIZE});
  const pen = paper.getContext('2d');
  const map = new CanvasTexture(paper);
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  const own = {
    uCity: {value: map},
    uRadius: {value: radius},
    uHeart: {value: heart},
    uEye: {value: new Vector3()},
    uDeep: {value: DEEP}, // 城离窗有多深
  };
  const mesh = new Mesh(new CircleGeometry(radius * 1.3, 96), material({...shared, ...own}));
  mesh.visible = false;

  let shown = -1; // 画布上是片子第几秒
  let melting = 0; // 还要叠几帧
  // film：片子，没有就是 null；eye：镜头平时站在哪，站在那儿看，城正好在洞口正中；deep：城离窗还有几成深
  function show(film, eye, deep) {
    mesh.visible = film !== null && (shown >= 0 || film.readyState >= 2);
    if (!mesh.visible) return;
    own.uEye.value.copy(eye);
    own.uDeep.value = DEEP * deep;
    if (film.readyState < 2 || film.currentTime === shown) return;
    if (shown >= 0 && Math.abs(film.currentTime - shown) > 1) melting = 40;
    pen.globalAlpha = melting > 0 ? 0.09 : 1;
    melting--;
    const [w, h] = [film.videoWidth, film.videoHeight];
    const r = w * CUT.r;
    pen.drawImage(film, w * CUT.x - r, h * CUT.y - r, r * 2, r * 2, 0, 0, SIZE, SIZE);
    shown = film.currentTime;
    map.needsUpdate = true;
  }
  return {mesh, show};
}

const material = uniforms =>
  new ShaderMaterial({
    uniforms,
    vertexShader: `
    varying vec2 vAt;
    varying vec3 vWorld;
    uniform float uRadius;
    void main() {
      vAt = position.xy / uRadius;
      vec4 p = modelMatrix * vec4(position, 1.);
      vWorld = p.xyz;
      gl_Position = projectionMatrix * viewMatrix * p;
    }
  `,
    fragmentShader: `
    uniform sampler2D uCity;
    uniform vec3 uEye, uHeart;
    uniform float uMirror, uDeep;
    varying vec2 vAt;
    varying vec3 vWorld;
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      vec3 d = vWorld - cameraPosition;
      vec3 usually = uHeart - uEye * vec3(1., uMirror > .5 ? -1. : 1., 1.); // 拍倒影的那台镜头在水底下，高低是反的
      vec2 p = vAt + uDeep * (d.xy / -d.z - usually.xy / -usually.z);
      vec3 c = pow(texture2D(uCity, p * .5 + .5).rgb, vec3(2.2)) * smoothstep(1.25, .86, length(p));
      gl_FragColor = vec4(c * 1.25, 1.);
    }
  `,
  });
