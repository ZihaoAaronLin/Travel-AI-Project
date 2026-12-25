// 片子。每一帧问一次分镜（script.js、shots.js）「现在什么样」，照着摆好钟、镜头、河灯和天色。
import {Group, Vector3} from '../vendor/three.js';
import {makeBanks} from './banks.js';
import {makeFireworks} from './fireworks.js';
import {makeGhost, makeLantern, makeSparks} from './fx.js';
import {GOLD, IVORY, RED, dialTexture, makeGate} from './gate.js';
import {makeScript} from './script.js';
import {HEIGHT, bend, yaw} from './shots.js';
import {clamp, mix, ramp, smooth} from './track.js';

const TONE = {yellow: GOLD, red: RED, white: IVORY};
const MERGE = 0.95; // 选完同名，几座钟合成一座要几秒

export function makeFilm(stage) {
  const {scene, camera, shared, water} = stage;
  const root = new Group(); // 台上所有的钟
  const dial = dialTexture();
  const lantern = makeLantern(shared);
  const fireworks = makeFireworks(shared);
  scene.add(root, lantern.mesh, fireworks.mesh);

  let script = null;
  let banks = null; // 两岸的山和桥
  let built = ''; // 它们是照哪张图搭的
  let cast = new Map(); // 每一站的「演员」：钟、火花

  // ---- 装片子 ----

  function load(report, skies, before = null) {
    script = makeScript(report, skies, before);
    buildBanks();
    clear(root);
    cast = new Map(script.beats.map(({stop}) => [stop.key, hire(stop)]));
    return script;
  }

  function buildBanks() {
    const plan = JSON.stringify([script.spans, script.bridges]);
    if (plan === built) return; // 选完同名接着放，两岸没变，不用重搭
    if (banks) {
      scene.remove(banks);
      clear(banks);
    }
    banks = makeBanks(shared, script.spans, script.bridges);
    scene.add(banks);
    built = plan;
  }

  function hire(stop) {
    const actor = {stop, group: new Group()};
    root.add(actor.group);
    if (stop.kind === 'ghost') {
      actor.ghost = makeGhost(shared);
      actor.group.add(actor.ghost);
      return actor;
    }
    if (stop.kind === 'twin') {
      actor.twins = split(stop, actor.group);
      return actor;
    }
    actor.gate = makeGate(shared, dial);
    actor.group.add(actor.gate.group);
    if (stop.kind === 'shut') {
      actor.sparks = makeSparks(shared);
      root.add(actor.sparks.mesh);
    }
    return actor;
  }

  // 同名的几处：并排几座小一点的钟，最多摆四座
  function split(stop, group) {
    const n = Math.min(stop.options.length, 4);
    const size = n > 2 ? 0.46 : 0.58;
    return stop.options.slice(0, n).map((_, i) => {
      const gate = makeGate(shared, dial);
      gate.home = {size, x: (i - (n - 1) / 2) * 42 * size};
      group.add(gate.group);
      return gate;
    });
  }

  // ---- 每一帧 ----

  // T：片子放到第几秒；clock：真的过去了几秒，暂停的时候水和星星照样流；idle：停下来等人选了几秒
  function show(T, clock = T, idle = 0) {
    const now = script.at(T, idle);
    stage.setSky(now.altitude, now.heading, now.hour);
    if (now.back > 0.5) shared.uMoonDir.value.set(now.homeward.x, 0.24, now.homeward.z).normalize(); // 转过身来，月亮挂在来路上
    aim(now, T);
    for (const [key, look] of now.gates) act(cast.get(key), look, now, T, clock);
    lead(now.lantern);
    celebrate(now);
    ripple(T, now);
    stage.stars.show(false);
    stage.grade.uFade.value = now.fade;
    stage.grade.uShake.value = clamp(now.shake * 0.25);
    return now;
  }

  const target = new Vector3();
  function aim({eye, look, roll, shake, fov}, T) {
    camera.position.set(eye.x, eye.y, eye.z);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(target.set(look.x, look.y, look.z));
    if (shake > 0.002) {
      camera.position.y += Math.sin(T * 38) * shake * 0.07;
      camera.position.z += shake * 0.25; // 被顶回来一点点
    }
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function act(actor, look, now, T, clock) {
    actor.group.position.set(bend(look.z), look.y, look.z);
    actor.group.rotation.y = -yaw(look.z);
    actor.group.visible = Math.abs(look.z - now.eye.z) < 1500 && look.y > -24;
    if (actor.gate) pose(actor.gate, look, actor.stop);
    if (actor.twins) actor.twins.forEach((gate, i) => poseTwin(actor, gate, i, look, clock));
    if (actor.ghost) actor.ghost.rotation.z = T * 0.06;
    if (actor.sparks)
      spark(
        actor.sparks,
        now.sparks.find(hit => hit.key === actor.stop.key),
      );
  }

  function pose({uniforms: u, gear}, look, stop) {
    u.uOpenAt.value = stop.openAt ?? -1;
    u.uCloseAt.value = stop.closeAt ?? -1;
    u.uLastEntry.value = stop.lastEntry ?? 99;
    u.uReveal.value = look.reveal;
    u.uHand.value = look.hand;
    u.uArrive.value = (look.arrive + 24) % 24;
    u.uAperture.value = clamp(look.aperture, 0, 1.02);
    u.uAlarm.value = look.alarm;
    u.uFlash.value = look.flash;
    u.uVeil.value = look.mist;
    u.uTwist.value = look.twist;
    u.uTone.value.copy(TONE[look.tone]);
    gear.rotation.z = look.spin;
  }

  // 几座钟轮流亮，等人选；选中的那座长大、挪到正中，别的沉下去
  function poseTwin({stop, picked}, gate, i, look, clock) {
    const done = picked ? smooth(ramp(clock, picked.at, picked.at + MERGE)) : 0;
    const mine = picked?.index === i;
    const alarm = (0.16 + 0.1 * Math.sin(clock * 1.2 + i * Math.PI)) * (1 - done);
    pose(gate, {...look, alarm, reveal: 0, spin: look.spin + done * (mine ? 0.5 : -0.4)}, stop);
    gate.group.scale.setScalar(mine ? mix(gate.home.size, 1, done) : gate.home.size);
    gate.group.position.set(mine ? mix(gate.home.x, 0, done) : gate.home.x, mine ? 0 : -30 * done * done, 0);
  }

  function spark({mesh, uniforms}, hit) {
    mesh.visible = hit !== undefined;
    if (!hit) return;
    uniforms.uAge.value = hit.age;
    uniforms.uFrom.value.set(hit.x, HEIGHT, hit.z + 0.8);
    uniforms.uTurn.value = -yaw(hit.z);
    uniforms.uResolution.value = camera.aspect;
  }

  // 河灯也是一盏真的灯，照着它经过的钟和水面
  function lead({x, z, power}) {
    lantern.mesh.position.set(x, 0.95, z);
    lantern.uniforms.uPower.value = power;
    shared.uLanternPos.value.copy(lantern.mesh.position);
    shared.uLanternCol.value
      .setRGB(0.62, 0.38, 0.18)
      .multiplyScalar(power * mix(0.5, 1.1, shared.uNight.value));
  }

  // 烟花炸开的那一下，把那盏灯借过去照亮两岸
  function celebrate({feast, party}) {
    fireworks.show(feast, party, camera.aspect);
    const burst = feast > 0 && fireworks.flash(feast);
    if (!burst) return;
    shared.uLanternPos.value.set(party.x + burst.x, burst.y * 0.8, party.z + burst.z);
    shared.uLanternCol.value.copy(burst.color).multiplyScalar(burst.power * 26);
  }

  // 钟升起来、落下去、开门、撞上，水面都荡一圈；河灯漂过的地方留一串小圈。
  // 只在往下放的时候荡：拖进度条是一下跳过去的，不算
  let last = 0;
  let wake = 0;
  function ripple(T, now) {
    const [from, passed] = [last, T - last];
    last = T;
    if (passed <= 0 || passed > 0.3) return;
    for (const [at, key, ahead, push] of script.splashes) {
      if (at <= from || at > T) continue;
      const z = script.z[key] + ahead;
      water.drop(bend(z), z, 2.6, push * 0.2);
    }
    wake += passed;
    if (wake < 0.28 || now.lantern.power < 0.1) return;
    wake = 0;
    water.drop(now.lantern.x, now.lantern.z, 0.9, 0.05);
  }

  // ---- 上台、下台、选钟 ----

  function present(visible) {
    if (visible) camera.clearViewOffset();
    root.visible = visible;
    lantern.mesh.visible = visible;
    if (!visible) fireworks.mesh.visible = false;
    if (banks) banks.visible = visible;
  }

  function pick(key, index, clock) {
    const actor = cast.get(key);
    if (actor?.twins) actor.picked = {index, at: clock};
  }

  // 同名那几座钟在屏幕上的位置，0 到 1：选项按钮要摆在钟上
  function places(key) {
    return (cast.get(key)?.twins ?? []).map(({group}) => {
      group.getWorldPosition(target);
      target.y = HEIGHT + 1;
      target.project(camera);
      return {x: target.x / 2 + 0.5, y: 0.5 - target.y / 2};
    });
  }

  return {
    load,
    show,
    pick,
    places,
    dial,
    hide: () => present(false),
    reveal: () => present(true),
    get script() {
      return script;
    },
  };
}

// 拆台：把显存还回去。标了 shared 的模型和材质大家都在用，留着
export function clear(group) {
  group.traverse(({geometry, material}) => {
    if (geometry && !geometry.userData.shared) geometry.dispose();
    if (material && !material.userData.shared) material.dispose();
  });
  group.clear();
}
