// 凑近了才看得见的石面，只有黑场特写里那盏灯照着时才算。
// 洞石：沉积的层有高有低，一串串细孔凹进去。圆盘：车出来的一圈圈细纹，金线是嵌进去的，字是刻进去的。
import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from '../vendor/three.js';

// 圣彼得广场上，两块圆盘上真刻着这一行：柱廊的圆心。站上去，四排柱子并成一排
const WORDS = 'CENTRO DEL COLONNATO';
const [WIDE, HIGH] = [8192, 256];

// 把字写在一条长纸带上，绕圆盘一圈。uWords 先是空的，字体到了再写
export function makeWords() {
  const paper = document.createElement('canvas');
  [paper.width, paper.height] = [WIDE, HIGH];
  const map = new CanvasTexture(paper);
  map.wrapS = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 8;
  new FontFace('Carved', 'url(/static/vendor/fonts/cinzel.woff2)').load().then(font => {
    document.fonts.add(font);
    const pen = paper.getContext('2d');
    pen.fillStyle = '#fff';
    pen.font = `${HIGH * 0.86}px Carved`;
    pen.letterSpacing = `${HIGH * 0.2}px`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    // 头一句的正中对着正前方，另一句在背后；中间各一颗小菱形
    for (const at of [0, 0.5, 1]) pen.fillText(WORDS, at * WIDE, HIGH * 0.53);
    for (const at of [0.25, 0.75]) pen.fillText('·', at * WIDE, HIGH * 0.53);
    map.needsUpdate = true;
  });
  return map;
}

export const CHISEL = `
    uniform sampler2D uWords;
    // 字：绕着圆盘一圈，头朝外，站在圆心上转着身子念。1 是字，0 是石头
    float words(vec2 at) {
      float r = length(at), line = (r - 1.86) / .24;
      if (line < 0. || line > 1.) return 0.;
      vec2 uv = vec2(atan(at.x, -at.y) / 6.2831853, line);
      // 角度转满一圈会跳回去，不能让它自己挑大小图
      return textureGrad(uWords, uv, dFdx(at) / (6.2831853 * r), dFdy(at) / (6.2831853 * r)).r;
    }
    float cube(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * (3. - 2. * f);
      vec2 a = i.xy + i.z * vec2(37.1, 17.7), b = a + vec2(37.1, 17.7);
      return mix(mix(mix(hash(a), hash(a + vec2(1, 0)), f.x),
        mix(hash(a + vec2(0, 1)), hash(a + vec2(1, 1)), f.x), f.y),
        mix(mix(hash(b), hash(b + vec2(1, 0)), f.x), mix(hash(b + vec2(0, 1)), hash(b + vec2(1, 1)), f.x),
        f.y), f.z);
    }
    float pores(vec3 p) {
      return smoothstep(.60, .74, cube(p * vec3(26., 74., 26.)))
        * smoothstep(.50, .68, cube(p * vec3(2.3, 8., 2.3)));
    }
    // 这一点比平的地方高多少（米）
    float high(vec3 p, bool disc) {
      if (disc) return .00030 * noise(vec2(length(p.xz) * 170., atan(p.x, -p.z) * 3.))
        + .00010 * cube(p * 260.);
      return .0040 * cube(p * vec3(.9, 21., .9)) + .0016 * cube(p * vec3(3., 58., 3.))
        + .0005 * cube(p * 210.) - .0062 * pores(p);
    }
    // 照高低把朝向掰一掰，擦着照的灯才显得出来
    vec3 carved(vec3 N, vec3 p, bool disc) {
      float near = smoothstep(.0065, .0020, length(fwidth(p))); // 比一个像素还细的，掰了只会闪
      if (near == 0.) return N;
      vec2 e = vec2(.0012, 0.);
      vec3 slope = vec3(high(p + e.xyy, disc), high(p + e.yxy, disc), high(p + e.yyx, disc))
        - high(p, disc);
      slope /= e.x;
      if (disc) { // 字是刻下去的。左右、前后各看两眼，步子大一点，笔画的边才顺
        vec2 s = vec2(.0024, 0.);
        slope.xz -= .0016 * vec2(words(p.xz + s) - words(p.xz - s), words(p.xz + s.yx)
          - words(p.xz - s.yx)) / (2. * s.x);
      }
      return normalize(N - (slope - dot(slope, N) * N) * near);
    }
  `;
