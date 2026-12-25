// 开场。夜里的多瑙河，一道银河从高处落下来，聚成一座钟；指针走的是布达佩斯此刻的时间。
// 按下「核验」以后还是这个地方：你贴的字一个个飞起来，绕着钟走，直到模型抄完，一起被吸进钟心。
import {Group} from '../vendor/three.js';
import {makeCity, setHillMaterial} from './city.js';
import {GOLD, makeGate} from './gate.js';
import {makeGlyphs} from './glyphs.js';
import {bump, clamp, easeOut, mix, ramp, smooth} from './track.js';

const HERO = {x: -17, y: 5.8, z: -6, turn: 0.2}; // 那座钟立在哪、朝哪偏一点
const SOURCE = [-134, 262, -238]; // 银河从天上哪儿来
const PATH = [[-190, 420, -320], [-134, 258, -238], [-70, 100, -132], [-22, 12, -26], [16, 1.4, 34], [70, 0.8, 70]]; // prettier-ignore

export function makeLanding(stage, dial) {
  const {scene, camera, shared} = stage;
  const root = new Group();
  const hero = makeGate(shared, dial);
  const glyphs = makeGlyphs(shared);
  setHillMaterial(shared);
  hero.group.position.set(HERO.x, HERO.y, HERO.z);
  hero.group.rotation.y = HERO.turn;
  root.add(makeCity(shared, [{city: 'Budapest', from: 330, to: -700}], [-330]), hero.group, glyphs.mesh);
  root.visible = false;
  scene.add(root);

  // t：开场第几秒；hour：布达佩斯现在几点；busy：等模型等了几秒，没在等就是 null；done：模型回来以后第几秒
  function show(t, {hour = 12, busy = null, done = null, pointer = {x: 0, y: 0}, wide = 1}) {
    const waited = busy ?? 0;
    const now = {
      t,
      hour,
      waited,
      wait: busy === null ? 0 : smooth(ramp(waited, 0, 3)), // 等待的样子出来了多少
      out: done === null ? 0 : ramp(done, 0, 2.6), // 收尾走到哪了
      solid: smooth(ramp(t, 3.4, 5.6)), // 钟从星光里显出来多少
    };
    now.pull = smooth(ramp(now.out, 0.42, 1)); // 往钟心里吸
    root.visible = true;
    stage.setSky(-15.5, -0.4, t * 0.012 + waited * 0.03);
    stage.grade.uFade.value = Math.max(1 - smooth(ramp(t, 0, 2.2)), ramp(now.out, 0.9, 1));
    stage.grade.uShake.value = 0;
    turnClock(now);
    pourStars(now);
    flyLetters(now, busy !== null);
    aim(now, pointer, wide);
    stage.water.material.uniforms.uFlow.value = t * 0.7;
    stage.water.material.uniforms.uRings.value.forEach((ring, i) => {
      if (i) ring.set(0, 0, -99, 0);
      else ring.set(HERO.x, HERO.z, t - 4.2, 0.7); // 钟落进水里，荡开一圈
    });
  }

  function turnClock({t, hour, waited, wait, solid, pull}) {
    const u = hero.uniforms;
    hero.group.visible = solid > 0.01;
    hero.group.position.y = HERO.y - 3 * (1 - easeOut(solid));
    hero.gear.rotation.z = t * 0.03 + waited * 0.12 + pull * 2;
    u.uHand.value = solid;
    u.uArrive.value = (hour + wait * waited * 1.6) % 24; // 等的时候，指针慢慢往前走
    u.uAperture.value = clamp(mix(0.7 * smooth(ramp(t, 5, 8)), 0.78, wait) + pull * 0.3);
    u.uTwist.value = t * 0.015 + waited * 0.06 + pull * 2;
    u.uFlash.value =
      0.5 * Math.exp(-Math.max(t - 4.6, 0) * 0.9) * ramp(t, 3.6, 4.6) + wait * 0.12 + pull * 1.2;
    u.uTone.value.copy(GOLD);
    shared.uCometPos.value.set(HERO.x - 9, HERO.y + 24, HERO.z + 13); // 星光从左上方照下来，给青铜勾一道亮边
    shared.uCometCol.value.setRGB(0.66, 0.76, 0.95).multiplyScalar(9 * solid + 4 * pull);
  }

  // 银河：左上角的高处，穿过钟心，贴着水面往右下角流走
  function pourStars({t, wait, solid, pull}) {
    const {stars, sky} = stage;
    stars.routePoints.visible = false;
    stars.show(true);
    stars.river.uCenter.value.copy(hero.group.position).setY(HERO.y);
    stars.river.uTurn.value = HERO.turn;
    stars.setPath(PATH);
    const amount = smooth(ramp(t, 0.4, 3.4)) * mix(1, 0.62, solid) * (1 + wait * 0.2) * (1 - pull * 0.5); // 钟出来以后，星星就退到后面去
    stars.setRiver({
      amount: amount * 0.62,
      width: 27,
      focus: 62,
      speed: 0.034,
      tint: [0.58, 0.72, 0.98],
      gather: bump(t, 0.6, 4.6, 5.8, 10.5),
      spill: 1,
    });
    const to = SOURCE.map((v, i) => v - camera.position.toArray()[i]);
    const far = Math.hypot(...to);
    sky.material.uniforms.uShaft.value.set(
      to[0] / far,
      to[1] / far,
      to[2] / far,
      0.42 * smooth(ramp(t, 0, 4)),
    );
  }

  function flyLetters({waited, out}, flying) {
    const g = glyphs.uniforms;
    glyphs.mesh.visible = flying && out < 1;
    g.uCenter.value.set(HERO.x, HERO.y + 0.6, HERO.z);
    g.uAmount.value = 0.62;
    g.uLift.value = flying ? ramp(waited, 0.05, 3.6) : 0;
    g.uLight.value = smooth(ramp(out, 0.02, 0.3)); // 模型抄下来的地名亮成金色
    g.uEnd.value = ramp(out, 0.4, 0.96);
  }

  // 镜头几乎不动，等得久就慢慢往钟那边靠；模型抄完，一头扎进钟心
  function aim({t, waited, wait, pull}, pointer, wide) {
    const drift = Math.sin(t * 0.07) * 1.1 + pointer.x * 1.3;
    const rise = Math.sin(t * 0.06) * 0.3 - pointer.y * 0.5;
    const side = mix(-9, 11, wide); // 窗口宽，右边留给输入框
    const closer = wait * 18 * smooth(ramp(waited, 0, 50));
    const to = (from, goal, u) => mix(from, goal, u);
    camera.fov = 50 - pull * 12;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    camera.position.set(to(side + drift, HERO.x, pull ** 2), to(6.8 + rise, HERO.y, pull), to(68 - closer, HERO.z + 3, pull ** 3)); // prettier-ignore
    camera.lookAt(
      to(side * 0.9 + drift * 0.5, HERO.x, pull),
      to(17 + rise, HERO.y, pull),
      to(-60, HERO.z - 30, pull),
    );
  }

  return {show, glyphs, hide: () => (root.visible = false)};
}
