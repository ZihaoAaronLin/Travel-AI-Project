// 从圣彼得大教堂穹顶上看下去的罗马。也是一张真照片，拍照的人站在哪儿、镜头朝哪边，是拿柱子反推出来的；
// 知道了这些，就能把照片原样投回到广场、柱廊、屋顶和城市上：站在拍照的地方看，和照片一模一样，镜头往前飞，近处远处自然错开。
// 飞到低处，照片不够细了，再淡成地面上拍的那几张（uAir 从 1 到 0）。两边的柱子本来就在同一个位置，所以看不出换。
import {DoubleSide, Group, Mesh, ShaderMaterial} from '../vendor/three.js';
import {ACROSS, ROWS} from './arm.js';
import {Carving} from './carve.js';

const SHOT = {eye: [-333.84, 118.34, 35.63], long: 3801, wide: 3840, tall: 2206, cx: 1957, cy: -28}; // 机位，焦距和画幅（像素），正前方落在画面的哪儿
const AXES = [[0.01665, -0.00797, 0.99983], [-0.00168, 0.99997, 0.008], [0.99986, 0.00181, -0.01664]]; // prettier-ignore
const NEAR = {x: -193, crop: 1430}; // 前景那排圣像离得多远；它们那张图从第几行裁起
const NEEDLE = {z: 33.6, wide: 6.15, low: -1.6, high: 39.9}; // 方尖碑
const EAVES = 18.65; // 栏杆扶手有多高，再往上是圣人像
const v2 = ([x, , z]) => `vec2(${x.toFixed(2)}, ${z.toFixed(2)})`;
const v3 = list => `vec3(${list.map(n => n.toFixed(5)).join(', ')})`;

// 世界上一点，在那张照片里是什么颜色。要先有 unscreen
export const FROM_DOME = `
    uniform sampler2D uDome;
    uniform float uAir; // 还剩几成是穹顶那张照片
    vec2 onDome(vec3 p) {
      vec3 d = p - ${v3(SHOT.eye)};
      float far = max(dot(d, ${v3(AXES[2])}), 1.);
      vec2 at = vec2(dot(d, ${v3(AXES[0])}), -dot(d, ${v3(AXES[1])})) * ${SHOT.long}. / far;
      return (at + vec2(${SHOT.cx}., ${SHOT.cy}.)) / vec2(${SHOT.wide}., ${SHOT.tall}.);
    }
    vec3 fromDome(vec3 p) {
      vec2 at = onDome(p), out_ = max(abs(at - .5) - .5, 0.);
      vec3 c = unscreen(texture2D(uDome, clamp(at, vec2(.001, .003), vec2(.999))).rgb);
      // 快换成地面那几张了，颜色先往它们那边靠
      c = mix(gild(dot(min(c, 1.6), vec3(.3, .5, .2)) * vec3(1.)), min(c, 2.4), smoothstep(0., .7, uAir));
      return mix(c, vec3(.022, .015, .014), smoothstep(0., .03, max(out_.x, out_.y))); // 没拍到的地方，暗下去
    }
    // 地面。被西边那段柱廊挡住、拍不到的地方，拿东边几十米外的来补
    vec3 groundFromDome(vec3 p) {
      vec2 way = normalize(${v2(SHOT.eye)} - p.xz);
      float b = dot(p.xz, way), t = -b + sqrt(max(b * b - dot(p.xz, p.xz) + 4942., 0.)); // 往拍照的人那边走，走到柱廊
      vec2 hit = p.xz + way * t;
      float high = p.y + (${SHOT.eye[1].toFixed(2)} - p.y) * t / distance(${v2(SHOT.eye)}, p.xz);
      float hidden = smoothstep(23., 17., high) * smoothstep(-8., -20., hit.y)
        * step(dot(p.xz, p.xz), 4942.);
      return mix(fromDome(p), fromDome(vec3(36. + p.x * .1, p.y, p.z * .1 - 6.)), hidden);
    }
  `;

const WORLD = `
    varying vec3 vP;
    void main() {
      vP = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `;

// photo、facade：square.js 里读照片、读柱廊的那两段；arc：柱廊正面那道弧
export function makeDome(own, {photo, facade, arc}) {
  const group = new Group();
  const paint = (body, extra = '') =>
    new ShaderMaterial({
      uniforms: own,
      side: DoubleSide,
      transparent: true,
      vertexShader: WORLD,
      fragmentShader: `
    varying vec3 vP;
    ${photo}${extra}${FROM_DOME} void main() {
      ${body}
    }
  `,
    });
  const add = (shape, material, order = 0) => {
    const mesh = new Mesh(shape, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };
  const south = mesh => {
    mesh.scale.z = -1;
    mesh.position.z = 2 * ACROSS;
  };
  const plain = paint('gl_FragColor = vec4(fromDome(vP) * min(uAir * 2., 1.), 1.);');

  add(flat(-1.75, 20000), city(paint), -3); // 比广场最低的地方还低一点，不然会盖住喷泉的水
  for (const turn of [() => {}, south]) (turn(add(roof(), plain, 1)), turn(add(wing(), plain, 1)));
  south(add(arc, paint(SOUTH, facade), 2));
  add(new Carving().face([[NEAR.x, 20, -140], [NEAR.x, 20, 210], [NEAR.x, 75, 210], [NEAR.x, 75, -140]], [1, 0, 0]).geometry(), saints(paint), 8); // prettier-ignore
  add(new Carving().face([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [0, 0, 1]).geometry(), needle(own, photo), 7); // prettier-ignore
  return group;
}

const flat = (y, half) => new Carving().face([[-half, y, half], [half, y, half], [half, y, -half], [-half, y, -half]], [0, 1, 0]).geometry(); // prettier-ignore

// 南边那一臂：柱子和檐部就是照片，圣人像用北边那几尊，不然会贴到后面屋顶上去
const SOUTH = `
    vec4 c = facade(atan(vP.x, vP.z - ${(2 * ACROSS).toFixed(2)}), vP.y, 0.);
    gl_FragColor = vP.y < ${EAVES} ? vec4(fromDome(vP), uAir)
      : vec4(unscreen(c.rgb) * vec3(1.1, .85, .55), c.a * uAir);
  `;

// 屋顶和背面的墙
function roof() {
  const [near, far, top] = [ROWS[0] + 0.7, 85.6, 17.3];
  const pieces = [
    [[near, EAVES], [near, top]],
    [[near, top], [far, top]],
    [[far, top], [far, top + 1]],
    [[far, top + 1], [far + 1, top + 1]],
    [[far + 1, top + 1], [far + 1, -1.5]],
  ]; // prettier-ignore
  const c = new Carving().sweep(pieces, -1.34, 1.34, 160);
  const end = [[near, -1.5], [near, EAVES], [far + 1, top + 1], [far + 1, -1.5]]; // prettier-ignore
  return c.cap(end, -1.34, -1).cap(end, 1.34, 1).geometry();
}
// 从柱廊西头通到大教堂正面的那条长廊：一道朝着广场的墙，一片屋顶
function wing() {
  const [a, b] = [[-67, -21], [-190, -25]]; // prettier-ignore
  const [p, q] = [[-67, -40], [-190, -46]]; // prettier-ignore
  const at = ([x, z], y) => [x, y, z];
  return new Carving()
    .face([at(b, -1.5), at(a, -1.5), at(a, EAVES), at(b, EAVES)], [0, 0, 1])
    .face([at(b, EAVES - 1), at(a, EAVES - 1), at(p, EAVES - 1), at(q, EAVES - 1)], [0, 1, 0])
    .geometry();
}

// 广场以外的城市：一片差不多齐的屋顶，在广场、柱廊和正对着的那条大街上开着口子，口子底下是地面
function city(paint) {
  const mesh = paint(`
    vec3 d = normalize(vP - cameraPosition);
    vec3 p = vP;
    float up = 13.;
    vec3 high = cameraPosition + d * (up - cameraPosition.y) / d.y; // 视线先碰到屋顶那么高的地方
    float across = abs(high.z - ${ACROSS.toFixed(2)}), side = 44.
      - 33. * clamp((high.x - 62.) / 74., 0., 1.);
    bool open = min(length(high.xz), length(high.xz - vec2(0., ${(2 * ACROSS).toFixed(2)}))) < 86.6
      || (high.x > -200. && across < side && high.x < 900.);
    if (cameraPosition.y > up && !open) p = high;
    float far = length(p - cameraPosition);
    vec3 c = fromDome(p);
    c = mix(c, vec3(.022, .015, .014), smoothstep(5000., 16000., far));
    gl_FragColor = vec4(c * smoothstep(12., 45., cameraPosition.y), uAir); // 飞得低了，远处的城市就沉进黑里
  `);
  return mesh;
}

// 飞过头顶的那排圣像
const saints = paint => paint(`
    vec2 at = onDome(vP) * vec2(1., ${SHOT.tall}.) - vec2(0., ${NEAR.crop}.);
    at.y /= ${SHOT.tall - NEAR.crop}.;
    if (at.x < 0. || at.x > 1. || at.y < 0. || at.y > 1.) discard;
    vec4 c = texture2D(uSaints, at);
    gl_FragColor = vec4(unscreen(c.rgb), c.a * uAir);
  `, 'uniform sampler2D uSaints;'); // prettier-ignore

// 方尖碑：立牌，永远正对着人
const needle = (own, photo) =>
  new ShaderMaterial({
    uniforms: own,
    transparent: true,
    vertexShader: `
    varying vec2 vAt;
    void main() {
      vAt = vec2(position.x, 1. - position.y);
      vec3 foot = vec3(0., mix(${NEEDLE.low.toFixed(1)}, ${NEEDLE.high.toFixed(1)}, position.y),
        ${NEEDLE.z.toFixed(1)});
      vec2 to = normalize(cameraPosition.xz - foot.xz);
      foot.xz += vec2(to.y, -to.x) * (position.x - .5) * ${NEEDLE.wide.toFixed(2)};
      gl_Position = projectionMatrix * viewMatrix * vec4(foot, 1.);
    }
  `,
    fragmentShader: `
    varying vec2 vAt;
    uniform sampler2D uObelisk;
    uniform float uAir;
    ${photo} void main() {
      vec4 c = texture2D(uObelisk, vAt);
      gl_FragColor = vec4(unscreen(c.rgb), c.a * uAir);
    }
  `,
  });
