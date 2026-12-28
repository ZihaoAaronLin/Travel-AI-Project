// 天空：渐变、云、太阳、月亮。云走多快跟着片子里的时间走，夜里快进时就会飞起来。
import {BackSide, Mesh, ShaderMaterial, SphereGeometry} from '../vendor/three.js';
import {COMMON} from './glsl.js';

export function makeSky(shared) {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      ...shared,
      uCloudLit: {value: null},
      uCloudDark: {value: null},
      uClock: {value: 0},
      uCover: {value: 0.5},
      uDim: {value: 1}, // 整片天再调暗多少
      uBand: {value: 1}, // 银河那一带的微光留几成。灯火通明的城里看不见银河
      uTwin: {value: 1}, // 水里那轮月亮多亮
    },
    vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = position;
      vec4 p = modelViewMatrix * vec4(position, 0.);
      gl_Position = (projectionMatrix * vec4(p.xyz, 1.)).xyww;
    }
  `,
    fragmentShader: `
    ${COMMON}
    varying vec3 vDir;
    uniform vec3 uCloudLit, uCloudDark;
    uniform float uClock, uCover, uDim, uBand, uTwin, uMirror, uPhase, uGaze;
    float density(vec2 p) {
      return smoothstep(1. - uCover, 1.12 - uCover * .35, fbm(p) + .32 * fbm(p * 3.1 + 7.) - .1);
    }
    // 一座环形山和它四面溅开的亮纹。at 在哪，far 纹路能伸多远，bright 多亮
    float rays(vec2 m, vec2 at, float far, float bright) {
      vec2 q = m - at;
      float l = length(q), way = atan(q.x, q.y);
      float streak = smoothstep(.50, .85, noise(vec2(way * 4.2 + at.x * 31., l * 1.6)) * .72
        + noise(vec2(way * 13., l * 5.)) * .36);
      return bright * (streak * exp(-l / far * 2.6) * smoothstep(0., .05, l) * .8
        + smoothstep(.055, .02, l));
    }
    // 抬头看天时才有的细星和银河。q 是离月亮往右、往上多远（弧度）；月亮越亮，越看不见
    vec3 heavens(vec2 q, float away) {
      vec3 sum = vec3(0.);
      for (int k = 0; k < 3; k++) {
        float many = 46. * exp2(float(k) * .8);
        vec2 p = q * many + float(k) * 17., cell = floor(p);
        vec4 dice = vec4(hash(cell + 1.), hash(cell + 2.7), hash(cell + 5.3), hash(cell + 8.1));
        float d = length(p - cell - .15 - .7 * dice.xy), soft = max(fwidth(p.x), .02);
        float bright = pow(dice.z, 7.) * (.75 + .25 * sin(uTime * (.6 + 2. * dice.w) + dice.x * 40.));
        sum += mix(vec3(.70, .82, 1.15), vec3(1.1, .92, .74), step(.86, dice.w)) * bright
          * smoothstep(soft * 1.5, 0., d);
      }
      float across = q.y * .82 - q.x * .57 + .10 * (fbm(q * 3.1 + 4.) - .5); // 银河斜着挂过去，当中有暗缝
      float river = exp(-across * across * 60.) * smoothstep(.26, .80, fbm(q * 5.2 + 9.))
        * (.45 + 1.1 * fbm(q * 19. + 3.));
      river *= 1. - .7 * exp(-pow((across + .05 * (fbm(q * 7. + 31.) - .5)) * 26., 2.));
      // 有字的地方星星让开：那圈日子，和月亮底下那几行
      float words = smoothstep(.108, .114, away) * smoothstep(.147, .140, away)
        + smoothstep(.052, .044, abs(q.x)) * smoothstep(-.040, -.046, q.y) * smoothstep(-.108, -.102, q.y);
      sum *= 1. - .92 * min(words, 1.);
      sum += vec3(.040, .052, .094) * river;
      return sum * smoothstep(.0345, .10, away);
    }
    // 大大小小的环形山，这一点往哪边斜、斜多少。平时光从正面照，看不出来；斜着照，坑边才一亮一暗
    vec2 pits(vec2 m) {
      vec2 slope = vec2(0.);
      for (int k = 0; k < 3; k++) {
        float many = 3.2 * exp2(float(k) * 1.15);
        vec2 p = m * many + float(k) * 7.3, cell = floor(p);
        for (int i = 0; i < 9; i++) {
          vec2 c = cell + vec2(i % 3, i / 3) - 1.;
          float dice = hash(c + 5.), big = .16 + .30 * dice * dice;
          vec2 away = p - c - .2 - .6 * vec2(hash(c + 1.), hash(c + 9.));
          float d = length(away) / big; // 0 是坑底，1 是坑沿
          float wall = smoothstep(.35, .85, d) * smoothstep(1.02, .92, d)
            - .45 * smoothstep(.95, 1.05, d) * smoothstep(1.7, 1.05, d);
          slope += normalize(away + 1e-4) * wall * step(.35, hash(c + 3.)) * mix(1., .55, float(k) * .5);
        }
      }
      return slope;
    }
    // 一轮满月。月面上深色的是月海，位置照着真的月亮摆：xy 在哪，zw 横竖各多大
    vec3 moon(vec3 c, vec3 d) {
      float glow = dot(uMoonlight, vec3(.333)) * mix(1., uTwin, uMirror);
      if (glow < .001 || dot(d, uMoonDir) < .5) return c;
      vec3 X = normalize(cross(uMoonDir, vec3(0., 1., 0.))), Y = cross(X, uMoonDir);
      vec2 m = vec2(dot(d, X), dot(d, Y)) / .034;
      float r = length(m);
      float turn = uPhase * 6.2831853; // 从新月起转了多少
      // 越圆，晕越亮
      c += uMoonlight * (exp(-max(r - 1., 0.) * .75) * .085 + exp(-max(r - 1., 0.) * .16) * .034)
        * smoothstep(.9, 1.05, r) * mix(.25, 1., .5 - .5 * cos(turn));
      if (r > 1.02) return c;
      vec4 seas[9];
      seas[0] = vec4(-.27, .47, .33, .29);
      seas[1] = vec4(.24, .43, .20, .18);
      seas[2] = vec4(.42, .14, .25, .19);
      seas[3] = vec4(.75, .29, .10, .13);
      seas[4] = vec4(.62, -.10, .15, .20);
      seas[5] = vec4(.41, -.23, .10, .10);
      seas[6] = vec4(-.60, .12, .27, .42);
      seas[7] = vec4(-.55, -.38, .12, .11);
      seas[8] = vec4(-.20, -.31, .22, .17);
      vec2 rough = m + (vec2(fbm(m * 3.1), fbm(m * 3.1 + 9.)) - .5) * .24
        + (vec2(fbm(m * 13.), fbm(m * 13. + 5.)) - .5) * .07;
      float dark = 0.;
      for (int i = 0; i < 9; i++) dark = max(dark,
        smoothstep(1.30, .62, length((rough - seas[i].xy) / seas[i].zw)));
      dark *= .78 + .55 * (fbm(m * 5.5 + 3.) - .4); // 月海里头也有深有浅
      float high = fbm(m * 9.) - .5, grit = fbm(m * 26.) - .5; // 高地坑坑洼洼
      float face = (1. - .62 * dark) * (.84 + (.46 * high + .34 * grit) * (1. - .55 * dark))
        * (1. - .22 * r * r * r);
      // 几座年轻的环形山：砸出来的碎石溅成一道道亮纹。最亮的是南边的第谷，它的纹路能拉过半个月面
      face += rays(m, vec2(-.07, -.66), 1.15, .20) + rays(m, vec2(-.33, .17), .34, .15)
        + rays(m, vec2(-.61, .14), .24, .12) + rays(m, vec2(-.67, .40), .14, .16);
      vec3 stone = mix(vec3(1.10, 1.05, .95), vec3(.96, 1.00, 1.04), dark); // 月海偏冷，高地偏暖
      // 太阳只照到半边，越靠近明暗交界光越斜，环形山的影子越长；暗的那半边借一点地球的反光
      vec3 N = vec3(m, sqrt(max(1. - r * r, 0.))), toSun = vec3(sin(turn), 0., -cos(turn));
      float full = smoothstep(.985, 1., toSun.z), day = 1.; // 满月是正着照的，没有影子
      if (full < 1.) {
        float sun = dot(N, toSun), rough_ = dot(pits(m), toSun.xy) * .30 * (1. - .6 * dark)
          + (high + grit) * .05;
        day = mix(smoothstep(-.02, .10, sun + rough_ * .35)
          * pow(clamp(sun * 1.6 + rough_ + .06, 0., 1.), .62), 1., full);
      }
      vec3 bright = stone * pow(max(face, 0.), 1.35) * .98, earth = bright * vec3(.018, .024, .038);
      vec3 lit = mix(earth, bright, day) * glow + c * (1. - glow); // 刚升起来的时候淡，透着天色
      float edge = max(fwidth(r), .004);
      return mix(c, lit, smoothstep(1. + edge, 1. - edge, r));
    }
    void main() {
      vec3 d = normalize(vDir);
      vec3 c = skyColor(d);
      float up = max(d.y, 0.);
      // 银河那一带的微光，有月亮的时候看不见。星星本身会流动，在 stars.js
      if (uNight > .3) {
        float band = pow(max(1. - abs(dot(d, normalize(vec3(.75, -.35, -.55)))) * 1.7, 0.), 3.);
        c += (1. - .92 * uMoonlight.b) * band * (fbm(d.xy * 7. + uClock * .02) * .9 + .2)
          * vec3(.05, .075, .15) * smoothstep(.3, 1., uNight) * smoothstep(.0, .3, up) * uBand;
      }
      if (uGaze > 0. && uMirror < .5) {
        vec3 X = normalize(cross(uMoonDir, vec3(0., 1., 0.))), Y = cross(X, uMoonDir);
        vec2 q = vec2(dot(d, X), dot(d, Y));
        float lit = .5 - .5 * cos(uPhase * 6.2831853); // 月亮亮了几成
        c += heavens(q, length(q)) * uGaze * mix(1., .22, lit);
      }
      c = moon(c, d);
      // 太阳
      float s = max(dot(d, uSunDir), 0.);
      c += uSun * (smoothstep(.99962, .99984, s) * 4.5 + pow(s, 1100.) * .7)
        * smoothstep(-.04, .02, uSunDir.y);
      // 云：一层，朝太阳那边再采一次样，分出亮面和暗面
      if (d.y > .008) {
        vec2 p = d.xz / (d.y + .16) * 1.15 + vec2(uClock * .22, uClock * .07);
        float k = density(p);
        float lit = clamp(1. - density(p + normalize(uSunDir.xz + 1e-4) * .22) * .8 + pow(s, 6.) * .5, 0.,
          1.);
        vec3 cloud = mix(uCloudDark, uCloudLit, lit) * (1. + pow(s, 8.) * .8 * (1. - uNight));
        // 月亮把经过的云照透
        cloud += uMoonlight * (.05 * pow(max(dot(d, uMoonDir), 0.), 12.)
          + .16 * pow(max(dot(d, uMoonDir), 0.), 220.));
        // 遮得住月亮，但只是薄薄一层
        float veil = 1. - .55 * smoothstep(.992, .9995, dot(d, uMoonDir)) * step(.001, uMoonlight.r);
        c = mix(c, cloud, k * smoothstep(.008, .16, d.y) * .86 * veil);
      }
      c = withMist(c, 2600., d); // 水光接天：天边和江雾连成一片
      gl_FragColor = vec4(c * uDim, 1.);
    }
  `,
  });
  const mesh = new Mesh(new SphereGeometry(1, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
