// 柱廊的石头：洞石。冷的是天光，暖的是灯。灯藏在柱脚前面，只有进得去的那几站亮着，见 piazza.js。
import {DataTexture, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector3} from '../vendor/three.js';
import {BEAM} from './beam.js';
import {CHISEL, makeWords} from './chisel.js';
import {COMMON} from './glsl.js';

const WIDE = 128; // 一臂最多记几个柱间的灯
const [SILVER, ROSE] = [new Vector3(0.72, 0.86, 1.14), new Vector3(1.24, 0.93, 0.88)];

// lamp：黑场特写里那盏会走的灯，见 beam.js
export function makeTravertine(shared, lamp) {
  const lit = new DataTexture(new Uint8Array(WIDE * 2 * 4), WIDE, 2, RGBAFormat, UnsignedByteType);
  const own = {
    uLit: {value: lit}, // 每个柱间的灯多亮：红色那一格记暖的，绿色那一格记冷的。两行：左臂、右臂
    uGate: {value: 0.1}, // 两臂从多偏的地方开始
    uBay: {value: 0.1}, // 一个柱间多宽（弧度）
    uLine: {value: 60}, // 晨光滑到多高（米），这条线以上照得到
    uFirst: {value: 0}, // 晨光多强
    uKey: {value: new Vector3()}, // 天光什么颜色：夜里是银的，黄昏染一点晚霞
    uWords: {value: makeWords()}, // 圆盘上刻的那一圈字
  };
  const material = new ShaderMaterial({uniforms: {...shared, ...lamp, ...own}, vertexShader: VERTEX, fragmentShader: FRAGMENT}); // prettier-ignore

  // plan：柱子的布置。power、cold：一条半径一个数，它右手边那一间的灯多亮、冷光多亮；堵死的那几间靠冷光才看得见柱子
  function light({lines, bay, gate}, power, cold) {
    own.uGate.value = gate;
    own.uBay.value = bay;
    lit.image.data.fill(0);
    lines.forEach(({at, side}, n) => {
      const slot = Math.round((Math.abs(at + bay / 2) - gate) / bay - 0.5); // 从正前方往外数第几间
      const spot = (slot + (side < 0 ? 0 : WIDE)) * 4;
      if (slot >= 0 && slot < WIDE) lit.image.data.set([power[n] * 255, cold[n] * 255], spot);
    });
    lit.needsUpdate = true;
  }
  // line：晨光滑到多高；strong：多强
  function shine(line, strong) {
    own.uLine.value = line;
    own.uFirst.value = strong;
  }
  // dusk：黄昏还剩几成。人朝东飞，晚霞在背后，正好照在两臂朝里的这一面。world：外面的世界亮着几成，特写里是 0
  const blush = (dusk, world = 1) => own.uKey.value.lerpVectors(SILVER, ROSE, dusk).multiplyScalar(world);
  blush(0);
  return {material, light, shine, blush};
}

const VERTEX = `
    attribute vec2 aStone;
    varying vec3 vWorld, vN;
    varying vec2 vStone;
    void main() {
      vec4 p = vec4(position, 1.);
      vN = normal;
      vStone = aStone;
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      vec3 size = vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]),
        dot(instanceMatrix[2], instanceMatrix[2]));
      vN = normalize(mat3(instanceMatrix) * (normal / size));
      vStone.y += fract(instanceMatrix[3].x * .731 + instanceMatrix[3].z * .417) * 40.;
    #else
      p = modelMatrix * p;
    #endif
      vWorld = p.xyz;
      gl_Position = projectionMatrix * viewMatrix * p;
    }
  `;

const FRAGMENT = `
    ${COMMON}
    ${BEAM}
    uniform sampler2D uLit;
    uniform float uGate, uBay, uMirror, uLine, uFirst;
    uniform vec3 uKey;
    varying vec3 vWorld, vN;
    varying vec2 vStone; // 挡住了几成天光；是哪一块石头

    // 圆心那块圆盘上嵌的金线：一圈，和十六道朝外的细线
    float inlay(float r, float at) {
      float soft = max(fwidth(r), .012), ring = smoothstep(.05 + soft, .05, abs(r - 1.72));
      float turn = fract(at * 16. / 6.2831853) - .5;
      float ray = smoothstep(.03 + soft, .03, abs(turn) * r * .39) * step(.5, r) * step(r, 1.72);
      return max(ring, ray * .8);
    }
    ${CHISEL}
    // 一盏灯照到这一点有多亮。lift：光往上打得更远，像埋在地上的射灯
    float lamp(vec3 at, vec3 N, float lift) {
      vec3 L = at - vWorld;
      float d2 = dot(L, L);
      L /= sqrt(d2);
      return max(dot(N, L) * .92 + .08, 0.) * mix(1., .25 + 2.4 * max(-L.y, 0.), lift) / (d2 + 3.);
    }
    // 附近五个柱间的灯。每间两盏：柱脚前面一盏往上打，过道顶上一盏往下照
    vec3 lamps(vec3 N) {
      float at = atan(vWorld.x, -vWorld.z), side = at < 0. ? -1. : 1.,
        here = floor((abs(at) - uGate) / uBay);
      vec3 sum = vec3(0.);
      for (int j = -2; j <= 2; j++) {
        float k = here + float(j);
        if (k < 0. || k > ${WIDE - 1}.) continue;
        vec2 power = texelFetch(uLit, ivec2(int(k), side < 0. ? 0 : 1), 0).rg;
        if (power.r + power.g < .004) continue;
        float a = side * (uGate + (k + .5) * uBay);
        power *= smoothstep(1.9, .35, abs(at - a) / uBay); // 只照亮自己这一间，到隔壁就淡没了
        vec3 out_ = vec3(sin(a), 0., -cos(a));
        float foot = lamp(out_ * 57.7 + vec3(0., .9, 0.), N, 1.);
        sum += power.r * (vec3(1., .64, .30) * 26. * foot
          + vec3(1., .68, .36) * 10. * lamp(out_ * 69.8 + vec3(0., 9.4, 0.), N, 0.));
        // 冷光打在第一排后面：照见的是错出来挡路的那几根，不是两边的门柱
        sum += power.g * vec3(.50, .64, .95) * 6.5
          * (lamp(out_ * 62.2 + vec3(0., 3., 0.), N, 0.) + lamp(out_ * 62.2 + vec3(0., 9., 0.), N, 0.));
      }
      return sum;
    }
    // 洞石：一层一层沉积出来的，横着有深浅，近看有一串串细孔。一块一块垒起来，块和块的深浅不一样，接缝是一道细线
    vec3 stone(vec3 N) {
      float r = length(vWorld.xz), round_ = atan(vWorld.x, -vWorld.z) * r;
      bool column = vStone.y > 0. && vWorld.y > 1.2 && vWorld.y < 13.; // 柱身是一节一节的鼓石
      vec2 wall = abs(N.y) > .7 ? vec2(round_, r) : vec2(round_, vWorld.y);
      vec2 size = column ? vec2(1e3, 2.86) : vec2(2.3, 1e3), cell = (wall + vec2(0., vStone.y)) / size,
        id = floor(cell);
      vec2 edge = abs(fract(cell) - .5) * size;
      float pixel = max(length(fwidth(wall)), 1e-3);
      float gap = max(smoothstep(size.x * .5 - .012 - pixel, size.x * .5 - .012, edge.x),
        smoothstep(size.y * .5 - .012 - pixel, size.y * .5 - .012, edge.y)) * min(1., .03 / pixel);
      wall += id * 7.3 + vStone.y * vec2(3.7, 1.9);
      float cloud = noise(wall * vec2(.11, .16)) * .65 + noise(wall * vec2(.35, .5)) * .35;
      // 比一个像素还细的纹不画，不然远处会闪
      float bed = (noise(vec2(wall.x * .30, wall.y * 2.3)) - .5)
        + (noise(vec2(wall.x * .7, wall.y * 7.)) - .5) * .7 * smoothstep(.09, .03, pixel)
        + (noise(vec2(wall.x * 1.6, wall.y * 19.)) - .5) * .6 * smoothstep(.035, .012, pixel);
      float holes = smoothstep(.66, .80, noise(wall * vec2(4.5, 21.)))
        * smoothstep(.52, .70, noise(wall * vec2(.8, 2.6)));
      vec3 c = mix(vec3(.55, .505, .435), vec3(.68, .645, .575), cloud) * (1. + .17 * bed)
        * (.93 + .13 * hash(id + 3.1));
      holes *= smoothstep(.045, .018, pixel) * smoothstep(.0015, .005, pixel); // 凑得很近时，换成下面 carved 里真的凹进去的孔
      return c * (1. - .42 * holes) * (1. - .45 * gap);
    }
    void main() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
      vec3 N = normalize(gl_FrontFacing ? vN : -vN), d = vWorld - cameraPosition;
      float l = length(d), r = length(vWorld.xz);
      float open = clamp(vStone.x, 0., 1.); // 轮廓边上插值会冲过头，变成负的就是一个白点
      d /= l;
      // 贴着水的地方是湿的
      vec3 own = vStone.y < -.5 ? vec3(.34, .22, .10)
        : stone(N) * mix(.40, 1., smoothstep(-.1, .5, vWorld.y));
      bool disc = r < 4.;
      float gold = disc && vWorld.y > .25 ? max(inlay(r, atan(vWorld.x, vWorld.z)), words(vWorld.xz)) : 0.;
      // 圆盘是磨光的花岗岩，深色，金线和字亮在上面；底下两级再暗一点
      if (disc) {
        float grain = (noise(vWorld.xz * 210.) - .5) * smoothstep(.006, .002, fwidth(r));
        own = mix(vec3(.30, .285, .27) * (1. + .3 * grain) * mix(.62, 1., step(r, 2.21)),
          vec3(.95, .66, .26), gold);
      }
      vec3 silver = uKey, key = normalize(vec3(-.74, .46, .48));
      float roofed = smoothstep(60.5, 64., r) * step(vWorld.y, 14.4) * step(r, 90.); // 檐下，天光照不进来
      float sky = open * mix(1., .30, roofed);
      float shape = max(dot(N, key), 0.);
      float rim = max(dot(N, uMoonDir), 0.) * mix(1., .35, roofed);
      float above = max(smoothstep(15.9, 16.5, vWorld.y), step(100., r)); // 檐口以上，还有远处的方尖碑：灯照不到，只有月色
      // 天亮以后，朝着我们的这一面是背光的
      vec3 c = own * silver * sky * (.028 + .020 * N.y + .30 * shape * shape + .07 * shape)
        * (1. + .8 * above) * mix(1., .42, uFirst);
      c += own * uMoonlight * rim * .55 * open;
      c += own * lamps(N) * mix(.35, 1., open) * (1. - above);
      // 晨光。太阳在两臂中间，正对着人：照不到朝着我们的这一面，只给每根柱子朝着光的那一侧镀一道金边
      if (uFirst > 0.) {
        float side = vWorld.x < 0. ? -1. : 1., reach = smoothstep(uLine - 1.6, uLine + .5, vWorld.y);
        vec3 sun = normalize(vec3(-side * .44, .10, -.90));
        float edge = max(dot(N, sun) + .10, 0.) / 1.10;
        float polish = disc ? mix(.22, 1., gold) : 1.; // 圆盘的石头是深的，晨光里只亮金线和字
        c += own * vec3(1., .55, .20) * uFirst * reach * open * polish
          * (edge * edge * 16. + edge * 3. + grazing(N, -d, 4.) * 1.4);
        if (vStone.y < -.5) c += vec3(1., .62, .22) * uFirst * reach * 3.; // 方尖碑顶上的铜十字架，第一个亮
      }
      if (uBeamColor.r > 0.) {
        vec3 P = disc ? vWorld : vWorld + vStone.y * vec3(3.1, 1.9, 2.3);
        vec3 bare = disc ? own * mix(.58, 1.06, gold) : own * (1. - .5 * pores(P));
        c += beam(bare, disc ? mix(.46, .30, gold) : .55, vWorld, carved(N, P, disc && N.y > .5), -d);
      }
      gl_FragColor = vec4(withFog(c, l, d), 1.);
    }
  `;
