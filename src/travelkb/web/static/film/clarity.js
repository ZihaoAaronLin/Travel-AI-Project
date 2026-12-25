// 画多细。先按屏幕的真像素画；掐一次表，这台机器有富余，就画得比屏幕还细，再缩回去；跟不上就退。
const RATIOS = [3, 2.5, 2, 1.7, 1.4, 1.15, 1, 0.8, 0.65, 0.5]; // 页面上的一个点，横竖各画几个像素
const PIXELS = 16e6; // 一张画面最多这么多像素，再多显存吃不消
const REFRESH = 1000 / 60;
const LAST = RATIOS.length - 1;

// screen：屏幕上一个点对应几个真像素，Retina 屏是 2
export function makeClarity(screen) {
  let best = 0; // 这个窗口最细能到第几档
  let level = null;
  let recent = []; // 最近二十帧，各离上一帧几毫秒
  let calm = 0; // 已经顺了多少毫秒
  let tries = 3; // 还能掐几次表。显卡刚醒来时偏慢，只量一次会冤枉它
  let falls = 0; // 退过几次
  const under = most => {
    const i = RATIOS.findIndex(ratio => ratio <= most + 0.01);
    return i < 0 ? LAST : i;
  };

  function fit(width, height) {
    const most = Math.sqrt(PIXELS / (width * height));
    best = under(Math.min(Math.max(2, screen * 1.5), most));
    level = Math.max(level ?? under(screen), best);
  }

  // 最近是不是真的慢。看排在中间的那一帧，不看平均：编译着色器、换幕时难免连着卡几下，那不算
  function slowness() {
    const waited = recent.reduce((sum, ms) => sum + ms, 0);
    if (recent.length < 20 && !(recent.length > 6 && waited > 4000)) return 0; // 看得还不够久
    return recent.toSorted((a, b) => a - b)[recent.length >> 1];
  }

  // 每一帧都报一声：离上一帧隔了多少毫秒。返回 'changed' 换了档，'stuck' 退到底了还是放不动
  function took(ms) {
    recent = [...recent.slice(-19), ms];
    calm = ms > 20 ? 0 : calm + ms;
    const pace = slowness();
    if (pace <= 26) return null;
    recent = [];
    if (level === LAST) return pace > 110 ? 'stuck' : null;
    // 慢了几倍，就少画几倍的像素，一次退到位
    level = Math.max(level + 1, under(RATIOS[level] * Math.sqrt(REFRESH / pace)));
    tries = ++falls < 3 ? 1 : 0; // 缓过来以后再量一次，免得一时卡顿就糊到底；老是退，就别再折腾了
    return 'changed';
  }

  // 顺了一阵子，可以掐表量一帧了吗
  const due = () => tries > 0 && level > best && calm > 600;

  // 量出来画一帧要 ms 毫秒：活和像素成正比，估一下更细的几档各要多久，挑最细又留得下余地的
  function cost(ms) {
    calm = 0;
    tries--;
    for (let finer = best; finer < level; finer++) {
      if (ms * (RATIOS[finer] / RATIOS[level]) ** 2 > REFRESH * 0.72) continue;
      level = finer;
      return true;
    }
    return false;
  }

  return {
    get ratio() {
      return RATIOS[level];
    },
    ...{fit, took, due, cost},
  };
}
