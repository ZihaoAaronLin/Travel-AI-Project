// 旋转作品集。中间一根机芯（见 movement.js），每一站的定格画面是一张玻璃卡片，沿螺旋排开，正对你的那张最大。
// 滚动、拖动、方向键都能转；点一下，镜头就钻进那张卡片，回到片子里那一刻。
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from '../vendor/three.js';
import {clear} from './film.js';
import {COMMON} from './glsl.js';
import {STUDIO, makeMovement} from './movement.js';
import {clamp, mix, smooth} from './track.js';

const HIGH = 9; // 卡片多高（米），宽度跟着窗口的比例走
const LIP = 0.13; // 卡片的黑漆边有多宽
const RADIUS = 14; // 卡片离中轴多远
const STEP = 1.22; // 下一张往右转多少（弧度，约 70 度）
const PITCH = 7; // 下一张低多少
const FOV = 42;
const REST = -0.34; // 正面那张平时偏左一点（弧度），机芯从两张卡片中间露出来
const FAR = 44.5; // 平时镜头离中轴多远（窄窗口还要再退一点）。站远一点，四周才留得出空
const CLOSE = RADIUS + HIGH / 2 / Math.tan(((FOV / 2) * Math.PI) / 180); // 到这儿，正面那张刚好撑满画面

export function makeHall(stage) {
  const {scene, camera, shared} = stage;
  const root = new Group();
  const movement = makeMovement(shared);
  const deck = new Group(); // 所有卡片
  let cards = [];
  let stops = []; // 每张卡片是哪一站；最后一张是整部片子的结尾，没有站
  let before = 0;
  let narrow = 0; // 窗口比方的还窄：1。这时正面那张放正中，镜头往后退
  let wide = 16;
  root.visible = false;
  root.add(movement.group, deck);
  scene.add(root);

  // pictures：每张卡片的画面；aspect：窗口宽高比。比例一样，片子的最后一帧才能直接变成卡片
  function open(pictures, aspect, which = []) {
    stops = which;
    for (const {texture} of cards) texture.dispose();
    clear(deck);
    wide = HIGH * aspect;
    const plate = new PlaneGeometry(wide, HIGH, 40, 20);
    const frame = rim(wide + 0.09, HIGH + 0.09, 0.3, 0.12, 0.025).translate(0, 0, 0.03);
    cards = pictures.map(picture => makeCard(shared, picture, plate, frame, wide));
    deck.add(...cards.map(card => card.group));
  }

  // scroll：转到第几张，可以是小数；speed：转得多快；zoom：0 平时，1 正面那张撑满画面；t：秒
  function show(scroll, speed, zoom, t, pointer = {x: 0, y: 0}) {
    const front = clamp(Math.round(scroll), 0, cards.length - 1);
    root.visible = true;
    movement.turn(scroll * PITCH * 0.55, -scroll * 0.5 + t * 0.012, t);
    movement.drum.show(stops[front] ?? null, t - before);
    before = t;
    narrow = clamp((1.3 - stage.aspect()) / 0.6);
    movement.uniforms.uCard.value = cards[front].color.map(c => c * 3 * (1 - zoom)); // 正面那张的平均颜色，映到机芯的金属上
    cards.forEach((card, i) => lay(card, i - scroll, speed, zoom));
    aim(zoom, t, pointer);
    light(zoom, t);
  }

  // away：离正面还差几张
  function lay({group, own}, away, speed, zoom) {
    const angle = away * STEP + REST * (1 - zoom) * (1 - narrow);
    const near = Math.max(0, 1 - Math.abs(away));
    group.visible = Math.abs(away) < 3.4;
    group.position.set(Math.sin(angle) * RADIUS, -away * PITCH + 2.8 * (1 - zoom), Math.cos(angle) * RADIUS);
    group.rotation.set(0, angle, 0);
    group.scale.setScalar(mix(0.74, 1, smooth(near)));
    own.uFocus.value = smooth(clamp(near * 1.35)); // 正面的亮，旁边的暗
    own.uBend.value = speed * 0.5; // 转得快，玻璃跟着弯一点
    own.uZoom.value = zoom;
  }

  function aim(zoom, t, pointer) {
    const free = 1 - zoom; // 撑满画面时镜头要正对着，一点都不能晃
    camera.fov = FOV;
    camera.up.set(0, 1, 0);
    camera.position.set(
      (Math.sin(t * 0.11) * 0.5 + pointer.x * 0.9) * free,
      (0.9 + Math.sin(t * 0.09) * 0.25 - pointer.y * 0.6) * free,
      mix(FAR + narrow * 13, CLOSE, zoom),
    );
    camera.lookAt(0, 0.3 * free, 0);
    const aspect = stage.aspect();
    const shift = -0.12 * free * clamp((aspect - 1) / 0.5); // 往右挪一点，左边留给字
    camera.setViewOffset(aspect, 1, shift * aspect, 0, aspect, 1);
  }

  // 棚里几乎全黑，只留一点夜空的深浅。卡片和金属靠自己的灯光立起来
  function light(zoom, t) {
    const {grade, bloom, stars, sky} = stage;
    stage.setSky(-18, -0.5, t * 0.004);
    grade.uFade.value = grade.uShake.value = 0;
    grade.uExposure.value = 1;
    grade.uTint.value = 1 - zoom; // 卡片是调过色的画面，撑满时别再调一遍
    bloom.strength = 0.1;
    shared.uFogDensity.value = shared.uMist.value = 0;
    shared.uMoonlight.value.setRGB(0, 0, 0); // 棚里没有月亮
    shared.uLanternPos.value.set(0, -500, 0);
    shared.uLanternCol.value.setRGB(0, 0, 0);
    sky.material.uniforms.uDim.value = 0.42;
    stars.show(false);
  }

  // 点在哪张上：0 是正面那张，-1 上一张，1 下一张，null 没点着。x、y 是屏幕上的位置，0 到 1
  const corner = new Vector3();
  function under(x, y, scroll) {
    const inside = card => {
      const on = [-1, 1].map(side => card.group.localToWorld(corner.set((side * wide) / 2, (side * HIGH) / 2, 0)).project(camera).toArray()); // prettier-ignore
      const [px, py] = [x * 2 - 1, 1 - y * 2];
      return (
        px > Math.min(on[0][0], on[1][0]) &&
        px < Math.max(on[0][0], on[1][0]) &&
        py > on[0][1] &&
        py < on[1][1]
      );
    };
    const middle = Math.round(scroll);
    for (const step of [0, 1, -1]) if (cards[middle + step] && inside(cards[middle + step])) return step;
    return null;
  }

  return {
    open,
    show,
    under,
    hide: () => (root.visible = false),
    get count() {
      return cards.length;
    },
  };
}

// ---- 卡片 ----

const BEND = `
    uniform float uBend;
    vec3 bend(vec3 p) {
      p.z -= uBend * (p.x * p.x * .020 + p.x * p.y * .010);
      return p;
    }
  `;

function makeCard(shared, picture, plate, frame, wide) {
  const texture = new CanvasTexture(picture);
  texture.colorSpace = ''; // 画面已经是调好色的，着色器里自己还原
  Object.assign(texture, {minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8});
  const own = {
    uMap: {value: texture},
    uSize: {value: new Vector2(wide, HIGH)},
    uBend: {value: 0},
    uFocus: {value: 0}, // 正面那张是 1
    uZoom: {value: 0},
  };
  const uniforms = {...shared, ...own};
  const group = new Group();
  group.add(new Mesh(frame, lacquerMaterial(uniforms)), new Mesh(plate, pictureMaterial(uniforms)));
  return {group, own, texture, color: average(picture)};
}

// 整张画面缩成一个点，就是平均颜色
function average(picture) {
  const dot = Object.assign(document.createElement('canvas'), {width: 1, height: 1}).getContext('2d');
  dot.drawImage(picture, 0, 0, 1, 1);
  return [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v / 255) ** 2.2);
}

function pictureMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexShader: `
    ${BEND}
    uniform vec2 uSize;
    varying vec2 vUv;
    varying vec3 vWorld, vN;
    void main() {
      vUv = position.xy / uSize + .5;
      vec4 w = modelMatrix * vec4(bend(position), 1.);
      vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * vec3(uBend * position.x * .04, 0., 1.));
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform sampler2D uMap;
    uniform vec2 uSize;
    uniform float uFocus, uZoom;
    varying vec2 vUv;
    varying vec3 vWorld, vN;
    vec3 unfilm(vec3 y) {
      y = clamp(y, 0., .90);
      vec3 a = 2.51 - 2.43 * y, b = .03 - .59 * y;
      return (-b + sqrt(b * b + .56 * a * y)) / (2. * a);
    } // 定格画面已经调过色，先还原，免得再压一遍
    void main() {
      float corner = .28 * (1. - smoothstep(.8, 1., uZoom)); // 圆角。越放大越小，撑满画面时正好没有
      vec2 q = abs((vUv - .5) * uSize) - (uSize * .5 - corner);
      if (length(max(q, 0.)) > corner) discard;
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      if (!gl_FrontFacing) {
        gl_FragColor = vec4(vec3(.004, .007, .014) + skyColor(reflect(-V, -N)) * .25, 1.);
        return;
      }
      vec3 c = unfilm(pow(texture2D(uMap, vUv).rgb, vec3(2.2))) * mix(.42, mix(.95, 1., uZoom), uFocus);
      float fres = grazing(N, V, 4.);
      vec3 R = reflect(-V, N);
      c += skyColor(normalize(vec3(R.x, abs(R.y) + .05, R.z))) * (fres * .8 + .012) * (1. - uZoom);
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });
}

// 边框是黑漆的，擦得很亮，只在倒角上走一线光；里沿嵌一根金丝，跟钟是一家的
function lacquerMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    vertexShader: `
    ${BEND}
    attribute vec2 aEdge;
    varying vec3 vWorld, vN;
    varying vec2 vPlace, vEdge;
    void main() {
      vPlace = position.xy;
      vEdge = aEdge;
      vec4 w = modelMatrix * vec4(bend(position), 1.);
      vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    ${STUDIO}
    uniform sampler2D uMap;
    uniform vec2 uSize;
    uniform float uFocus, uZoom;
    varying vec3 vWorld, vN;
    varying vec2 vPlace, vEdge;
    void main() {
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      if (dot(N, V) < 0.) N = -N;
      vec3 R = reflect(-V, N);
      // 画面的光漫到边框上，只有一点点
      vec3 leak = pow(textureLod(uMap, clamp(vPlace / uSize + .5, .02, .98),
        log2(float(textureSize(uMap, 0).y) / 22.)).rgb, vec3(2.2));
      vec3 c = vec3(.0035, .0040, .0060) + studio(R, .05) * (.05 + .95 * grazing(N, V, 4.))
        * mix(.30, .75, uFocus) + leak * .035 * uFocus;
      float pixel = max(fwidth(vEdge.x), 1e-4), front = step(-.02, vEdge.y);
      float wire = clamp((.009 + pixel * .5 - abs(vEdge.x + ${LIP.toFixed(2)} - .016)) / pixel, 0., 1.)
        * front;
      c = mix(c, vec3(.86, .62, .34) * (.10
        + .75 * studio(reflect(-V, normalize(N + vec3(0., .35, 0.))), .30).g) * mix(.35, 1., uFocus), wire);
      gl_FragColor = vec4(c, 1. - smoothstep(.7, .99, uZoom)); // 快撑满画面时边框隐去，切到片子才看不出接缝
    }
  `,
  });
}

// 卡片的边框：圆角矩形走一圈，截面是倒了角的，正面只有 LIP 那么窄。点要够密，卡片弯的时候边才跟得上
function rim(w, h, r, depth, bevel) {
  const ring = [],
    x = w / 2 - r,
    y = h / 2 - r;
  for (const [cx, cy, from] of [
    [x, y, 0],
    [-x, y, 1],
    [-x, -y, 2],
    [x, -y, 3],
  ]) {
    for (let i = 0; i <= 10; i++) {
      const a = ((from + i / 10) * Math.PI) / 2;
      ring.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
    }
    const [ex, ey] = from % 2 ? [cx, -cy] : [-cx, cy],
      n = 24,
      [px, py, nx, ny] = ring.at(-1);
    for (let i = 1; i < n; i++) ring.push([px + ((ex - cx) * i) / n, py + ((ey - cy) * i) / n, nx, ny]);
  }
  const profile = [
      [-LIP, 0, 0, 1],
      [-bevel, 0, 0.25, 0.97],
      [0, -bevel, 0.9, 0.4],
      [0, -depth + bevel, 0.9, -0.4],
      [-bevel, -depth, 0.4, -0.9],
      [-LIP, -depth, 0, -1],
    ],
    position = [],
    normal = [],
    edge = [],
    index = [],
    P = profile.length;
  for (const [px, py, nx, ny] of ring)
    for (const [out, z, no, nz] of profile) {
      position.push(px + nx * out, py + ny * out, z);
      normal.push(nx * no, ny * no, nz);
      edge.push(out, z);
    }
  for (let i = 0; i < ring.length; i++)
    for (let k = 0; k + 1 < P; k++) {
      const o = i * P + k,
        q = ((i + 1) % ring.length) * P + k;
      index.push(o, q, o + 1, o + 1, q, q + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 2)); // [离外沿多远, 前后]
  g.setIndex(index);
  return g;
}
