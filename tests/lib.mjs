import fs from 'node:fs';
export function load() {
  const m = new WebAssembly.Module(fs.readFileSync(new URL('../dist/sea.wasm', import.meta.url)));
  const e = new WebAssembly.Instance(m, {}).exports; e.__wasm_call_ctors?.();
  const al = (n) => e.blood_alloc(n * 4, 16) >>> 0, f = (p, n) => new Float32Array(e.memory.buffer, p, n);
  const n = e.g_sea_size() >>> 0, p = al(n), out = al(16);
  f(p, n).fill(NaN); e.g_sea_init(p, n);
  const s = { m, e, al, f, n, p, NN: 65536, mem: () => f(p, n) };
  s.at = (x, z) => { e.g_sea_at(p, n, x, z, out, 4); return [...f(out, 4)]; };
  s.weather = (w, d = 0.6, F = 3e5, sw = 0, sd = 0, T = 11) => { e.g_sea_weather(p, n, w, d, F, sw, sd, T); for (let i = 0; i < 24; i++) e.g_sea_step(p, n, 1 / 60); };
  s.plane = (tile, k) => s.mem().subarray((e.g_sea_out(tile) >>> 0) + k * 65536, (e.g_sea_out(tile) >>> 0) + (k + 1) * 65536);
  return s;
}
let bad = 0;
export const ok = (name, good, note = '') => { console.log(good ? 'ok  ' : 'FAIL', name, note); if (!good) bad++; };
export const near = (name, got, want, tol, unit = '') => ok(name, Math.abs(got - want) <= Math.abs(want) * tol, `${got.toFixed(4)} vs ${want.toFixed(4)}${unit}`);
export const done = () => process.exit(bad ? 1 : 0);
