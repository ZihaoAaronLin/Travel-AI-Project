// 贴行程的那块地方：输入框、状态那行字、和后台说话。时刻表和画面两种样子共用这一块。
import {$} from './dom.js';

export function say(message, bad = false) {
  $('status').textContent = message;
  $('status').className = bad ? 'bad' : '';
}

// 把请求交给后台。等的时候每 1/4 秒叫一次 tick(毫秒)；出错就把那句人话写在状态行，返回 null
export async function ask(path, body, doing, tick) {
  const started = Date.now();
  const beat = () => {
    const ms = Date.now() - started;
    say(`${doing}，已经 ${Math.round(ms / 1000)} 秒`);
    tick(ms);
  };
  beat();
  const timer = setInterval(beat, 250);
  $('bar').hidden = false;
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(body),
    });
    const answer = await response.json();
    if (!response.ok) throw new Error(answer.error);
    say('');
    return answer;
  } catch (error) {
    say(error instanceof TypeError ? '连不上后台：终端里的程序可能已经关了' : error.message, true);
    return null;
  } finally {
    clearInterval(timer);
    $('bar').hidden = true;
  }
}

// 能改行程，还是只看标好颜色的行程
export function editing(on) {
  for (const id of ['text', 'startrow', 'go', 'sample']) $(id).hidden = !on;
  for (const id of ['marked', 'edit']) $(id).hidden = on;
  $('textlabel').textContent = on ? '行程' : '行程，标出来的是模型抄下的地名';
}

// 输入框里的字从哪儿开始排、多大：飞起来的字要从原位出发
export function textArea() {
  const box = $('text').getBoundingClientRect();
  const style = getComputedStyle($('text'));
  const px = name => parseFloat(style[name]);
  return {
    left: box.left + px('paddingLeft') + px('borderLeftWidth'),
    top: box.top + px('paddingTop') + px('borderTopWidth') - $('text').scrollTop,
    width: $('text').clientWidth - px('paddingLeft') - px('paddingRight'),
    size: px('fontSize'),
    line: px('lineHeight'),
  };
}

// 行程记在这台电脑的浏览器里，刷新页面不会丢。浏览器不让存也没关系
const KEY = 'travelkb-text';
function remember() {
  try {
    localStorage.setItem(KEY, $('text').value);
  } catch {}
}

export function setUpDesk(start) {
  try {
    $('text').value = localStorage.getItem(KEY) ?? '';
  } catch {}
  $('text').addEventListener('input', remember);
  $('text').addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) start();
  });
  $('go').addEventListener('click', start);
  $('edit').addEventListener('click', () => {
    editing(true);
    $('text').focus();
  });
  $('sample').addEventListener('click', async () => {
    try {
      $('text').value = (await (await fetch('/api/sample')).json()).text;
      remember();
      say('');
    } catch {
      say('连不上后台：终端里的程序可能已经关了', true);
    }
  });
}
