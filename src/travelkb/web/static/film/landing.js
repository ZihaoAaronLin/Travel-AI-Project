// 开场。清风徐来，水波不兴；月亮从山后面升起来，照着铁链桥，在江面上拖一道碎银。
// 江上浮起一行谱，是李斯特《钟》的第一句。24 个音按顺序弹起来，一个音落一个钟点，拼成一座钟，
// 指针走的是布达佩斯此刻的时间。
// 按下「核验」以后还是这个地方：你贴的字一个个飞起来，绕着钟走，直到模型抄完，一起被吸进钟心。
import {Group, Vector3} from '../vendor/three.js';
import {makeBanks} from './banks.js';
import {random} from './crowd.js';
import {makeLantern} from './fx.js';
import {RADIUS} from './dial.js';
import {GOLD, makeGate} from './gate.js';
import {makeGlyphs} from './glyphs.js';
import {makeCoda} from './coda.js';
import {makeGalaxy} from './galaxy.js';
import {makeNotes} from './notes.js';
import {makePane} from './pane.js';
import {BEAT, CODA, FIRST, LIGHTS, MELODY, STRIKES} from './score.js';
import {bump, clamp, easeOut, mix, ramp, smooth} from './track.js';

const HERO = {x: -21, y: 5.8, z: -6, turn: 0.24}; // 那座钟立在哪、朝哪偏一点
const EYE = {z: 68, ahead: -60}; // 镜头站在哪、朝哪看
const LENS = 50; // 镜头视角（度）
const WIDEST = 0.78; // 光圈最多开几成
const BRIDGE = -360; // 桥有多远
const MOON = {at: 0.517, from: 0.16, to: 0.34, top: 0.62, r: 0.034}; // 月亮摆在画面横着的几成处，从多高升到多高，抬头看它时多高，它有多大（弧度）
const PATH = [[18, 0, -420], [22, 0.8, -240], [34, 2, -60], [12, 3, 11], [-17, 4, 18], [-30, 8, 8]]; // prettier-ignore
const FISH = 6.5; // 水面隔几秒自己荡一圈

export function makeLanding(stage) {
  const {scene, camera, shared, water} = stage;
  const root = new Group();
  const hero = makeGate(shared, {fades: true});
  const glyphs = makeGlyphs(shared);
  const lantern = makeLantern(shared);
  const notes = makeNotes(shared);
  const coda = makeCoda(shared);
  const galaxy = makeGalaxy(stage);
  hero.group.position.set(HERO.x, HERO.y, HERO.z);
  hero.group.rotation.y = HERO.turn;
  const pane = makePane(shared, RADIUS * WIDEST, hero.group.position); // 钟心里的城，藏在叶片后面
  pane.mesh.position.z = -0.6;
  hero.group.add(pane.mesh);
  const beat = {value: -1}; // 第二遍弹到第几拍：桥上的小灯照着它一盏一盏亮
  const banks = makeBanks(shared, [{city: 'Budapest', from: 330, to: -700}], [BRIDGE], beat);
  root.add(banks, hero.group, glyphs.mesh, lantern.mesh, notes.group, coda.group, galaxy.group);
  root.visible = false;
  scene.add(root);

  // t：开场第几秒；hour：布达佩斯现在几点；busy：等模型等了几秒，没在等就是 null；done：模型回来以后第几秒；
  // room：表单左边空着的地方，占窗口宽的几成；city(光圈开了几成)：要贴在钟心里的那段片子，没有就是 null；up：抬头看月亮抬起来几成；phase：那天的月相；big：月亮半径要占窗口高的几成
  function show(
    t,
    {
      hour = 12,
      busy = null,
      done = null,
      pointer = {x: 0, y: 0},
      wide = 1,
      room = 1,
      city = () => null,
      up = 0,
      phase = 0.5,
      big = 0.1,
    },
  ) {
    // prettier-ignore
    const waited = busy ?? 0;
    const now = {
      t,
      hour,
      waited,
      up,
      big,
      wait: busy === null ? 0 : smooth(ramp(waited, 0, 3)), // 等待的样子出来了多少
      out: done === null ? 0 : ramp(done, 0, 2.6), // 收尾走到哪了
      built: 1 + (t - FIRST) / BEAT, // 弹到第几个音，钟就拼到第几个钟点
      side: mix(-14, 11, wide), // 镜头往右站多少：窗口宽，右边留给表单
      moon: Math.min(MOON.at, room - 0.055), // 月亮摆在画面横着的几成处
    };
    now.pull = smooth(ramp(now.out, 0.42, 1)); // 往钟心里吸
    now.built = Math.max(now.built, now.wait * 45); // 一打开就按「核验」的话，钟也得赶紧拼好
    now.after = now.built - MELODY.length; // 最后一个音落下以后，又过了几拍
    root.visible = true;
    stage.setSky(-15.5, -0.4, t * 0.012 + waited * 0.03);
    stage.grade.uFade.value = Math.max(1 - smooth(ramp(t, 0, 2.6)), ramp(now.out, 0.9, 1));
    stage.grade.uShake.value = 0;
    stage.grade.uExposure.value = 1.2; // 月光如水，比片子里的夜亮一点
    shared.uPhase.value = mix(0.5, phase, up);
    shared.uGaze.value = up;
    raiseMoon(now);
    turnClock(now);
    floatLantern(now);
    unroll(now, room);
    crown(now, room);
    pour(now, room);
    gatherSilver(now);
    flyLetters(now, busy !== null);
    aim(now, pointer);
    openPane(now, city);
    ripple(t);
  }

  // 画面横着 at 成的地方，是世界里往右偏多少弧度。月亮、桥、河灯按画面摆，窗口多宽都不会压着表单上的字
  const angleAt = (at, side) =>
    Math.atan((at - 0.5) * 2 * Math.tan((LENS * Math.PI) / 360) * stage.aspect()) -
    (side * 0.1) / (EYE.z - EYE.ahead);

  // 月亮慢慢升起来，正好悬在两座桥塔中间
  function raiseMoon({t, side, moon, up}) {
    const high = mix(mix(MOON.from, MOON.to, easeOut(ramp(t, 0, 11))), MOON.top, up);
    const aside = angleAt(moon, side);
    shared.uMoonDir.value.set(
      Math.sin(aside) * Math.cos(high),
      Math.sin(high),
      -Math.cos(aside) * Math.cos(high),
    );
    banks.position.x = side + Math.tan(aside) * (EYE.z - BRIDGE);
  }

  function turnClock({t, hour, waited, wait, built, after, pull}) {
    const u = hero.uniforms;
    u.uBuilt.value = built;
    hero.group.visible = built > 0;
    hero.gear.rotation.z = t * 0.012 + waited * 0.05 + pull * 1.4;
    u.uHand.value = Math.max(smooth(ramp(after, 2, 8)), wait);
    u.uArrive.value = (hour + wait * waited * 1.6) % 24; // 等的时候，指针慢慢往前走
    const bloom = smooth(ramp(t, CODA.halo - 0.9, CODA.halo + 3.4)); // 最后一个和弦响起，光圈跟着旋开
    u.uAperture.value = clamp(mix(0.7 * bloom, WIDEST, wait) + pull * 0.3);
    u.uTwist.value = t * 0.012 + waited * 0.05 + pull * 1.6;
    const lit = 0.4 * bump(after, 0, 5, 7, 18) + 0.3 * bump(t, CODA.halo - 0.1, CODA.halo + 0.5, CODA.halo + 1, CODA.halo + 5); // prettier-ignore
    u.uFlash.value = lit + wait * 0.12 + pull * 1.2;
    u.uTone.value.copy(GOLD);
  }

  // 钟心里的城。平时像隔着窗望出去，镜头扎进来的时候，窗越来越近，城就越来越贴着窗，始终填满洞口
  const eye = new Vector3();
  function openPane({side, pull}, city) {
    const near = smooth(pull);
    eye.set(side, 6.8, EYE.z).lerp(camera.position, near);
    pane.show(city(hero.uniforms.uAperture.value), eye, 1 - 0.85 * near);
  }

  // 一盏河灯，在钟和月光之间慢慢漂。片子里带路的就是它
  function floatLantern({t, after, pull, side, moon}) {
    const power = 0.8 * smooth(ramp(after, 3, 14)) * (1 - pull);
    const z = 21 + 5 * Math.sin(t * 0.013 + 1);
    const x = side + Math.tan(angleAt(moon - 0.075, side)) * (EYE.z - z) + 1.2 * Math.sin(t * 0.021);
    lantern.mesh.position.set(x, 0.95, z);
    lantern.uniforms.uPower.value = power;
    const {uLanternPos, uLanternCol} = shared; // 全场只有一盏活动的灯：平时是河灯，收尾时换成钟心里透出来的光
    if (pull > 0) uLanternPos.value.set(HERO.x, HERO.y, HERO.z + 4);
    else uLanternPos.value.copy(lantern.mesh.position);
    uLanternCol.value.setRGB(0.6, 0.4, 0.2).multiplyScalar(pull > 0 ? pull : power);
  }

  // 洒在江面上的星河，和桥上一拍亮一盏的小灯。星河在字被吸进钟心时一起隐去
  function pour({t, wait, pull, side, moon}, room) {
    const spot = (at, away) => ({x: side + Math.tan(angleAt(at, side)) * away, z: EYE.z - away});
    beat.value = (t - LIGHTS[0]) / BEAT;
    galaxy.show(t, {
      moon,
      edge: room - 0.05,
      spot,
      foot: HERO,
      power: (1 - 0.4 * wait) * (1 - smooth(ramp(pull, 0, 0.6))),
    });
  }

  // 谱子铺在表单左边那块空地里：右边不碰着字，远处那一头正对着月亮
  function unroll({t, wait, side, moon}, room) {
    const u = notes.uniforms;
    const reach = side + Math.tan(angleAt(Math.min(room - 0.045, 0.66), side)) * (EYE.z + 49);
    const squeeze = clamp((reach - HERO.x) / (35.5 - HERO.x), 0.35, 1.2);
    u.uHush.value = 1 - smooth(ramp(wait, 0, 0.6));
    notes.group.visible = t < STRIKES.at(-1) + 13 * BEAT && u.uHush.value > 0;
    u.uNow.value = t;
    u.uCenter.value.copy(hero.group.position);
    u.uTurn.value = HERO.turn;
    u.uSqueeze.value = squeeze;
    u.uFar.value = side + Math.tan(angleAt(moon, side)) * (EYE.z + 320) - mix(HERO.x, 19, squeeze);
    stage.stars.setPath(PATH.map(([x, y, z]) => [mix(HERO.x, x, squeeze), y, z])); // 碎银顺着谱子走
  }

  // 尾声：谱线飘起来绕钟一圈，在钟顶收成光环。光环留着，等字都被吸进钟心时一起隐去
  function crown({t, wait, pull}, room) {
    const u = coda.uniforms;
    const far = notes.uniforms.uSqueeze.value;
    coda.group.visible = t > CODA.rises;
    u.uNow.value = t;
    u.uHush.value = 1 - smooth(ramp(wait, 0, 0.6));
    u.uCenter.value.copy(hero.group.position);
    u.uFrom.value.set(mix(HERO.x, 32, far), 3, -25); // 谱子弹完时剩下的那一头
    const clear = room < 1; // 窗口窄，表单盖在画面上：光环正好横穿标题，就不画了
    u.uHalo.value = clear ? smooth(ramp(t, CODA.halo - 0.4, CODA.halo + 1.8)) * (1 - smooth(ramp(pull, 0, 0.4))) : 0; // prettier-ignore
  }

  // 碎银跟着音符走，也是按钟点一格一格聚成钟圈
  function gatherSilver({built, after}) {
    const {stars} = stage;
    const amount = smooth(ramp(built, -8, -2)) * (1 - smooth(ramp(after, -3, 6)));
    stars.show(amount > 0.001);
    stars.river.uCenter.value.copy(hero.group.position);
    stars.river.uTurn.value = HERO.turn;
    stars.setRiver({amount: amount * 0.15, width: 6, focus: 46, speed: 0.07, tint: [0.82, 0.9, 1], gather: built}); // prettier-ignore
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

  // 水面以下那几个钟点的音，落进江里各荡一圈；拼完钟、收尾的和弦各荡一大圈；之后隔一阵自己荡一小圈，像有鱼；
  // 河灯底下也有一点
  let last = 0;
  function ripple(t) {
    const nth = Math.floor(t / FISH);
    const crossed = at => last < at && t >= at && t - last < 0.3;
    STRIKES.forEach((at, i) => {
      const angle = ((i + 1) / 24) * Math.PI * 2; // 从正下方起，顺时针
      if (Math.cos(angle) * 13 > HERO.y && crossed(at - 0.12)) water.drop(HERO.x - Math.sin(angle) * 13, HERO.z + 2, 0.9, 0.09); // prettier-ignore
    });
    for (const at of [STRIKES.at(-1) + 0.1, CODA.halo])
      if (crossed(at)) water.drop(HERO.x, HERO.z, 3.4, 0.14);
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
  function aim({t, waited, wait, pull, side, up, big}, pointer) {
    const calm = 1 - up; // 抬头看月亮时，镜头不再跟着鼠标晃
    const drift = (Math.sin(t * 0.05) * 0.8 + pointer.x * 0.9) * calm;
    const rise = (Math.sin(t * 0.04) * 0.2 - pointer.y * 0.35) * calm;
    const closer = wait * 18 * smooth(ramp(waited, 0, 50));
    camera.fov = LENS - pull * 12;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    camera.position.set(mix(side + drift, HERO.x, pull ** 2), mix(6.8 + rise, HERO.y, pull), mix(EYE.z - closer, HERO.z + 3, pull ** 3)); // prettier-ignore
    camera.lookAt(mix(side * 0.9 + drift * 0.5, HERO.x, pull), mix(17 + rise, HERO.y, pull), mix(EYE.ahead, HERO.z - 30, pull)); // prettier-ignore
    if (up > 0) lookUp(up, big);
  }

  // 抬头：从看着江面，转到正对着月亮，镜头同时推近，让月亮的半径占窗口高的 big 成
  const ahead = new Vector3();
  function lookUp(up, big) {
    const close = Math.tan(MOON.r) / (2 * big);
    camera.getWorldDirection(ahead);
    const [yaw, tilt] = [Math.atan2(ahead.x, -ahead.z), Math.asin(ahead.y)];
    const {x, y, z} = shared.uMoonDir.value;
    const [a, h] = [mix(yaw, Math.atan2(x, -z), up), mix(tilt, Math.asin(y), up)];
    const wide = Math.tan((LENS * Math.PI) / 360);
    camera.fov = (Math.atan(wide * (close / wide) ** up) * 360) / Math.PI; // 按倍数推，看着才匀
    camera.updateProjectionMatrix();
    ahead.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
    camera.lookAt(ahead.add(camera.position));
  }

  // 月亮现在在画面哪儿：横竖都是 0 到 1
  const spot = new Vector3();
  function moonOnScreen() {
    camera.updateMatrixWorld();
    spot.copy(shared.uMoonDir.value).multiplyScalar(1000).add(camera.position).project(camera);
    return {x: spot.x / 2 + 0.5, y: 0.5 - spot.y / 2};
  }

  return {show, glyphs, moonOnScreen, hide: () => (root.visible = false)};
}
