// 平面倒影。把镜头以地面（y = 0）为界翻到底下，再拍一遍，存成一张小图，河面和地板拿去用。
import {HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget} from '../vendor/three.js'; // prettier-ignore

// blurry：要不要存一串越来越糊的小图。磨砂的地板要，平滑的水面不要；sharp：倒影图是画面的几成大，江面平，要清楚一点
export function makeMirror(shared, {blurry = false, sharp = 0.5} = {}) {
  const target = new WebGLRenderTarget(512, 512, {
    type: HalfFloatType,
    generateMipmaps: blurry,
    samples: blurry ? 0 : 4,
    minFilter: blurry ? LinearMipmapLinearFilter : LinearFilter,
  });
  const flipped = new PerspectiveCamera();
  const matrix = new Matrix4(); // 世界坐标 → 小图上的位置
  const eye = new Vector3();
  const look = new Vector3();
  const up = new Vector3();

  // hide：拍倒影时要藏起来的东西，至少有镜面自己
  function reflect(renderer, scene, camera, hide) {
    camera.getWorldPosition(eye);
    camera.getWorldDirection(look);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    flipped.position.set(eye.x, -eye.y, eye.z);
    flipped.up.set(up.x, -up.y, up.z).negate();
    flipped.lookAt(eye.x + look.x, -eye.y - look.y, eye.z + look.z);
    flipped.projectionMatrix.copy(camera.projectionMatrix);
    flipped.projectionMatrix.elements[9] *= -1; // 画框往上移的时候，水底下那台要往下移，不然倒影整个错开
    flipped.projectionMatrixInverse.copy(flipped.projectionMatrix).invert();
    flipped.updateMatrixWorld();
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    matrix.multiply(flipped.projectionMatrix).multiply(flipped.matrixWorldInverse);

    const shown = hide.filter(thing => thing.visible);
    for (const thing of shown) thing.visible = false;
    const scale = shared.uScale.value;
    shared.uScale.value = target.height; // 星星有多大是按画面有几个像素高算的，倒影图小一些，星星也得跟着小
    shared.uMirror.value = 1; // 告诉着色器：现在拍的是倒影，水面以下的别画
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, flipped);
    renderer.setRenderTarget(null);
    shared.uMirror.value = 0;
    shared.uScale.value = scale;
    for (const thing of shown) thing.visible = true;
  }

  const resize = (width, height) => target.setSize(Math.ceil(width * sharp), Math.ceil(height * sharp));
  return {texture: target.texture, matrix, reflect, resize};
}
