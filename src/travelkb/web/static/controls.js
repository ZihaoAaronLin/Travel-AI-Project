// 键盘、滚轮、拖动。片子里：空格暂停，左右键换站。作品集里：滚动、拖动、方向键都能转，回车或点一下钻进去。
// 柱廊里：左右键转身，Esc 回到正前方；上下键和滚轮留给页面，往下是报告。
import {$} from './dom.js';

const STEP = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1};

// player：放映机，画不了三维就是 null；scene：现在是哪一幕；locked：正在等后台，先别动
export function setUpControls(player, vista, scene, locked) {
  const front = () => Math.round(player.state.target);
  const keys = {
    board({key}) {
      if (locked() || scrollY > innerHeight / 2) return false;
      if (key === 'ArrowRight' || key === 'ArrowLeft') vista.step(STEP[key]);
      else if (key === 'Escape') {
        vista.face(null);
        player?.visit.hurry(); // 还在路上，就跳过
      } else return false;
    },
    hall(event, onButton) {
      if (STEP[event.key]) player.turn(STEP[event.key]);
      else if (event.key === 'Enter' && !onButton) player.dive(front());
      else return false;
    },
    film(event, onButton) {
      if (STEP[event.key]) player.skip(STEP[event.key]);
      else if (event.key === ' ' && !onButton) player.pause();
      else return false;
    },
  };
  addEventListener('keydown', event => {
    if (event.target.closest?.('textarea, input')) return; // 正在打字
    const onButton = Boolean(event.target.closest?.('button, a, summary')); // 空格和回车留给按钮自己
    if (keys[scene()]?.(event, onButton) !== false && keys[scene()]) event.preventDefault();
  });
  if (!player) return;

  const screen = $('screen');
  let quiet = 0;
  function wheel(event) {
    if (scene() !== 'hall') return;
    event.preventDefault();
    const {deltaX, deltaY} = event;
    player.scrollBy((Math.abs(deltaY) > Math.abs(deltaX) ? deltaY : deltaX) * 0.0022);
    clearTimeout(quiet);
    quiet = setTimeout(player.settle, 160); // 手停了，就停在最近的一张
  }
  screen.addEventListener('wheel', wheel, {passive: false});

  let grab = null; // 按住的时候：手指在哪、一共挪了多远
  screen.addEventListener('pointerdown', event => {
    grab = {x: event.clientX, moved: 0};
    screen.setPointerCapture(event.pointerId);
  });
  addEventListener('pointermove', event => {
    player.point((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    if (!grab) return;
    const step = event.clientX - grab.x;
    grab.x = event.clientX;
    grab.moved += Math.abs(step);
    if (scene() === 'hall') player.scrollBy((-step / innerWidth) * 2.6);
  });
  screen.addEventListener('pointerup', event => {
    const clicked = grab && grab.moved < 6;
    grab = null;
    if (scene() === 'film' && clicked) player.pause();
    if (scene() !== 'hall' || locked()) return;
    if (!clicked) return player.settle();
    const step = player.hall.under(
      event.clientX / innerWidth,
      event.clientY / innerHeight,
      player.state.scroll,
    );
    if (step === 0)
      player.dive(front()); // 点正面那张就钻进去，点旁边的就转过去
    else if (step) player.turn(step);
  });
}
