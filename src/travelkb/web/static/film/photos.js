// 载入 vendor/rome 里的照片，不和正在放的画面抢。分两步：
//   fetchPhotos  只把文件拿到手，不解码，也不碰显卡
//   loadPhotos   解码，切成小条，一帧送一条进显卡；有人已经在等着看了，就一次送完
import {CanvasTexture, LinearFilter, LinearMipmapLinearFilter} from '../vendor/three.js';

const FOLDER = '/static/vendor/rome';
const BITE = 250_000; // 一帧最多送多少个点。再多，那一帧就可能画不及
const nextFrame = () => new Promise(done => requestAnimationFrame(done));

async function get(name) {
  const answer = await fetch(`${FOLDER}/${name}.webp`, {priority: 'low'});
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer.blob();
}

const files = new Map();
export function fetchPhotos(names) {
  for (const name of names)
    if (!files.has(name))
      files.set(
        name,
        get(name).catch(() => null),
      ); // 没拿到先不管，要用的时候再拿一次
}

async function photo(name) {
  const file = (await files.get(name)) ?? (await get(name));
  const map = new CanvasTexture(await createImageBitmap(file, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})); // prettier-ignore
  map.flipY = false; // 贴图上的位置都从左上角算起
  map.minFilter = LinearMipmapLinearFilter; // 缩小时不闪
  map.magFilter = LinearFilter;
  map.anisotropy = 8;
  return map;
}

// 先在显卡里占好地方，再一条一条送。最大的一张有八百多万个点，整张一起送，画面会顿一下
async function send(map, renderer, hurried) {
  const {image, source} = map;
  source.dataReady = hurried(); // false：只占地方，不送
  renderer.initTexture(map);
  const sheet = new CanvasTexture(image); // 从这一张上裁
  for (let y = source.dataReady ? image.height : 0; y < image.height;) {
    await nextFrame();
    const end = hurried() ? image.height : Math.min(y + Math.floor(BITE / image.width), image.height);
    map.generateMipmaps = end === image.height; // 缩小时用的那几级，等最后一条到了再一次算好
    renderer.copyTextureToTexture(sheet, map, {min: {x: 0, y}, max: {x: image.width, y: end}}, {x: 0, y}); // prettier-ignore
    y = end;
  }
  image.close(); // 进了显卡，解开的那份就不用留着了
}

// names：要哪几张；hurried()：有没有人等着看
export async function loadPhotos(names, renderer, hurried) {
  const maps = {};
  const one = async name => {
    maps[name] = await photo(name);
    await send(maps[name], renderer, hurried);
  };
  fetchPhotos(names);
  const left = [...names];
  while (left.length > 0) await Promise.all(left.splice(0, hurried() ? 4 : 1).map(one));
  return maps;
}
