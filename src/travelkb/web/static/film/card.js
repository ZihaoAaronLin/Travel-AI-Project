// 作品集里的一张卡片：片子的一帧定格。
const HIGH = 720;

// source：刚画好的那一帧；aspect：宽高比。比例对不上就居中裁满
export function drawCard(source, aspect) {
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(HIGH * aspect),
    height: HIGH,
  });
  const fit = Math.max(canvas.width / source.width, HIGH / source.height);
  const [w, h] = [source.width * fit, source.height * fit];
  canvas.getContext('2d').drawImage(source, (canvas.width - w) / 2, (HIGH - h) / 2, w, h);
  return canvas;
}
