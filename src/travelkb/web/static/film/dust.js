// 空气里的浮尘。平时看不见，光照到才亮；离镜头近的几粒是虚的，像镜头前飘过的光斑。
import {AdditiveBlending, ShaderMaterial} from '../vendor/three.js';
import {dots} from './crowd.js';
import {COMMON} from './glsl.js';
import {LAMPS, LIGHT} from './lamps.js';

export function makeDust(shared) {
  const material = new ShaderMaterial({
    uniforms: {...shared},
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    ${LIGHT}
    attribute vec4 aSeed;
    uniform float uScale, uMirror;
    varying vec3 vColor;
    varying float vSoft;
    void main() {
      vec3 p = vec3((aSeed.x - .5) * 17., aSeed.y * 6.2, (aSeed.z - .42) * 17.);
      p.x += .5 * sin(uTime * .11 + aSeed.w * 40.) + .2 * sin(uTime * .31 + aSeed.y * 30.);
      p.y = mod(p.y + uTime * (.015 + .03 * aSeed.w) + .2 * sin(uTime * .23 + aSeed.x * 50.), 6.2);
      p.z += .5 * cos(uTime * .13 + aSeed.w * 23.);
      vec3 light = vec3(.004, .005, .008);
      for (int i = 0; i < ${LAMPS}; i++) {
        vec3 d = uLampPos[i] - p;
        light += uLampCol[i] / (dot(d, d) + 1.2);
      }
      light += moonlight(p, 3.) * .10;
      vec4 v = viewMatrix * vec4(p, 1.);
      float depth = max(-v.z, .1);
      vSoft = smoothstep(5., 1.6, depth);
      float size = (.007 + .012 * aSeed.w * aSeed.w) * (1. + vSoft * 7.);
      float px = uScale * size / depth;
      gl_PointSize = clamp(px, 1., 60.);
      vColor = light * min(px * px, 1.) * mix(1.7, .10, vSoft) * (.4 + aSeed.w)
        * (.7 + .3 * sin(uTime * (.6 + aSeed.x) + aSeed.z * 60.));
      gl_Position = projectionMatrix * v;
      if (uMirror > .5) gl_Position = vec4(2., 2., 2., 1.);
    }
  `,
    fragmentShader: `
    varying vec3 vColor;
    varying float vSoft;
    void main() {
      float r = length(gl_PointCoord * 2. - 1.);
      float sharp = exp(-r * r * 4.), blur = smoothstep(1., .8, r) * (.6 + .4 * r);
      gl_FragColor = vec4(vColor * mix(sharp, blur, vSoft), 1.);
    }
  `,
  });
  const points = dots(2600, 777, material);
  points.renderOrder = 9;
  return points;
}
