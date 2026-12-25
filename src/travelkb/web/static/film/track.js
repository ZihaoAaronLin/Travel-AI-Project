// 时间轴上的小工具。片子里的一切都是「第几秒」的函数，不存状态，所以能随便拖进度条。
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (t, from, to) => clamp((t - from) / (to - from));
export const smooth = u => u * u * (3 - 2 * u);
export const easeOut = u => 1 - (1 - u) ** 3;
export const mix = (a, b, u) => a + (b - a) * u;
export const bump = (t, a, b, c, d) => smooth(ramp(t, a, b)) * (1 - smooth(ramp(t, c, d))); // a 到 b 升起，c 到 d 落下

// 经过一串 [时刻, 值] 的平滑曲线，不会冲出两点之间的范围（单调三次插值）
export class Track {
  constructor(keys) {
    this.t = keys.map(k => k[0]);
    this.v = keys.map(k => k[1]);
    const n = keys.length,
      h = [],
      d = [];
    for (let i = 0; i + 1 < n; i++) {
      h.push(Math.max(this.t[i + 1] - this.t[i], 1e-6));
      d.push((this.v[i + 1] - this.v[i]) / h[i]);
    }
    this.m = this.v.map((_, i) => {
      if (i === 0) return d[0] ?? 0;
      if (i === n - 1) return d[n - 2];
      if (d[i - 1] * d[i] <= 0) return 0;
      const a = 2 * h[i] + h[i - 1],
        b = h[i] + 2 * h[i - 1];
      return (a + b) / (a / d[i - 1] + b / d[i]);
    });
  }
  at(t) {
    const {t: T, v: V, m: M} = this,
      n = T.length;
    if (t <= T[0]) return V[0];
    if (t >= T[n - 1]) return V[n - 1];
    let i = 0;
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i],
      u = (t - T[i]) / h,
      u2 = u * u,
      u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * V[i] +
      (u3 - 2 * u2 + u) * h * M[i] +
      (3 * u2 - 2 * u3) * V[i + 1] +
      (u3 - u2) * h * M[i + 1]
    );
  }
}
