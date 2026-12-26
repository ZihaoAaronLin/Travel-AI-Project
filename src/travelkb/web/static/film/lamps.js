// 屋里的灯。灯帘亮成什么颜色，就在它的位置上摆几盏同样颜色的点光源，照亮地面、石墙和雾。
// 所有东西问的是同一组灯，所以光一往下流，整间屋子跟着变。
import {Color, Vector3, Vector4} from '../vendor/three.js';

export const LAMPS = 8; // 点光源：灯帘上五盏，地上三盏
export const THREADS = 264; // 灯帘上多少根玻璃丝
export const COLUMN = {radius: 1.15, top: 5.5, foot: 0.75}; // 灯帘：半径、顶有多高、末端离地多高
// 光往下走多远落到地上；落地的地方离中心多远
export const FLOOR_AT = COLUMN.top;
export const FLOOR_FROM = COLUMN.radius;
export const WINDOW = {y: 4.75, z: -9.45, r: 4.15}; // 背后那面钟：圆心多高、在哪、多大

export function makeLamps() {
  const list = (n, make) => ({value: Array.from({length: n}, make)});
  return {
    uLampPos: list(LAMPS, () => new Vector3(0, -99, 0)),
    uLampCol: list(LAMPS, () => new Color(0, 0, 0)),
    uTape: {value: null}, // 灯帘上放的胶片，见 tape.js
    uHead: {value: 0}, // 胶片放到第几米
    uFace: {value: null}, // 背后那面钟：哪里是挡光的铁件，见 tower.js
    uArc: {value: new Vector4(-1, -1, 99, 0)}, // 地上的金弧：几点开、几点关、最后入场、画出多少
  };
}

export const LIGHT = /* glsl */ `
    uniform vec3 uLampPos[${LAMPS}], uLampCol[${LAMPS}];
    uniform sampler2D uTape;
    uniform float uHead;
    uniform sampler2D uFace;
    uniform vec4 uArc;

    const vec3 MOON = vec3(-.1467, -.3667, .9187); // 月光往哪儿照：斜着往下，朝屋里来

    // 灯帘上某一点现在多亮：theta 是绕到哪一面（0 到 1，正对镜头是 0），s 是离铜轮多远（米）
    vec3 tape(float theta, float s, float lod) {
      vec3 c = textureLod(uTape, vec2(theta + .5, (uHead - s) / 36.), lod).rgb;
      return c * c * (1.1 + 3.4 * c * c);
    }
    // 地上离中心 r 米的地方，光是走了多远流到的
    float alongFloor(float r) {
      return ${FLOOR_AT.toFixed(3)} + r - ${FLOOR_FROM.toFixed(3)};
    }
    // 月光穿过背后那面钟照进来：从 P 倒着找回去，看它穿过了玻璃还是铁件
    vec3 moonlight(vec3 P, float lod) {
      float t = (P.z - (${WINDOW.z.toFixed(2)})) / MOON.z;
      vec2 q = ((P - MOON * t).xy - vec2(0., ${WINDOW.y.toFixed(2)})) / ${WINDOW.r.toFixed(2)};
      float r = length(q);
      if (r > 1. || t < 0.) return vec3(0.);
      return vec3(.58, .72, 1.) * (1. - textureLod(uFace, q * .5 + .5, lod).r) * smoothstep(1., .96, r);
    }
    // 地上的点对着几点：正对镜头是中午，往右是下午
    float hourAt(vec2 p) {
      return 12. + atan(p.x, p.y) / 6.2831853 * 24.;
    }
    // 开放时段的金弧亮不亮：1 亮，斜纹那段（过了最后入场）单独给
    float arcAt(float hour) {
      if (uArc.x < 0.) return 0.;
      float till = mix(uArc.x, uArc.y, uArc.w);
      return smoothstep(uArc.x - .03, uArc.x + .03, hour) * smoothstep(till + .03, till - .03, hour);
    }
    // 屋里别的光：头顶一道长长的天窗，远处两块柔光板，墙脚一圈暖色。金属靠反射它们才有质感
    vec3 room(vec3 R, float rough) {
      float soft = .02 + rough * .55;
      float skylight = smoothstep(.16 + soft, .05, abs(R.x + .30 + R.z * .12)) * smoothstep(.15, .55, R.y);
      float board = smoothstep(.20 + soft, .06,
        length(vec2(atan(R.x, R.z) - 1.05, R.y - .28) * vec2(1., 1.6)));
      // 左前方一大块暖的柔光
      float left = smoothstep(.75 + soft, .0,
        length(vec2(atan(R.x, R.z) + .95, R.y - .10) * vec2(.8, 1.3)));
      float warm = exp(-pow((R.y + .02) * 7., 2.)) * smoothstep(.2, -.6, R.z);
      return (vec3(.16, .19, .25) * skylight + vec3(.20, .23, .30) * board
        + vec3(.95, .76, .52) * left) / (1. + rough * 3.) + vec3(.08, .042, .018) * warm
        + vec3(.005, .006, .009);
    }
    // 一处表面受到的光：漫反射加高光
    vec3 lit(vec3 P, vec3 N, vec3 V, vec3 albedo, float rough, float metalness) {
      vec3 diffuse = vec3(0.), shine = vec3(0.);
      float a = max(rough * rough, .004), a2 = a * a, nv = max(dot(N, V), .06);
      vec3 F0 = mix(vec3(.04), albedo, metalness);
      for (int i = 0; i < ${LAMPS}; i++) {
        vec3 L = uLampPos[i] - P;
        float d2 = dot(L, L), d = sqrt(d2);
        L /= d;
        float nl = max(dot(N, L), 0.);
        vec3 E = uLampCol[i] * nl / (d2 + .45);
        vec3 H = normalize(L + V);
        float nh = max(dot(N, H), 0.), wide = a2 + .06 / (d2 + 1.); // 灯本身有大小，高光要宽一点
        float D = wide / (3.14159 * pow(nh * nh * (wide - 1.) + 1., 2.));
        vec3 F = F0 + (1. - F0) * grazing(H, V, 5.);
        diffuse += E;
        shine += E * min(D, 40.) * F * .25 / nv;
      }
      // 月光是平行的，不随远近变暗
      vec3 moon = moonlight(P, 2.) * max(dot(N, -MOON), 0.) * .62;
      float nm = max(dot(N, normalize(V - MOON)), 0.);
      shine += moon * F0 * pow(nm, 2. / a2) * .5;
      return albedo * (1. - metalness) * (diffuse * .3183 + moon) + shine;
    }
  `;
