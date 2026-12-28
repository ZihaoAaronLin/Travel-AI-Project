// 载入 vendor/rome 里的照片。平时在后台一张一张慢慢来，不和正在放的画面抢；有人等着看了，就一起来。
import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter} from '../vendor/three.js';

const FOLDER = '/static/vendor/rome';
const rest = ms => new Promise(done => setTimeout(done, ms));

async function photo(name) {
  const answer = await fetch(`${FOLDER}/${name}.webp`);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  const image = await createImageBitmap(await answer.blob(), {colorSpaceConversion: 'none', premultiplyAlpha: 'none'}); // prettier-ignore
  const map = new CanvasTexture(image);
  map.flipY = false; // 贴图上的位置都从左上角算起
  map.minFilter = LinearMipmapLinearFilter; // 缩小时不闪
  map.magFilter = LinearFilter;
  map.anisotropy = 8;
  return map;
}

// names：要哪几张；upload(贴图)：先送进显卡，免得头一次用到的时候卡一下；hurried()：有没有人等着看
export async function loadPhotos(names, upload, hurried) {
  const maps = {};
  const one = async name => upload((maps[name] = await photo(name)));
  const left = [...names];
  while (left.length > 0) {
    if (hurried()) await Promise.all(left.splice(0, 4).map(one));
    else {
      await one(left.shift());
      for (let i = 0; i < 5 && !hurried(); i++) await rest(80);
    }
  }
  return maps;
}
