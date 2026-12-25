// 齿轮。真钟里的轮子是镂空的：外圈一排齿，几根辐条连着中间的轴套。
import {ExtrudeGeometry, Path, Shape} from '../vendor/three.js';

const TAU = Math.PI * 2;

// r 齿尖多远，teeth 几个齿，spokes 几根辐条（0 就是实心），thick 多厚，bore 轴孔多大
export function wheelGeometry({r, teeth, spokes = 5, thick = 0.3, bore = 0.3, tooth = 0.16, rim = 0.42}) {
  const shape = new Shape();
  const root = r - tooth;
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    for (const [f, radius] of [
      [0, root],
      [0.17, r - tooth * 0.12],
      [0.24, r],
      [0.42, r],
      [0.49, r - tooth * 0.12],
      [0.66, root],
    ]) {
      // prettier-ignore
      const a = (i + f) * step;
      const [x, y] = [Math.cos(a) * radius, Math.sin(a) * radius];
      if (i + f === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  }
  const hole = new Path();
  hole.absarc(0, 0, bore, 0, TAU, true);
  shape.holes.push(hole);
  const [inner, outer] = [bore + Math.max(0.16, r * 0.12), root - rim];
  if (spokes && outer > inner + 0.2)
    for (let i = 0; i < spokes; i++) shape.holes.push(window_(i, spokes, inner, outer, r * 0.055));
  const depth = {
    depth: thick,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    bevelSegments: 2,
    curveSegments: 18,
  };
  return new ExtrudeGeometry(shape, depth).translate(0, 0, -thick / 2);
}

// 两根辐条之间挖空的那一块：外面是弧，靠轴的一头收圆
function window_(i, n, inner, outer, half) {
  const path = new Path();
  const [from, to] = [(i / n) * TAU, ((i + 1) / n) * TAU];
  const trim = radius => Math.asin(Math.min(0.9, half / radius)); // 辐条两边是平行的，所以越往里挖得越窄
  path.absarc(0, 0, outer, from + trim(outer), to - trim(outer), false);
  path.absarc(0, 0, inner, to - trim(inner), from + trim(inner), true);
  path.closePath();
  return path;
}
