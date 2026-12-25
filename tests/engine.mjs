// Smoke from the pipe: more under load, blackest pulling away, and carried downwind.
import { load, ok, done } from './lib.mjs';
const dt = 1 / 60, s = load(), bn = s.e.g_boat_size() >>> 0, b = s.al(bn), inp = s.al(2), d = s.al(21600);
s.f(b, bn).fill(NaN); s.e.g_boat_init(b, bn, 0, 0, 0); s.weather(6, 0, 1e5, 0, 0, 9); // wind blows toward +x
const run = (thr, sec) => { for (let k = 0; k < sec / dt; k++) { s.f(inp, 2).set([thr, 0]); s.e.g_sea_step(s.p, s.n, dt); s.e.g_boat_step(b, bn, s.p, s.n, inp, 2, dt); const q = s.f(b, 32); s.e.g_wake_step(s.p, s.n, q[0], q[2], dt); }
  const n = s.e.g_drops(b, bn, d, 21600) >>> 0, a = s.f(d, n * 9), out = []; for (let i = 0; i < n; i++) if (a[i * 9 + 5] >= 2) out.push([...a.subarray(i * 9, i * 9 + 9)]); return out; };
const mean = (a, f) => a.reduce((x, y) => x + f(y), 0) / Math.max(a.length, 1), black = (p) => Math.floor(p[5] - 2) / 8;
const idle = run(0, 5), pull = run(1, 1.8), cruise = run(1, 9), q = s.f(b, 32);
ok('smokes gently at idle', idle.length > 10 && mean(idle, black) < 0.1, `${idle.length} puffs`);
ok('blackest while pulling away', mean(pull, black) > mean(cruise, black) + 0.1, `${mean(pull, black).toFixed(2)} pulling away, ${mean(cruise, black).toFixed(2)} at speed`);
ok('more smoke at full throttle', cruise.length > idle.length * 1.5, `${cruise.length} puffs`);
ok('drifts downwind', mean(cruise, (p) => p[0]) > q[0] + 1.5, `${(mean(cruise, (p) => p[0]) - q[0]).toFixed(1)} m on average`);
ok('and trails behind the boat', mean(cruise, (p) => p[2]) < q[2] - 3, `${(q[2] - mean(cruise, (p) => p[2])).toFixed(1)} m`);
done();
