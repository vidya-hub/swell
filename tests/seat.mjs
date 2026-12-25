// Does the drawn water meet the hull? Counts swamped foredecks and hulls left hanging in the air.
import { load, ok, done } from './lib.mjs';
const dt = 1 / 60;
for (const [name, wind, sw, thr, dir, wetMax, airMax] of [['strong breeze, full speed, into the sea', 12, 1.6, 1, Math.PI, 0.05, 0.12], ['strong breeze, full speed, with the sea', 12, 1.6, 1, 0, 0.05, 0.03], ['strong breeze, drifting', 12, 1.6, 0, 1.6, 0.02, 0.01], ['gale, half speed', 20, 2, 0.5, 2.6, 0.05, 0.08]].filter((_, i) => !process.argv[2] || +process.argv[2] === i)) {
  const s = load(), bn = s.e.g_boat_size() >>> 0, b = s.al(bn), inp = s.al(2); s.f(b, bn).fill(NaN); s.e.g_boat_init(b, bn, 0, 0, dir); s.weather(wind, Math.PI / 2, 3e5, sw, 1.2, 11);
  let wet = 0, air = 0, run = 0, longest = 0, gap = 0, fall = [], was = 1, vy = 0, n = 0, v = 0; const T = 25;
  for (let k = 0; k < T / dt; k++) {
    s.f(inp, 2).set([thr, 0]); s.e.g_sea_step(s.p, s.n, dt); s.e.g_boat_step(b, bn, s.p, s.n, inp, 2, dt); const q = s.f(b, 32); s.e.g_wake_step(s.p, s.n, q[0], q[2], dt);
    if (k < 4 / dt || k % 3) continue; const [x, y, z, w] = [q[3], q[4], q[5], q[6]], P = [q[0], q[1], q[2]]; n++; v += Math.hypot(q[7], q[9]);
    const at = (lx, ly, lz) => { const c = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], a = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], f = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]; const g = P.map((o, i) => o + a[i] * lx + c[i] * ly + f[i] * lz); return s.at(g[0], g[2])[0] - g[1]; }; // water above this point
    if (at(0, 1.45, 4.2) > 0) wet++;                         // over the foredeck
    const lift = -Math.max(at(0, -0.82, -4), at(0, -0.82, 0)); // keel clear of the water at stern and middle
    if (lift > 0) { air++; run++; longest = Math.max(longest, run * 3 * dt); gap = Math.max(gap, lift); } else run = 0;
    if (q[16] < 0.03 && was < 0.03) fall.push((q[8] - vy) / (3 * dt)); was = q[16]; vy = q[8];
  }
  ok(name, wet / n <= wetMax && air / n <= airMax && gap < 1.5 && (!fall.length || Math.abs(fall.reduce((a, c) => a + c) / fall.length + 9.4) < 1.2), `foredeck under ${(wet / n * 100).toFixed(1)}% of the time, keel in the air ${(air / n * 100).toFixed(1)}% (longest ${longest.toFixed(2)} s, ${gap.toFixed(2)} m)${fall.length ? `, falling at ${(fall.reduce((a, c) => a + c) / fall.length).toFixed(1)} m/s² when clear` : ''}, ${(v / n * 1.944).toFixed(0)} knots`);
}
done();
