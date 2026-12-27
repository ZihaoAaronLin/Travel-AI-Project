// 建页面元素只走这里，文字一律当文字放进去：行程是贴来的，里面的 <script> 不能被执行。
export const $ = id => document.getElementById(id);

export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (name.startsWith('data-') || name.startsWith('aria-') || name === 'class')
      node.setAttribute(name, value);
    else node[name] = value;
  }
  node.append(...kids.flat().filter(kid => kid != null && kid !== false));
  return node;
}

// 画线用的 SVG 元素得带上它的名字空间，从页面上现成的那个身上拿
export function svg(tag, props, ...kids) {
  const node = document.createElementNS($('drawing').namespaceURI, tag);
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
  node.append(...kids);
  return node;
}
