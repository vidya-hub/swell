// The weather can change in one step, between calls or with a slider. The boat must ride it out.
import { load, ok, done } from './lib.mjs';
const dt = 1 / 60, W = [[8, 1.2], [12.5, 1.9], [16.5, 2.6], [20, 3.3], [24, 4.2]];
for (const [from, to] of [[4, 0], [0, 4], [0, 1]]) {
  const s = load(), bn = s.e.g_boat_size() >>> 0, b = s.al(bn), inp = s.al(2); s.f(b, bn).fill(NaN); s.e.g_boat_init(b, bn, 0, 0, 0);
  const wx = ([w, sw]) => s.e.g_sea_weather(s.p, s.n, w, 0.6, 25000 + w * w * 1100, sw, 1.35, 8 + sw * 0.9);
  let high = 0, fast = 0; const run = (n, look) => { for (let i = 0; i < n; i++) { s.f(inp, 2).set([0.5, 0]); s.e.g_sea_step(s.p, s.n, dt); s.e.g_boat_step(b, bn, s.p, s.n, inp, 2, dt); const q = s.f(b, 32); s.e.g_wake_step(s.p, s.n, q[0], q[2], dt); if (look) { high = Math.max(high, Math.abs(q[1])); fast = Math.max(fast, Math.hypot(q[7], q[8], q[9])); if (process.env.TRACE && (i < 12 || i % 60 === 0)) console.log(i, q[1].toFixed(2), [...q.slice(7, 13)].map((x) => x.toFixed(1)).join(' '), q[16].toFixed(2)); } } };
  wx(W[from]); run(200, false); wx(W[to]); run(300, true);
  ok(`call ${from + 1} weather to call ${to + 1}`, high < 12 && fast < 18, `highest ${high.toFixed(1)} m, fastest ${fast.toFixed(1)} m/s`);
}
done();
