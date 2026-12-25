// Does it float like a boat?
import { load, ok, near, done } from './lib.mjs';
const dt = 1 / 60, only = process.argv[2], part = (n) => !only || only === n; // calm, capsize, gale or speed
function sail(s, thr, rud, sec, each) {
  s.f(s.i, 2).set([thr, rud]);
  for (let k = 0; k < sec / dt; k++) { s.e.g_sea_step(s.p, s.n, dt); s.e.g_boat_step(s.b, s.bn, s.p, s.n, s.i, 2, dt); const b = s.f(s.b, 32); s.e.g_wake_step(s.p, s.n, b[0], b[2], dt); each?.(s.f(s.b, 32), k * dt); }
  return s.f(s.b, 32);
}
const make = (wind, sw = 0) => { const s = load(); s.bn = s.e.g_boat_size() >>> 0; s.b = s.al(s.bn); s.i = s.al(2); s.f(s.b, s.bn).fill(NaN); s.e.g_boat_init(s.b, s.bn, 0, 0, 0); s.weather(wind, 0, 1e5, sw, 1); return s; };
const up = (b) => 1 - 2 * (b[3] ** 2 + b[5] ** 2), sp = (b) => Math.hypot(b[7], b[9]);
if (part('calm')) { const s = make(0.5), b = sail(s, 0, 0, 12); ok('floats at its waterline in a calm', Math.abs(b[1]) < 0.12, `${b[1].toFixed(3)} m, ${(b[15] / 1000).toFixed(1)} tonnes`); ok('and sits level', up(b) > 0.995, up(b).toFixed(4));
  const h = s.mem()[(s.e.g_wake_out() >>> 0) + (((Math.floor(b[2] * 2) % 256) + 256) % 256) * 256 + (((Math.floor(b[0] * 2) % 256) + 256) % 256)]; ok('a boat at rest leaves no moat round itself', Math.abs(h) < 0.06, `water at the hull is ${h.toFixed(3)} m from the open sea`);
  const c = sail(s, 1, 0, 25); ok('top speed is right', sp(c) > 9 && sp(c) < 16, `${(sp(c) * 1.944).toFixed(1)} knots`);
  const x0 = Math.atan2(c[7], c[9]); let turned = 0, last = x0; sail(s, 1, 1, 12, (q) => { const a = Math.atan2(q[7], q[9]); let d = a - last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); turned += d; last = a; }); ok('steers', Math.abs(turned) > 1, `${(turned * 57.3).toFixed(0)} degrees in 12 s`);
  const f = sail(s, 0, 0, 25); ok('coasts to a stop', sp(f) < 1.5, `${sp(f).toFixed(2)} m/s`); }
if (part('capsize')) { const s = make(0.5); s.f(s.b, 32).set([0, 0, 0.9999, 0.01], 3); const b = sail(s, 0, 0, 20); ok('rolls back up after a capsize', up(b) > 0.97, up(b).toFixed(3)); }
if (part('gale')) { const s = make(20, 2); let most = 0, low = 1, slam = 0, hi = -99, d = s.al(20000); sail(s, 0.7, 0.05, 40, (b) => { low = Math.min(low, up(b)); slam = Math.max(slam, b[17]); hi = Math.max(hi, b[1]); most = Math.max(most, s.e.g_drops(s.b, s.bn, d, 20000)); }); const b = s.f(s.b, 32); ok('survives a full gale', b.every(Number.isFinite) && low > 0.2 && Math.abs(b[1]) < 14, `heeled to ${(Math.acos(low) * 57.3).toFixed(0)} degrees, rose ${hi.toFixed(1)} m, hardest slam ${slam.toFixed(1)} m/s, up to ${most} drops in the air`); ok('water stays finite', s.mem().every(Number.isFinite)); }
if (part('speed')) { const s = make(12), a = []; for (let k = 0; k < 200; k++) { const q = performance.now(); s.e.g_boat_step(s.b, s.bn, s.p, s.n, s.i, 2, dt); a.push(performance.now() - q); } a.sort((x, y) => x - y); console.log('boat step', a[100].toFixed(2), 'ms'); }
done();
