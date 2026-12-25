// The interactive water: rings and the V behind a moving boat.
import { load, ok, near, done } from './lib.mjs';
const G = 9.81, H = (s) => { const o = s.e.g_wake_out() >>> 0; return s.mem().subarray(o, o + 65536); };
{ // Rings: the period at a fixed distance tells the speed law. In deep water, w = g t / (2 r).
  const s = load(), dt = 1 / 60; s.e.g_wake_splash(s.p, s.n, 64, 64, 1.5, 4);
  const r = 24, t = [], v = []; let vol = 0;
  for (let i = 0; i < 1500; i++) { s.e.g_wake_step(s.p, s.n, 64, 64, dt); const h = H(s); t.push((i + 1) * dt); let q = 0; for (let a = 0; a < 64; a++) { const x = 64 + r * Math.cos(a / 10.186), z = 64 + r * Math.sin(a / 10.186); q += h[Math.floor(z * 2) * 256 + Math.floor(x * 2)]; } v.push(q / 64); }
  const z = []; for (let i = 1; i < v.length; i++) if (v[i - 1] < 0 !== v[i] < 0) z.push(t[i - 1] + dt * v[i - 1] / (v[i - 1] - v[i]));
  const late = z.filter((x) => x > 7 && x < 13); let got = 0, want = 0;
  for (let i = 1; i < late.length; i++) { got += Math.PI / (late[i] - late[i - 1]); want += G * (late[i] + late[i - 1]) / 2 / (2 * r); }
  near('ripples spread by the real speed law', got / want, 1, 0.08, ` of theory, ${late.length} crossings`);
}
{ // Kelvin's result: the V is 19.47 degrees each side whatever the speed.
  for (const U of [5, 7]) {
    const s = load(), dt = 1 / 60; let x = 20;
    const t0 = Math.round(18 / dt);
    for (let i = 0; i < t0; i++) { x += U * dt; s.e.g_wake_splash(s.p, s.n, x, 64, 1.5, 0.25); s.e.g_wake_step(s.p, s.n, x - 25, 64, dt); }
    const h = H(s), g = (a, b) => h[((Math.floor(b * 2) % 256) + 256) % 256 * 256 + ((Math.floor(a * 2) % 256) + 256) % 256];
    // How much of the wave energy lies outside the V, some distance behind?
    let inn2 = 0, out2 = 0, peak = 0, at = 0;
    for (let a = 0; a < 45; a++) { let q = 0; for (let d = 24; d <= 46; d += 0.5) { const w = d * Math.tan(a / 57.29578); if (w < 34) q += (g(x - d, 64 + w) ** 2) * d; } if (a <= 21) inn2 += q; else out2 += q; if (a > 3 && q > peak) { peak = q; at = a; } }
    ok(`a boat at ${U} m/s leaves a Kelvin wake`, out2 / (inn2 + out2) < 0.06, `${(100 * inn2 / (inn2 + out2)).toFixed(1)}% of the energy is inside Kelvin's 19.5 degree V, strongest at ${at}`);
    let sym = 0, tot = 0; for (let d = 5; d < 50; d++) for (let w = 1; w < 25; w++) { sym += (g(x - d, 64 + w) - g(x - d, 64 - w - 0.5)) ** 2; tot += g(x - d, 64 + w) ** 2; } ok('both arms match', sym / tot < 0.05, (sym / tot).toFixed(4));
    let out = 0; for (let d = 0; d < 20; d++) for (let w = 20; w < 30; w++) out = Math.max(out, Math.abs(g(x + 5 + d, 64 + w))); let inn = 0; for (let d = 5; d < 45; d++) inn = Math.max(inn, Math.abs(g(x - d, 64 + d * 0.3))); ok('water ahead stays calm', out < inn * 0.2, `${out.toFixed(3)} vs ${inn.toFixed(3)} m`);
  }
}
done();
