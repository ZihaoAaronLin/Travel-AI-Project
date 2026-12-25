// 天空：渐变、云、太阳、银河的光源。云走多快跟着片子里的时间走，夜里快进时就会飞起来。
import {BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector4} from '../vendor/three.js';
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
      uShaft: {value: new Vector4(0, 1, 0, 0)},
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
    uniform vec4 uShaft;
    float density(vec2 p) {
      return smoothstep(1. - uCover, 1.12 - uCover * .35, fbm(p) + .32 * fbm(p * 3.1 + 7.) - .1);
    }
    void main() {
      vec3 d = normalize(vDir);
      vec3 c = skyColor(d);
      float up = max(d.y, 0.);
      // 银河那一带底下的微光。星星本身会流动，在 stars.js
      if (uNight > .3) {
        float band = pow(max(1. - abs(dot(d, normalize(vec3(.75, -.35, -.55)))) * 1.7, 0.), 3.);
        c += band * (fbm(d.xy * 7. + uClock * .02) * .9 + .2) * vec3(.05, .075, .15)
          * smoothstep(.3, 1., uNight) * smoothstep(.0, .3, up);
      }
      // 光源：银河泻下来的地方，往外散几道光柱
      if (uShaft.w > .001) {
        float k = max(dot(d, uShaft.xyz), 0.);
        vec3 side = normalize(cross(uShaft.xyz, vec3(0., 1., .2))), upv = cross(side, uShaft.xyz);
        float a = atan(dot(d, side), dot(d, upv));
        float rays = .55 + .45 * fbm(vec2(a * 3.2, uTime * .05)) + .25 * noise(vec2(a * 11., uTime * .09));
        c += uShaft.w * (vec3(.050, .092, .175) * pow(k, 5.) * rays
          + vec3(.12, .19, .31) * pow(k, 26.) * (.5 + .5 * rays) + vec3(.50, .66, .92) * pow(k, 190.) * .8
          + vec3(.92, 1.04, 1.24) * pow(k, 1400.) * 1.5);
      }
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
        c = mix(c, cloud, k * smoothstep(.008, .16, d.y) * .86);
      }
      gl_FragColor = vec4(c * uDim, 1.);
    }
  `,
  });
  const mesh = new Mesh(new SphereGeometry(1, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
