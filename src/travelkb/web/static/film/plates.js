// 片头里的照片。一张照片不是贴在屏幕上平移：按它自己的透视搭一个盒子，地面、天花、两边和尽头各是一个面，
// 屏幕上每个点都从人站的地方看出去，看到盒子的哪儿，再倒推那儿在照片上是哪一点。人往前走，近处就快、远处就慢。
import {LENSES} from './lenses.js';
import {Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4} from '../vendor/three.js';

const FAR = 1e5; // 没有那一面
const WIDE = 16 / 9; // 每个镜头是按这么宽的画面取的景

export function makePlates(stage, maps) {
  const own = {
    uPhoto: {value: null},
    uLens: {value: new Vector4()},
    uLong: {value: 1},
    uBox: {value: new Vector4()},
    uEye: {value: new Vector3()},
    uTurn: {value: new Vector3()},
    uOpen: {value: new Vector2()},
    uLight: {value: 0},
    uSweep: {value: new Vector2()},
    uTime: stage.shared.uTime,
  };
  const mesh = new Mesh(new PlaneGeometry(2, 2), material(own));
  Object.assign(mesh, {frustumCulled: false, renderOrder: 50, visible: false});
  stage.scene.add(mesh);

  const rad = Math.PI / 180;
  function show({photo, at, eye, turn, fov, roll, light, sweep}) {
    const lens = LENSES[photo];
    mesh.visible = true;
    own.uPhoto.value = maps[photo];
    own.uLens.value.set(lens.cx, lens.cy, lens.tall, lens.water ?? 0);
    own.uLong.value = lens.long;
    own.uBox.value.set(at.low ?? FAR, at.high ?? FAR, at.side ?? FAR, at.far);
    own.uEye.value.set(...eye);
    own.uTurn.value.set(turn[0] * rad, turn[1] * rad, roll * rad);
    const open = Math.tan((fov * rad) / 2) * Math.min(1, WIDE / stage.aspect()); // 窗口更宽，就少看一点上下，照片的边才不会露出来
    own.uOpen.value.set(open * stage.aspect(), open);
    own.uLight.value = light;
    own.uSweep.value.set(sweep ?? 0, sweep === null ? 0 : 1);
  }
  return {show, hide: () => (mesh.visible = false)};
}

const material = uniforms =>
  new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    vertexShader: `
    varying vec2 vAt;
    void main() {
      vAt = position.xy;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `,
    fragmentShader: `
    varying vec2 vAt;
    uniform sampler2D uPhoto;
    uniform vec4 uLens, uBox; // 镜头：正前方在哪、照片多高、有没有水；盒子：地面多低、天花多高、两边多宽、尽头多远
    uniform vec3 uEye, uTurn;
    uniform vec2 uOpen, uSweep;
    uniform float uLong, uLight, uTime;
    vec3 unscreen(vec3 c) {
      vec3 y = min(pow(c, vec3(2.2)), .985);
      vec3 a = 2.51 - 2.43 * y, b = .59 * y - .03;
      return (b + sqrt(b * b + .56 * a * y)) / (2. * a);
    }
    vec3 look(vec2 at) {
      vec2 p = at * uOpen;
      float c = cos(uTurn.z), s = sin(uTurn.z);
      vec3 d = vec3(p.x * c - p.y * s, p.x * s + p.y * c, 1.);
      d.yz = vec2(d.y * cos(uTurn.y) + d.z * sin(uTurn.y), d.z * cos(uTurn.y) - d.y * sin(uTurn.y));
      d.xz = vec2(d.x * cos(uTurn.x) + d.z * sin(uTurn.x), d.z * cos(uTurn.x) - d.x * sin(uTurn.x));
      return d;
    }
    void main() {
      vec3 d = look(vAt);
      float t = (uBox.w - uEye.z) / d.z, floor_ = (-uBox.x - uEye.y) / min(d.y, -1e-5),
        roof = (uBox.y - uEye.y) / max(d.y, 1e-5);
      float wall = ((d.x > 0. ? uBox.z : -uBox.z) - uEye.x) / (abs(d.x) < 1e-5 ? 1e-5 : d.x);
      bool wet = uLens.w > 0. && floor_ > 0. && floor_ < t;
      if (floor_ > 0.) t = min(t, floor_);
      if (roof > 0.) t = min(t, roof);
      if (wall > 0.) t = min(t, wall);
      vec3 p = uEye + d * t;
      vec2 at = vec2(p.x, -p.y) / max(p.z, .05) * uLong + uLens.xy;
      if (wet) { // 水面上一层细波，近处大，远处小
        float far = length(p.xz);
        vec2 w = vec2(sin(p.x * 2.1 + uTime * 1.3) + .6 * sin(p.x * 5.3 - uTime * 1.9 + p.z),
          sin(p.z * 3.7 + uTime * 1.7 + sin(p.x * 1.3)) + .7 * sin(p.z * 8.1 - uTime * 2.6));
        at += w * vec2(.0007, .0030) * smoothstep(0., .06, at.y - uLens.y) * 26. / (26. + far);
      }
      vec2 uv = vec2(at.x, at.y / uLens.z), out_ = max(abs(uv - .5) - .5, 0.);
      vec4 c = texture2D(uPhoto, clamp(uv, vec2(.001), vec2(.999)));
      float sweep = uSweep.y > 0. ? .035 + 1.35 * exp(-pow((vAt.x + vAt.y * .22 - uSweep.x) / .42, 2.))
        : 1.;
      vec3 light = unscreen(c.rgb) * c.a * uLight * sweep * smoothstep(.03, 0., max(out_.x, out_.y));
      gl_FragColor = vec4(light, 1.);
    }
  `,
  });
