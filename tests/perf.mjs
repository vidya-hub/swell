import { load } from './lib.mjs';
const s = load(), t = (n, f, k = 120) => { for (let i = 0; i < 40; i++) f(); const a = []; for (let i = 0; i < k; i++) { const q = performance.now(); f(); a.push(performance.now() - q); } a.sort((x, y) => x - y); console.log(n.padEnd(26), a[k >> 1].toFixed(2), 'ms, slowest', a[k - 1].toFixed(2)); };
t('open sea, 196,608 waves', () => s.e.g_sea_step(s.p, s.n, 1 / 60));
t('boat wake patch', () => s.e.g_wake_step(s.p, s.n, 64, 64, 1 / 60));
let w = 8; t('while weather changes', () => { s.e.g_sea_weather(s.p, s.n, w += 0.05, 0.6, 3e5, 1, 0, 11); s.e.g_sea_step(s.p, s.n, 1 / 60); });
t('100 surface lookups', () => { for (let i = 0; i < 100; i++) s.at(i * 3, i * 5); });
