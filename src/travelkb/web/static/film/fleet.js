// 一串河灯。主题弹第二遍时，前半句 24 拍，一拍点一盏，从跟前一盏一盏亮过去，一直亮到桥底下、月亮底下。
// 每一盏在哪、多亮，全由「开场第几秒」算，不记状态。
import {Group} from '../vendor/three.js';
import {random} from './crowd.js';
import {makeLantern} from './fx.js';
import {LIGHTS} from './score.js';
import {Track, bump, mix, ramp, smooth} from './track.js';

const [NEAR, FAR] = [27, 300]; // 头一盏、最后一盏离镜头几米
// 灯在画面里排成一条弯弯的水路：[走到几成, 比月亮偏右几成]。尽头正好在月亮底下
const LANE = new Track([[0, 0.094], [0.2, 0.05], [0.4, -0.03], [0.6, -0.022], [0.8, 0.024], [1, 0]]); // prettier-ignore

export function makeFleet(shared) {
  const next = random(10821);
  const boats = LIGHTS.map((at, i) => {
    const u = i / (LIGHTS.length - 1);
    const away = NEAR * (FAR / NEAR) ** (u ** 0.82) * mix(0.96, 1.04, next()); // 一盏比一盏远，隔得也越来越开
    return {...makeLantern(shared), at, u, away, aside: mix(-0.008, 0.008, next()), phase: next() * 90};
  });
  const group = new Group();
  group.add(...boats.map(boat => boat.mesh));
  for (const {uniforms, u, phase} of boats) {
    uniforms.uSize.value = mix(1.05, 1.9, u);
    uniforms.uPhase.value = phase;
  }

  // spot(横着几成, 离镜头几米) → 水面上哪一点；moon、edge：月亮在画面横着几成处、最右能到几成处；dim：整串暗下去多少
  function show(t, {moon, edge, dim, spot}) {
    group.visible = t > LIGHTS[0] && dim < 1;
    const bend = edge - moon > 0.07 ? 1 : -0.75; // 月亮右边没地方了，水路就往左弯
    for (const {mesh, uniforms, at, u, away, aside, phase} of boats) {
      const since = Math.max(0, t - at);
      const adrift = 16 * (1 - Math.exp(-since / 70)); // 点亮以后，顺着水慢慢漂远一点
      const place = Math.min(moon + bend * LANE.at(u) + aside + 0.004 * Math.sin(t * 0.2 + phase), edge);
      const {x, z} = spot(place, away + adrift);
      const size = uniforms.uSize.value;
      mesh.position.set(x, (0.86 + 0.05 * Math.sin(t * 0.9 + phase)) * size, z);
      // 点着的一刹那亮一下，再稳下来；远的隔着江雾，暗一点
      const flame = smooth(ramp(since, 0, 0.5)) * 0.66 + 0.6 * bump(since, 0, 0.15, 0.25, 1.2);
      uniforms.uPower.value = flame * mix(1, 0.7, u) * (1 - dim);
      mesh.visible = uniforms.uPower.value > 0.002;
    }
  }
  return {group, show, boats};
}
