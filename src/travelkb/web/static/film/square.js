// 实景的圣彼得广场。前排柱子、檐口、栏杆、圣人像是真照片，按真实位置展开在一道圆弧上；后面三排柱子照真实尺寸立起来，
// 吊灯挂在中间那条过道里，再往后是那道老城墙。站到石盘上，四排自己就并成一排，用不着做假。
// 照片从哪儿来、怎么展开的，见 vendor/rome/README.md；每样东西在哪儿见 arm.js。
import {DoubleSide, Group, InstancedMesh, Matrix4, Mesh, ShaderMaterial, Vector3} from '../vendor/three.js'; // prettier-ignore
import {ACROSS, BAY, COUNT, FIRST, FOOT, LAMP, ROWS, TALL, THICK} from './arm.js';
import {Carving, circle} from './carve.js';
import {FROM_DOME, makeDome} from './dome.js';
import {column} from './orders.js';

const degrees = n => (n * Math.PI) / 180;
const LOW = FOOT - 1; // 两张展开图的下沿和上沿，离眼睛几米
const HIGH = FOOT + 25.5;
const CENTRE = {from: degrees(-23.6006), to: degrees(23.6039)}; // 正中那张占哪一段
const SIDE = {from: degrees(20.4054), to: degrees(75.8999)}; // 东边那张。西边照着它翻过来
const SEAM = [FIRST + 4 * BAY, FIRST + 3.5 * BAY]; // 两张在哪儿接上：柱子那一段接在柱心，檐口以上接在两尊像中间
const FLOOR = FOOT - 0.33; // 廊子的地面
const TOP = FOOT + TALL; // 横梁的底面
const WALL = {far: 112, high: 21, low: -1.2, wide: degrees(9.805), phase: degrees(-18.954)}; // 城墙：离圆心多远、贴图多高、一段占多少
const FOUNTAIN = {x: -0.79, z: -30, left: -2.852, wide: 5.681, top: 6.151, tall: 6.91};
const LANTERN = {wide: 2.12, top: 14.3, tall: 7.58, bulb: FOOT + 6.05};
const f = n => (Number.isInteger(n) ? `${n}.` : String(+n.toFixed(5))); // 写进着色器的数

const PHOTO = `
    // 照片里存的是屏幕上的颜色，最后一道调色会再压一遍。这里先反着算回去，压完正好还是照片的样子
    vec3 unscreen(vec3 c) {
      vec3 y = min(pow(c, vec3(2.2)), .985);
      vec3 a = 2.51 - 2.43 * y, b = .59 * y - .03;
      return (b + sqrt(b * b + .56 * a * y)) / (2. * a);
    }
    uniform float uGold; // 穹顶那张的灯光偏金，地面这几张偏白。飞下来的路上先染成金的，落地时退干净
    vec3 gild(vec3 c) {
      return c * mix(vec3(1.), vec3(1.45, 1.02, .56), uGold);
    }
  `;
// 每个柱间一盏灯、一扇门。side：-1 西 1 东，k：从正中往外数第几间
const BAYS = `
    uniform float uLamp[${COUNT * 2}], uShut[${COUNT * 2}]; // 从西到东：灯多亮，门关了几成
    const float FIRST = ${f(FIRST)}, BAY = ${f(BAY)};
    int bayAt(float side, float k) {
      return int(side > 0. ? ${COUNT}. + k : ${COUNT - 1}. - k);
    }
    float lampAt(float side, float k) {
      return k < 0. || k > ${COUNT - 1}. ? 0. : uLamp[bayAt(side, k)];
    }
    float shutAt(float side, float k) {
      return k < 0. || k > ${COUNT - 1}. ? 0. : uShut[bayAt(side, k)];
    }
    vec3 onRay(float a, float far, float y) {
      return vec3(sin(a) * far, y, -cos(a) * far);
    }
    vec3 bulbAt(float side, float k) {
      return onRay(side * (FIRST + (k + .5) * BAY), ${f(LAMP)}, ${f(LANTERN.bulb)});
    }
  `;
// 从石盘往外看，某个方向、某个高度上，照片里是什么
const FACADE = `
    uniform sampler2D uCentre, uSide;
    const float SHARP = .6; // 照片比屏幕细一点，显卡会往粗的那一层取，石头就糊了。告诉它间隔小一些
    vec4 facade(float a, float y, float blur) {
      float v = (${f(HIGH)} - y) / ${f(HIGH - LOW)}, b = abs(a);
      vec2 mid = vec2((a - (${f(CENTRE.from)})) / ${f(CENTRE.to - CENTRE.from)}, v),
        off = vec2((b - ${f(SIDE.from)}) / ${f(SIDE.to - SIDE.from)}, v);
      float seam = y > ${f(TOP + 0.6)} ? ${f(SEAM[1])} : ${f(SEAM[0])};
      vec2 at = b < seam ? mid : off;
      float wide = (fwidth(a) > .02 ? 1e-4 : fwidth(a)) * SHARP; // 正背后那条线上，角度会从 180 跳到 -180
      vec2 dx = vec2(wide / (b < seam ? ${f(CENTRE.to - CENTRE.from)} : ${f(SIDE.to - SIDE.from)}), 0.),
        dy = vec2(0., fwidth(v) * SHARP);
      if (blur > 0.) return b < seam ? textureLod(uCentre, at, blur) : textureLod(uSide, at, blur);
      vec4 c = b < seam ? textureGrad(uCentre, at, dx, dy) : textureGrad(uSide, at, dx, dy);
      float away = abs(b - seam) * ${f(ROWS[0])}, soft = y > ${f(TOP + 0.6)} ? .9 : .12; // 接缝两边慢慢换过去
      if (away < soft) {
        vec4 other = b < seam ? textureGrad(uSide, off, dx, dy) : textureGrad(uCentre, mid, dx, dy);
        c = mix(c, other, .5 - .5 * smoothstep(0., soft, away));
      }
      return vec4(c.rgb, c.a * step(b, ${f(SIDE.to - 0.006)})); // 两头到门廊为止
    }
  `;

export const SCENERY = ['dome', 'saints', 'obelisk', 'centre', 'side', 'wall', 'lantern', 'fountain']; // 要用哪几张照片

export function makeSquare(stage, maps) {
  const {scene, camera} = stage;
  const [uDome, uSaints, uObelisk, uCentre, uSide, uWall, uLantern, uFountain] = SCENERY.map(name => ({value: maps[name]})); // prettier-ignore
  const uLamp = {value: new Float32Array(COUNT * 2)};
  const uShut = {value: new Float32Array(COUNT * 2)};
  const own = {
    uCentre,
    uSide,
    uWall,
    uLantern,
    uFountain,
    uDome,
    uSaints,
    uObelisk,
    uLamp,
    uShut,
    uTime: stage.shared.uTime,
    uAlong: {value: 0},
    uAir: {value: 0},
    uGold: {value: 0},
    uDay: {value: 0},
    uSunlit: {value: 0},
    uLine: {value: 60},
    uHeaven: stage.shared.uMid,
  };

  const root = new Group();
  const put = (shape, material, order = 0) => {
    const mesh = new Mesh(shape, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const stone = makeStone(own);
  const wall = put(arc(WALL.far, WALL.low, WALL.high), makeWall(own));
  put(gallery(), stone);
  root.add(hidden(stone));
  const floor = bowl();
  put(floor, makePaving(own, {NORTH: 1}));
  const far = put(floor, makePaving(own, {SOUTH: 1})); // 广场南半边，照着北边翻过去
  far.scale.z = -1;
  far.position.z = 2 * ACROSS;
  put(apron(), makePaving(own, {APRON: 1}));
  put(basin(), makeBasin(own));
  put(cards(), makeLanterns(own), 2);
  put(grille(), makeGates(own), 3);
  const front = arc(ROWS[0], LOW, HIGH);
  put(front, makeFacade(own), 4);
  put(card(), makeFountain(own), 5);
  const dome = makeDome(own, {photo: PHOTO, facade: FACADE, arc: front});
  root.add(dome);
  root.visible = false;
  scene.add(root);

  const look = new Vector3();
  // eye：站在哪；yaw：朝哪边看，0 是正北，往东为正；pitch：抬头多少；fov；shift：画框往上移几成；power、shut：从西到东每一间
  // air：还剩几成是穹顶那张照片；gold：还染着几成金色；
  // day：天亮了几成；sun：太阳多亮；line：阳光照到多高，从圣人像顶上往下滑
  function show({
    eye,
    yaw,
    pitch = 0,
    roll = 0,
    fov,
    shift,
    power,
    shut,
    air = 0,
    gold = 0,
    day = 0,
    sun = 0,
    line = 60,
  }) {
    root.visible = true;
    own.uAir.value = air;
    own.uGold.value = gold;
    own.uDay.value = day;
    own.uSunlit.value = sun;
    own.uLine.value = line;
    dome.visible = air > 0;
    wall.visible = air < 0.5;
    uLamp.value.set(power);
    uShut.value.set(shut);
    own.uAlong.value = Math.atan2(eye[0] - FOUNTAIN.x, eye[2] - FOUNTAIN.z);
    camera.fov = fov;
    camera.up.set(Math.sin(roll) * Math.cos(yaw), Math.cos(roll), Math.sin(roll) * Math.sin(yaw));
    camera.position.set(...eye);
    camera.lookAt(look.set(eye[0] + Math.sin(yaw), eye[1] + Math.tan(pitch), eye[2] - Math.cos(yaw)));
    const [height, aspect] = [1000, stage.aspect()];
    camera.setViewOffset(height * aspect, height, 0, -shift * height, height * aspect, height);
    camera.updateMatrixWorld();
  }
  return {show, hide: () => (root.visible = false)};
}

const WORLD = `
    varying vec3 vP;
    void main() {
      vP = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `;
const material = (own, fragmentShader, rest = {}) => new ShaderMaterial({uniforms: own, vertexShader: WORLD, fragmentShader, ...rest}); // prettier-ignore

// 一道立着的弧面，照片贴在上面
const arc = (far, low, high) =>
  new Carving().sweep([[[far, low], [far, high]]], -degrees(100), degrees(100), 240).geometry(); // prettier-ignore

const makeFacade = own =>
  material(
    own,
    `
    varying vec3 vP;
    ${PHOTO}
    ${FACADE}
    ${FROM_DOME} uniform float uDay, uSunlit, uLine;
    void main() {
      float a = atan(vP.x, -vP.z);
      vec4 c = facade(a, vP.y, 0.);
      vec3 light = gild(unscreen(c.rgb));
      if (uDay > 0. || uSunlit > 0.) {
        // 石头本来的深浅，从照片里来；夜里的灯退下去，换成天光
        float l = dot(c.rgb, vec3(.3, .55, .15)), stone = .25 + .75 * smoothstep(.02, .55, l);
        light = mix(light, stone * vec3(.150, .165, .210), uDay * .82);
        // 太阳从东边（右边）贴着地平线照过来，只勾得着每样东西朝东的那条边
        float wide = .13 / ${f(ROWS[0])};
        float edge = clamp(c.a - facade(a + wide, vP.y, 0.).a, 0., 1.)
          + .55 * clamp(c.a - facade(a + wide * 2.6, vP.y, 1.5).a, 0., 1.);
        float lit = smoothstep(uLine - 1.5, uLine + 1.5, vP.y) * uSunlit;
        light += lit * stone * (edge * vec3(2.1, 1.02, .33) + vec3(.13, .066, .024));
      }
      if (uAir > 0. && a > -.05 && a < 1.31 && vP.y < 18.65) { // 从穹顶上看得见的那半边，空当里也是照片
        light = mix(light, fromDome(vP), uAir);
        c.a = mix(c.a, 1., uAir);
      }
      if (c.a < .01) discard;
      gl_FragColor = vec4(light, c.a);
    }
  `,
    {transparent: true},
  );

// 城墙。这一间的灯亮，墙就亮；一段一段左右来回翻着接下去
const makeWall = own =>
  material(
    own,
    `
    varying vec3 vP;
    uniform sampler2D uWall;
    uniform float uDay;
    ${PHOTO}
    ${BAYS}
    void main() {
      float a = atan(vP.x, -vP.z), side = a < 0. ? -1. : 1., t = (abs(a) - FIRST) / BAY, k = floor(t),
        g = fract(t);
      // 飞进来的时候，从柱廊东头望得见它的尽头：越往外越矮、越暗，不许齐刷刷地断掉
      float out_ = smoothstep(1.34, 1.70, abs(a));
      if (vP.y > mix(${f(WALL.high)}, 0., out_)) discard;
      float u = (a - (${f(WALL.phase)})) / ${f(WALL.wide)}, m = 1. - abs(mod(u, 2.) - 1.);
      vec2 at = vec2(m, (${f(WALL.high)} - vP.y) / ${f(WALL.high - WALL.low)});
      vec3 c = gild(unscreen(textureGrad(uWall, at, vec2(fwidth(u), 0.), vec2(0., fwidth(at.y))).rgb));
      float power = mix(lampAt(side, k), lampAt(side, k + (g < .5 ? -1. : 1.)),
        .5 * smoothstep(.3, .5, abs(g - .5)));
      if (t < 0.) power = .3;
      float bright = (.35 + 2.6 * power + .8 * uDay) * (1. - out_);
      gl_FragColor = vec4(c * mix(vec3(1.), vec3(1.10, 1., .84), power) * bright, 1.);
    }
  `,
  );

// 后面三排柱子
function hidden(stone) {
  const mesh = new InstancedMesh(column(28), stone, (COUNT + 1) * 6);
  const [matrix, size] = [new Matrix4(), new Vector3(THICK * 1.03, (TALL + 0.33) / 12.6, THICK * 1.03)];
  const spots = [-1, 1].flatMap(side => Array.from({length: COUNT + 1}, (_, k) => side * (FIRST + k * BAY)));
  spots.forEach((a, n) => {
    ROWS.slice(1).forEach((far, row) => {
      matrix
        .makeRotationY(-a)
        .scale(size)
        .setPosition(Math.sin(a) * far, FLOOR, -Math.cos(a) * far);
      mesh.setMatrixAt(n * 3 + row, matrix);
    });
  });
  mesh.frustumCulled = false;
  return mesh;
}
// 廊子里面：四道横梁的底、两条平的天花、中间那道拱顶、地面
function gallery() {
  const up = TOP + 0.95;
  const beam = far => [
    [[far + THICK, up], [far + THICK, TOP]],
    [[far + THICK, TOP], [far - THICK, TOP]],
    [[far - THICK, TOP], [far - THICK, up]],
  ]; // prettier-ignore
  const half = (ROWS[2] - ROWS[1]) / 2 - THICK;
  const vault = Array.from({length: 9}, (_, i) => [
    LAMP + Math.cos((Math.PI * i) / 8) * half,
    up + Math.sin((Math.PI * i) / 8) * 1.9,
  ]);
  const pieces = [
    ...ROWS.flatMap(beam),
    [[ROWS[1] - THICK, up], [ROWS[0] + THICK, up]],
    vault,
    [[ROWS[3] - THICK, up], [ROWS[2] + THICK, up]],
    [[ROWS[0] - 1.2, FLOOR], [ROWS[3] + 1.4, FLOOR]],
    [[ROWS[0] + 0.06, -1.7], [ROWS[0] + 0.06, LOW + 0.2]], // 照片下沿到广场地面之间那条缝，从高处看会漏出天来
  ]; // prettier-ignore
  return new Carving().sweep(pieces, -1.25, 1.25, 150).geometry();
}
const makeStone = own =>
  new ShaderMaterial({
    uniforms: own,
    vertexShader: `
    varying vec3 vP, vN;
    void main() {
      mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
      vP = (m * vec4(position, 1.)).xyz;
      vN = mat3(m) * normal;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `,
    fragmentShader: `
    varying vec3 vP, vN;
    ${PHOTO}
    ${BAYS}
    ${FROM_DOME} void main() {
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
      float a = atan(vP.x, -vP.z), side = a < 0. ? -1. : 1., t = (abs(a) - FIRST) / BAY;
      // 广场上的灯漏进来一点
      vec3 light = vec3(.045, .042, .034) * (.4 + .6 * max(dot(n, normalize(vec3(-vP.x, 6., -vP.z))), 0.));
      for (int j = -2; j <= 2; j++) {
        float k = floor(t) + float(j);
        // 只算左右两间半以内的灯，越远越淡，到头正好是零：不然走到柱间的分界上，亮度会断一截
        float power = lampAt(side, k) * smoothstep(2.5, 1.5, abs(t - k - .5));
        vec3 to = bulbAt(side, k) - vP;
        float d2 = dot(to, to);
        // 直接照到的，和四壁弹回来的
        light += power * vec3(1., .93, .84)
          * (22. * max(dot(n, to / sqrt(d2)) * .9 + .1, 0.) / (d2 + 3.) + .12 / (1. + d2 * .03));
      }
      float grain = .93 + .07 * sin(vP.y * 21. + sin(vP.y * 7.3) * 2.);
      vec3 c = gild(vec3(.62, .555, .475) * light * grain);
      if (uAir > 0.) c = mix(c, fromDome(vP), uAir); // 横梁、台阶从正面露出来一条边，也得是照片的颜色
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });

// 吊灯：照片里那盏雕花的，一间挂一盏，永远正对着人。灯亮的时候罩着一圈十八道的星芒
function cards() {
  const c = new Carving();
  for (c.kind = 0; c.kind < COUNT * 2; c.kind++) c.face([[-1, 0, 0], [1, 0, 0], [1, 1, 0], [-1, 1, 0]], [0, 0, 1]); // prettier-ignore
  return c.geometry();
}
const makeLanterns = own =>
  new ShaderMaterial({
    uniforms: own,
    transparent: true,
    depthWrite: false,
    vertexShader: `
    attribute vec2 aStone;
    varying vec2 vAt;
    varying float vPower;
    ${BAYS}
    void main() {
      float i = floor(aStone.y + .5), side = i < ${COUNT}. ? -1. : 1., k = side > 0. ? i - ${COUNT}.
        : ${COUNT - 1}. - i;
      vPower = lampAt(side, k);
      vec3 bulb = bulbAt(side, k);
      vec2 spot = vec2(position.x * 3.2, mix(-3.2, ${f(LANTERN.top - LANTERN.bulb)}, position.y)); // 离灯泡几米
      vAt = spot;
      vec4 p = viewMatrix * vec4(bulb + vec3(0., spot.y, 0.), 1.);
      p.x += spot.x;
      gl_Position = projectionMatrix * p;
    }
  `,
    fragmentShader: `
    varying vec2 vAt;
    varying float vPower;
    uniform sampler2D uLantern;
    ${PHOTO}
    void main() {
      vec2 at = vec2(vAt.x / ${f(LANTERN.wide)} + .5,
        (${f(LANTERN.top - LANTERN.bulb)} - vAt.y) / ${f(LANTERN.tall)});
      vec4 c = at.x < 0. || at.x > 1. || at.y > 1. ? vec4(0.) : texture2D(uLantern, at);
      float r = length(vAt) / 3.2, a = atan(vAt.y, vAt.x);
      float rays = pow(abs(cos(a * 9.)), 44.) * exp(-r * 5.)
        + .5 * pow(abs(cos(a * 9. + 1.)), 60.) * exp(-r * 8.);
      vec3 glow = vec3(1., .95, .86) * (rays * 1.5 + exp(-r * 8.) * .55) * vPower * smoothstep(1., .4, r);
      float glass = smoothstep(.3, .6, c.g);
      vec3 body = unscreen(c.rgb) * mix(.25 + vPower, .012 + vPower, glass); // 没点亮的，玻璃是暗的
      gl_FragColor = vec4(body * c.a + glow, c.a); // 颜色已经乘过透明度，光晕直接加上去
    }
  `,
    blending: 5,
    blendSrc: 201,
    blendDst: 205,
  });

// 一间一扇铁栅栏门：竖条、横档，顶上一排矛尖。关的时候从地里升起来
function grille() {
  const c = new Carving();
  const [far, half] = [ROWS[0] + 0.25, BAY / 2 - (THICK * 0.98) / ROWS[0]];
  const bar = (a, wide, low, high) => {
    const p = (s, y) => [Math.sin(a + s * wide) * far, y, -Math.cos(a + s * wide) * far];
    c.face([p(-1, low), p(1, low), p(1, high), p(-1, high)], [0, 0, 1]);
  };
  for (c.kind = 0; c.kind < COUNT * 2; c.kind++) {
    const k = c.kind - COUNT + 0.5; // 从正中数，西边是负的
    const mid = Math.sign(k) * (FIRST + Math.abs(k) * BAY);
    for (let i = 0; i <= 20; i++) bar(mid + (i / 10 - 1) * half, 0.032 / far, 0, i % 4 ? 5.4 : 5.9);
    for (const y of [0.3, 2.5, 4.9]) bar(mid, half, y, y + 0.09);
  }
  return c.geometry();
}
const makeGates = own =>
  new ShaderMaterial({
    uniforms: own,
    side: DoubleSide,
    vertexShader: `
    attribute vec2 aStone;
    varying float vHigh, vY;
    ${BAYS}
    void main() {
      vHigh = position.y;
      vY = position.y - (1. - uShut[int(aStone.y + .5)]) * 6.2;
      gl_Position = projectionMatrix * viewMatrix * vec4(position.x, vY + ${f(FLOOR)}, position.z, 1.);
    }
  `,
    fragmentShader: `
    varying float vHigh, vY;
    void main() {
      if (vY < 0.) discard;
      gl_FragColor = vec4(vec3(.016, .014, .014)
        + vec3(.30, .018, .008) * exp(-pow((vHigh - 1.2) / 1.3, 2.)), 1.);
    }
  `,
  });

// 喷泉：照片里取下来的，永远正对着人；池子是立体的，水被灯从底下照亮
const card = () => new Carving().face([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [0, 0, 1]).geometry(); // prettier-ignore
const makeFountain = own =>
  new ShaderMaterial({
    uniforms: own,
    transparent: true,
    vertexShader: `
    uniform float uAlong;
    varying vec2 vAt;
    void main() {
      vAt = vec2(position.x, 1. - position.y);
      float x = ${f(FOUNTAIN.left)} + position.x * ${f(FOUNTAIN.wide)},
        y = ${f(FOUNTAIN.top - FOUNTAIN.tall)} + position.y * ${f(FOUNTAIN.tall)};
      gl_Position = projectionMatrix * viewMatrix
        * vec4(${f(FOUNTAIN.x)} + cos(uAlong) * x, y, ${f(FOUNTAIN.z)} - sin(uAlong) * x, 1.);
    }
  `,
    fragmentShader: `
    varying vec2 vAt;
    uniform sampler2D uFountain;
    uniform float uDay, uAir;
    ${PHOTO}
    void main() {
      vec4 c = texture2D(uFountain, vAt);
      if (c.a < .01) discard;
      vec3 stone = (.2 + .8 * smoothstep(.02, .8, dot(c.rgb, vec3(.3, .55, .15)))) * vec3(.19, .20, .235);
      vec3 lit = gild(unscreen(c.rgb)) * (1. + 3. * uAir); // 从高处看，它是广场上最亮的一处
      gl_FragColor = vec4(mix(lit, stone, uDay * .75), c.a);
    }
  `,
  });
function basin() {
  const c = new Carving();
  const ring = circle(96);
  const add = (kind, piece) => ((c.kind = kind), c.turn([piece], ring));
  add(0, [[5.95, -1.5], [5.95, -0.66]]); // prettier-ignore
  add(1, [[5.95, -0.66], [6.01, -0.65], [6.05, -0.6], [6.06, -0.54], [6.03, -0.48], [5.96, -0.44], [5.5, -0.42]]); // prettier-ignore
  add(2, [[5.5, -0.42], [5.5, -0.85]]); // prettier-ignore
  add(3, [[5.5, -0.78], [0.01, -0.78]]); // prettier-ignore
  const g = c.geometry();
  g.translate(FOUNTAIN.x, 0, FOUNTAIN.z);
  return g;
}
const makeBasin = own =>
  new ShaderMaterial({
    uniforms: own,
    side: DoubleSide,
    vertexShader: `
    attribute vec2 aStone;
    varying float vKind;
    varying vec3 vP;
    void main() {
      vKind = aStone.y;
      vP = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    }
  `,
    fragmentShader: `
    varying float vKind;
    varying vec3 vP;
    uniform float uTime, uAir;
    void main() {
      vec2 at = vP.xz - vec2(${f(FOUNTAIN.x)}, ${f(FOUNTAIN.z)});
      float r = length(at), wave = sin(r * 9. - uTime * 3.1) * .5 + sin(at.x * 7. + uTime * 1.7) * .3
        + sin(at.y * 8.3 - uTime * 2.3) * .3;
      float a = atan(at.x, at.y), grain = .8
        + .4 * fract(sin(dot(floor(vec2(a * 260., vP.y * 34.)), vec2(12.9, 78.2))) * 43758.5);
      float joint = smoothstep(.0, .012, abs(fract(a * 3.8197) - .5) - .488); // 一块块石头之间的缝
      vec3 wall = vec3(.030, .028, .027) * grain * (1. - .6 * joint) * smoothstep(-1.45, -.55, vP.y);
      vec3 rim = mix(vec3(.21, .165, .125), vec3(.055, .048, .043), smoothstep(5.5, 6.0, r)) * grain
        * (1. - .5 * joint) * (.7 + .5 * smoothstep(-.64, -.45, vP.y));
      vec3 water = vec3(.55, .43, .31) * (1. + .35 * wave) * mix(1.25, .6, r / 5.5);
      // 从高处看，水底的灯把整个池子照得发白，照着穹顶那张照片里另一座喷泉调的
      water = mix(water, vec3(.60, .36, .14) + vec3(2.6, 1.8, .9) * exp(-pow((r - 2.7) / 1.5, 2.)), uAir);
      wall = mix(wall, vec3(.10, .060, .026), uAir);
      rim = mix(rim, vec3(.40, .25, .10), uAir);
      vec3 c = vKind < .5 ? wall : vKind < 1.5 ? rim : vKind < 2.5 ? vec3(.62, .48, .35) : water;
      gl_FragColor = vec4(c, 1.);
    }
  `,
  });

// 广场的地面：中间低、四周高，像一只很浅的碗
function bowl() {
  const deep = r => -1.62 + 2.02 * (r / 69) ** 1.6;
  const line = Array.from({length: 40}, (_, i) => 0.001 + 69.2 * (i / 39) ** 1.5).map(r => [r, deep(r)]);
  return new Carving().sweep([line], -Math.PI, Math.PI, 90).geometry();
}
// 两个圆以外的广场：大教堂跟前那一大块，和东边的开口
const apron = () =>
  new Carving()
    .face([[-200, 0.3, ACROSS + 50], [62, 0.3, ACROSS + 50], [62, 0.3, ACROSS - 50], [-200, 0.3, ACROSS - 50]], [0, 1, 0])
    .geometry(); // prettier-ignore
const makePaving = (own, defines = {}) =>
  material(
    own,
    `
    varying vec3 vP;
    uniform sampler2D uFountain;
    ${PHOTO}
    ${FACADE}
    ${BAYS}
    ${FROM_DOME} float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    // 一块块方石：xy 石面往哪边歪，z 是不是缝，w 每块石头自己的一个随机数
    vec4 cobble(vec2 p, float soft) {
      vec2 q = mat2(.94, .342, -.342, .94) * p / .125;
      q.x += .5 * mod(floor(q.y), 2.);
      vec2 id = floor(q), r = vec2(hash(id), hash(id + 31.7)) - .5, g = fract(q) - .5 - r * .1, e = abs(g)
        - .4;
      float gap = smoothstep(-.02, .06 + soft, max(e.x, e.y) + .35 * max(min(e.x, e.y) + .1, 0.));
      return vec4(r * .2 + sign(g) * smoothstep(.12, .46, abs(g)) * .22, gap, hash(id + 7.3));
    }
    uniform float uDay;
    uniform vec3 uHeaven;
    // 顺着反光的方向看出去，看到的是柱廊、喷泉，还是天
    vec3 seen(vec3 from, vec3 d, float blur) {
      d.y = abs(d.y) + 1e-3;
      float a = dot(d.xz, d.xz), b = dot(from.xz, d.xz), c = dot(from.xz, from.xz) - ${f(ROWS[0] ** 2)};
      vec3 hit = from + d * (-b + sqrt(max(b * b - a * c, 0.))) / a;
      vec4 s = hit.y > ${f(HIGH)} ? vec4(0.) : facade(atan(hit.x, -hit.z), hit.y, blur);
      vec3 light = mix(unscreen(s.rgb), vec3(.10, .11, .14), uDay * .8) * s.a;
      if (hit.y > ${f(TOP)}) light += uHeaven * uDay * (1. - s.a);
      float t = (${f(FOUNTAIN.z)} - from.z) / min(d.z, -1e-3);
      vec3 near = from + d * t;
      vec2 at = vec2((near.x - (${f(FOUNTAIN.x + FOUNTAIN.left)})) / ${f(FOUNTAIN.wide)},
        (${f(FOUNTAIN.top)} - near.y) / ${f(FOUNTAIN.tall)});
      if (t > 0. && at.x > 0. && at.x < 1. && at.y > 0. && at.y < 1.) {
        vec4 w = textureLod(uFountain, at, blur);
        light = mix(light, unscreen(w.rgb), w.a);
      }
      return light;
    }
    // 从 from 顺着 way 走，走到离圆心 far 的地方，是什么方向
    float angleAt(vec3 from, vec2 way, float far) {
      float b = dot(from.xz, way);
      vec2 hit = from.xz + way * (-b + sqrt(max(b * b - dot(from.xz, from.xz) + far * far, 0.)));
      return atan(hit.x, -hit.y);
    }
    // 从地上这一点看那盏灯，有没有被前两排柱子挡住
    float open(vec3 from, vec3 bulb) {
      vec2 way = normalize(bulb.xz - from.xz);
      float seen = 1.;
      for (int i = 0; i < 2; i++) {
        float far = i == 0 ? ${f(ROWS[0])} : ${f(ROWS[1])},
          t = (abs(angleAt(from, way, far)) - FIRST) / BAY;
        seen *= smoothstep(.65, .95, abs(t - floor(t + .5)) * BAY * far);
      }
      return seen;
    }
    // 一点亮光在石头上拖出来的一道。石面高高低低，拖得很长
    float streak(vec3 n, vec3 v, vec3 to, float rough) {
      vec3 h = normalize(normalize(to) - v), side = normalize(vec3(-v.z, 0., v.x)),
        ahead = normalize(cross(side, n));
      float across = dot(h, side) / max(dot(h, n), .1), along = dot(h, ahead) / max(dot(h, n), .1);
      return exp(-(across * across) / (rough * rough * .09) - (along * along) / (rough * rough));
    }
    void main() {
    #ifdef APRON
      if (min(length(vP.xz), length(vP.xz - vec2(0., ${f(2 * ACROSS)}))) < 69.2) discard; // 两个圆里面另有地面
    #endif
      // 两个圆在中间叠着一大块，以方尖碑那条轴为界，各铺各的
    #ifdef NORTH
      if (vP.z > ${f(ACROSS)}) discard;
    #endif
    #ifdef SOUTH
      if (vP.z < ${f(ACROSS)}) discard;
    #endif
      vec3 v = normalize(vP - cameraPosition);
      float px = fwidth(vP.x) + fwidth(vP.z), fine = 1. - smoothstep(.010, .045, px); // 远处的石头比像素还小，就不一块块画了
      vec4 c = cobble(vP.xz, px * 4.);
      vec3 n = normalize(vec3(c.x * fine, 1., c.y * fine));
      vec2 ahead = normalize(v.xz);
      vec3 shine = vec3(0.);
      for (int i = 0; i < 6; i++) { // 石面高高低低，反光往近处拖成一长条
        float lean = (float(i) - 2.5) * mix(.045, .02, fine);
        shine += seen(vP, reflect(v, normalize(n + vec3(ahead.x * lean, 0., ahead.y * lean))),
          mix(4.2, 3., fine)) / 6.;
      }
      // 会在这儿映出来的，是顺着视线那个方向上的几盏
      float way = angleAt(vP, ahead, ${f(LAMP)}), side = way < 0. ? -1. : 1.,
        t = floor((abs(way) - FIRST) / BAY);
      vec3 lamps = vec3(0.);
      for (int j = -2; j <= 2; j++) {
        float k = t + float(j);
        vec3 bulb = bulbAt(side, k), ember = onRay(side * (FIRST + (k + .5) * BAY), ${f(ROWS[0])},
          ${f(FOOT + 1)});
        lamps += lampAt(side, k) * open(vP, bulb) * vec3(1., .86, .66)
          * streak(n, v, bulb - vP, mix(.15, .10, fine)) * 2.2;
        lamps += shutAt(side, k) * vec3(1., .055, .02) * streak(n, v, ember - vP, mix(.09, .08, fine)) * .4;
      }
      float edge = pow(1. - max(dot(-v, n), 0.), 4.), stoneShine = (.55 + .45 * c.w) * (1. - c.z * fine);
      vec3 stone = mix(vec3(.046, .043, .050), vec3(.080, .073, .074), c.w) * (1. - .75 * c.z * fine);
      vec3 lit = stone * (.30 + .45 * smoothstep(20., 66., length(vP.xz))) * vec3(1.05, 1., .92)
        + stone * uHeaven * uDay * 2.2;
      vec3 near = lit + (shine * (.03 + .34 * edge) + lamps * (.02 + .30 * edge)) * stoneShine;
      gl_FragColor = vec4(uAir > 0. ? mix(gild(near), groundFromDome(vP), uAir) : gild(near), 1.);
    }
  `,
    {side: DoubleSide, defines},
  );
