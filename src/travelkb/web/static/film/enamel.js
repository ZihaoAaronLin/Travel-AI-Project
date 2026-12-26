// 天文钟的上色，学的是珐琅怀表：表圈是黑底金雕花，表盘是砂金石，数字是镶上去的金，
// 叶片是机刻的细纹上罩一层半透明的蓝珐琅，边上包一根细金丝。形状在 gate.js，图在 dial.js。
import {DoubleSide, ShaderMaterial} from '../vendor/three.js';
import {DIAL_IN, DIAL_OUT, RADIUS} from './dial.js';
import {COMMON} from './glsl.js';
import {BEAT, CODA, FIRST} from './score.js';

const LAPS = Math.round((CODA.halo - FIRST) / BEAT); // 音乐一共走几拍

const VERTEX = `
    varying vec3 vWorld, vN, vAround, vAcross; // vAround：绕着钟走的方向，拉丝就是顺着它拉的；vAcross：钟面的右边
    varying vec3 vP;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vAround = mat3(modelMatrix) * vec3(-position.y, position.x, 0.);
      vAcross = mat3(modelMatrix) * vec3(1., 0., 0.);
      vP = position;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;
const HEAD = `
    ${COMMON}
    uniform float uMirror, uBuilt;
    varying vec3 vWorld, vN, vAround, vAcross;
    varying vec3 vP; // 在钟自己身上的位置：xy 是钟面，z 是前后
    void underwater() {
      if (uMirror > .5 && vWorld.y < 0.) discard;
    }
    float hourAt(vec2 p) { // 钟面上这一点是几点：最上面 12，最下面 0
      return 12. + atan(p.x, p.y) / 6.2831853 * 24.;
    }
    // uBuilt：拼到第几个钟点了。钟圈一格一格凝出来，正中的叶片等钟圈有了一半再一起显。
    // 受光的边和数字先看得见，暗的地方后看得见
    vec4 finish(vec3 c, float a) {
    #ifdef HOLDING
      return vec4(0.);
    #endif
      float here = length(vP.xy) > 11.1 ? (uBuilt - hourAt(vP.xy)) / 6. : (uBuilt - 11.) / 16.;
      float light = smoothstep(.015, .30, dot(c, vec3(.3, .6, .1)));
      a *= smoothstep(0., 1., clamp(here, 0., 1.) * 1.9 - (1. - light) * .9);
      vec3 d = vWorld - cameraPosition;
      float l = length(d);
      return vec4(withFog(c, l, d / l), a);
    }
  `;

// 真表圈的金属：拉丝的方向绕着圈走，所以高光不是亮一块，是对着灯亮成两片扇面，别处沉在暗里
const GLEAM = `
    float fan(vec3 L, vec3 N, vec3 V, vec3 T, float rough) {
      float across = dot(T, normalize(L + V));
      return pow(max(1. - across * across, 0.), mix(420., 16., rough)) * smoothstep(-.35, .5, dot(N, L));
    }
    // T：拉丝往哪边走；rough：0 是抛光，1 是粗磨。金属好不好看全在明暗差得够大：
    // 天光只占一点点底，亮的地方交给月亮、太阳和灯
    vec3 gleam(vec3 tint, vec3 N, vec3 V, vec3 T, float rough) {
      vec3 R = reflect(-V, N);
      vec3 sky = skyColor(normalize(vec3(R.x, abs(R.y) + rough * .2, R.z)));
      vec3 env = mix(sky * .22, sky, smoothstep(-.10, .30, R.y)) * mix(.95, .5, rough);
      float fres = grazing(N, V, 5.);
      vec3 c = tint * (env * (.55 + fres * 1.6) + uAmbient * .10 * rough);
      c += tint * uSun * (fan(uKeyDir, N, V, T, rough) * mix(2.2, 1.2, rough)
        + max(dot(N, uKeyDir), 0.) * .10 * rough);
      vec3 moon = normalize(uMoonDir * vec3(1., 1., -.35)); // 月亮在钟后面，借一点它从江面反上来的光
      c += tint * uMoonlight * (fan(moon, N, V, T, rough) * mix(1.25, .7, rough) + max(N.y, 0.) * .05);
      vec3 L = uLanternPos - vWorld;
      float d2 = dot(L, L);
      c += tint * uLanternCol * (max(dot(N, normalize(L)), 0.) * .5
        + fan(normalize(L), N, V, T, rough) * 2.) * 60. / (d2 + 30.);
      return c;
    }
    // 镶上去的金：不管钟朝哪边，光都从钟面的左上方来，凸起的边才看得出厚薄。M 是这一点真正的朝向，N、X、Y 是钟面的前、右、上
    vec3 gilded(vec3 M, vec3 V, vec3 N, vec3 X, vec3 Y) {
      vec3 lit = normalize(N * .5 - X * .45 + Y * .75);
      return vec3(.92, .68, .38) * (.40 + .80 * max(dot(M, lit), 0.))
        + vec3(.75, .64, .46) * pow(max(dot(M, normalize(lit + V)), 0.), 26.);
    }
    // 一根细线盖住这个像素的几成。x 离线多远，half_ 线宽的一半。再细也不断线、不闪
    float hair(float x, float half_, float pixel) {
      return clamp((half_ + pixel * .5 - abs(x)) / pixel, 0., 1.) * clamp(half_ * 2.4 / pixel, .25, 1.);
    }
  `;

export function bezelMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: `
    ${HEAD}
    ${GLEAM}
    uniform sampler2D uScroll;
    uniform float uAlarm, uFlash;
    uniform vec3 uTone;
    // 雕花带上这一点往哪边斜。[绕着圈的方向, 往外的方向, 多高]
    vec3 relief(vec2 uv) {
      vec2 e = vec2(1. / 1024., 1. / 160.) * 1.2;
      float h = texture2D(uScroll, uv).r;
      return vec3(texture2D(uScroll, uv - vec2(e.x, 0.)).r - texture2D(uScroll, uv + vec2(e.x, 0.)).r,
        texture2D(uScroll, uv - vec2(0., e.y)).r - texture2D(uScroll, uv + vec2(0., e.y)).r, h);
    }
    void main() {
      underwater();
    #ifdef HOLDING
      gl_FragColor = vec4(0.);
      return;
    #endif
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      float r = length(vP.xy), turn = atan(vP.x, vP.y) / 6.2831853;
      vec3 T = normalize(vAround), radial = normalize(cross(T, N)); // 绕着圈、往外
      vec3 X = normalize(vAcross), Y = vec3(0., 1., 0.), F = cross(X, Y); // 钟面的右、上、前
      if (dot(F, V) < 0.) {
        F = -F;
        X = -X;
      }
      float bright = .09 + .11 * uNight;
      const vec3 GILT = vec3(1., .70, .36), DARK = vec3(.060, .052, .048), STEEL = vec3(.30, .32, .37);
      float gilt = step(11.035, r) * step(r, 11.145) + step(11.595, r) * step(r, 11.73)
        + step(14.49, r) * step(r, 14.612) + step(15.248, r) * step(r, 15.372)
        + step(15.715, r) * step(r, 15.785);
      vec3 c;
      if (r > 15.79) c = gleam(STEEL * .16, N, V, T, .5); // 后面那圈细齿
      else if (gilt > .5) c = gleam(GILT, N, V, T, .10) + gilded(N, V, F, X, Y) * bright; // 金线
      else if (r < 11.04) { // 内壁：镜筒里防反光的螺纹，一圈一圈
        float n = vP.z * 26., groove = sin(n * 6.2831853) * smoothstep(.7, .3, fwidth(n));
        c = gleam(STEEL * .13, normalize(N + F * groove * .55), V, T, .6);
      } else if (r < 11.6) { // 内圈：放射状的细刻线，正对整点和五分的地方嵌一道金
        float n = turn * 720., pixel = fwidth(n), groove = sin(n * 6.2831853) * smoothstep(.7, .3, pixel);
        c = gleam(STEEL * .10, normalize(N + T * groove * .7), V, radial, .6);
        float five = abs(fract(turn * 288. + .5) - .5) / 288. * 6.2831853 * r,
          whole = abs(fract(turn * 24. + .5) - .5) / 24. * 6.2831853 * r, wide = fwidth(r);
        float pip = hair(five, .006, wide) * smoothstep(11.26, 11.28, r) * smoothstep(11.40, 11.38, r) * .5
          + hair(whole, .012, wide) * smoothstep(11.20, 11.22, r) * smoothstep(11.50, 11.48, r);
        c = mix(c, gilded(N, V, F, X, Y) * bright * 1.3, clamp(pip, 0., 1.));
      } else if (r > 15.37) { // 外沿的钱币纹
        float n = turn * 480., pixel = fwidth(n), flute = sin(n * 6.2831853) * smoothstep(.8, .35, pixel);
        c = gleam(vec3(.46, .36, .24), normalize(N + T * flute * .62), V, radial, .34);
      } else { // 雕花带：底是黑的，花是金的，凹凸全靠光照出来
        vec3 bump = relief(vec2(turn * 24., (r - 14.612) / .636));
        vec3 M = normalize(N + (T * bump.x * 2.2 + radial * bump.y * 2.6)
          * smoothstep(.05, .012, fwidth(r)));
        float leaf = smoothstep(.10, .45, bump.z);
        c = gleam(mix(DARK, GILT * .74, leaf), M, V, T, mix(.75, .30, leaf))
          + gilded(M, V, F, X, Y) * leaf * bright * .62;
        c *= mix(.5, 1., smoothstep(0., .5, bump.z)); // 花根那儿积着一点暗
      }
      // 开门时内沿亮一下金，报警时一线红。只有嘴边那一道，往内壁里走很快就暗了。
      // min 不能省：抗锯齿会把轮廓边上的位置往外推，指数一大就算出坏点来
      float lip = smoothstep(11.16, 11.12, r)
        * mix(1., exp(min(abs(vP.z) - 1.5, 0.) * 9.) * .5, step(r, 11.035));
      c += uTone * lip * (uFlash * 1.2 + uAlarm * .55);
      gl_FragColor = finish(c, 1.);
    }
  `,
  });
}

export function faceMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexShader: VERTEX,
    fragmentShader: `
    ${HEAD}
    ${GLEAM}
    uniform sampler2D uDial;
    uniform float uOpenAt, uCloseAt, uLastEntry, uArrive, uReveal, uHand, uAlarm, uFlash;
    uniform vec3 uTone;
    // 砂金石：深蓝玻璃里嵌着无数铜屑，换个角度看，亮的就换了一批，像夜空。
    // 一格里最多一粒，近看用小格子，远看用大格子，两种之间慢慢换，镜头推近时才不会突然变密
    float flakes(vec2 p, vec3 V, float cell) {
      vec2 q = p / cell, id = floor(q), at = fract(q) - .5;
      float dice = hash(id + 3.7), look = sin(dice * 91. + dot(V.xy, vec2(hash(id), hash(id + 9.1))) * 46.);
      float big = mix(.10, .34, pow(hash(id + 21.4), 5.)); // 小的多，大的少
      return step(.86, dice) * smoothstep(.35, 1., look)
        * smoothstep(big, big * .35, length(at - (vec2(hash(id + 1.3), hash(id + 5.9)) - .5) * .5));
    }
    float glitter(vec2 p, vec3 V, float pixel) {
      float size = log2(max(pixel * 4.5, .02) / .02), a = floor(size), f = size - a;
      return flakes(p, V, .02 * exp2(a)) * (1. - f) + flakes(p + 7.7, V, .02 * exp2(a + 1.)) * f;
    }
    // 钟拼完了、音乐还没完：第二圈起是 1，响到最后一个和弦就淡下去。片子里的钟没有音乐，一直是 0
    float playing(float since) {
      return step(24., since) * smoothstep(${LAPS + 3}., ${LAPS}., uBuilt);
    }
    void main() {
      underwater();
    #ifdef HOLDING
      gl_FragColor = vec4(0.);
      return;
    #endif
      vec2 p = vP.xy;
      float r = length(p), hour = 12. + atan(p.x, p.y) / 6.2831853 * 24., pixel = fwidth(r);
      float metre = r * 6.2831853 / 24.; // 一小时沿着圈走几米
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN), T = normalize(vAround);
      if (dot(N, V) < 0.) N = -N;
      vec3 outward = normalize(cross(T, N)) * sign(dot(cross(T, N).xy, p) + 1e-6);
      vec2 uv = p / ${(DIAL_OUT * 2).toFixed(2)} + .5;
      vec4 ink = texture2D(uDial, uv);
      // 底子是近乎黑的夜蓝。太阳纹：从钟心往外磨的细纹，对着光亮出两片很淡的扇面；最外面蒙一层釉，斜看才反光
      float sheen = fan(normalize(uMoonDir * vec3(1., 1., -.35)), N, V, outward, .62) * uMoonlight.b
        + fan(uKeyDir, N, V, outward, .62) * uSun.b * .5;
      float glaze = .035 + .5 * grazing(N, V, 5.);
      vec3 c = vec3(.0032, .0046, .0105) * (1. + uAmbient * 9.) + vec3(.015, .025, .056) * sheen;
      c += skyColor(normalize(reflect(-V, N) * vec3(1., 0., 1.) + vec3(0., abs(reflect(-V, N).y), 0.)))
        * glaze;
      c += vec3(1., .78, .50) * glitter(p, V, pixel) * (.10 + .34 * uMoonlight.b + .16 * uSun.r);
      // 开放时段
      float till = mix(uOpenAt, uCloseAt, uReveal), soft = fwidth(hour) * 1.2;
      float open_ = uOpenAt < 0. ? 0. : smoothstep(uOpenAt - soft, uOpenAt + soft, hour)
        * smoothstep(till + soft, till - soft, hour);
      float late = open_ * smoothstep(uLastEntry - soft, uLastEntry + soft, hour);
      float hatch = smoothstep(.62, .80, abs(fract(hour * 8. + r * 1.1) - .5) * 2.);
      vec3 gold = vec3(1., .60, .24), brass = vec3(.92, .68, .38);
      float track = smoothstep(14.06, 14.08, r) * smoothstep(14.32, 14.30, r);
      c += gold * open_ * (.030 * (1. - late) + track * mix(1.05 + uFlash * .7, hatch * .9, late)
        + late * hatch * .10);
      // 怀表的铁轨刻度：两根细线夹着短横，五分钟一格；整点一颗菱形
      float five = (abs(fract(hour * 12. + .5) - .5)) / 12. * metre,
        whole = abs(fract(hour + .5) - .5) * metre;
      float rails = hair(r - 14.06, .0075, pixel) + hair(r - 14.32, .0075, pixel)
        + hair(r - 11.92, .006, pixel) * .7;
      float ties = hair(five, .008, pixel) * smoothstep(14.05, 14.07, r) * smoothstep(14.33, 14.31, r);
      float gem = smoothstep(pixel, -pixel, (whole / .062 + abs(r - 14.19) / .165 - 1.) * .062);
      float dots = smoothstep(.020 + pixel, .020 - pixel,
        length(vec2(abs(fract(hour * 2. + .5) - .5) / 2. * metre, r - 12.03)));
      float bright = .30 + .46 * uNight;
      vec3 lines = brass * bright;
      c = mix(c, mix(lines, vec3(.02, .015, .01), open_ * track * (1. - late)),
        clamp(rails * .8 + ties * .75, 0., 1.));
      c = mix(c, lines * 1.35, clamp(gem + dots * .8, 0., 1.));
      // 拼完以后：一点光沿着最外圈的刻度走，一拍过一个钟点，拖一条短尾巴
      float behind = mod(uBuilt - hour, 24.); // 光走过去几个钟点了
      c += vec3(1., .74, .40) * track * smoothstep(0., .10, behind) * exp(-behind * .95) * 1.5
        * playing(uBuilt - hour);
      // 数字是一片片镶上去的金：把数字的图糊一点再看哪边高哪边低，边上就有了圆角，光一照有明有暗
      float soften = clamp(log2(.055 / max(pixel, .002)), 0., 3.);
      vec2 e = vec2(exp2(soften) * 1.1 / float(textureSize(uDial, 0).x), 0.);
    #define RISE(at) textureLod(uDial, at, soften + 1.).r
      vec2 tilt = vec2(RISE(uv - e.xy) - RISE(uv + e.xy), RISE(uv - e.yx) - RISE(uv + e.yx));
      float shade = textureLod(uDial, uv + vec2(-.035, .05) / ${(DIAL_OUT * 2).toFixed(2)}, soften).r;
      c *= 1. - .75 * shade * (1. - ink.r); // 投在珐琅上的影子
      // 这个钟点的音刚落下来：数字亮一下，再慢慢暗回去。每半句 24 拍，正好走一圈
      float struck = uBuilt - floor(hour + .5), again = mod(struck, 24.), more = playing(struck);
      vec3 X = normalize(vAcross), Y = cross(N, X), M = normalize(N + (X * tilt.x + Y * tilt.y) * 1.5);
      vec3 letters = gilded(M, V, N, X, Y);
      letters *= mix(bright, 1.05, open_ * (1. - late * .55)); // 开放时段里的数字亮起来
      letters *= 1. + 2.4 * step(0., struck) * exp(-struck * .42) + 2.6 * more * exp(-again * .42);
      c = mix(c, letters, ink.r);
      c = mix(c, lines * 1.1, ink.g * .9);
      // 到达时刻：一根柳叶针，中间起脊，一面亮一面暗
      float away = (mod(hour - uArrive + 12., 24.) - 12.) / 24. * 6.2831853 * r, da = abs(away);
      float wide = .052 * smoothstep(${(DIAL_IN - 0.1).toFixed(2)}, 13.7, r)
        * smoothstep(${(DIAL_OUT - 0.02).toFixed(2)}, 13.9, r) + .006;
      float needle = smoothstep(wide + pixel * .6, wide - pixel * .6, da) * uHand;
      c = mix(c, vec3(0.), smoothstep(wide + .13, wide + .01, da) * uHand * .6); // 针的影子
      vec3 steel = mix(vec3(1.05, 1., .90) * mix(1., .52, smoothstep(-pixel, pixel, away)), uTone * 1.5,
        clamp(uAlarm, 0., 1.));
      c = mix(c, steel, needle);
      gl_FragColor = finish(c, 1.);
    }
  `,
  });
}

export function irisMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    transparent: true,
    vertexShader: VERTEX,
    fragmentShader: `
    ${HEAD}
    ${GLEAM}
    uniform float uAperture, uTwist, uAlarm, uFlash, uVeil;
    uniform vec3 uTone;
    const int BLADES = 16;
    mat2 turn(float a) {
      float c = cos(a), s = sin(a);
      return mat2(c, s, -s, c);
    }
    // 没有依据：不是关着，是看不清。雾慢慢打着旋；镜头越近它越淡，穿过去的时候才不会「噗」一下全没
    vec4 mist(vec2 p, float r) {
      vec2 q = turn(r * 1.7 - uTime * .10) * p;
      float swirl = fbm(q * 2.1 + vec2(uTime * .06, 0.)) * .72 + fbm(q * 5.3 - uTime * .09) * .42;
      float thick = smoothstep(.30, .88, swirl) * smoothstep(1., .72, r) * 1.1 + .16;
      vec3 c = mix(uAmbient * 1.8 + .05, uHorizon * .55 + vec3(.32, .36, .42), swirl) * (.8 + uFlash);
      return vec4(c, clamp(thick, 0., .96) * uVeil * smoothstep(1.5, 26., length(cameraPosition - vWorld)));
    }
    // 光圈叶片：每片的内缘是一条弯线，挨着压住下一片。洞里什么都没有
    vec4 blades(vec2 p, float r) {
      float hole = uAperture * .965, spin = uTwist + uAperture * 1.25 + (r - hole) * .62;
      vec2 q = turn(-spin) * p;
      float last = dot(q, vec2(cos(6.2831853 * float(BLADES - 1) / float(BLADES)),
        sin(6.2831853 * float(BLADES - 1) / float(BLADES)))) - hole;
      float edge = -1., under = -1., which = -1., nearest = -9.; // nearest：离最近的那条边还有多远
      for (int k = 0; k < BLADES; k++) {
        float a = 6.2831853 * float(k) / float(BLADES);
        float d = dot(q, vec2(cos(a), sin(a))) - hole;
        if (d > 0. && last <= 0.) {
          edge = d;
          under = last;
          which = float(k);
        }
        nearest = max(nearest, d);
        last = d;
      }
    #ifdef HOLDING
      return vec4(0., 0., 0., step(0., which));
    #endif
      // 一个像素有多宽。不能对 edge 求导：跨到隔壁那片时它会跳，边就毛了
      float fine = length(fwidth(p)) * .7071 * sqrt(1. + r * r * .38),
        thin = .0026 * smoothstep(0., .30, r) + .0004;
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN), X = normalize(vAcross);
      if (dot(N, V) < 0.) {
        N = -N;
        X = -X;
      }
      vec3 Y = cross(N, X);
      if (which < 0.) { // 洞里。紧挨着洞口的那半个像素，掺一点金丝进来，圆边才不毛
        float rim = hair(nearest - thin, thin, fine);
        return vec4(gilded(N, V, N, X, Y) * (.20 + .34 * uNight), rim);
      }
      float a = 6.2831853 * which / float(BLADES) + spin;
      vec2 n = vec2(cos(a), sin(a));
      vec3 away = X * n.x + Y * n.y, along = Y * n.x - X * n.y; // 离开洞口的方向、顺着叶片边的方向
      // 机刻的细纹：顺着叶片走的水波，一道挨一道。罩在上面的蓝珐琅是半透明的，纹路从底下透出来
      float wave = edge * 330. + sin(dot(q, vec2(-n.y, n.x)) * 34. + which * 2.1) * 2.8;
      float cut = (1. - 2. * pow(abs(sin(wave * .5)), .6)) * smoothstep(2.4, .9, 350. * fine); // 刀口尖、槽底平
      vec3 M = normalize(N + away * (.26 - edge * .34 + cut * .10));
      float under_ = smoothstep(0., .20, -under); // 上一片投下的影子
      float moon = fan(normalize(uMoonDir * vec3(1., 1., -.35)), M, V, along, .50),
        key = fan(uKeyDir, M, V, along, .50);
      vec3 c = vec3(.0070, .0104, .0215) * (1. + uAmbient * 7.) * (1. + cut * .35);
      c += vec3(.052, .080, .150) * (moon * uMoonlight.b * .85 + key * uSun.b * .8) * (1. + cut * .5);
      c += skyColor(normalize(vec3(reflect(-V, N).x, abs(reflect(-V, M).y), reflect(-V, N).z)))
        * (.030 + .5 * grazing(N, V, 5.));
      vec3 lamp = uLanternPos - vWorld;
      c += uLanternCol * vec3(.10, .10, .13)
        * (max(dot(M, normalize(lamp)), 0.) * .5 + fan(normalize(lamp), M, V, along, .4))
        * 60. / (dot(lamp, lamp) + 30.);
      c *= .30 + .70 * under_;
      // 包边的细金丝。越靠钟心越挤，就越细；报警时金丝不亮，红才是正的红
      vec3 rim = normalize(N + away * .75);
      c = mix(c, (gilded(rim, V, N, X, Y) * (.20 + .34 * uNight)
        + gleam(vec3(1., .74, .42), rim, V, along, .15) * .7) * (1. - uAlarm * .85),
        max(hair(edge - thin, thin, fine), hair(under - thin, thin, fine)));
      float seam = smoothstep(.005 + fine, .0, -under) + .6 * smoothstep(.002 + fine, .0, edge);
      c += uTone * seam * (uAlarm * .85 + uFlash * .5) + uTone * uAlarm * exp(-r * r * 14.) * .16;
      return vec4(c, 1.);
    }
    void main() {
      underwater();
      vec2 p = vP.xy / ${RADIUS.toFixed(1)};
      float r = length(p);
      vec4 back = uVeil < .85 ? blades(p, r) : vec4(0.), front = uVeil > .001 ? mist(p, r) : vec4(0.);
      back.a *= 1. - smoothstep(.05, .85, uVeil); // 雾起来，叶片就在雾里化开
      float rest = back.a * (1. - front.a), a = front.a + rest;
      if (a < .002) discard;
      gl_FragColor = finish((front.rgb * front.a + back.rgb * rest) / a, a);
    }
  `,
  });
}
