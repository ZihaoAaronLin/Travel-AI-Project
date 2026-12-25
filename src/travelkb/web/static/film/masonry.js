// 砌房子的工具：往一个大模型里不停加方块、圆柱、尖顶，最后一次画完。
// 每个顶点多带两样东西：墙面坐标（米，画窗户用）和材质编号。
import {BufferAttribute, BufferGeometry, ShaderMaterial} from '../vendor/three.js';
import {COMMON} from './glsl.js';

export const STONE = 0,
  ROOF = 1,
  GOTHIC = 2,
  IRON = 3,
  COPPER = 4,
  PLAIN = 5; // 普通窗、屋顶、尖拱窗、铁、铜绿、没窗的石头

export class Masonry {
  constructor() {
    this.position = [];
    this.normal = [];
    this.wall = [];
  }

  quad(a, b, c, d, kind, u = 0, v = 0) {
    // 逆时针四个点；a 到 b 是水平方向
    const flat = a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; // 圆锥的尖：a 和 b 是同一点，改用上面那条边
    const e = flat ? [c[0] - d[0], c[1] - d[1], c[2] - d[2]] : [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      l = Math.hypot(...n) || 1;
    const w = Math.hypot(...e),
      h = Math.hypot(...f);
    for (const [p, x, y] of [
      [a, 0, 0],
      [b, w, 0],
      [c, w, h],
      [a, 0, 0],
      [c, w, h],
      [d, 0, h],
    ]) {
      this.position.push(...p);
      this.normal.push(n[0] / l, n[1] / l, n[2] / l);
      this.wall.push(u + x, v + y, kind);
    }
    return this;
  }
  tri(a, b, c, kind) {
    return this.quad(a, b, c, c, kind);
  }

  box(x, y, z, w, h, d, kind = STONE, top = PLAIN) {
    // x、z 是中心，y 是底
    const X = w / 2,
      Z = d / 2,
      p = (i, j, k) => [x + i * X, y + j * h, z + k * Z];
    this.quad(p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), kind);
    this.quad(p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), kind);
    this.quad(p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), kind);
    this.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), kind);
    return this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), top);
  }
  hip(x, y, z, w, h, d, inset = 0.5, kind = ROOF) {
    // 四坡屋顶；inset 是两头往里收多少（相对进深的一半）
    const X = w / 2,
      Z = d / 2,
      r = Math.max(X - Z * inset, 0),
      a = [x - X, y, z + Z],
      b = [x + X, y, z + Z],
      c = [x + X, y, z - Z],
      e = [x - X, y, z - Z],
      l = [x - r, y + h, z],
      m = [x + r, y + h, z];
    return this.quad(a, b, m, l, kind).quad(c, e, l, m, kind).tri(b, c, m, kind).tri(e, a, l, kind);
  }
  prism(x, y, z, r0, r1, h, sides, kind = STONE, turn = 0) {
    // 棱柱、棱台、棱锥
    for (let i = 0; i < sides; i++) {
      const a = ((i + turn) / sides) * Math.PI * 2,
        b = ((i + 1 + turn) / sides) * Math.PI * 2;
      const p = (t, r, hh) => [x + Math.cos(t) * r, y + hh, z - Math.sin(t) * r];
      this.quad(p(a, r0, 0), p(b, r0, 0), p(b, r1, h), p(a, r1, h), kind);
    }
    return this;
  }
  lathe(x, y, z, profile, sides, kind) {
    for (let i = 0; i + 1 < profile.length; i++)
      this.prism(
        x,
        y + profile[i][1],
        z,
        profile[i][0],
        profile[i + 1][0],
        profile[i + 1][1] - profile[i][1],
        sides,
        kind,
      );
    return this;
  }
  spire(x, y, z, r, body, tip, sides = 8, kind = STONE, top = ROOF) {
    return this.prism(x, y, z, r, r, body, sides, kind).prism(x, y + body, z, r * 1.25, 0, tip, sides, top);
  }
  pinnacle(x, y, z, r, h) {
    return this.prism(x, y, z, r, r * 0.9, h * 0.4, 4, PLAIN, 0.5).prism(
      x,
      y + h * 0.4,
      z,
      r * 1.2,
      0,
      h * 0.6,
      4,
      PLAIN,
      0.5,
    );
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('aWall', new BufferAttribute(new Float32Array(this.wall), 3));
    g.computeBoundingSphere();
    return g;
  }
}

// 石头的材质。白天吃阳光；入夜底下的射灯亮起来，窗户一扇一扇亮
// snow：多高以上积雪（米），只有山用得着
export function stoneMaterial(shared, {glow = 1, tone = [0.62, 0.56, 0.48], snow = 1e6} = {}) {
  return new ShaderMaterial({
    uniforms: {...shared, uGlowAmount: {value: glow}, uStone: {value: tone}, uSnow: {value: snow}},
    vertexShader: `
    attribute vec3 aWall;
    varying vec3 vWorld, vN, vWall;
    varying float vSeed, vBase;
    void main() {
      mat4 m = modelMatrix;
      vWall = aWall;
      vSeed = 0.;
    #ifdef USE_INSTANCING
      m = modelMatrix * instanceMatrix;
      vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
      vWall.xy *= vec2(length(abs(normal.x) > .5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz),
        length(instanceMatrix[1].xyz));
    #endif
      vec4 w = m * vec4(position, 1.);
      vWorld = w.xyz;
      vN = normalize(mat3(m) * normal);
      vBase = m[3].y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform float uMirror, uGlowAmount, uSnow;
    uniform vec3 uStone;
    varying vec3 vWorld, vN, vWall;
    varying float vSeed, vBase;
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      vec3 N = normalize(vN);
      if (!gl_FrontFacing) N = -N;
      float kind = floor(vWall.z + .5), height = vWorld.y - vBase;
      vec3 base = uStone * (.82 + .3 * noise(vWorld.xz * .4 + vWorld.y * .3))
        * mix(vec3(1.), vec3(.92 + .2 * hash1(vSeed * 9.), .95, .9 + .14 * hash1(vSeed * 5.)),
        step(.0001, vSeed));
      vec3 roof = mix(vec3(.20, .105, .075), vec3(.13, .14, .16), step(.6, vSeed));
      if (kind == 1.) base = roof * (.8 + .4 * noise(vWall.xy * vec2(1.4, 3.)));
      if (kind == 3.) base = vec3(.10, .11, .12);
      if (kind == 4.) base = vec3(.19, .36, .31);
      base = mix(base, vec3(.80, .85, .92),
        smoothstep(uSnow - 30., uSnow + 45., vWorld.y + 50. * (noise(vWorld.xz * .03) - .5))
        * smoothstep(.25, .6, N.y));
      float sun = max(dot(N, uKeyDir), 0.);
      vec3 c = base * (uAmbient * (.72 + .28 * N.y) + uSun * sun * (.85 - .45 * uNight));
      // 窗
      float lit = 0., pane = 0.;
      if (kind == 0. || kind == 2.) {
        vec2 cell = kind == 2. ? vec2(4., 9.5) : vec2(3.1, 3.7), g = vWall.xy / cell, id = floor(g),
          f = fract(g) - vec2(.5, .46);
        vec2 q = abs(f) * cell;
        if (kind == 2.) {
          float w = 1.05 * smoothstep(3.6, 1.6, f.y * cell.y);
          pane = step(q.x, w) * step(-3.6, f.y * cell.y) * step(.12, abs(f.x * cell.x));
        } else pane = step(q.x, .62) * step(q.y, 1.05);
        float r = hash(id + vSeed * 91. + floor(vWorld.xz * .02));
        lit = step(kind == 2. ? .12 : .56, r) * smoothstep(r * .5, r * .5 + .3, uNight);
        c = mix(c, uZenith * .25 + .01, pane * .75);
        c += pane * lit * vec3(1.2, .72, .34) * (.55 + .7 * hash(id + 7.)) ;
      }
      // 射灯从墙脚往上打
      float beam = exp(-max(height, 0.) * .021)
        * (.55 + .45 * smoothstep(1.4, .2, abs(fract(vWall.x / 8.) - .5) * 4.));
      c += base * vec3(1.75, 1.08, .52) * uGlowAmount * smoothstep(.35, .95, uNight) * beam
        * (.35 + .65 * (1. - abs(N.y))) * (kind == 1. ? .28 : 1.);
      // 铁塔夜里整座亮着，零零碎碎地闪
      if (kind == 3.) c += vec3(1.3, .80, .40) * smoothstep(.35, .95, uNight)
        * (.34 + .5 * noise(vWorld.xy * .3)) * uGlowAmount * .5
        + vec3(1.6, 1.5, 1.3) * smoothstep(.6, 1., uNight)
        * step(.992, hash(floor(vWorld.xy * .4) + floor(uTime * 7.)));
      vec3 L = uCometPos - vWorld;
      c += base * uCometCol * 10. / (dot(L, L) * .02 + 20.);
      vec3 d = vWorld - cameraPosition;
      float l = length(d);
      gl_FragColor = vec4(withFog(c, l, d / l), 1.);
    }
  `,
  });
}
