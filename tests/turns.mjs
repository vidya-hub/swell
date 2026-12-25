// The waves are rebuilt in turns and blended in between. Is that still the same sea?
import { load, ok, done } from './lib.mjs';
const a = load(), b = load(), W = [12, 0.6, 3e5, 1.6, 1.35, 9.4], dt = 1 / 60;
for (const s of [a, b]) { s.weather(...W); } b.e.g_sea_pace(b.p, b.n, 0.05);
let h = 0, r = 0, v = 0, q = 0, jump = 0, last = null, slow = [], turns = 0;
for (let i = 0; i < 600; i++) {
  a.e.g_sea_step(a.p, a.n, dt); const t = performance.now(); b.e.g_sea_step(b.p, b.n, dt); slow.push(performance.now() - t); if (i < 12) continue;
  // The blended sea shows the present: compare it with the exact one at the same moment, one blend behind.
  a.hist = [...(a.hist ?? []), [0, 1, 2, 3].map((k) => a.at(k * 31, k * 57))].slice(-9);
  b.hist = [...(b.hist ?? []), [0, 1, 2, 3].map((k) => b.at(k * 31, k * 57))].slice(-9);
  for (let k = 0; k < 4; k++) { const y = b.hist.at(-1)[k]; if (last) { const d = (y[0] - last[k][0]) / dt; jump = Math.max(jump, Math.abs(d - y[2])); } }
  last = b.hist.at(-1); turns++;
  a.all = [...(a.all ?? []), a.hist.at(-1)]; b.all = [...(b.all ?? []), b.hist.at(-1)];
}
// Turning on starts each layer from a standstill, so its clock may sit up to one turn off. Find that shift.
let best = 1e9, shift = 0; for (let L = -6; L <= 6; L++) { let s = 0, n = 0; for (let i = 10; i < turns - 10; i++) for (let k = 0; k < 4; k++) { s += (a.all[i + L][k][0] - b.all[i][k][0]) ** 2; n++; } if (s / n < best) { best = s / n; shift = L; } }
for (const row of a.all) for (const p of row) { r += p[0] ** 2; q++; }
ok('blended waves match exact ones', Math.sqrt(best / (r / q)) < 0.05, `${(100 * Math.sqrt(best / (r / q))).toFixed(1)}% apart, ${shift} frames shift`);
ok('nothing jumps between turns', jump < 1.5, `${jump.toFixed(2)} m/s at most between motion and stated speed`);
slow.sort((x, y) => x - y); console.log('     one step takes', slow[300].toFixed(2), 'ms, slowest tenth', slow[540].toFixed(2));
done();
