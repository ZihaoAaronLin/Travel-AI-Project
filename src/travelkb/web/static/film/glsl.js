// 所有材质共用的 GLSL：噪声、天空颜色、雾、金属。
// 没用三维库自带的光照：天空是算出来的，金属和水面直接去「问」天空那个方向是什么颜色，反光就和天色一致。

export const COMMON = /* glsl */ `
    uniform vec3 uSunDir, uKeyDir, uSun, uZenith, uMid, uHorizon, uGlow, uAmbient, uFog;
    uniform float uNight, uFogDensity, uTime;
    uniform vec3 uCometPos, uCometCol;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float hash1(float n) {
      return fract(sin(n * 127.1) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
        mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0., a = .5;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = mat2(1.6, 1.2, -1.2, 1.6) * p;
        a *= .5;
      }
      return v;
    }

    // 往方向 d 看过去，天是什么颜色（不含云和星星）
    vec3 skyColor(vec3 d) {
      float h = max(d.y, 0.);
      vec3 c = mix(uHorizon, uMid, smoothstep(0., .24, h));
      c = mix(c, uZenith, smoothstep(.14, .8, h));
      float s = max(dot(d, uSunDir), 0.);
      c += uGlow * (pow(s, 6.) * .26 + pow(s, 48.) * .42) * (1. - h * .55);
      return c;
    }

    vec3 withFog(vec3 c, float dist, vec3 dir) {
      float f = 1. - exp(-pow(dist * uFogDensity, 1.35));
      vec3 fog = mix(uFog, skyColor(normalize(vec3(dir.x, .04, dir.z))), .55);
      // 最远处和天边一个颜色，看不出接缝
      fog = mix(fog, skyColor(normalize(vec3(dir.x, .012, dir.z))), smoothstep(.55, .98, f));
      return mix(c, fog, clamp(f, 0., 1.));
    }

    // 金属：反射天空，再加太阳和彗星的高光
    vec3 metal(vec3 tint, vec3 N, vec3 V, vec3 P, float rough) {
      vec3 R = reflect(-V, N);
      vec3 up = skyColor(normalize(vec3(R.x, abs(R.y) + rough * .25, R.z)));
      vec3 env = mix(up * .32 + uAmbient * .1, up, smoothstep(-.16, .10, R.y));
      env = mix(env, uAmbient * 1.4, rough * .55);
      float power = mix(420., 14., rough);
      vec3 H = normalize(uKeyDir + V);
      float fres = pow(1. - max(dot(N, V), 0.), 5.);
      vec3 c = tint * env * (.75 + fres * 1.6);
      c += tint * uSun * (max(dot(N, uKeyDir), 0.) * (.24 + uNight * 1.1)
        + pow(max(dot(N, H), 0.), power) * (2.6 - rough * 2.));
      vec3 L = uCometPos - P;
      float d2 = dot(L, L);
      L = normalize(L);
      c += tint * uCometCol * (max(dot(N, L), 0.) * .8
        + pow(max(dot(N, normalize(L + V)), 0.), power * .6) * 3.) * 60. / (d2 + 30.);
      return c;
    }
  `;
