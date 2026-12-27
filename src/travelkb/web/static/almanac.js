// 月历。翻到哪天、选哪天都由人来定，这里不下任何结论。同一份月历有两种排法：
//   sky   画面里：抬头看月亮，这个月的每一天绕着它排成一圈，指到哪天，天上的月亮就变成那晚的样子
//   page  时刻表里：贴行程的那块地方翻过来，印着一页
import {addDays, addMonths, monthOf, todayIso, weekdayOf} from './dates.js';
import {$, el} from './dom.js';
import {moonOn} from './moon.js';
import {WEEK, shortDate} from './words.js';

const SVG = $('ink').namespaceURI; // 画线用的 SVG 元素得带上它的名字空间，从页面上现成的那个身上拿
const MOVE = {ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7};
const order = Object.keys(WEEK); // 周一到周日

function svg(tag, props, ...kids) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
  node.append(...kids);
  return node;
}

// 一枚小月亮。亮的那块由两道弧围成：外面半个圆，里面是压扁的椭圆，月相决定它有多扁、往哪边鼓
export function moonIcon(phase) {
  const flat = Math.cos(phase * Math.PI * 2);
  const [growing, slim] = [phase < 0.5, flat > 0];
  const lit = `M0-1A1 1 0 0 ${growing ? 1 : 0} 0 1A${Math.abs(flat).toFixed(3)} 1 0 0 ${growing === slim ? 0 : 1} 0-1`;
  return svg('svg', {viewBox: '-1.1 -1.1 2.2 2.2', class: 'phase', 'aria-hidden': 'true'}, svg('circle', {r: 1}), svg('path', {d: lit})); // prettier-ignore
}

export function longDate(iso, today = todayIso()) {
  const year = iso.slice(0, 4);
  return `${year === today.slice(0, 4) ? '' : `${year} 年 `}${shortDate(iso)}　${WEEK[weekdayOf(iso)]}`;
}

// look(iso)：指到哪天了；pick(iso)：就选这天，null 是照行程里写的；leave()：不选了
export function makeAlmanac({look, pick, leave}) {
  let form = 'sky';
  let active = null; // 现在指着哪天
  let chosen = null; // 原来选的是哪天
  let turned = 0; // 指针累计转了多少度：总走近的那边，不会绕一大圈
  let rolled = 0;
  let mouse = null; // 上一次鼠标在哪
  let opened = false; // 第一次印出来要等镜头抬到位，之后翻月就不用等

  const title = el('h2', {class: 'title'});
  const caption = [el('h3', {}), el('p', {})];
  const nights = el('div', {class: 'nights'});
  const hand = svg('path', {class: 'hand'});
  const arcs = svg('g', {});
  const step = (label, text, n) =>
    el('button', {class: 'turn', 'aria-label': label, onclick: () => go(addMonths(active, n), true)}, text);
  const written = el('button', {class: 'written', onclick: () => pick(null)}, '照行程里写的日期');
  const back = el('button', {class: 'back', onclick: () => leave()});
  const sky = el(
    'div',
    {class: 'sky'},
    svg('svg', {viewBox: '-400 -400 800 800', class: 'rings', 'aria-hidden': 'true'}, arcs, hand),
    el('div', {class: 'month'}, step('上个月', '‹', -1), title, step('下个月', '›', 1)),
    el(
      'div',
      {class: 'week', 'aria-hidden': 'true'},
      order.map(day => el('span', {}, WEEK[day].slice(1))),
    ),
    nights,
    el('div', {class: 'caption', 'aria-hidden': 'true'}, caption),
    written,
  );
  const node = el('section', {class: 'almanac', role: 'dialog', 'aria-label': '选第 1 天是哪天'}, sky, back);

  node.addEventListener('click', event => event.target === node && leave()); // 点空的地方就是不选了
  // 圈是自己长到鼠标底下的，鼠标没动就不算指着那天，不然一打开就跳到别处去了
  node.addEventListener('pointermove', ({target, clientX: x, clientY: y}) => {
    const moved = mouse && Math.hypot(x - mouse.x, y - mouse.y) > 1;
    mouse = {x, y};
    const night = moved && target.closest('.night');
    if (night) go(night.dataset.day);
  });
  node.addEventListener('keydown', event => {
    if (event.key === 'Escape') return leave();
    if (event.target.closest('.night, .almanac') === null) return;
    const to = MOVE[event.key]
      ? addDays(active, MOVE[event.key])
      : {PageUp: () => addMonths(active, -1), PageDown: () => addMonths(active, 1)}[event.key]?.();
    if (!to) return;
    event.preventDefault();
    go(to, true);
  });
  node.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      rolled += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(rolled) < 36) return;
      go(addDays(active, Math.sign(rolled)));
      rolled = 0;
    },
    {passive: false},
  );

  // 指到这一天。跨了月就翻页；focus：用键盘走的，焦点跟过去
  function go(iso, focus = false) {
    const flip = !active || iso.slice(0, 7) !== active.slice(0, 7);
    if (iso === active && !focus) return;
    active = iso;
    if (flip) {
      node.classList.toggle('turning', opened);
      print();
    }
    opened = true;
    const {name} = moonOn(iso);
    caption[0].textContent = shortDate(iso);
    caption[1].textContent = `${WEEK[weekdayOf(iso)]}　${name}`;
    for (const night of nights.children) {
      const here = night.dataset.day === iso;
      night.classList.toggle('active', here);
      night.tabIndex = here ? 0 : -1;
      if (here && focus) night.focus({preventScroll: true});
    }
    point();
    look(iso);
  }

  // 印出这个月
  function print() {
    const today = todayIso();
    const [year, month] = active.split('-').map(Number);
    title.textContent = `${year} 年 ${month} 月`;
    nights.style.setProperty('--first', order.indexOf(weekdayOf(`${active.slice(0, 8)}01`)) + 1);
    nights.replaceChildren(
      ...monthOf(active).map((day, i) => {
        const {phase, name} = moonOn(day);
        const week = weekdayOf(day);
        const night = el(
          'button',
          {
            class: ['night', order.indexOf(week) > 4 && 'rest', day < today && 'past', day === chosen && 'chosen'].filter(Boolean).join(' '), // prettier-ignore
            'data-day': day,
            'aria-label': `${shortDate(day)} ${WEEK[week]} ${name}`,
            'aria-current': day === today && 'date',
            onclick: () => take(day),
          },
          moonIcon(phase),
          el('b', {}, String(i + 1)),
        );
        night.style.setProperty('--i', i);
        return night;
      }),
    );
    layout();
  }

  function take(day) {
    go(day);
    for (const night of nights.children) night.classList.toggle('chosen', night.dataset.day === day);
    pick(day);
  }

  // ---- 排成一圈 ----

  const radius = () => Math.min(Math.max(Math.min(innerWidth, innerHeight) / 2 - 82, 124), 318);
  const gap = () => Math.min(196 / radius(), 1.2); // 圈在正上方断开一截，写几月
  const angleOf = i => gap() / 2 + ((i + 0.5) * (Math.PI * 2 - gap())) / nights.children.length;

  function layout() {
    if (form !== 'sky') return;
    const r = radius();
    node.classList.toggle('small', r < 262);
    node.classList.toggle('tiny', r < 196);
    // 每天那一格放在圈外一点，正好罩住小月亮和数字；格子不比间距宽，窄窗口里才不会点到隔壁
    const out = r + 6;
    const apart = out * (angleOf(1) - angleOf(0));
    nights.style.setProperty('--hit', `${Math.min(apart, 40).toFixed(1)}px`);
    [...nights.children].forEach((night, i) => {
      const [x, y] = [Math.sin(angleOf(i)), -Math.cos(angleOf(i))]; // 朝哪个方向
      const at = {'--sx': x, '--sy': y, '--x': `${x * out}px`, '--y': `${y * out}px`};
      for (const [name, value] of Object.entries(at)) night.style.setProperty(name, value);
    });
    const [from, to] = [gap() / 2, Math.PI * 2 - gap() / 2];
    const half = (Math.PI * 2 - gap()) / nights.children.length / 2;
    const near = r < 196 ? 0.72 : 1;
    const lines = [arc(r - 30 * near, from, to, 'thick'), arc(r - 35 * near, from, to, 'thin')];
    [...nights.children].forEach((night, i) => {
      if (!night.classList.contains('rest')) return;
      const saturday = weekdayOf(night.dataset.day) === 'SAT';
      const alone = saturday ? i === nights.children.length - 1 : i === 0; // 周末被月头月尾切开了
      if (saturday || alone)
        lines.push(
          arc(r + 42 * near, angleOf(i) - half * 0.7, angleOf(i) + half * (alone ? 0.7 : 2.7), 'rest'),
        );
    });
    arcs.replaceChildren(...lines);
    const tip = -(r - 40 * near);
    hand.setAttribute('d', `M0 ${tip}L3 ${tip + 11}L0 ${tip + 30}L-3 ${tip + 11}Z`);
    sky.style.setProperty('--r', `${r}px`);
  }

  function arc(r, from, to, name) {
    const at = a => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
    const long = to - from > Math.PI ? 1 : 0;
    return svg('path', {d: `M${at(from)}A${r} ${r} 0 ${long} 1 ${at(to)}`, class: name, pathLength: 1});
  }

  function point() {
    if (form !== 'sky') return;
    const want =
      (angleOf([...nights.children].findIndex(night => night.dataset.day === active)) * 180) / Math.PI;
    turned += ((((want - turned) % 360) + 540) % 360) - 180;
    hand.style.transform = `rotate(${turned}deg)`;
  }

  // ---- 打开、收起 ----

  // host：放在哪儿；now：翻到哪天；picked：原来选的，没选过就是 null
  function open({as, host, now, picked}) {
    form = as;
    [active, chosen, rolled, opened, mouse] = [null, picked, 0, false, null];
    node.dataset.form = as;
    node.classList.remove('leaving');
    back.textContent = as === 'sky' ? '回到江面' : '不换了';
    written.classList.toggle('chosen', picked === null);
    if (as === 'sky') node.setAttribute('aria-modal', 'true');
    else node.removeAttribute('aria-modal');
    host.append(node);
    go(now, true);
    addEventListener('resize', layout);
  }
  function close() {
    if (!node.isConnected) return;
    removeEventListener('resize', layout);
    if (form !== 'sky') return node.remove();
    node.classList.add('leaving');
    setTimeout(() => node.classList.contains('leaving') && node.remove(), 420);
  }
  // 月亮在窗口哪儿（像素），圈就套在哪儿
  const place = (x, y) => (sky.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);

  return {open, close, place, moonRadius: () => radius() * 0.28, isOpen: () => node.isConnected && !node.classList.contains('leaving')}; // prettier-ignore
}
