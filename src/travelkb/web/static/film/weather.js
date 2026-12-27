// 柱廊里天是什么样。飞进来的一路上，特写是全黑的，然后从黄昏入夜，见 prelude.js 和 flight.js；落地以后从夜里往天亮走，见 dawn.js。
// 天已经亮过，走开再回来，从第一步起就是早晨。
// t：第几秒；dawn：天开始亮以后第几秒，还没开始就是 0。纯计算，tests/workflow/test_film_weather.py 单独拿出来测。
import {dawnAt} from './dawn.js';
import {LANDING, flightAt} from './flight.js';
import {preludeAt} from './prelude.js';

export function weatherAt(t, dawn) {
  const now = dawnAt(dawn);
  // heading：太阳在哪边，0 是正前方；dusk：黄昏还剩几成；world：外面的世界亮着几成；evening：两岸的灯亮到几成
  if (t >= LANDING || dawn > 0) return {...now, heading: 0, dusk: 0, world: 1, evening: 1 - now.day * 1.6};
  const {altitude, exposure, sky, dusk, evening, world = 1} = t < 0 ? preludeAt(t) : flightAt(t);
  const lit = {moon: now.moon * world, evening: evening * world};
  return {...now, ...lit, altitude, exposure, dusk, world, turned: sky, heading: Math.PI};
}
