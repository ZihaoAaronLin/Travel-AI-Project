// 作品集里的一张卡片：片子的一帧定格。
const TALL = 1440; // 最多多高。再高显存吃不消，屏幕没那么细也用不着

// source：刚画好的那一帧；aspect：宽高比。比例对不上就居中裁满
export function drawCard(source, aspect) {
  const high = Math.min(TALL, source.height);
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(high * aspect),
    height: high,
  });
  const fit = Math.max(canvas.width / source.width, high / source.height);
  const [w, h] = [source.width * fit, source.height * fit];
  canvas.getContext('2d').drawImage(source, (canvas.width - w) / 2, (high - h) / 2, w, h);
  return canvas;
}
