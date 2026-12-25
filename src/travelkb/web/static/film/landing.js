// 开场。清风徐来，水波不兴；月亮从山后面升起来，照着铁链桥，在江面上拖一道碎银。
// 碎银从水上飘起来，聚成一座钟，指针走的是布达佩斯此刻的时间。
// 按下「核验」以后还是这个地方：你贴的字一个个飞起来，绕着钟走，直到模型抄完，一起被吸进钟心。
import {Group} from '../vendor/three.js';
import {makeBanks} from './banks.js';
import {random} from './crowd.js';
import {makeLantern} from './fx.js';
import {GOLD, makeGate} from './gate.js';
import {makeGlyphs} from './glyphs.js';
import {bump, clamp, easeOut, mix, ramp, smooth} from './track.js';

const HERO = {x: -21, y: 5.8, z: -6, turn: 0.24}; // 那座钟立在哪、朝哪偏一点
const EYE = {z: 68, ahead: -60}; // 镜头站在哪、朝哪看
const LENS = 50; // 镜头视角（度）
const BRIDGE = -360; // 桥有多远
const MOON = {at: 0.517, from: 0.16, to: 0.34}; // 月亮摆在画面横着的几成处，从多高升到多高（弧度）
const PATH = [[14, 0, -420], [2, 0.3, -240], [-6, 0.7, -120], [-13, 2, -44], [HERO.x, HERO.y, HERO.z], [-20, 9, 30]]; // prettier-ignore
const FISH = 6.5; // 水面隔几秒自己荡一圈

export function makeLanding(stage, dial) {
  const {scene, camera, shared, water} = stage;
  const root = new Group();
  const hero = makeGate(shared, dial, {fades: true});
  const glyphs = makeGlyphs(shared);
  const lantern = makeLantern(shared);
  hero.group.position.set(HERO.x, HERO.y, HERO.z);
  hero.group.rotation.y = HERO.turn;
  const banks = makeBanks(shared, [{city: 'Budapest', from: 330, to: -700}], [BRIDGE]);
  root.add(banks, hero.group, glyphs.mesh, lantern.mesh);
  root.visible = false;
  scene.add(root);

  // t：开场第几秒；hour：布达佩斯现在几点；busy：等模型等了几秒，没在等就是 null；done：模型回来以后第几秒；
  // room：表单左边空着的地方，占窗口宽的几成
  function show(t, {hour = 12, busy = null, done = null, pointer = {x: 0, y: 0}, wide = 1, room = 1}) {
    const waited = busy ?? 0;
    const now = {
      t,
      hour,
      waited,
      wait: busy === null ? 0 : smooth(ramp(waited, 0, 3)), // 等待的样子出来了多少
      out: done === null ? 0 : ramp(done, 0, 2.6), // 收尾走到哪了
      solid: ramp(t, 4, 8), // 钟从碎银里凝出来多少
      side: mix(-14, 11, wide), // 镜头往右站多少：窗口宽，右边留给表单
      moon: Math.min(MOON.at, room - 0.055), // 月亮摆在画面横着的几成处
    };
    now.pull = smooth(ramp(now.out, 0.42, 1)); // 往钟心里吸
    now.solid = Math.max(now.solid, now.wait); // 一打开就按「核验」的话，钟也得赶紧出来
    root.visible = true;
    stage.setSky(-15.5, -0.4, t * 0.012 + waited * 0.03);
    stage.grade.uFade.value = Math.max(1 - smooth(ramp(t, 0, 2.6)), ramp(now.out, 0.9, 1));
    stage.grade.uShake.value = 0;
    stage.grade.uExposure.value = 1.2; // 月光如水，比片子里的夜亮一点
    raiseMoon(now);
    turnClock(now);
    floatLantern(now);
    gatherSilver(now);
    flyLetters(now, busy !== null);
    aim(now, pointer);
    ripple(t);
  }

  // 画面横着 at 成的地方，是世界里往右偏多少弧度。月亮、桥、河灯按画面摆，窗口多宽都不会压着表单上的字
  const angleAt = (at, side) =>
    Math.atan((at - 0.5) * 2 * Math.tan((LENS * Math.PI) / 360) * stage.aspect()) -
    (side * 0.1) / (EYE.z - EYE.ahead);

  // 月亮慢慢升起来，正好悬在两座桥塔中间
  function raiseMoon({t, side, moon}) {
    const high = mix(MOON.from, MOON.to, easeOut(ramp(t, 0, 11)));
    const aside = angleAt(moon, side);
    shared.uMoonDir.value.set(
      Math.sin(aside) * Math.cos(high),
      Math.sin(high),
      -Math.cos(aside) * Math.cos(high),
    );
    banks.position.x = side + Math.tan(aside) * (EYE.z - BRIDGE);
  }

  function turnClock({t, hour, waited, wait, solid, pull}) {
    const u = hero.uniforms;
    u.uPresence.value = solid;
    hero.group.visible = solid > 0;
    hero.gear.rotation.z = t * 0.012 + waited * 0.05 + pull * 1.4;
    u.uHand.value = Math.max(smooth(ramp(t, 6.8, 8.4)), wait);
    u.uArrive.value = (hour + wait * waited * 1.6) % 24; // 等的时候，指针慢慢往前走
    u.uAperture.value = clamp(mix(0.7 * smooth(ramp(t, 7, 11)), 0.78, wait) + pull * 0.3);
    u.uTwist.value = t * 0.012 + waited * 0.05 + pull * 1.6;
    u.uFlash.value = 0.4 * bump(t, 5.4, 6.8, 7.2, 10) + wait * 0.12 + pull * 1.2;
    u.uTone.value.copy(GOLD);
  }

  // 一盏河灯，在钟和月光之间慢慢漂。片子里带路的就是它
  function floatLantern({t, pull, side, moon}) {
    const power = 0.8 * smooth(ramp(t, 6.4, 9.4)) * (1 - pull);
    const z = 21 + 5 * Math.sin(t * 0.013 + 1);
    const x = side + Math.tan(angleAt(moon - 0.075, side)) * (EYE.z - z) + 1.2 * Math.sin(t * 0.021);
    lantern.mesh.position.set(x, 0.95, z);
    lantern.uniforms.uPower.value = power;
    const {uLanternPos, uLanternCol} = shared; // 全场只有一盏活动的灯：平时是河灯，收尾时换成钟心里透出来的光
    if (pull > 0) uLanternPos.value.set(HERO.x, HERO.y, HERO.z + 4);
    else uLanternPos.value.copy(lantern.mesh.position);
    uLanternCol.value.setRGB(0.6, 0.4, 0.2).multiplyScalar(pull > 0 ? pull : power);
  }

  // 月光底下那道碎银，贴着水面飘过来，聚成一圈；钟就在那一圈里凝出来，碎银跟着隐去
  function gatherSilver({t}) {
    const {stars} = stage;
    const amount = bump(t, 1.4, 3.6, 5.6, 8.4);
    stars.show(amount > 0.001);
    stars.river.uCenter.value.copy(hero.group.position).setY(HERO.y);
    stars.river.uTurn.value = HERO.turn;
    stars.setPath(PATH);
    stars.setRiver({amount: amount * 0.42, width: 9, focus: 46, speed: 0.05, tint: [0.82, 0.9, 1], gather: smooth(ramp(t, 2, 5.4))}); // prettier-ignore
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

  // 钟凝出来的时候，水面荡开一大圈；之后隔一阵自己荡一小圈，像有鱼；河灯底下也有一点
  let last = 0;
  function ripple(t) {
    const nth = Math.floor(t / FISH);
    const crossed = at => last < at && t >= at && t - last < 0.3;
    if (crossed(5.4)) water.drop(HERO.x, HERO.z, 3.4, 0.14);
    const beat = Math.floor(t / 1.9) * 1.9;
    if (beat > 7 && crossed(beat)) water.drop(lantern.mesh.position.x, lantern.mesh.position.z, 0.7, 0.02);
    if (nth > 1 && crossed(nth * FISH)) {
      const next = random(nth * 104729);
      next();
      water.drop(mix(-14, 34, next()), mix(46, -8, next()), 0.7, 0.1);
    }
    last = t;
  }

  // 镜头几乎不动，等得久就慢慢往钟那边靠；模型抄完，一头扎进钟心
  function aim({t, waited, wait, pull, side}, pointer) {
    const drift = Math.sin(t * 0.05) * 0.8 + pointer.x * 0.9;
    const rise = Math.sin(t * 0.04) * 0.2 - pointer.y * 0.35;
    const closer = wait * 18 * smooth(ramp(waited, 0, 50));
    camera.fov = LENS - pull * 12;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    camera.position.set(mix(side + drift, HERO.x, pull ** 2), mix(6.8 + rise, HERO.y, pull), mix(EYE.z - closer, HERO.z + 3, pull ** 3)); // prettier-ignore
    camera.lookAt(mix(side * 0.9 + drift * 0.5, HERO.x, pull), mix(17 + rise, HERO.y, pull), mix(EYE.ahead, HERO.z - 30, pull)); // prettier-ignore
  }

  return {show, glyphs, hide: () => (root.visible = false)};
}
