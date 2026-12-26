// 天文钟：一座景点一座。整个圆环是 24 小时，12 点在最上面，夜里的钟点沉在水下。
//   外圈那道金线 = 官网写的开放时段；细斜线 = 还没关门但已经不让进了；指针 = 行程写的到达时刻
//   钟心的光圈 = 进得去就旋开，进不去就咬死，没有依据就只剩雾
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  Group,
  Mesh,
  RingGeometry,
} from '../vendor/three.js';
import {DIAL_IN, DIAL_OUT, RADIUS, dialTexture, scrollTexture} from './dial.js';
import {bezelMaterial, faceMaterial, irisMaterial} from './enamel.js';
import {wheelGeometry} from './wheels.js';

export const GOLD = new Color(1, 0.56, 0.2);
export const RED = new Color(1, 0.05, 0.035);
export const IVORY = new Color(0.86, 0.84, 0.8);

// 把一条截面绕一圈。每一段各用各的法线，棱角才是硬的
function revolve(profile, segments = 540) {
  const position = [],
    normal = [],
    index = [];
  for (let k = 0; k < profile.length; k++) {
    const [r0, z0] = profile[k],
      [r1, z1] = profile[(k + 1) % profile.length];
    const len = Math.hypot(r1 - r0, z1 - z0) || 1,
      nr = (z1 - z0) / len,
      nz = -(r1 - r0) / len,
      base = position.length / 3;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      position.push(c * r0, s * r0, z0, c * r1, s * r1, z1);
      normal.push(c * nr, s * nr, nz, c * nr, s * nr, nz);
      if (i < segments) {
        const o = base + i * 2;
        index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setIndex(index);
  return g;
}

// 表圈的剖面：[离钟心几米, 往前凸几米]。由里到外：镜筒一样的内壁、一道细金线、斜着下去的内圈、表盘的台阶、
// 又一道细金线、凹下去的雕花带、再一道细金线、一圈钱币纹
const PROFILE = [[11, 0.4], [11.04, 1.5], [11.07, 1.545], [11.11, 1.545], [11.14, 1.5], [11.6, 1.3], [11.66, 1.37], [14.5, 1.37], [14.52, 1.53], [14.545, 1.56], [14.585, 1.56], [14.61, 1.5], [15.25, 1.5], [15.275, 1.585], [15.3, 1.6], [15.34, 1.6], [15.37, 1.57], [15.72, 1.36], [15.75, 1.36], [15.78, 1.3]]; // prettier-ignore
// 正面从外往里走，背面从里往外走，绕出来的面才都朝外
const bodyGeometry = () => revolve([...PROFILE.toReversed(), ...PROFILE.map(([r, z]) => [r, -z])]);

let shapes; // 所有的钟共用同一套模型和图
// fades：这座钟要不要能一格一格凝出来（uBuilt）。只有开场那座要，片子里的钟是从水里升起来的
export function makeGate(shared, {fades = false} = {}) {
  shapes ??= {
    body: bodyGeometry(),
    teeth: wheelGeometry({r: 16.12, teeth: 240, spokes: 0, thick: 0.5, bore: 14.9, tooth: 0.2}), // 藏在表圈后面，只露一圈细齿
    dial: new RingGeometry(DIAL_IN, DIAL_OUT, 360, 1),
    iris: new CircleGeometry(RADIUS + 0.1, 180),
    dialMap: dialTexture(),
    scrollMap: scrollTexture(),
  };
  for (const name of ['body', 'teeth', 'dial', 'iris']) shapes[name].userData.shared = true;

  const own = {
    uBuilt: {value: 999}, // 拼到第几个钟点了，999 是早就拼好了
    uOpenAt: {value: -1}, // 几点开、几点关、最后入场、几点到
    uCloseAt: {value: -1},
    uLastEntry: {value: 99},
    uArrive: {value: 12},
    uReveal: {value: 0}, // 金线画出多少
    uHand: {value: 0}, // 指针露出多少
    uAperture: {value: 0}, // 光圈开了多少
    uTwist: {value: 0},
    uAlarm: {value: 0}, // 叶片缝里的红光
    uFlash: {value: 0},
    uTone: {value: new Color(GOLD)},
    uVeil: {value: 0},
    uDial: {value: shapes.dialMap},
    uScroll: {value: shapes.scrollMap},
  };
  const uniforms = {...shared, ...own};
  const [metal, face, blades] = [bezelMaterial(uniforms), faceMaterial(uniforms), irisMaterial(uniforms)];
  const [body, gear, iris] = [
    new Mesh(shapes.body, metal),
    new Mesh(shapes.teeth, metal),
    new Mesh(shapes.iris, blades),
  ];
  const [front, back] = [new Mesh(shapes.dial, face), new Mesh(shapes.dial, face)];
  front.position.z = 1.4;
  back.position.z = -1.4;
  back.rotation.y = Math.PI;
  // 叶片是实的，雾是透的：起了雾就不再占位，不然几乎看不见的雾也会把后面的河灯挡没了
  iris.onBeforeRender = () => (blades.depthWrite = own.uVeil.value < 0.5);
  const group = new Group();
  group.add(body, gear, front, back, iris);
  if (fades) group.children.forEach(seeThrough);
  return {group, uniforms: own, gear};
}

// 半透明的东西，前后几层会互相透出来，看着像玻璃模型。
// 所以每个零件先画一遍「只占位、不上色」的，再正式上色：这样只有最前面那一层看得见。
// 占位那遍带着 HOLDING，着色器看到它就不算颜色，省一半的活
function seeThrough(part) {
  part.material.transparent = true;
  const holder = part.material.clone();
  holder.uniforms = part.material.uniforms;
  holder.defines = {HOLDING: 1};
  holder.colorWrite = false;
  const shadow = new Mesh(part.geometry, holder);
  shadow.renderOrder = 2; // 碎银是 0，先画，钟凝出来以后就把它们盖住
  part.renderOrder = 3;
  part.add(shadow);
}
