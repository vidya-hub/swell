// Can every call be won? A plain robot skipper drives: point at someone, slow down, wait, repeat.
import { load, ok, done } from './lib.mjs';
const dt = 1 / 60, only = process.argv[2] === undefined ? [0, 1, 2, 3, 4] : [+process.argv[2]], seeds = process.argv[3] ? [+process.argv[3]] : [11];
for (const level of only) for (const seed of seeds) {
  const s = load(), bn = s.e.g_boat_size() >>> 0, b = s.al(bn), rn = s.e.g_rescue_size() >>> 0, r = s.al(rn), inp = s.al(2), w = s.al(6), ppl = s.al(78);
  s.f(r, rn).fill(NaN); s.f(b, bn).fill(NaN); s.e.g_boat_init(b, bn, 0, 0, -2); s.e.g_rescue_weather(level, w, 6); const [wind, swell] = s.f(w, 6);
  s.e.g_sea_weather(s.p, s.n, wind, 0.6, 25000 + wind * wind * 1100, swell, 1.35, 8 + swell * 0.9); for (let i = 0; i < 24; i++) s.e.g_sea_step(s.p, s.n, dt);
  s.e.g_rescue_start(r, rn, b, bn, level, seed); let t = 0, least = 1e9, went = 0, stuck = 0;
  for (; t < 330; t += dt) {
    const q = s.f(b, 32), R = s.f(r, rn), [x, y, z, k] = [q[3], q[4], q[5], q[6]], fx = 2 * (x * z + y * k), fz = 1 - 2 * (x * x + y * y), sp = q[7] * fx + q[9] * fz;
    if (R[1] !== 1) break; let best = null;
    for (let i = 0; i < R[3]; i++) { const o = 16 + i * 12; if (R[o + 4] !== 1) continue; const dx = R[o] - q[0], dz = R[o + 1] - q[2], d = Math.hypot(dx, dz), score = d / 7 + R[o + 2] * 0.35; if (!best || score < best.score) best = { score, d, dx, dz, warm: R[o + 2], o }; }
    // Aim to pass three metres to one side, not over them.
    const lx = best.dx * fz - best.dz * fx, side = lx > 0 ? -1 : 1, off = Math.min(3.4, best.d * 0.2), ax = best.dx + side * fz * off, az = best.dz - side * fx * off;
    let err = Math.atan2(ax, az) - Math.atan2(fx, fz); err -= 2 * Math.PI * Math.round(err / (2 * Math.PI));
    const near = best.d < 9, want = near ? 0.5 : Math.min(11, Math.max(2.6, (best.d - 7) * 0.24)) * (Math.abs(err) > 1.2 ? 0.45 : 1);
    s.f(inp, 2).set([Math.max(-0.6, Math.min(1, (want - sp) * 0.5 + (want > 8 ? 0.6 : 0.1))), Math.max(-1, Math.min(1, -err * 2))]);
    const was = R[4]; s.e.g_sea_step(s.p, s.n, dt); s.e.g_boat_step(b, bn, s.p, s.n, inp, 2, dt); const p = s.f(b, 32); s.e.g_wake_step(s.p, s.n, p[0], p[2], dt); s.e.g_rescue_step(r, rn, b, bn, s.p, s.n, dt);
    if (process.env.TRACE && Math.floor(t / 15) !== Math.floor((t + dt) / 15)) console.log(`  call ${level + 1}, ${t.toFixed(0)} s: ${s.f(r, rn)[4]} safe, ${s.f(r, rn)[5]} lost, nearest pick ${best.d.toFixed(0)} m, warmth ${best.warm.toFixed(0)}, speed ${sp.toFixed(1)}, flooded/upright ${p[16].toFixed(2)}`);
    if (s.f(r, rn)[4] > was) least = Math.min(least, s.f(r, rn)[best.o + 2]);
  }
  const R = s.f(r, rn), n = s.e.g_rescue_people(r, rn, b, bn, s.p, s.n, ppl, 78) >>> 0;
  ok(`call ${level + 1} can be won`, R[1] === 2 && R[4] === R[3] && n === R[3] && s.f(ppl, 78).every(Number.isFinite), `${R[4]} of ${R[3]} safe in ${t.toFixed(0)} s, closest shave ${least > 1e8 ? '-' : least.toFixed(0) + ' s'}`);
}
if (process.argv[2] === undefined || process.argv[2] === '0') { // and doing nothing loses
  const s = load(), bn = s.e.g_boat_size() >>> 0, b = s.al(bn), rn = s.e.g_rescue_size() >>> 0, r = s.al(rn); s.e.g_boat_init(b, bn, 0, 0, 0); s.f(r, rn).fill(0); s.e.g_rescue_start(r, rn, b, bn, 0, 3);
  for (let t = 0; t < 200; t += 0.05) s.e.g_rescue_step(r, rn, b, bn, s.p, s.n, 0.05); const R = s.f(r, rn); ok('leaving people in the water loses the call', R[1] === 3 && R[5] === 2, `phase ${R[1]}, ${R[5]} lost`);
}
done();
