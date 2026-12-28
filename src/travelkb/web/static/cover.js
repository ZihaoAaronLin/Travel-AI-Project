// 封面：一打开先放一段自己拍的真城。天从黄昏走到入夜，镜头从高处慢慢落到桥头；天黑透了，化进月下的江，开场从头演。
// 开场最后钟的光圈旋开，里面放的是同一段片子的夜景，见 film/pane.js。
// 片子是 cover.mp4；photos/ 里有自己的 cover.*，就放自己的。没有片子，封面照旧。
// 最要紧的一条：放不出来、迟迟不动、看到一半有人先动手了，都得马上让开，开场只接一次。tests/workflow/test_page_cover.py 盯着。

export const FADE = 2.6; // 化进开场要几秒
const QUICK = 0.8; // 有人先动手了，快一点让开
const PATIENCE = 3; // 等几秒还不动，就不等了
const STALLED = 1.5; // 放到一半停住了（网慢），几秒还不接着放就让开
const NIGHT = 0.46; // 片子放到几成，城里的灯都亮了。光圈里从这儿放起
const TAIL = 0.15; // 离片尾几秒就算到头

// 片子是竖的，比窗口高得多，一次只露出一段：0 是最上面，1 是最下面
const at = share => `translateY(calc((100vh - 100%) * ${share}))`;
const DESCENT = [{transform: at(0.07)}, {transform: at(0.56)}];

// video：页面上那个 <video>；begin(几秒)：该轮到开场了，片子还要几秒才淡完
export function makeCover(video, begin, later = (f, ms) => setTimeout(f, ms)) {
  let state = 'waiting'; // 还没动；rolling 正放着；gone 让开了
  let broken = false; // 放不出来
  let looping = false; // 光圈里放起来过没有
  let pauses = 0; // 停停放放的第几回，用来认出后来又接着放了没有
  const holds = () => state !== 'gone';

  function start() {
    video.addEventListener('playing', () => {
      pauses += 1;
      roll();
    });
    video.addEventListener('waiting', () => {
      const mine = ++pauses;
      later(() => mine === pauses && state === 'rolling' && leave(FADE), STALLED * 1000);
    });
    video.addEventListener('error', fail);
    video.addEventListener('timeupdate', () => {
      if (state === 'rolling' && video.duration - video.currentTime < FADE) leave(FADE);
    });
    video.addEventListener('ended', () => leave(FADE));
    video.play().catch(() => {}); // 不让自动放，就当它迟迟不动
    later(() => state === 'waiting' && fail(), PATIENCE * 1000);
  }
  function roll() {
    if (state !== 'waiting') return;
    state = 'rolling';
    video.animate([{opacity: 0}, {opacity: 1}], {duration: 1400, easing: 'ease-out', fill: 'forwards'});
    // 交给浏览器自己去挪，不在每一帧里算：三维那边编译着色器会卡一下，片子不能跟着卡
    video.animate(DESCENT, {duration: video.duration * 1000, easing: 'cubic-bezier(.42,0,.4,1)', fill: 'both'}); // prettier-ignore
  }
  function fail() {
    broken = true;
    leave(FADE); // 开场照平常那样，慢慢从黑里亮起来
    video.removeAttribute('src'); // 没放成，也别在后台接着下载，网速留给后面要用的照片
    video.load();
  }
  function leave(seconds = QUICK) {
    if (!holds()) return;
    state = 'gone';
    const fade = video.animate([{opacity: 1}, {opacity: 0}], {duration: seconds * 1000, easing: 'ease-in-out', fill: 'forwards'}); // prettier-ignore
    fade.finished.then(() => looping || video.pause()).catch(() => {});
    begin(seconds);
  }

  // open：钟心的光圈开了几成。开着就放夜景，把片子交出去给画面贴；关着就歇着，返回 null
  function glow(open) {
    if (holds() || broken) return null;
    if (open < 0.01) {
      if (looping && !video.paused) video.pause();
      return null;
    }
    looping = true;
    const night = video.duration * NIGHT;
    if (video.currentTime < night || video.currentTime > video.duration - TAIL) video.currentTime = night;
    if (video.paused) video.play().catch(() => {});
    return video;
  }
  return {start, leave, holds, glow};
}
