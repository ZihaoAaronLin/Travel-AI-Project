// 片子。每一帧问一次分镜（script.js、shots.js）「现在什么样」，照着摆好钟、镜头、彗星和天色。
import {Group, Vector3} from '../vendor/three.js';
import {makeCity, setHillMaterial} from './city.js';
import {makeFireworks} from './fireworks.js';
import {makeComet, makeGhost, makeSparks} from './fx.js';
import {GOLD, IVORY, RED, dialTexture, makeGate} from './gate.js';
import {makeScript} from './script.js';
import {HEIGHT, bend, yaw} from './shots.js';
import {clamp, mix, ramp, smooth} from './track.js';

const TONE = {yellow: GOLD, red: RED, white: IVORY};
const MERGE = 0.95; // 选完同名，几座钟合成一座要几秒

export function makeFilm(stage) {
  const {scene, camera, shared} = stage;
  const root = new Group(); // 台上所有的钟
  const dial = dialTexture();
  const comet = makeComet(shared);
  const fireworks = makeFireworks(shared);
  setHillMaterial(shared);
  scene.add(root, comet.mesh, fireworks.mesh);

  let script = null;
  let city = null;
  let built = ''; // 现在这座城市是照哪张图搭的
  let cast = new Map(); // 每一站的「演员」：钟、火花

  // ---- 装片子 ----

  function load(report, skies, before = null) {
    script = makeScript(report, skies, before);
    buildCity();
    clear(root);
    cast = new Map(script.beats.map(({stop}) => [stop.key, hire(stop)]));
    return script;
  }

  function buildCity() {
    const plan = JSON.stringify([script.spans, script.bridges]);
    if (plan === built) return; // 选完同名接着放，两岸没变，不用重搭
    if (city) {
      scene.remove(city);
      clear(city);
    }
    city = makeCity(shared, script.spans, script.bridges);
    scene.add(city);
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
    aim(now, T);
    for (const [key, look] of now.gates) act(cast.get(key), look, now, T, clock);
    lead(now.comet);
    celebrate(now);
    layRoute(now);
    ripple(now.rings, clock);
    stage.stars.show(false);
    stage.sky.material.uniforms.uShaft.value.w = 0;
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
    u.uMist.value = look.mist;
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

  // 彗星也是一盏灯，照着它经过的钟和水面
  function lead({x, y, z, power}) {
    comet.mesh.position.set(x, y, z);
    comet.uniforms.uPower.value = power;
    shared.uCometPos.value.copy(comet.mesh.position);
    const glow = power * mix(0.55, 1.2, shared.uNight.value);
    shared.uCometCol.value.setRGB(0.62, 0.42, 0.23).multiplyScalar(glow);
  }

  // 烟花炸开的那一下，把那盏灯借过去照亮两岸
  function celebrate({feast, party}) {
    fireworks.show(feast, party, camera.aspect);
    const burst = feast > 0 && fireworks.flash(feast);
    if (!burst) return;
    shared.uCometPos.value.set(party.x + burst.x, burst.y * 0.8, party.z + burst.z);
    shared.uCometCol.value.copy(burst.color).multiplyScalar(burst.power * 26);
  }

  // 星路一次只铺 900 米：平时铺在前面，转身以后铺在身后
  function layRoute({eye, back, path, stop, gold}) {
    const {route, routePoints} = stage.stars;
    const turned = back > 0.5;
    routePoints.visible = true;
    route.uAmount.value = mix(0.32, 0.4, shared.uNight.value) * path * Math.abs(Math.cos(back * Math.PI));
    route.uFrom.value = turned ? -eye.z - 880 : -eye.z - 40;
    route.uBack.value = turned ? 1 : 0;
    route.uStop.value = stop;
    route.uGold.value = gold;
  }

  function ripple(rings, clock) {
    const {uRings, uFlow} = stage.water.material.uniforms;
    uFlow.value = clock;
    uRings.value.forEach((slot, i) => {
      const ring = rings[i];
      if (ring) slot.set(ring.x, ring.z, ring.age, ring.size);
      else slot.set(0, 0, -99, 0); // 空着
    });
  }

  // ---- 上台、下台、选钟 ----

  function present(visible) {
    if (visible) camera.clearViewOffset();
    root.visible = visible;
    comet.mesh.visible = visible;
    if (!visible) fireworks.mesh.visible = false;
    if (city) city.visible = visible;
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
