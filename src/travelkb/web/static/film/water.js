// 河面。先把镜像的场景画进一张小图，再用流动的波纹去扭曲它。
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector4,
} from '../vendor/three.js';
import {COMMON} from './glsl.js';
import {makeMirror} from './mirror.js';

// 波纹贴图：几十道不同方向的正弦波叠起来，频率取整数，所以四边接得上
function rippleTexture(size = 256) {
  const waves = Array.from({length: 46}, (_, i) => {
    const rnd = n => {
      const v = Math.sin((i + 1) * 91.7 + n * 47.3) * 43758.5;
      return v - Math.floor(v);
    };
    const k = 1 + Math.floor(rnd(1) ** 1.6 * 13),
      angle = rnd(2) * Math.PI * 2;
    return {
      x: Math.round(Math.cos(angle) * k),
      y: Math.round(Math.sin(angle) * k),
      phase: rnd(3) * 6.283,
      height: 0.5 / (1 + k * 0.55),
    };
  });
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let dx = 0,
        dy = 0;
      for (const w of waves) {
        const c = Math.cos(((w.x * i + w.y * j) / size) * 6.28318 + w.phase) * w.height;
        dx += c * w.x;
        dy += c * w.y;
      }
      const o = (j * size + i) * 4;
      data[o] = 128 + Math.max(-127, Math.min(127, dx * 17));
      data[o + 1] = 128 + Math.max(-127, Math.min(127, dy * 17));
      data[o + 2] = 255;
      data[o + 3] = 255;
    }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function makeWater(shared) {
  const mirror = makeMirror(shared);
  const material = new ShaderMaterial({
    uniforms: {
      ...shared,
      uDeep: {value: null},
      uReflection: {value: mirror.texture},
      uMatrix: {value: mirror.matrix},
      uRipple: {value: rippleTexture()},
      uRings: {value: Array.from({length: 6}, () => new Vector4(0, 0, -99, 0))},
      uFlow: {value: 0},
    },
    vertexShader: `
    uniform mat4 uMatrix;
    varying vec4 vScreen;
    varying vec3 vWorld;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      vScreen = uMatrix * w;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
    fragmentShader: `
    ${COMMON}
    uniform vec3 uDeep;
    uniform sampler2D uReflection, uRipple;
    uniform vec4 uRings[6];
    uniform float uFlow;
    varying vec4 vScreen;
    varying vec3 vWorld;
    vec2 bump(vec2 p, float scale, vec2 drift) {
      return texture2D(uRipple, p * scale + drift).xy * 2. - 1.;
    }
    void main() {
      vec3 toEye = cameraPosition - vWorld;
      float dist = length(toEye);
      vec3 V = toEye / dist;
      vec2 p = vWorld.xz;
      float t = uFlow;
      vec2 n = bump(p, .0105, vec2(t * .011, t * .017)) * .9
        + bump(p.yx, .031, vec2(-t * .021, t * .013)) * .7 + bump(p, .094, vec2(t * .05, t * .035)) * .5;
      // 彗星穿过和撞上时荡开的圈
      for (int i = 0; i < 6; i++) {
        vec2 q = p - uRings[i].xy;
        float r = length(q), age = uRings[i].z;
        if (age > 0. && age < 6.) n += normalize(q + 1e-4) * sin((r - age * 15.) * .9)
          * exp(-abs(r - age * 15.) * .16) * exp(-age * .9) * uRings[i].w * 1.5;
      }
      float calm = 1. / (1. + dist * .011);
      vec3 N = normalize(vec3(n.x * .046 * calm, 1., n.y * .046 * calm));
      float facing = max(dot(N, V), 0.);
      float fres = .12 + .88 * pow(1. - facing, 4.2);
      vec2 uv = vScreen.xy / vScreen.w + n * vec2(.010, .022) * (.25 + calm);
      vec3 mirrored = texture2D(uReflection, clamp(uv, .002, .998)).rgb;
      vec3 c = mix(uDeep + uAmbient * .06, mirrored * .92, fres);
      vec3 H = normalize(uSunDir + V);
      c += uSun * pow(max(dot(normalize(vec3(N.x * 2.2, 1., N.z * 2.2)), H), 0.), 380.) * 3.2
        * step(0., uSunDir.y);
      vec3 L = uCometPos - vWorld;
      float d2 = dot(L, L);
      c += uCometCol * (.03 / (d2 * .06 + 5.)
        + pow(max(dot(N, normalize(normalize(L) + V)), 0.), 420.) * 3. / (1. + d2 * .003));
      gl_FragColor = vec4(withFog(c, dist * .8, -V), 1.);
    }
  `,
  });
  const mesh = new Mesh(new PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;

  return {mesh, material, mirror};
}
