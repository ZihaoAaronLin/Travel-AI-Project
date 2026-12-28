// 片头里的照片。不是贴在屏幕上平移：照片按它自己的焦距立在前面，屏幕上每个点都从人站的地方看出去，
// 看到照片平面上的哪儿，再倒推那儿在照片上是哪一点。人往前走、抬头、侧身，透视就跟着变。
import {LENSES} from './lenses.js';
import {Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3} from '../vendor/three.js';

const WIDE = 16 / 9; // 每个镜头是按这么宽的画面取的景

export function makePlates(stage, maps) {
  const own = {
    uPhoto: {value: null},
    uLens: {value: new Vector3()},
    uLong: {value: 1},
    uFar: {value: 10},
    uEye: {value: new Vector3()},
    uLean: {value: new Vector2()},
    uOpen: {value: new Vector2()},
    uLight: {value: 0},
    uSweep: {value: new Vector2()},
  };
  const mesh = new Mesh(new PlaneGeometry(2, 2), material(own));
  Object.assign(mesh, {frustumCulled: false, renderOrder: 50, visible: false});
  stage.scene.add(mesh);

  const rad = Math.PI / 180;
  function show({photo, far, eye, tilt, fov, roll, light, sweep}) {
    const lens = LENSES[photo];
    mesh.visible = true;
    own.uPhoto.value = maps[photo];
    own.uLens.value.set(lens.cx, lens.cy, lens.tall);
    own.uLong.value = lens.long;
    own.uFar.value = far;
    own.uEye.value.set(...eye);
    own.uLean.value.set(tilt * rad, roll * rad);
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
    uniform vec3 uLens, uEye; // 镜头：正前方在哪、照片多高；人站在哪
    uniform vec2 uLean, uOpen, uSweep; // 抬头和侧倾
    uniform float uLong, uFar, uLight;
    vec3 unscreen(vec3 c) {
      vec3 y = min(pow(c, vec3(2.2)), .985);
      vec3 a = 2.51 - 2.43 * y, b = .59 * y - .03;
      return (b + sqrt(b * b + .56 * a * y)) / (2. * a);
    }
    // 屏幕上一点，是从哪个方向看出去的
    vec3 look(vec2 at) {
      vec2 p = at * uOpen;
      float c = cos(uLean.y), s = sin(uLean.y);
      vec3 d = vec3(p.x * c - p.y * s, p.x * s + p.y * c, 1.);
      d.yz = vec2(d.y * cos(uLean.x) + d.z * sin(uLean.x), d.z * cos(uLean.x) - d.y * sin(uLean.x));
      return d;
    }
    void main() {
      vec3 d = look(vAt), p = uEye + d * (uFar - uEye.z) / d.z;
      vec2 at = vec2(p.x, -p.y) / uFar * uLong + uLens.xy;
      vec2 uv = vec2(at.x, at.y / uLens.z), out_ = max(abs(uv - .5) - .5, 0.);
      vec4 c = texture2D(uPhoto, clamp(uv, vec2(.001), vec2(.999)));
      float sweep = uSweep.y > 0. ? .035 + 1.35 * exp(-pow((vAt.x + vAt.y * .22 - uSweep.x) / .42, 2.))
        : 1.;
      vec3 light = unscreen(c.rgb) * c.a * uLight * sweep * smoothstep(.03, 0., max(out_.x, out_.y));
      gl_FragColor = vec4(light, 1.);
    }
  `,
  });
