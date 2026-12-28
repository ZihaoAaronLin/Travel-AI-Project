// 柱廊那一幕的布景总管：片头的几张照片（plates.js）、从穹顶到石盘的广场（square.js、dome.js），和头顶的天。
// 先演什么后演什么见 visit.js，飞行路线见 arrive.js，片头的镜头表见 reel.js，天怎么亮见 dawn.js。
import {Color, Vector3} from '../vendor/three.js';
import {LANDING, LENS, arriveAt} from './arrive.js';
import {GLORY, NIGHT, dawnAt} from './dawn.js';
import {fetchPhotos, loadPhotos} from './photos.js';
import {makePlates} from './plates.js';
import {PHOTOS, reelAt} from './reel.js';
import {SCENERY, makeSquare} from './square.js';
import {mix, ramp, smooth} from './track.js';

const CLOSE = 31; // 正对着一站时，凑近一点
const GILDED = 0.4; // 落地以后还留几成金色
const EAST = 1.05; // 太阳从右手边画面外面升起来（弧度）
const FEET = [25, -1.22]; // 站名写在哪儿：离石盘几米、比眼睛低多少。灯在石地上拖出来的那道光正好连着它
const LEAST = 0.6; // 落地以后，左右至少看得见这么开（正切）：窗口窄的时候镜头放宽，站名才不会被切掉
const MOST = 0.47; // 起飞的时候，左右至多看这么开：再宽就看到照片的边了
const INDOORS = {outdoors: false, haze: false, floor: null}; // 放片头照片的时候，天和星星都不用画
const NEEDED = [...SCENERY, ...PHOTOS];

export function makePiazza(stage) {
  const {shared, camera} = stage;
  let [square, plates] = [null, null];
  let place = stage.places.hall;
  let [begun, wanted, broken] = [false, false, false];

  // 开始载入照片。now：有人等着看了，别慢慢来
  function load(now = false) {
    wanted ||= now;
    if (begun) return;
    begun = true;
    loadPhotos(NEEDED, stage.renderer, () => wanted).then(set, () => (broken = true));
  }
  function set(maps) {
    square = makeSquare(stage, maps);
    plates = makePlates(stage, maps);
    hide();
  }

  const colours = look => Object.entries(look).map(([name, hex]) => [name, new Color(hex)]);
  const [night, glory] = [colours(NIGHT), colours(GLORY)];
  function paint(look, share) {
    for (const [name, color] of look) (shared[name]?.value ?? stage.look[name]).lerp(color, share);
  }
  // 天色、满天的星、调色。now 见 dawn.js
  function heavens(t, now, fade) {
    stage.setSky(now.altitude, EAST, t * 0.012 - now.turned * 1.6); // 时间快进，云也跟着飞
    stage.stars.show(false);
    shared.uPole.value.set(...now.axis, now.turned);
    shared.uMoonlight.value.setRGB(0, 0, 0); // 照片是没有月亮的晚上拍的
    shared.uLanternCol.value.setRGB(0, 0, 0);
    stage.sky.material.uniforms.uBand.value = 0;
    paint(night, now.night);
    paint(glory, now.glory);
    const {uExposure, uFade, uShake} = stage.grade;
    [uExposure.value, uFade.value, uShake.value] = [1, fade, 0];
  }

  // t：第几秒；power、shut：每一间灯多亮、门关了几成；turn：转头看哪边；zoom：凑近看几成；aside：离圆心偏了几米；
  // dawn：天开始亮以后第几秒；dt：离上一帧多久；fade：画面还有几成是黑的
  function show(t, {power, shut, turn = 0, zoom = 0, aside = 0, dawn = 0, dt = 0, fade = 0}) {
    const now = dawnAt(dawn);
    heavens(t, now, fade);
    if (t < 0 && fade > 0.99) rehearse(power, shut);
    if (t < 0) return project(t);
    plates.hide();
    place = stage.places.hall;
    const air = arriveAt(t);
    const [x, y, z] = air.eye;
    square.show({
      ...air,
      eye: [x + Math.cos(turn) * aside, y, z + Math.sin(turn) * aside],
      yaw: air.yaw + turn,
      fov: mix(fit(air.fov, t), CLOSE, t < LANDING ? 0 : zoom),
      gold: mix(air.gold, 1, GILDED),
      ...{power, shut, day: now.day, sun: now.sun, line: now.line},
    });
    stage.smear.follow(air.rush, dt);
  }
  // 窗口不是十六比九的时候，视角跟着调一调
  const degrees = open => (Math.atan(open / stage.aspect()) * 360) / Math.PI;
  function fit(fov, t) {
    const extra = Math.max(Math.min(degrees(LEAST), 60) - LENS, 0) * smooth(ramp(t, 5.4, LANDING));
    const edge = mix(degrees(MOST), 180, smooth(ramp(t, 1.6, 2.8)));
    return Math.min(fov, edge) + extra;
  }
  function project(t) {
    square.hide();
    plates.show(reelAt(t));
    place = INDOORS;
  }
  function wait() {
    stage.grade.uFade.value = 1;
    stage.render(0, INDOORS);
  }
  // 广场、动态模糊，头一次用到都要顿一下。趁开头这几帧全黑，先空跑一遍，飞起来就不卡了
  let rehearsed = false;
  function rehearse(power, shut) {
    if (rehearsed) return;
    rehearsed = true;
    square.show({...arriveAt(4.4), power, shut});
    stage.smear.follow(1, 1 / 60);
    stage.render(0, stage.places.hall);
  }

  // bays：每一站在什么方向。站名在屏幕上写在哪儿，都是 0 到 1；seen：在不在镜头前面
  const spot = new Vector3();
  function places(bays) {
    camera.updateMatrixWorld();
    return bays.map(({at}) => {
      spot.set(Math.sin(at) * FEET[0], FEET[1], -Math.cos(at) * FEET[0]).project(camera);
      return {x: (spot.x + 1) / 2, y: (1 - spot.y) / 2, seen: spot.z < 1 && Math.abs(spot.x) < 0.97};
    });
  }

  function hide() {
    camera.clearViewOffset();
    square?.hide();
    plates?.hide();
  }
  return {
    fetch: () => fetchPhotos(NEEDED),
    load,
    show,
    hide,
    wait,
    places,
    place: () => place,
    ready: () => square !== null,
    broken: () => broken,
  };
}
