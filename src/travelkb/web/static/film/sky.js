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
    uniform float uClock, uCover, uDim;
    float density(vec2 p) {
      return smoothstep(1. - uCover, 1.12 - uCover * .35, fbm(p) + .32 * fbm(p * 3.1 + 7.) - .1);
    }
    // 一轮满月。月面上深色的是月海，位置照着真的月亮摆：xy 在哪，zw 横竖各多大
    vec3 moon(vec3 c, vec3 d) {
      float glow = dot(uMoonlight, vec3(.333));
      if (glow < .001 || dot(d, uMoonDir) < .5) return c;
      vec3 X = normalize(cross(uMoonDir, vec3(0., 1., 0.))), Y = cross(X, uMoonDir);
      vec2 m = vec2(dot(d, X), dot(d, Y)) / .034;
      float r = length(m);
      c += uMoonlight * (exp(-max(r - 1., 0.) * .75) * .085 + exp(-max(r - 1., 0.) * .16) * .034)
        * smoothstep(.9, 1.05, r);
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
      vec2 rough = m + (vec2(fbm(m * 3.1), fbm(m * 3.1 + 9.)) - .5) * .22;
      float dark = 0.;
      for (int i = 0; i < 9; i++) dark = max(dark,
        smoothstep(1.45, .45, length((rough - seas[i].xy) / seas[i].zw)));
      float face = (1. - .42 * dark) * (.90 + .22 * (fbm(m * 7.) - .5)) * (1. - .22 * r * r);
      face += .10 * smoothstep(.16, .02, length(m - vec2(-.07, -.66))); // 第谷环形山，月面上最亮的一点
      vec3 lit = vec3(1.10, 1.05, .95) * face * glow * 1.5 + c * (1. - glow); // 刚升起来的时候淡，透着天色
      return mix(c, lit, smoothstep(1.02, .97, r));
    }
    void main() {
      vec3 d = normalize(vDir);
      vec3 c = skyColor(d);
      float up = max(d.y, 0.);
      // 银河那一带的微光，有月亮的时候看不见。星星本身会流动，在 stars.js
      if (uNight > .3) {
        float band = pow(max(1. - abs(dot(d, normalize(vec3(.75, -.35, -.55)))) * 1.7, 0.), 3.);
        c += (1. - .92 * uMoonlight.b) * band * (fbm(d.xy * 7. + uClock * .02) * .9 + .2)
          * vec3(.05, .075, .15) * smoothstep(.3, 1., uNight) * smoothstep(.0, .3, up);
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
