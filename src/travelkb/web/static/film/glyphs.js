// 你贴的行程，每个字一片小纸片：从输入框的位置飞起来，绕着钟打转，等模型抄完。
// 模型抄下来的地名会亮成金色，然后所有的字一起被吸进光圈。
import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3,
} from '../vendor/three.js';
import {random} from './crowd.js';
import {SERIF} from './fonts.js';
import {COMMON} from './glsl.js';

const [GRID, CELL] = [24, 64]; // 字都画在一张图上：24 × 24 格，每格 64 像素。不同的字超过 576 个才会重复用
const MOST = 1400; // 行程再长也只飞这么多个字

export function makeGlyphs(shared) {
  const sheet = makeSheet();
  const material = paperMaterial(shared, sheet.texture);
  const mesh = new Mesh(new InstancedBufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 8;
  let letters = [];

  // text：原文；area：输入框在屏幕上的位置和字号；view：屏幕宽高
  function set(text, area, view, camera) {
    letters = layOut(text, area, view, (60 * Math.tan((camera.fov * Math.PI) / 360)) / view.height); // 30 米远处，一个像素多大
    sheet.draw(letters);
    // 行程短的话，每个字多飞几片，免得钟边上冷冷清清
    const once = letters.length;
    for (let k = once; k < 220 && once && k < once * 3; k++) letters.push({...letters[k % once], copy: 1});
    mesh.geometry.dispose();
    mesh.geometry = papers(letters);
    camera.updateMatrixWorld();
    material.uniforms.uCamera.value.copy(camera.matrixWorld);
    mesh.visible = true;
  }

  // 模型抄下来的地名，按顺序在原文里找，找到的字标成 1
  function highlight(text, names) {
    const flag = mesh.geometry.getAttribute('aName');
    if (!flag) return;
    const on = new Set();
    let from = 0;
    for (const name of names) {
      const at = text.indexOf(name, from);
      if (at < 0) continue;
      const start = [...text.slice(0, at)].length;
      [...name].forEach((_, k) => on.add(start + k));
      from = at + name.length;
    }
    letters.forEach(({i}, k) => (flag.array[k] = on.has(i) ? 1 : 0));
    flag.needsUpdate = true;
  }
  return {mesh, uniforms: material.uniforms, set, highlight};
}

// 照着输入框的样子排一遍：每个字在屏幕上的哪儿。i 是原文里第几个字
function layOut(text, area, view, unit) {
  const letters = [];
  let [x, row] = [0, 0];
  [...text.slice(0, MOST)].forEach((letter, i) => {
    const wide = /[\x20-\x7e]/.test(letter) ? area.size * 0.56 : area.size;
    if (letter === '\n' || x + wide > area.width) [x, row] = [0, row + 1];
    if (letter === '\n') return;
    if (letter.trim()) {
      letters.push({
        ...{i, letter},
        x: (area.left + x + wide / 2 - view.width / 2) * unit,
        y: -(area.top + (row + 0.5) * area.line - view.height / 2) * unit,
        size: area.size * unit * 1.25,
      });
    }
    x += wide;
  });
  return letters;
}

// 一张大图，每格一个字。draw 顺便告诉每个字它在第几格
function makeSheet() {
  const canvas = Object.assign(document.createElement('canvas'), {width: GRID * CELL, height: GRID * CELL});
  const g = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  Object.assign(texture, {minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter});
  function draw(letters) {
    const cells = new Map();
    g.fillStyle = '#000';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#fff';
    g.font = `600 ${CELL * 0.8}px ${SERIF}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const one of letters) {
      if (!cells.has(one.letter)) {
        const n = cells.size % (GRID * GRID);
        const [column, row] = [n % GRID, Math.floor(n / GRID)];
        cells.set(one.letter, [column, row]);
        g.fillText(one.letter, (column + 0.5) * CELL, (row + 0.53) * CELL);
      }
      one.cell = cells.get(one.letter);
    }
    texture.needsUpdate = true;
  }
  return {texture, draw};
}

// 每个字一片正方形的纸：出发点、大小、在图上的第几格、四个随机数
function papers(letters) {
  const g = new InstancedBufferGeometry();
  const corners = [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0];
  const next = random(90001);
  const each = (name, size, get) =>
    g.setAttribute(name, new InstancedBufferAttribute(Float32Array.from(letters.flatMap(get)), size));
  g.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  g.instanceCount = letters.length;
  each('aHome', 3, ({x, y, size}) => [x, y, size]);
  each('aCell', 2, ({cell}) => cell);
  each('aSeed', 4, () => [next(), next(), next(), next()]);
  each('aName', 1, () => 0); // 是不是地名，等模型抄完才知道
  each('aCopy', 1, ({copy}) => copy ?? 0);
  return g;
}

function paperMaterial(shared, atlas) {
  return new ShaderMaterial({
    uniforms: {
      ...shared,
      uAtlas: {value: atlas},
      uCamera: {value: new Matrix4()}, // 出发那一刻镜头在哪
      uCenter: {value: new Vector3()},
      uLift: {value: 0}, // 飞起来多少
      uLight: {value: 0}, // 地名亮了多少
      uEnd: {value: 0}, // 往钟心里吸了多少
      uAmount: {value: 0},
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    attribute vec3 aHome;
    attribute vec2 aCell;
    attribute vec4 aSeed;
    attribute float aName, aCopy;
    uniform mat4 uCamera;
    uniform vec3 uCenter;
    uniform float uLift, uLight, uEnd, uMirror;
    varying vec2 vUv;
    varying vec4 vTint;
    void main() {
      float go = smoothstep(aSeed.x * .5, aSeed.x * .5 + .5, uLift),
        end = smoothstep(aSeed.y * .45, aSeed.y * .45 + .55, uEnd);
      vec3 home = (uCamera * vec4(aHome.xy, -30., 1.)).xyz;
      float turn = aSeed.z * 6.2831853 + uTime * (.07 + .10 * aSeed.w) + end * 3.,
        r = mix(12.5 + 8.5 * aSeed.w + sin(uTime * .7 + aSeed.x * 9.) * .9, .6, end * end);
      vec3 orbit = uCenter + vec3(cos(turn) * r, sin(turn) * r * .96, (aSeed.y - .5) * 13. * (1. - end)
        + 3. - end * 26.);
      float arc = sin(go * 3.14159);
      vec3 p = mix(home, orbit, go) + vec3(arc * (aSeed.z - .5) * 7., arc * (3. + aSeed.w * 5.), arc * 5.);
      float size = mix(aHome.z, 1.15 + .75 * aSeed.x, go) * mix(1., .2, end) * (1. + aName * uLight * .25);
      vec4 v = viewMatrix * vec4(p, 1.);
      float spin = go * (1. - go) * 1.6 * (aSeed.x - .5) + end * (aSeed.z - .5);
      v.xy += mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy * size;
      gl_Position = projectionMatrix * v;
      if (uMirror > .5 && p.y < 0.) gl_Position = vec4(2., 2., 2., 1.);
      vUv = (aCell + vec2(position.x + .5, position.y + .5)) / ${GRID.toFixed(1)};
      vUv.y = 1. - (aCell.y + .5 - position.y) / ${GRID.toFixed(1)};
      vec3 paper = mix(vec3(.92, .90, .84), vec3(.50, .53, .60), go);
      vTint = vec4(mix(paper, vec3(1.35, .82, .36), aName * uLight),
        (1. - end * end) * mix(1., .55 + .45 * aName, uLight) * mix(1., smoothstep(.12, .5, go), aCopy));
    }
  `,
    fragmentShader: `
    uniform sampler2D uAtlas;
    uniform float uAmount;
    varying vec2 vUv;
    varying vec4 vTint;
    void main() {
      float a = texture2D(uAtlas, vUv).r;
      gl_FragColor = vec4(vTint.rgb * a * vTint.a * uAmount, 1.);
    }
  `,
  });
}
