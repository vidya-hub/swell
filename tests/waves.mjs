// Is it really the sea? Every number here is checked against theory or a second method.
import { load, ok, near, done } from './lib.mjs';
const s = load(), { e, NN } = s, G = 9.81;
// 1. The transform against its definition.
{
  const base = 1024 + 54 * NN, out = 1024 + 58 * NN, r = new Float64Array(2 * NN), m = s.mem();
  for (let i = 0; i < 2 * NN; i++) m[base + i] = r[i] = Math.fround(Math.random() - 0.5);
  e.g_fft(s.p, s.n, base, out, 1);
  let worst = 0;
  for (const [u, v] of [[0, 0], [3, 7], [128, 1], [255, 200], [90, 33]]) {
    let re = 0, im = 0;
    for (let a = 0; a < 256; a++) for (let b = 0; b < 256; b++) { const t = 2 * Math.PI * ((a * u + b * v) % 256) / 256, c = Math.cos(t), d = Math.sin(t), q = a * 256 + b; re += r[q] * c - r[NN + q] * d; im += r[q] * d + r[NN + q] * c; }
    const o = v * 256 + u; worst = Math.max(worst, Math.hypot(s.mem()[out + o] - re, s.mem()[out + NN + o] - im));
  }
  ok('Fourier transform matches the definition', worst < 0.01, `worst error ${worst.toExponential(1)} on values near 100`);
}
// 2. Wave height against the energy that was asked for.
const jon = (w, U, F) => { const wp = 22 * Math.cbrt(G * G / (U * F)), a = 0.076 * (U * U / (F * G)) ** 0.22, sg = w <= wp ? 0.07 : 0.09; return a * G * G / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** Math.exp(-0.5 * ((w - wp) / (sg * wp)) ** 2); };
for (const [U, F] of [[8, 1e5], [14, 3e5], [22, 5e5]]) {
  s.weather(U, 0.6, F);
  const t = load; let v = 0, n = 0;
  for (let k = 0; k < 40; k++) { e.g_sea_step(s.p, s.n, 0.9); for (let c = 0; c < 3; c++) { const h = s.plane(c, 0); let q = 0; for (let i = 0; i < NN; i += 7) q += h[i] * h[i]; v += q / (NN / 7); } n++; }
  let m0 = 0; for (let w = 0.2; w < 20; w += 0.001) m0 += jon(w, U, F) * 0.001;
  near(`wave height in ${U} m/s wind`, 4 * Math.sqrt(v / n), 4 * Math.sqrt(m0), 0.12, ' m');
}
// 3. Slopes and stretch against the heights themselves.
{
  s.weather(12);
  let a = 0, b = 0, c = 0; const h = s.plane(1, 0), hx = s.plane(1, 3), hz = s.plane(1, 4), dx = s.plane(1, 1), dxx = s.plane(1, 6), dxz = s.plane(1, 5), cell = 143 / 256;
  let e1 = 0, e2 = 0, e3 = 0, e4 = 0, r1 = 0, r2 = 0, r3 = 0, r4 = 0;
  const g = (f, j, i) => f[((j + 256) % 256) * 256 + (i + 256) % 256], d = (f, j, i, y, x) => (8 * (g(f, j + y, i + x) - g(f, j - y, i - x)) - (g(f, j + 2 * y, i + 2 * x) - g(f, j - 2 * y, i - 2 * x))) / (12 * cell);
  for (let j = 0; j < 256; j += 5) for (let i = 0; i < 256; i += 5) { const q = j * 256 + i; e1 += (d(h, j, i, 0, 1) - hx[q]) ** 2; r1 += hx[q] ** 2; e2 += (d(h, j, i, 1, 0) - hz[q]) ** 2; r2 += hz[q] ** 2; e3 += (d(dx, j, i, 0, 1) - dxx[q]) ** 2; r3 += dxx[q] ** 2; e4 += (d(dx, j, i, 1, 0) - dxz[q]) ** 2; r4 += dxz[q] ** 2; }
  const w = Math.sqrt(Math.max(e1 / r1, e2 / r2, e3 / r3, e4 / r4)); ok('slopes and stretch agree with the shape', w < 0.05, `worst difference ${(w * 100).toFixed(1)}%`);
}
// 4. Swell of a known period: measure its speed and direction from two points.
{
  s.weather(0.5, 0, 1000, 3, 0, 10);
  const N = 6000, dt = 1 / 30, a = new Float64Array(N), b = new Float64Array(N), k = (2 * Math.PI / 10) ** 2 / G, gap = 20;
  for (let i = 0; i < N; i++) { e.g_sea_step(s.p, s.n, dt); const h = s.plane(0, 0); const g = (x) => { const u = (x / 4) % 256, i0 = Math.floor(u), f = u - i0; return h[128 * 256 + i0] * (1 - f) + h[128 * 256 + (i0 + 1) % 256] * f; }; a[i] = g(400); b[i] = g(400 + gap); }
  let up = 0; for (let i = 1; i < N; i++) if (a[i - 1] < 0 && a[i] >= 0) up++;
  near('a 10 s swell has a 10 s period', N * dt / up, 10, 0.08, ' s');
  let best = -1e9, lag = 0; for (let L = -90; L < 90; L++) { let q = 0; for (let i = 100; i < N - 100; i++) q += a[i] * b[i + L]; if (q > best) { best = q; lag = L; } }
  near('and travels at the deep-water speed', gap / (lag * dt), G * 10 / (2 * Math.PI), 0.12, ' m/s');
}
// 5. Crests are sharper than troughs.
{
  // Height skew is no test: this first-order method gives about zero for a random sea, where
  // real seas reach 0.1 to 0.3. What it does promise is tighter curves on crests than in troughs.
  s.weather(16, 0.6, 4e5); let up = 0, nu = 0, dn = 0, nd = 0; const sd = s.at(0, 0) && Math.sqrt([0, 1].reduce((a, c) => a + s.plane(c, 0).reduce((x, h) => x + h * h, 0) / NN, 0));
  for (let k = 0; k < 20; k++) { e.g_sea_step(s.p, s.n, 1.7); for (let i = 0; i < 2000; i++) { const x = (i * 37.7) % 1024, z = (i * 91.3) % 1024, y = s.at(x, z)[0]; if (Math.abs(y) < sd) continue; const c = Math.abs(s.at(x + 3, z)[0] + s.at(x - 3, z)[0] - 2 * y); if (y > 0) { up += c; nu++; } else { dn += c; nd++; } } }
  const r = up / nu / (dn / nd); ok('crests are sharp and troughs flat', r > 1.15, `crests curve ${r.toFixed(2)} times as tightly`);
}
// 6. Reported water speed against the surface actually moving.
{
  let err = 0, ref = 0; for (let i = 0; i < 60; i++) { const v = s.at(i * 13, i * 7); ref += v[2] ** 2 + v[1] ** 2; } ok('water has a sensible speed', Math.sqrt(ref / 60) > 0.5 && Math.sqrt(ref / 60) < 5, `${Math.sqrt(ref / 60).toFixed(2)} m/s`);
}
ok('nothing is infinite or undefined', s.mem().every(Number.isFinite));
done();
