// 特效：领路的河灯、撞门的火花、没收录的站。
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from '../vendor/three.js';
import {streaks} from './crowd.js';
import {COMMON} from './glsl.js';

// 河灯：木托上一只纸糊的方灯，漂在水上。代表你，走在镜头前面
export function makeLantern(shared) {
  const material = new ShaderMaterial({
    uniforms: {...shared, uPower: {value: 0}, uSize: {value: 1}, uPhase: {value: 0}},
    transparent: true,
    premultipliedAlpha: true, // 灯身挡得住后面，光晕只往上加：两样在一个材质里画
    depthWrite: false,
    vertexShader: `
    uniform float uSize; // 放大几倍。远处的灯真按大小画就看不见了
    varying vec2 vP;
    void main() {
      vP = position.xy * 9.;
      vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.);
      p.xy += vP * uSize;
      gl_Position = projectionMatrix * p;
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform float uPower, uPhase; // uPhase：每盏灯的火苗各晃各的
    varying vec2 vP;
    float box(vec2 p, vec2 half_, float round_) { // 到圆角方框的距离，里面是负的
      vec2 q = abs(p) - half_ + round_;
      return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_;
    }
    float bar(float away, float half_, float soft) { // 一根木条盖住几成。细到不足一个像素也还在
      return clamp((half_ + soft * .5 - abs(away)) / soft, 0., 1.) * min(half_ * 2.6 / soft, 1.);
    }
    void main() {
      vec2 p = vP;
      p.x /= 1. + .10 * (p.y + .3); // 口大底小
      float soft = fwidth(vP.y);
      float paper = smoothstep(soft, -soft, box(p, vec2(.46, .58), .025));
      float raft = smoothstep(soft, -soft, box(vP + vec2(0., .70), vec2(.68, .055), .03));
      // 方灯朝我们转过来一点，看得见两面：左边窄的那面暗一些，中间的棱在 x = -.17
      float right = step(-.17, p.x), across = right > .5 ? (p.x + .17) / .63 : (-.17 - p.x) / .29;
      float frame = max(max(bar(p.x + .17, .016, soft), bar(abs(p.x) - .445, .018, soft)),
        bar(abs(p.y) - .555, .026, soft));
      float lattice = max(bar(abs(p.y) - .20, .006, soft), bar(across - .5, .010, soft / .5)); // 细棂
      // 火苗在纸后面：靠下的地方最亮，一直轻轻地晃。纸有纤维，厚薄不匀
      vec2 fire = vP - vec2(.05 + .02 * sin((uTime + uPhase) * 3.1), -.24
        + .02 * sin((uTime + uPhase) * 4.7));
      float flame = exp(-dot(fire, fire) * 5.5)
        * (.94 + .06 * sin((uTime + uPhase) * 7.3) * sin((uTime + uPhase) * 2.9));
      float fibre = .90 + .16 * noise(p * vec2(52., 13.)) + .10 * noise(p * 21. + 4.);
      vec3 lit = mix(vec3(.52, .135, .026), vec3(1.55, .92, .36), flame) * (.50 + 1.25 * flame) * fibre
        * mix(.66, 1., right);
      lit *= 1. - .30 * smoothstep(.15, .58, p.y); // 越往上离火苗越远
      lit = mix(lit, lit * .42, lattice * .8);
      lit = mix(lit, vec3(.030, .014, .006) + vec3(.16, .055, .012) * flame, frame);
      vec3 wood = vec3(.020, .013, .009) * (.6 + .4 * uPower)
        + vec3(.24, .10, .03) * smoothstep(-.665, -.645, vP.y) * exp(-vP.x * vP.x * 5.) * uPower;
      vec3 c = lit * paper * uPower + wood * raft * (1. - paper);
      float solid = clamp(paper + raft, 0., 1.) * smoothstep(0., .12, uPower);
      c += vec3(1., .50, .18) * exp(-length(vP - vec2(0., -.1)) * 1.5) * .13 * uPower
        * smoothstep(4.4, 2.6, length(vP));
      gl_FragColor = vec4(c, solid);
    }
  `,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return {mesh, uniforms: material.uniforms};
}

// 火花：每颗按抛物线飞，落到水面弹一下。画成顺着速度方向的细线
export function makeSparks(shared) {
  const material = sparkMaterial(shared);
  const mesh = new Mesh(streaks(420, 4242), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return {mesh, uniforms: material.uniforms};
}

function sparkMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {
      ...shared,
      uAge: {value: -1},
      uFrom: {value: new Vector3()},
      uTurn: {value: 0},
      uResolution: {value: 1.7},
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: `
    attribute vec4 aSeed;
    uniform float uAge, uTurn, uResolution, uMirror;
    uniform vec3 uFrom;
    varying float vHeat;
    varying vec2 vQ;
    vec3 fly(float t) {
      float a = aSeed.x * 6.2831853, r = pow(aSeed.y, .6), fast = 5. + 24. * pow(aSeed.z, 2.6);
      vec3 v = vec3(cos(a) * r * 1.1, sin(a) * r * .95 + .22, .35 + aSeed.w * .95) * fast;
      float drag = 1.5;
      float k = (1. - exp(-drag * t)) / drag;
      vec3 p = v * k + vec3(0., -11. * t * t * .5, 0.);
      float c = cos(uTurn), s = sin(uTurn);
      p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + uFrom;
      if (p.y < .08) p.y = .08 + abs(p.y - .08) * .28 * exp(-t);
      return p;
    }
    void main() {
      float life = .5 + aSeed.w * 2.3, t = uAge - aSeed.x * .05;
      vHeat = uAge < 0. || t < 0. || t > life ? 0. : 1. - t / life;
      vQ = position.xy;
      vec4 a = projectionMatrix * viewMatrix * vec4(fly(max(t - .034, 0.)), 1.),
        b = projectionMatrix * viewMatrix * vec4(fly(max(t, 0.)), 1.);
      vec2 d = (b.xy / b.w - a.xy / a.w) * vec2(uResolution, 1.);
      d = length(d) > 1e-5 ? normalize(d) : vec2(1., 0.);
      vec2 n = vec2(-d.y / uResolution, d.x);
      gl_Position = position.x < .5 ? a : b;
      gl_Position.xy += n * position.y * gl_Position.w * (.0006 + .0007 * aSeed.z);
      if (vHeat <= 0. || a.w < .5) gl_Position = vec4(2., 2., 2., 1.);
    }
  `,
    fragmentShader: `
    varying float vHeat;
    varying vec2 vQ;
    void main() {
      float h = vHeat * vHeat;
      vec3 c = mix(vec3(.9, .16, .03), vec3(1.5, 1.05, .62), smoothstep(.3, 1., vHeat));
      gl_FragColor = vec4(c * h * max(1. - abs(vQ.y), 0.) * (.25 + .75 * clamp(vQ.x, 0., 1.)) * 3.2, 1.);
    } // 细线抗锯齿时会取到边外的值，不夹住就是黑点
  `,
  });
}

// 没收录的站：没有钟，只有两圈淡淡的虚线浮在水上
let ghost;
export function makeGhost(shared) {
  ghost ??= {geometry: dashes(), material: ghostMaterial(shared)}; // 每一站都长一个样，共用一份
  ghost.geometry.userData.shared = ghost.material.userData.shared = true;
  return new Points(ghost.geometry, ghost.material);
}

function dashes() {
  const position = [];
  for (let i = 0; i < 72; i++) {
    if (i % 3 === 2) continue; // 每三段空一段
    for (let k = 0; k < 7; k++) {
      const angle = ((i + k / 7) / 72) * Math.PI * 2;
      for (const r of [11, 15.4]) position.push(Math.cos(angle) * r, Math.sin(angle) * r, 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  return geometry;
}

function ghostMaterial(shared) {
  return new ShaderMaterial({
    uniforms: {...shared},
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
    uniform float uScale;
    varying float vY;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vY = w.y;
      vec4 p = viewMatrix * w;
      gl_Position = projectionMatrix * p;
      gl_PointSize = clamp(uScale * .19 / -p.z, 1.2, 12.);
    }
  `,
    fragmentShader: `
    ${COMMON}
    varying float vY;
    void main() {
      if (vY < 0.) discard;
      float r = length(gl_PointCoord * 2. - 1.);
      gl_FragColor = vec4(vec3(.86, .84, .78) * exp(-r * r * 3.) * (.42 - .08 * uNight), 1.);
    }
  `,
  });
}
