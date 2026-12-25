// 会流动的星星。三层：
//   drift  满天的星，各自沿着看不见的气流慢慢漂，亮起来又暗下去
//   river  一条银河，像几片叠着的薄绸从高处泻下来；uGather 从 0 到 1 时，星星聚成一座钟
//   route  铺在河面上的星路，穿过每一座钟
import {AdditiveBlending, Group, ShaderMaterial, Vector3, Vector4} from '../vendor/three.js';
import {dots} from './crowd.js';
import {COMMON} from './glsl.js';

export function makeStars(shared) {
  const stir = new Vector4(0, 0, 0, 1.7); // 鼠标在哪（-1 到 1）、划得多用力、画面宽高比
  const [driftLook, riverLook, routeLook] = [
    driftMaterial(shared),
    riverMaterial(shared, stir),
    routeMaterial(shared),
  ];
  const group = new Group();
  const drift = dots(9000, 7919, driftLook);
  const river = dots(260000, 104729, riverLook);
  const route = dots(70000, 1299709, routeLook);
  route.visible = false;
  group.add(drift, river, route);

  // amount 多亮，width 多宽，focus 焦点在几米外，speed 流多快，tint 颜色，gather 聚成钟的进度，spill 出了钟摊不摊开
  function setRiver({amount, width, focus, speed, tint, gather = 0, spill = 0}) {
    const u = riverLook.uniforms;
    u.uAmount.value = amount;
    u.uWidth.value = width;
    u.uFocus.value = focus;
    u.uSpeed.value = speed;
    u.uTint.value.set(...tint);
    u.uGather.value = gather;
    u.uSpill.value = spill;
  }
  return {
    ...{group, setRiver},
    ...{drift: driftLook.uniforms, river: riverLook.uniforms, route: routeLook.uniforms, routePoints: route},
    setPath: points => points.forEach((p, i) => riverLook.uniforms.uPath.value[i].set(...p)),
    show: on => (river.visible = on),
    setStir: (x, y, power, aspect) => stir.set(x, y, power, aspect),
  };
}

const common = {transparent: true, depthWrite: false, blending: AdditiveBlending};
const DOT = `
    varying vec3 vColor;
    varying float vSoft;
    void main() {
      float r = length(gl_PointCoord * 2. - 1.);
      float sharp = exp(-r * r * 5.5), blur = smoothstep(1., .82, r) * (.55 + .45 * smoothstep(.3, .95, r));
      gl_FragColor = vec4(vColor * mix(sharp, blur, vSoft), 1.);
    }
  `;

// 鼠标划过的时候把星星推开，再带着转一点。stir：鼠标在哪（-1 到 1）、推得多用力
const PUSH = `
    uniform vec4 uStir;
    vec4 push(vec4 at, float dice) {
      vec2 q = at.xy / at.w, d = (q - uStir.xy) * vec2(uStir.w, 1.);
      float k = exp(-dot(d, d) * 11.) * uStir.z * (.35 + dice);
      q += (normalize(d + 1e-5) * .20 + vec2(-d.y, d.x) * .75) * k / vec2(uStir.w, 1.);
      return vec4(q * at.w, at.zw);
    }
  `;

function driftMaterial(shared) {
  return new ShaderMaterial({
    ...common,
    uniforms: {...shared, uClock: {value: 0}, uAmount: {value: 1}},
    vertexShader: `
    ${COMMON}
    attribute vec4 aSeed;
    uniform float uScale, uClock, uAmount, uMirror;
    varying vec3 vColor;
    varying float vSoft;
    vec2 flow(vec2 p) {
      float e = .02;
      float a = fbm(p + vec2(0., e)) - fbm(p - vec2(0., e)), b = fbm(p + vec2(e, 0.))
        - fbm(p - vec2(e, 0.));
      return vec2(a, -b) / (2. * e);
    }
    void main() {
      float around = aSeed.x * 6.2831853, height = asin(mix(.02, .98, aSeed.y));
      float life = fract(aSeed.z + uClock * (.018 + .05 * aSeed.w));
      vec2 q = vec2(cos(around) * (1.6 - height), sin(around) * (1.6 - height)) * 1.5, v = flow(q);
      // 沿气流漂：一生只走一小段，走完在原处重新亮起来
      around += v.x * (life - .5) * .62;
      height += v.y * (life - .5) * .34;
      vec3 d = vec3(cos(around) * cos(height), sin(height), sin(around) * cos(height));
      vec4 p = viewMatrix * vec4(cameraPosition + d * 1900., 1.);
      gl_Position = projectionMatrix * p;
      if (d.y < .01) gl_Position = vec4(2., 2., 2., 1.);
      float big = pow(aSeed.w, 9.), fade = sin(life * 3.14159);
      gl_PointSize = uScale * (.0016 + big * .0052) + .8;
      vSoft = 0.;
      float twinkle = .72 + .28 * sin(uTime * (1.5 + aSeed.x * 5.) + aSeed.y * 90.);
      // 水里几乎不映星星，不然满河碎点
      vColor = mix(vec3(.62, .76, 1.25), vec3(1.2, .86, .58), step(.86, aSeed.x)) * (.22 + big * 1.1)
        * fade * twinkle * smoothstep(.25, .95, uNight) * smoothstep(.01, .16, d.y) * uAmount
        * (1. - .85 * uMirror);
    }
  `,
    fragmentShader: DOT,
  });
}

function riverMaterial(shared, stir) {
  return new ShaderMaterial({
    ...common,
    uniforms: {
      ...shared,
      uPath: {value: Array.from({length: 6}, () => new Vector3())},
      uAmount: {value: 0},
      uGather: {value: 0},
      uCenter: {value: new Vector3()},
      uTurn: {value: 0},
      uWidth: {value: 26},
      uSpeed: {value: 0.055},
      uTint: {value: new Vector3(0.5, 0.74, 1.3)},
      uFocus: {value: 60},
      uSpill: {value: 0},
      uStir: {value: stir},
    },
    vertexShader: `
    ${COMMON}
    ${PUSH}
    attribute vec4 aSeed;
    uniform vec3 uPath[6], uCenter, uTint;
    uniform float uScale, uAmount, uGather, uTurn, uWidth, uSpeed, uFocus, uMirror, uSpill;
    varying vec3 vColor;
    varying float vSoft;
    vec3 along(float u) {
      float s = clamp(u, 0., .9999) * 3.;
      int i = int(s);
      float f = s - float(i);
      vec3 a = uPath[i], b = uPath[i + 1], c = uPath[i + 2], d = uPath[i + 3];
      return .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f
        + (3. * b - a - 3. * c + d) * f * f * f);
    }
    vec3 wander(vec3 p) {
      return vec3(noise(p.yz * 1.3) - .5, noise(p.zx * 1.3 + 9.) - .5, noise(p.xy * 1.3 + 17.) - .5);
    }
    void main() {
      float dice = fract(aSeed.w * 71.), late = fract(aSeed.w * 37.);
      float u = fract(aSeed.x + uTime * uSpeed * (.62 + .76 * aSeed.y));
      vec3 center = along(u), ahead = normalize(along(min(u + .012, .9999)) - along(max(u - .012, 0.))),
        side = normalize(cross(ahead, vec3(.2, 1., .1))), up = cross(side, ahead);
      // 三片薄绸叠在一起往下流。星星在绸面上被挤来挤去，折起来的地方就挤成一道亮边
      float veil = floor(aSeed.z * 3.), v = fract(aSeed.z * 3.) * 2. - 1., t = uTime * .22 + veil * 2.1;
      float fold = v + .30 * sin(v * 5.3 + u * 7. - t) + .15 * sin(v * 11. - u * 13. + t * 1.7)
        + .07 * sin(v * 23. + u * 29. + t * 2.3);
      float lift = .34 * sin(v * 2.7 + u * 9. + t * .8 + veil) + .13 * sin(v * 7.9 - u * 17. - t);
      float twist = u * 5.2 + veil * 1.35 + .5 * sin(u * 6. + t * .5);
      float open = mix(1., .20, smoothstep(.05, .74, u)) * (.78 + .22 * sin(u * 11. + veil * 2. - t));
      vec3 a1 = side * cos(twist) + up * sin(twist), a2 = up * cos(twist) - side * sin(twist);
      vec3 p = center + (a1 * fold * .72 + a2 * lift) * uWidth * open;
      // 绸面有一点厚度；另有两成的星散在外面，离得远远近近
      float round = late * 6.2831853, away = sqrt(-log(max(aSeed.y, .004)));
      bool loose = dice > .90;
      p += (side * cos(round) + up * sin(round)) * away * uWidth
        * (loose ? (.16 + .50 * open) : .016 + .05 * dice * dice);
      p += wander(p * .019 + vec3(0., uTime * .04, 0.)) * uWidth * (.16 + u * .55)
        + wander(p * .085 + uTime * .07) * uWidth * .045;
      // 过了钟以后摊开：贴着水面铺成一片，越散越淡
      float spill = smoothstep(.60, .95, u) * uSpill;
      vec2 fan = vec2(aSeed.y - .5, fract(aSeed.w * 29.) - .5);
      p.xz += fan * spill * vec2(92., 46.);
      p.y = mix(p.y, .30 + 1.5 * pow(fract(aSeed.w * 53.), 3.), smoothstep(.0, .35, spill));
      // 聚成钟：每颗星都有自己在环上的位置，先后出发
      float go = smoothstep(aSeed.y * .55, aSeed.y * .55 + .45, uGather);
      float a = aSeed.z * 6.2831853, rr = mix(11.4, 15.9, pow(aSeed.x, .7));
      vec3 ring = vec3(cos(a) * rr, sin(a) * rr, (late - .5) * 3.2);
      ring = vec3(ring.x * cos(uTurn) + ring.z * sin(uTurn), ring.y, -ring.x * sin(uTurn)
        + ring.z * cos(uTurn)) + uCenter;
      p = mix(p, ring + wander(ring * .2 + uTime * .3) * (1. - go) * 9., go);
      if (uMirror > .5 && p.y < 0.) p.y = -9999.;
      vec4 at = viewMatrix * vec4(p, 1.);
      gl_Position = push(projectionMatrix * at, aSeed.w);
      float depth = max(-at.z, .1);
      // 多数是一两个像素的细尘，少数几颗特别亮；离镜头很近的虚成光斑
      float blur = clamp((uFocus / depth - 1.) * .45, 0., 1.) * (1. - spill); // 摊在水面上的不虚，不然像脏点
      float rare = pow(fract(aSeed.w * 13.), 26.), near = clamp(uFocus * .8 / depth, .75, 3.);
      float px = uScale / 720. * (.86 + .4 * dice + 1.3 * rare) * near * (1. + blur * blur * 5.);
      gl_PointSize = clamp(px, 1., 120.);
      vSoft = smoothstep(.2, .7, blur);
      // 源头亮到发白，往下慢慢暗成一颗一颗
      float bright = (.24 + 2.1 * exp(-u * 9.) + 1.2 * rare) * (loose ? .75 : 1.) * smoothstep(0., .03, u)
        * smoothstep(1., .84, u);
      bright = mix(bright * mix(1., .55, smoothstep(.55, .9, u)), .20, go) * mix(1., .12, spill);
      float twinkle = .84 + .16 * sin(uTime * (.6 + aSeed.x * 2.) + aSeed.y * 70.);
      vec3 tone = mix(uTint, vec3(1.15, 1.18, 1.2), smoothstep(.45, 1., dice) * .8 + exp(-u * 6.) * .5);
      vColor = tone * bright * twinkle * uAmount * min(px, 1.) * mix(1., .035, vSoft)
        * smoothstep(1.5, 16., depth);
      vColor = mix(vColor, vec3(.34, .19, .07) * twinkle * uAmount, go * step(.55, aSeed.x) * .75);
    }
  `,
    fragmentShader: DOT,
  });
}

// route：铺在河面上的那条星路，沿着航线穿过每一座钟，一直往前流。
// 前面有进不去的钟（uStop），路就在那里暗下去：看一眼就知道这份行程走不走得通
function routeMaterial(shared) {
  return new ShaderMaterial({
    ...common,
    uniforms: {
      ...shared,
      uAmount: {value: 0},
      uFrom: {value: 0},
      uStop: {value: 1e6},
      uGold: {value: 0},
      uBack: {value: 0},
    },
    vertexShader: `
    ${COMMON}
    attribute vec4 aSeed;
    uniform float uScale, uAmount, uFrom, uStop, uGold, uBack, uMirror;
    varying vec3 vColor;
    varying float vSoft;
    const float LONG = 900.;
    void main() {
      float speed = 13. + 15. * aSeed.y, q = aSeed.x * LONG + uTime * speed;
      q = uFrom + mod(q - uFrom, LONG); // 铺在世界里的位置，窗口跟着镜头走
      float z = -q, x = 20. * sin(z * .0061) + 8. * sin(z * .0147 + 1.3), y = 4.4 + 1.1 * sin(z * .031);
      float strand = floor(aSeed.z * 5.), a = strand / 5. * 6.2831853 + q * .045
        + sin(q * .021 + strand) * 1.2, away = sqrt(-log(max(aSeed.w, .006)));
      bool loose = fract(aSeed.w * 77.) > .74;
      float r = loose ? 3.4 * away : 1.5 + .7 * sin(strand * 2. + q * .03),
        t = fract(aSeed.z * 5.) * 6.2831853;
      vec3 p = vec3(x + cos(a) * r, y + sin(a) * r * .62, z);
      p.xy += vec2(cos(t), sin(t)) * away * (loose ? 1.6 : .26);
      p.y = max(p.y, .25);
      if (uMirror > .5 && p.y < 0.) p.y = -9999.;
      vec4 v = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * v;
      float depth = max(-v.z, .1);
      float px = uScale * (.10 + .26 * pow(fract(aSeed.w * 13.), 8.)) / depth;
      gl_PointSize = clamp(px, 1., 40.);
      vSoft = 0.;
      float ahead = mix(q - uFrom, LONG - (q - uFrom), uBack), blocked = smoothstep(-6., 26., q - uStop);
      float bright = smoothstep(26., 74., ahead) * smoothstep(LONG, LONG * .72, ahead)
        * mix(1., .10, blocked);
      float twinkle = .55 + .45 * sin(uTime * (3. + aSeed.x * 8.) + aSeed.y * 70.);
      vec3 cool = mix(vec3(.62, .74, .98), vec3(1.05, 1., .9), step(.7, aSeed.y)),
        warm = mix(vec3(1.1, .62, .22), vec3(1.2, 1.0, .7), step(.7, aSeed.y));
      vColor = mix(mix(warm, cool, uNight), warm, uGold);
      vColor = mix(vColor, vec3(1.3, .10, .04), smoothstep(-70., -8., q - uStop) * (1. - blocked) * .85);
      vColor *= bright * twinkle * uAmount * min(px * px, 1.) * (loose ? .55 : 1.)
        * smoothstep(22., 70., depth);
    }
  `,
    fragmentShader: DOT,
  });
}
