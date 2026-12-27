// 黑场特写里那盏会走的灯：全黑的场子里只有它。它擦着石面照过去，挡住的地方真有影子。
// 影子的做法：每一帧先站在灯那儿看一眼，记下各个方向最近的石头有多远；上色时比一比，比它还远的就在影子里。
import {DepthTexture, Matrix4, PerspectiveCamera, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget} from '../vendor/three.js'; // prettier-ignore

export const STONE = 1; // 会挡光的东西都加进这一层
const SIZE = 2048;
const [NEAR, FAR] = [0.15, 40]; // 灯看得见多近、多远（米）

export function makeBeam() {
  const shade = new WebGLRenderTarget(SIZE, SIZE);
  shade.depthTexture = new DepthTexture(SIZE, SIZE);
  const lamp = new PerspectiveCamera(60, 1, NEAR, FAR); // 站在灯那儿的相机
  lamp.layers.set(STONE);
  const uniforms = {
    uBeam: {value: new Vector3()}, // 灯在哪
    uBeamColor: {value: new Vector3()}, // 什么颜色、多亮。全是 0 就没有这盏灯
    uShade: {value: shade.depthTexture},
    uFromBeam: {value: new Matrix4()}, // 世界里的一点，从灯那儿看在哪个方向
    uSlit: {value: new Vector2(0, 1e4)}, // 灯前面挡的那道缝：正对着多高，多宽。平时不挡
  };
  // at：灯在哪；to：照着哪儿；wide：照多宽（度）；color：什么颜色、多亮；slit：灯前面挡一道缝，[正对着多高, 多宽]
  function aim({at, to, wide, color, slit}) {
    uniforms.uSlit.value.set(...(slit ?? [0, 1e4]));
    uniforms.uBeam.value.set(...at);
    uniforms.uBeamColor.value.set(...color);
    lamp.position.set(...at);
    lamp.lookAt(...to);
    lamp.fov = wide;
    lamp.updateProjectionMatrix();
    lamp.updateMatrixWorld();
    uniforms.uFromBeam.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse);
  }
  const off = () => uniforms.uBeamColor.value.set(0, 0, 0);
  function cast(renderer, scene) {
    scene.overrideMaterial = depthOnly;
    renderer.setRenderTarget(shade);
    renderer.clear();
    renderer.render(scene, lamp);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
  }
  return {uniforms, aim, off, cast};
}

const depthOnly = new ShaderMaterial({
  vertexShader: `
    void main() {
      vec4 p = vec4(position, 1.);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
    }
  `,
  fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
});

// 上色时用的那一半。beam(石头的颜色, 有多糙, 在哪, 朝哪, 从哪边看)
export const BEAM = `
    uniform vec3 uBeam, uBeamColor;
    uniform vec2 uSlit;
    uniform sampler2D uShade;
    uniform mat4 uFromBeam;
    float nearest(vec2 at) { // 灯往这个方向看，最近的石头有多远
      return ${(NEAR * FAR).toFixed(3)} / (${FAR.toFixed(3)}
        - texture2D(uShade, at).r * ${(FAR - NEAR).toFixed(3)});
    }
    // 照得到几成。先找一找挡在前面的东西有多远：离得越远，影子的边越软
    float reached(vec3 P, vec3 N) {
      vec4 q = uFromBeam * vec4(P, 1.);
      vec2 at = q.xy / q.w * .5 + .5;
      if (q.w < 0. || max(abs(at.x - .5), abs(at.y - .5)) > .5) return 1.;
      float far = q.w * .994 - .012, turn = hash(gl_FragCoord.xy * .37) * 6.2831853, blocked = 0., sum = 0.;
      for (int i = 0; i < 10; i++) {
        float a = float(i) * 2.399963 + turn;
        float z = nearest(at + sqrt((float(i) + .5) / 10.) * .018 * vec2(cos(a), sin(a)));
        if (z < far) {
          blocked += 1.;
          sum += z;
        }
      }
      if (blocked < .5) return 1.;
      float z = sum / blocked, soft = clamp((q.w - z) / z * .05, .0008, .022), light = 0.;
      for (int i = 0; i < 20; i++) {
        float a = float(i) * 2.399963 + turn;
        light += step(far, nearest(at + sqrt((float(i) + .5) / 20.) * soft * vec2(cos(a), sin(a))));
      }
      return light / 20.;
    }
    vec3 beam(vec3 own, float rough, vec3 P, vec3 N, vec3 V) {
      vec3 L = uBeam - P;
      float d2 = dot(L, L), far = sqrt(d2);
      L /= far;
      float nl = dot(N, L);
      if (nl < -.12 || far > ${FAR.toFixed(1)}) return vec3(0.);
      vec3 H = normalize(L + V);
      float a = rough * rough, nh = max(dot(N, H), 0.), k = nh * nh * (a * a - 1.) + 1., face = max(nl, 0.);
      float gloss = a * a / (3.14159 * k * k) * (.04 + .96 * pow(1. - max(dot(V, H), 0.), 5.))
        * .5 / mix(2. * face * max(dot(N, V), .02), face + max(dot(N, V), .02), a);
      // 石头会透一点光，明暗交界的地方不是一刀切
      vec3 light = uBeamColor * exp(-pow((P.y - uSlit.x) / uSlit.y, 2.)) / (d2 + .05)
        * smoothstep(${FAR.toFixed(1)}, ${(FAR * 0.7).toFixed(1)}, far);
      return light * reached(P, N) * (own * max(nl + .12, 0.) / 1.12 * .9 + gloss * face);
    }
  `;
