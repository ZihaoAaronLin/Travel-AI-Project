// 所有材质共用的 GLSL：噪声、天空颜色、雾、金属。
// 没用三维库自带的光照：天空是算出来的，金属和水面直接去「问」天空那个方向是什么颜色，反光就和天色一致。

export const COMMON = /* glsl */ `
    uniform vec3 uSunDir, uKeyDir, uSun, uZenith, uMid, uHorizon, uGlow, uAmbient, uFog;
    uniform float uNight, uFogDensity, uTime;
    uniform vec3 uLanternPos, uLanternCol; // 全场只有一盏活动的灯：平时是河灯，烟花炸开、钟心透光的时候借去用
    uniform vec3 uMoonDir, uMoonlight; // 月亮在哪边，月光多亮（白天是 0）
    uniform float uMist; // 江雾多浓

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    // 越是擦着边看过去越亮。正对着看时，两个单位向量的点积会因为舍入比 1 大一丁点，不夹住就开出一个坏点来
    float grazing(vec3 N, vec3 V, float power) {
      return pow(clamp(1. - dot(N, V), 0., 1.), power);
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
      c += uMoonlight * vec3(.030, .036, .050) * exp(-h * 5.5); // 月夜的天边是亮的，远山的剪影才显得出来
      return c;
    }

    // 白露横江：贴着水面的一层雾，往上很快就淡。远处的东西露着头、不见脚。
    // 从镜头沿 dir 走 dist 米，算一路上一共穿过多少雾
    float riverMist(vec3 dir, float dist) {
      const float HIGH = 7.;
      float from = max(cameraPosition.y, 0.), to = max(from + dir.y * dist, 0.); // 拍倒影时镜头在水下，从水面算起
      float through = abs(dir.y) < 1e-3 ? exp(-from / HIGH) * dist
        : (exp(-from / HIGH) - exp(-to / HIGH)) / dir.y * HIGH;
      vec2 at = cameraPosition.xz + dir.xz * min(dist, 900.);
      float drift = .45 + 1.1 * noise(at * .008 + vec2(uTime * .02, uTime * .008)); // 一团浓一团淡，慢慢漂
      return 1. - exp(-uMist * max(through, 0.) * drift);
    }
    vec3 withMist(vec3 c, float dist, vec3 dir) {
      float toMoon = pow(max(dot(dir, uMoonDir), 0.), 7.);
      vec3 white = mix(uFog, uHorizon, .5) + uMoonlight * (.046 + .15 * toMoon);
      return mix(c, white, riverMist(dir, dist));
    }
    vec3 withFog(vec3 c, float dist, vec3 dir) {
      float f = 1. - exp(-pow(dist * uFogDensity, 1.35));
      vec3 fog = mix(uFog, skyColor(normalize(vec3(dir.x, .04, dir.z))), .55);
      // 最远处和天边一个颜色，看不出接缝
      fog = mix(fog, skyColor(normalize(vec3(dir.x, .012, dir.z))), smoothstep(.55, .98, f));
      return withMist(mix(c, fog, clamp(f, 0., 1.)), dist, dir);
    }

    // 金属：反射天空，再加太阳、月亮和那盏活动的灯的高光
    vec3 metal(vec3 tint, vec3 N, vec3 V, vec3 P, float rough) {
      vec3 R = reflect(-V, N);
      vec3 up = skyColor(normalize(vec3(R.x, abs(R.y) + rough * .25, R.z)));
      vec3 env = mix(up * .32 + uAmbient * .1, up, smoothstep(-.16, .10, R.y));
      env = mix(env, uAmbient * 1.4, rough * .55);
      float power = mix(420., 14., rough);
      vec3 H = normalize(uKeyDir + V);
      float fres = grazing(N, V, 5.);
      vec3 c = tint * env * (.75 + fres * 1.6);
      c += tint * uSun * (max(dot(N, uKeyDir), 0.) * (.24 + uNight * 1.1)
        + pow(max(dot(N, H), 0.), power) * (2.6 - rough * 2.));
      // 月光从后上方来，给边缘勾一道银线
      c += tint * uMoonlight * (grazing(N, V, 2.4) * max(dot(N, uMoonDir) + .5, 0.) * 1.9
        + pow(max(dot(R, uMoonDir), 0.), mix(90., 14., rough)) * 1.1 + max(N.y, 0.) * .42 + .10);
      vec3 L = uLanternPos - P;
      float d2 = dot(L, L);
      L = normalize(L);
      c += tint * uLanternCol * (max(dot(N, L), 0.) * .8
        + pow(max(dot(N, normalize(L + V)), 0.), power * .6) * 3.) * 60. / (d2 + 30.);
      return c;
    }
  `;
