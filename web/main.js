// The host. Blood (sea.wasm) owns the waves, boat, camera, shaders and sound.
// This file uploads what Blood computes, issues the draw calls and passes input in.
const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), canvas = $('c');
const stop = (m) => { $('load').classList.remove('gone'); $('status').textContent = m; throw new Error(m); };
const paint = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); });

const reply = await fetch('sea.wasm'); if (!reply.ok) stop('Could not download the sea. Reload to try again.');
const code = await reply.arrayBuffer(), e = (await WebAssembly.instantiate(code, {})).instance.exports; e.__wasm_call_ctors?.();
const raw = (n) => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) stop('Not enough memory for the sea.'); return p; };
const f32 = (p, n) => new Float32Array(e.memory.buffer, p, n), u8 = (p, n) => new Uint8Array(e.memory.buffer, p, n);

// Browsers refuse 3D for many reasons: ask twice, then say why and what to do.
async function graphics(keep) {
  const o = { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: keep }; let why = '';
  canvas.addEventListener('webglcontextcreationerror', (ev) => { why = ev.statusMessage || why; });
  let g = canvas.getContext('webgl2', { ...o, powerPreference: 'high-performance' });
  if (!g) { await new Promise((r) => setTimeout(r, 600)); g = canvas.getContext('webgl2', o); }
  if (!g) stop('This browser could not start 3D graphics.\n\n' + (/Android|iPhone|iPad|Mobile/.test(navigator.userAgent) ? 'Close other tabs and apps, reload, and check that the browser is up to date.' : 'In Chrome or Edge, open Settings, then System. Turn on graphics acceleration and relaunch the browser. If it is already on, quit the browser fully and open it again. If that does not help, update the graphics driver.') + (why ? '\n\nThe browser said: ' + why.slice(0, 700) : ''));
  return g;
}
const gl = await graphics(Q.has('keep'));
if (!gl.getExtension('EXT_color_buffer_float')) stop('This graphics chip cannot render high dynamic range colour.');
const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); $('load').classList.remove('gone'); $('status').textContent = 'The graphics context was lost. Reload to continue.'; });

// ---- Programs
const text = raw(65536), P = [];
for (let id = 0; ; id++) {
  const g = gl.createProgram(); let more = true; const sh = [];
  for (const half of [0, 1]) {
    const n = e.g_shader(id, half, text, 65536) >>> 0; if (!n) { more = false; break; }
    const s = gl.createShader(half ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, new TextDecoder().decode(u8(text, n))); gl.compileShader(s); gl.attachShader(g, s); sh.push(s);
  }
  if (!more) break; gl.linkProgram(g); P.push({ g, sh, u: {} });
}
await paint();
const UNIT = { uSkyA: 0, uSkyB: 1, uD: 2, uS: 3, uM: 4, uWake: 5, uWakeFoam: 6, uFoam: 7, uScene: 8, uDepth: 9, uShadow: 10, uRaw: 11, uOldM: 12, uOld: 12, uCloud: 13, uA: 14, uB: 15, uShadowZ: 16, uMirror: 17, uMat: 18 };
P.forEach((p, id) => {
  if (!gl.getProgramParameter(p.g, gl.LINK_STATUS)) { console.error(id, p.sh.map((s) => gl.getShaderInfoLog(s)).join('\n'), gl.getProgramInfoLog(p.g)); stop(`Shader ${id} failed to compile.`); }
  gl.useProgram(p.g); const b = gl.getUniformBlockIndex(p.g, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p.g, b, 0);
  for (let i = 0, n = gl.getProgramParameter(p.g, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p.g, i), l = gl.getUniformLocation(p.g, a.name); if (!l) continue; p.u[a.name] = l; if (a.name in UNIT) gl.uniform1i(l, UNIT[a.name]); }
});

// ---- Memory and simulation state
const seaN = e.g_sea_size() >>> 0, sea = raw(seaN * 4), boatN = e.g_boat_size() >>> 0, boat = raw(boatN * 4), camN = 21, cam = raw(camN * 4), lens = raw(64), inp = raw(8), FN = e.g_frame_size() >>> 0, frame = raw(FN * 4), dropN = 9 * 2400, drops = raw(dropN * 4), probe = raw(16);
e.g_sea_init(sea, seaN); e.g_boat_init(boat, boatN, 0, 0, -2.0); f32(lens, 16).fill(0);

// ---- Textures and targets
const T2 = gl.TEXTURE_2D, TA = gl.TEXTURE_2D_ARRAY;
const bind = (unit, target, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); };
function tex(target, fmt, w, h, d, { levels = 1, min = gl.LINEAR, mag = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const t = gl.createTexture(); bind(15, target, t); d ? gl.texStorage3D(target, levels, fmt, w, h, d) : gl.texStorage2D(target, levels, fmt, w, h);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, s, wrap); return t;
}
const fbo = (color, depth, layer) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); color.forEach((t, i) => layer === undefined ? gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, T2, t, 0) : gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t, 0, layer)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T2, depth, 0); gl.drawBuffers(color.length ? color.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) stop('This graphics chip refused a render target.'); return f; };
const TRI = gl.LINEAR_MIPMAP_LINEAR, NEAR = { min: gl.NEAREST, mag: gl.NEAREST }, tile = { levels: 9, min: TRI, wrap: gl.REPEAT };
const uRaw = tex(TA, gl.R32F, 256, 2048, 6, NEAR), D = tex(TA, gl.RGBA16F, 256, 256, 3, tile), S = tex(TA, gl.RGBA16F, 256, 256, 3, tile), M = [0, 1].map(() => tex(TA, gl.RGBA16F, 256, 256, 3, tile));
if (aniso) for (const t of [D, S, ...M]) { bind(15, TA, t); gl.texParameterf(TA, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
const tileF = [0, 1].map((k) => [0, 1, 2].map((i) => fbo([D, S, M[k]], null, i)));
const wakeT = tex(T2, gl.R16F, 256, 256, 0, { wrap: gl.REPEAT }), wf = [0, 1].map(() => tex(T2, gl.R16F, 256, 256, 0, { wrap: gl.REPEAT })), wfF = wf.map((t) => fbo([t]));
const SW = 3072, SH = 768, skies = [0, 1, 2].map(() => tex(T2, gl.RGBA16F, SW, SH, 0, { levels: 10, min: TRI }));
for (const t of skies) { bind(15, T2, t); gl.texParameteri(T2, gl.TEXTURE_WRAP_S, gl.REPEAT); }
const skyF = skies.map((t) => fbo([t]));
const shT = tex(T2, gl.DEPTH_COMPONENT24, 1536, 1536, 0); gl.texParameteri(T2, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); const shF = fbo([], shT); { const q = gl.createSampler(); gl.samplerParameteri(q, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.samplerParameteri(q, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.samplerParameteri(q, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(q, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindSampler(16, q); } // the same map read as plain depth
{ const n = 1024, z = n * n * 12, p = raw(z); e.g_mat_tex(p, z, n); const t = tex(TA, gl.RGBA8, n, n, 3, { levels: 11, min: TRI, wrap: gl.REPEAT }); gl.texSubImage3D(TA, 0, 0, 0, 0, n, n, 3, gl.RGBA, gl.UNSIGNED_BYTE, u8(p, z)); gl.generateMipmap(TA); if (aniso) gl.texParameterf(TA, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); e.blood_free(p, z); bind(18, TA, t); }
{ const n = 512, p = raw(n * n * 4); e.g_foam_tex(p, n * n * 4, n); const t = tex(T2, gl.RGBA8, n, n, 0, { levels: 10, min: TRI, wrap: gl.REPEAT }); gl.texSubImage2D(T2, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, u8(p, n * n * 4)); gl.generateMipmap(T2); if (aniso) gl.texParameterf(T2, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); e.blood_free(p, n * n * 4); bind(7, T2, t); }
await paint();
{ const n = 64, p = raw(n * n * n * 2); e.g_cloud_tex(p, n * n * n * 2, n); const t = tex(gl.TEXTURE_3D, gl.RG8, n, n, n, { wrap: gl.REPEAT }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RG, gl.UNSIGNED_BYTE, u8(p, n * n * n * 2)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); e.blood_free(p, n * n * n * 2); bind(13, gl.TEXTURE_3D, t); }

// ---- Geometry
const ubo = gl.createBuffer(); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo); gl.bufferData(gl.UNIFORM_BUFFER, FN * 4, gl.DYNAMIC_DRAW);
const vao = (fn) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); fn(); gl.bindVertexArray(null); return v; };
const buf = (target, data, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
const attr = (i, n, stride, at) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, at); };
const none = vao(() => {});
// The sea is one square grid, repeated in rings that double in size out to the horizon.
const half = 64, side = 2 * half + 1, grid = new Int8Array(side * side * 2), full = [], ring = [];
for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { grid[(j * side + i) * 2] = i - half; grid[(j * side + i) * 2 + 1] = j - half; }
for (let j = 0; j < side - 1; j++) for (let i = 0; i < side - 1; i++) { const a = j * side + i, x = Math.abs(i + 0.5 - half), z = Math.abs(j + 0.5 - half), q = [a, a + 1, a + side, a + 1, a + side + 1, a + side]; full.push(...q); if (Math.max(x, z) > half / 2 - 2) ring.push(...q); }
let gb; const seaV = [full, ring].map((ix) => vao(() => { if (gb) gl.bindBuffer(gl.ARRAY_BUFFER, gb); else gb = buf(gl.ARRAY_BUFFER, grid); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.BYTE, false, 2, 0); buf(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix)); }));
let boatCount; const boatV = vao(() => { const v = raw(1800000 * 4), x = raw(600000 * 4); boatCount = e.g_boat_mesh(v, 1800000, x, 600000) >>> 0; const ix = new Uint32Array(e.memory.buffer, x, boatCount); let top = 0; for (const q of ix) if (q > top) top = q; buf(gl.ARRAY_BUFFER, f32(v, (top + 1) * 9)); buf(gl.ELEMENT_ARRAY_BUFFER, ix); attr(0, 3, 36, 0); attr(1, 3, 36, 12); attr(2, 1, 36, 24); attr(3, 2, 36, 28); e.blood_free(v, 1800000 * 4); e.blood_free(x, 600000 * 4); });
let dropB; const dropV = vao(() => { dropB = buf(gl.ARRAY_BUFFER, dropN * 4, gl.DYNAMIC_DRAW); attr(0, 4, 36, 0); attr(1, 2, 36, 16); attr(2, 3, 36, 24); for (const i of [0, 1, 2]) gl.vertexAttribDivisor(i, 1); });

// ---- Screen-sized targets
let R; const kill = [];
function targets(w, h) {
  if (R && R.w === w && R.h === h) return; kill.splice(0).forEach((f) => f());
  const own = (t) => { kill.push(() => gl.deleteTexture(t)); return t; }, ownF = (f) => { kill.push(() => gl.deleteFramebuffer(f)); return f; };
  const c = own(tex(T2, gl.RGBA16F, w, h, 0)), z = own(tex(T2, gl.DEPTH_COMPONENT24, w, h, 0, NEAR)), c2 = own(tex(T2, gl.RGBA16F, w, h, 0)), z2 = own(tex(T2, gl.DEPTH_COMPONENT24, w, h, 0, NEAR)), l = own(tex(T2, gl.RGBA8, w, h, 0)), s = own(tex(T2, gl.RGBA8, w, h, 0)), down = [], up = [];
  for (let i = 0, a = w, b = h; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); const t = own(tex(T2, gl.R11F_G11F_B10F, a, b, 0)); down.push({ t, f: ownF(fbo([t])), w: a, h: b }); if (i < 5) { const q = own(tex(T2, gl.R11F_G11F_B10F, a, b, 0)); up.push({ t: q, f: ownF(fbo([q])), w: a, h: b }); } }
  const fw = Math.max(2, w >> 1), fh = Math.max(2, h >> 1), fog = own(tex(T2, gl.RGBA16F, fw, fh, 0));
  const mir = own(tex(T2, gl.RGBA16F, fw, fh, 0)), mz = own(tex(T2, gl.DEPTH_COMPONENT24, fw, fh, 0, NEAR));
  R = { mir, mirF: ownF(fbo([mir], mz)), fw, fh, fog, fogF: ownF(fbo([fog])), w, h, c, z, c2, z2, l, f: ownF(fbo([c], z)), f2: ownF(fbo([c2], z2)), lf: ownF(fbo([l])), down, up, s, sf: ownF(fbo([s])) };
}

// ---- Drawing
const use = (i) => { gl.useProgram(P[i].g); return P[i].u; };
const fill = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
let flip = 0, reset = 0, skyA = 0, skyB = 1, skyC = 2, skyAt = 0, skyMix = 1, seed = 0, haste = 0;
const COLS = 8, ROWS = 6;
function skyTile(k) { const u = use(2); gl.uniform1f(u.uSeed, seed); gl.enable(gl.SCISSOR_TEST); gl.scissor((k % COLS) * SW / COLS, Math.floor(k / COLS) * SH / ROWS, SW / COLS, SH / ROWS); fill(skyF[skyC], SW, SH); gl.disable(gl.SCISSOR_TEST); }
function skyStep(n) { // Paint the next sky a piece at a time, then fade to it.
  for (; n > 0; n--) { skyTile(skyAt++); if (skyAt === COLS * ROWS) { bind(15, T2, skies[skyC]); gl.generateMipmap(T2); [skyA, skyB, skyC] = [skyB, skyC, skyA]; skyAt = 0; seed++; } }
  skyMix = skyAt / (COLS * ROWS); bind(0, T2, skies[skyA]); bind(1, T2, skies[skyB]);
}
function waterPlane() { // The flat sheet that best fits the water around the hull: normal, then distance.
  const b = f32(boat, 32), qx = b[3], qy = b[4], qz = b[5], qw = b[6], fx = 2 * (qx * qz + qy * qw), fz = 1 - 2 * (qx * qx + qy * qy), l = Math.hypot(fx, fz) || 1, X = b[0], Z = b[2];
  const s = (a, c) => heightAt(X + (fx * a + fz * c) / l, Z + (fz * a - fx * c) / l), f = s(4.5, 0), k = s(-4.5, 0), p = s(0, 2.6), q = s(0, -2.6), mid = (f + k + p + q) / 4, sa = (f - k) / 9, sc = (p - q) / 5.2;
  const nx = -(sa * fx + sc * fz) / l, nz = -(sa * fz - sc * fx) / l, n = 1 / Math.hypot(nx, 1, nz); return [nx * n, n, nz * n, (nx * X + mid + nz * Z) * n];
}
// Each layer of waves keeps its last shape and its next one, and is sent only when a new one is ready.
const sent = [-1, -1, -1]; function sendWaves(i) {
  const turn = e.g_sea_turn(sea, seaN, i); if (turn === sent[i]) return; const first = sent[i] < 0; sent[i] = turn;
  for (const k of first ? [0, 1] : [turn & 1]) gl.texSubImage3D(TA, 0, 0, 0, i * 2 + k, 256, 2048, 1, gl.RED, gl.FLOAT, f32(sea + (e.g_sea_out(i) >>> 0) * 4, 256 * 2048));
}
let beat = 1 / 60;
const mixSky = (u) => gl.uniform1f(u.uSkyMix, skyMix);
function render(w, h, W = w, H = h) {
  targets(w, h); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f32(frame, FN));
  // Upload the waves and work out foam.
  bind(11, TA, uRaw); for (let i = 0; i < 3; i++) sendWaves(i);
  bind(12, TA, M[flip]); flip ^= 1; bind(4, TA, null);
  { const u = use(0); gl.uniform1f(u.uReset, reset); for (let i = 0; i < 3; i++) { gl.uniform1i(u.uTile, i); gl.uniform1f(u.uMix, e.g_sea_mix(sea, seaN, i)); gl.uniform2i(u.uLast, i * 2 + 1 - (sent[i] & 1), i * 2 + (sent[i] & 1)); fill(tileF[flip][i], 256, 256); } }
  for (const t of [D, S, M[flip]]) { bind(15, TA, t); gl.generateMipmap(TA); }
  bind(15, TA, null); bind(2, TA, D); bind(3, TA, S); bind(4, TA, M[flip]);
  bind(5, T2, wakeT); gl.texSubImage2D(T2, 0, 0, 0, 256, 256, gl.RED, gl.FLOAT, f32(sea + (e.g_wake_out() >>> 0) * 4, 65536));
  bind(12, TA, null); bind(12, T2, wf[flip ^ 1]); use(1); fill(wfF[flip], 256, 256); bind(6, T2, wf[flip]);
  skyStep(haste > 0 ? (haste--, 6) : 1);
  // Shadow, then sky and boat.
  bind(10, T2, null); bind(16, T2, null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, 1536, 1536); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
  gl.bindVertexArray(boatV); gl.uniform1f(use(6).uShadowPass, 1); gl.drawElements(gl.TRIANGLES, boatCount, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL); bind(10, T2, shT); bind(16, T2, shT);
  // The boat upside down in the water, for the sea to reflect.
  const plane = waterPlane();
  bind(17, T2, null); gl.bindFramebuffer(gl.FRAMEBUFFER, R.mirF); gl.viewport(0, 0, R.fw, R.fh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  { const u = use(7); mixSky(u); gl.uniform1f(u.uShadowPass, 2); gl.uniform4fv(u.uPlane, plane); gl.drawElements(gl.TRIANGLES, boatCount, gl.UNSIGNED_INT, 0); } bind(17, T2, R.mir);
  gl.disable(gl.DEPTH_TEST); mixSky(use(4)); fill(R.f, w, h);
  gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); { const u = use(7); mixSky(u); gl.uniform1f(u.uShadowPass, 0); gl.bindVertexArray(boatV); gl.drawElements(gl.TRIANGLES, boatCount, gl.UNSIGNED_INT, 0); }
  // Keep a copy for the water to look through and reflect.
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.f2); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, R.f); bind(8, T2, R.c2); bind(9, T2, R.z2); { const u = use(5); mixSky(u); gl.uniform4fv(u.uPlane, plane); }
  gl.vertexAttrib1f(1, 0); gl.bindVertexArray(seaV[0]); gl.drawElements(gl.TRIANGLES, full.length, gl.UNSIGNED_INT, 0);
  gl.vertexAttrib1f(1, 1); gl.bindVertexArray(seaV[1]); gl.drawElementsInstanced(gl.TRIANGLES, ring.length, gl.UNSIGNED_INT, 0, 12);
  const n = e.g_drops(boat, boatN, drops, dropN) >>> 0;
  { bind(9, T2, null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.f2); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, R.f); bind(9, T2, R.z2); }
  if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, dropB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f32(drops, n * 9)); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); mixSky(use(8)); gl.bindVertexArray(dropV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); }
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  if (mist > 0.005 || v.wind > 7) { mixSky(use(13)); fill(R.fogF, R.fw, R.fh); bind(14, T2, R.fog); use(14); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); fill(R.f, w, h); gl.disable(gl.BLEND); }
  // Glow and finish.
  let src = R.c;
  R.down.forEach((d, i) => { bind(14, T2, src); gl.uniform1f(use(9).uFirst, i ? 0 : 1); fill(d.f, d.w, d.h); src = d.t; });
  for (let i = 4; i >= 0; i--) { bind(14, T2, R.down[i].t); bind(15, T2, src); use(10); fill(R.up[i].f, R.up[i].w, R.up[i].h); src = R.up[i].t; }
  bind(14, T2, R.c); bind(15, T2, src); use(11); fill(R.lf, w, h); bind(14, T2, R.l); bind(15, T2, null); use(12); if (w === W && h === H) fill(null, w, h); else { fill(R.sf, w, h); bind(14, T2, R.s); use(15); fill(null, W, H); } reset = 1;
}

// ---- Weather, layers, camera
const FORCE = ['Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze', 'Strong breeze', 'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane'], KN = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64];
const LAYERS = ['Swell and big waves', 'Wind waves', 'Ripples', 'Foam', 'Reflections', 'Sunlight', 'Light through waves', 'Wave grid'], on = [1, 1, 1, 1, 1, 1, 1, 0], show = [...on];
const v = { wind: 12, swell: 1.6, cloud: 0.42, sun: 11, mist: 0.3 }, view = { yaw: 0.55, pitch: 0.2, dist: 19, mode: 0 }, keys = new Set();
const VIEWS = [[0.55, 0.2, 19, 0], [1.25, 0.035, 13, 0], [0.5, 0.85, 75, 0]];
let mist = 0.3, speed = 0, waves = 0, clock = 0, sunAz = -1.6;
const weather = () => { const f = 25000 + v.wind * v.wind * 1100; e.g_sea_weather(sea, seaN, v.wind, 0.6, f, v.swell, 1.35, 8 + v.swell * 0.9); };
function labels() {
  const kn = v.wind * 1.94384, b = KN.findIndex((x) => kn < x), name = FORCE[b < 0 ? 12 : b];
  $('now').firstChild.data = name; $('now').querySelector('small').textContent = `Waves ${waves.toFixed(1)} m, boat ${Math.abs(speed * 1.944).toFixed(0)} knots`;
  const o = { wind: `${kn.toFixed(0)} kn`, swell: `${v.swell.toFixed(1)} m`, cloud: `${Math.round(v.cloud * 100)}%`, sun: `${v.sun.toFixed(0)}°`, mist: `${Math.round(v.mist * 100)}%` };
  for (const k in o) $(k).nextElementSibling.textContent = o[k];
}
$('now').replaceChildren(document.createTextNode(''), document.createElement('small'));
for (const k of ['wind', 'swell', 'cloud', 'sun', 'mist']) { if (Q.has(k)) { v[k] = +Q.get(k); $(k).value = v[k]; } $(k).addEventListener('input', () => { v[k] = +$(k).value; if (k === 'mist') return labels(); k === 'cloud' || k === 'sun' ? (haste = 16, skyAt = 0) : weather(); labels(); }); }
LAYERS.forEach((name, i) => { const b = document.createElement('button'), s = document.createElement('span'), set = () => { b.setAttribute('aria-pressed', !!on[i]); s.textContent = on[i] ? 'On' : 'Off'; }; b.append(name, s); b.onclick = () => { on[i] ^= 1; set(); }; set(); $('list').append(b); });
$('layers').firstElementChild.onclick = (ev) => { const o = $('list').hidden; $('list').hidden = !o; ev.currentTarget.setAttribute('aria-expanded', o); };
[...$('view').children].forEach((b, i) => (b.onclick = () => { [view.yaw, view.pitch, view.dist] = VIEWS[i]; [...$('view').children].forEach((x, j) => x.setAttribute('aria-pressed', i === j)); }));
const DRIVE = { KeyW: 'ArrowUp', KeyS: 'ArrowDown', KeyA: 'ArrowLeft', KeyD: 'ArrowRight' };
addEventListener('keydown', (ev) => { if (ev.metaKey || ev.ctrlKey) return; const k = DRIVE[ev.code] || ev.code; if (k.startsWith('Arrow')) { if (ev.target.matches?.('input')) return; ev.preventDefault(); keys.add(k); $('help').classList.add('gone'); } if (ev.code === 'KeyH') document.body.classList.toggle('bare'); });
addEventListener('keyup', (ev) => keys.delete(DRIVE[ev.code] || ev.code)); addEventListener('blur', () => keys.clear());
// A thumb stick. Reports x and y from -1 to 1, right and up positive, and springs back when let go.
function stick(el, move) {
  const knob = el.firstElementChild, ease = (v) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - 0.1) * 1.35); let held = null;
  const at = (ev) => { const b = el.getBoundingClientRect(), r = b.width * 0.34; let x = (ev.clientX - b.left - b.width / 2) / r, y = (ev.clientY - b.top - b.height / 2) / r; const d = Math.max(1, Math.hypot(x, y)); x /= d; y /= d; knob.style.transform = `translate(${x * r}px,${y * r}px)`; move(ease(x), ease(-y)); };
  const free = (ev) => { if (ev && ev.pointerId !== held) return; held = null; knob.style.transform = ''; el.classList.remove('on'); move(0, 0); };
  el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); if (held !== null) return; held = ev.pointerId; el.setPointerCapture(held); el.classList.add('on'); at(ev); });
  el.addEventListener('pointermove', (ev) => { if (ev.pointerId === held) at(ev); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, free);
  return () => free();
}
const joy = [0, 0]; const letGo = stick($('stick'), (x, y) => { joy[0] = x; joy[1] = y < 0 ? y * 0.6 : y; if (y) $('help').classList.add('gone'); }); addEventListener('blur', letGo);
// Menus start hidden, so the sea fills the screen.
function menus(open) { document.body.classList.toggle('shut', !open); $('menus').textContent = open ? 'Hide menus' : 'Menus'; $('menus').setAttribute('aria-expanded', open); letGo(); }
$('menus').onclick = () => menus(document.body.classList.contains('shut'));
const fingers = () => { if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); menus(false); } };
if (matchMedia('(pointer:coarse)').matches) fingers(); addEventListener('pointerdown', (ev) => ev.pointerType === 'touch' && fingers());
const touch = new Map(); let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', (ev) => { canvas.setPointerCapture(ev.pointerId); touch.set(ev.pointerId, [ev.clientX, ev.clientY]); if (touch.size === 1) moved = 0; pinch = 0; });
canvas.addEventListener('pointermove', (ev) => {
  const o = touch.get(ev.pointerId); if (!o) return; const dx = ev.clientX - o[0], dy = ev.clientY - o[1]; o[0] = ev.clientX; o[1] = ev.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (touch.size === 2) { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  view.yaw -= dx * 0.005; view.pitch = Math.min(1.5, Math.max(-0.06, view.pitch + dy * 0.004));
});
const lift = (ev) => { touch.delete(ev.pointerId); pinch = 0; if (ev.type === 'pointerup' && moved < 6) splash(ev.clientX / canvas.clientWidth * 2 - 1, 1 - ev.clientY / canvas.clientHeight * 2); };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
const zoom = (k) => { view.dist = Math.min(400, Math.max(7, view.dist * k)); };
canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); zoom(Math.exp(ev.deltaY * 0.0012)); }, { passive: false });
const heightAt = (x, z) => { e.g_sea_at(sea, seaN, x, z, probe, 4); return f32(probe, 4)[0]; };
function splash(x, y) { // Walk along the view ray until it meets the water.
  const F = f32(frame, FN), o = [16, 17, 18].map((i) => F[i]), d = [0, 1, 2].map((i) => F[28 + i] + F[20 + i] * x + F[24 + i] * y);
  for (let t = 1; t < 110; t += 0.3) { const p = o.map((a, i) => a + d[i] * t); if (p[1] < heightAt(p[0], p[2])) { e.g_wake_splash(sea, seaN, p[0], p[2], 1.6, 6); e.g_splash?.(boat, boatN, p[0], p[1], p[2]); return; } }
}

// ---- Sound: the same Blood module again, inside the audio thread.
let audio, node, mute = false;
const worklet = `registerProcessor('sea',class extends AudioWorkletProcessor{constructor(o){super();
const e=this.e=new WebAssembly.Instance(new WebAssembly.Module(o.processorOptions.code),{}).exports;e.__wasm_call_ctors&&e.__wasm_call_ctors();
const f=n=>e.blood_alloc(n*4,16)>>>0;this.v=(p,n)=>new Float32Array(e.memory.buffer,p,n);this.n=e.g_sound_size()>>>0;this.a=f(this.n);this.p=f(8);this.l=f(1024);this.r=f(1024);
this.v(this.a,this.n).fill(0);this.v(this.p,8).fill(0);this.port.onmessage=m=>this.v(this.p,8).set(m.data)}
process(i,o){const c=o[0],n=c[0].length;this.e.g_sound(this.a,this.n,this.p,8,this.l,n,this.r,n,sampleRate);c[0].set(this.v(this.l,n));c[1]&&c[1].set(this.v(this.r,n));return true}})`;
async function wake() { // Browsers only allow sound after a click or a key.
  if (Q.has('silent')) return; if (audio) { if (audio.state !== 'running') audio.resume(); return; }
  try { audio = new AudioContext(); audio.resume(); await audio.audioWorklet.addModule(URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' })));
    node = new AudioWorkletNode(audio, 'sea', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { code } }); node.onprocessorerror = () => console.error('The sound stopped working.'); node.connect(audio.destination); } catch (err) { console.error('Sound is unavailable:', err); }
}
for (const t of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, wake); // a touch only counts once the finger lifts
const hush = () => { mute = !mute; $('sound').textContent = mute ? 'Sound off' : 'Sound on'; $('sound').setAttribute('aria-pressed', !mute); };
addEventListener('keydown', (ev) => { if (ev.code === 'KeyM' && !ev.repeat) hush(); }); $('sound').onclick = hush;

// ---- One step of everything
function tick(dt, w, h) {
  clock += dt; const F = f32(inp, 2); F[0] = keys.has('ArrowUp') - 0.6 * keys.has('ArrowDown') || joy[1]; F[1] = keys.has('ArrowRight') - keys.has('ArrowLeft') || joy[0];
  for (let i = 0; i < 8; i++) show[i] += (on[i] - show[i]) * Math.min(1, dt * 5); for (let i = 0; i < 3; i++) e.g_sea_show(sea, seaN, i, show[i]);
  beat += (Math.min(dt, 0.05) - beat) * 0.05; if (!Q.has('exact')) e.g_sea_pace(sea, seaN, Math.min(0.1, Math.max(0.05, beat * 3))); // one layer of waves a frame
  e.g_sea_step(sea, seaN, dt); e.g_boat_step(boat, boatN, sea, seaN, inp, 2, dt); const b = f32(boat, 32); e.g_wake_step(sea, seaN, b[0], b[2], dt);
  let W = w, H = h; if (!w) { // draw at one size, show at the screen's own
    [W, H] = screenSize(canvas.clientWidth, canvas.clientHeight);
    const d = Math.min(1, (fixed ? fixed * Math.min(dpr(), 2) : dpr() === 1 && !phone ? 0.75 : pace.now) / dpr()); w = Math.max(2, Math.round(W * d)); h = Math.max(2, Math.round(H * d)); }
  f32(cam, camN).set([view.yaw, view.pitch, view.dist, view.mode, w, h, clock, v.sun, sunAz, v.cloud, dt, ...show, mist += (v.mist - mist) * Math.min(1, dt * 2), waves]);
  e.g_frame(boat, boatN, sea, seaN, cam, camN, lens, 16, frame, FN); speed = f32(frame, FN)[63]; node?.port.postMessage([v.wind, b[13], speed, b[17], Math.min(1, b[16] * 2.2), waves, mute || document.hidden ? 0 : 1, 0]); render(w, h, W, H);
}
// Picks how much to draw. It steps down until the frame rate holds, two at a time when far off. Screens
// only show whole frames, so one step may change nothing: judge the whole way down, not each step. If even
// the last level is no faster, something else sets the pace (such as a battery saver), so go back up.
function pacer(levels, at, slow) {
  let sum = 0, n = 0, skip = 40, calm = 0, need = 3, up = false, stuck = false, from = null;
  const go = (to) => { at = to; skip = 12; calm = 0; };
  return { levels, get at() { return at; }, get now() { return levels[at]; }, feed(ms) {
    if (skip > 0) return void skip--; sum += ms; if (++n < 12 || sum < 600) return; const avg = sum / n; sum = n = 0;
    if (up) { up = false; if (avg > slow) { need *= 4; return go(at + 1); } }
    if (avg > slow) { calm = 0; if (stuck) return; from ??= { at, avg };
      if (at < levels.length - 1) go(Math.min(levels.length - 1, at + (avg > slow * 1.6 ? 2 : 1))); else if (avg > from.avg * 0.9) { stuck = true; go(from.at); }
    } else { from = null; if (avg < 17.6 && at > 0 && ++calm >= need) { up = true; go(at - 1); } }
  } };
}
// The screen's true pixel size. Anything else gets stretched by the browser, and looks soft.
let trueSize = null; try { new ResizeObserver(([r]) => { const b = r.devicePixelContentBoxSize?.[0]; trueSize = b ? [b.inlineSize, b.blockSize] : null; }).observe(canvas, { box: 'device-pixel-content-box' }); } catch { /* Safari: worked out from the page size below */ }
const phone = matchMedia('(pointer: coarse)').matches;
// Only believed when it agrees with the page size, give or take rounding.
const screenSize = (cw, ch) => { const r = devicePixelRatio || 1, k = dpr() / r, ok = trueSize && Math.abs(trueSize[0] - cw * r) < 2 && Math.abs(trueSize[1] - ch * r) < 2; return (ok ? trueSize : [cw * r, ch * r]).map((x) => Math.max(2, Math.round(x * k))); };
const dpr = () => Math.min(devicePixelRatio || 1, 4);
let fixed = +Q.get('scale') || 0; const pace = phone ? pacer([3, 2.5, 2, 1.7, 1.5, 1.25].filter((d, i) => i > 1 || d <= dpr()), [3, 2.5].filter((d) => d <= dpr()).length, 20) : pacer([1.5, 1.2, 1], 0, 21);
let then = 0, note = 0; const measure = () => { const at = (e.g_sea_out(0) >>> 0), h = f32(sea + at * 4, 65536), g = f32(sea + (e.g_sea_out(1) >>> 0) * 4, 65536); let s = 0; for (let i = 0; i < 65536; i += 13) s += h[i] * h[i] + g[i] * g[i]; waves = 4 * Math.sqrt(s / 5042); };
const loop = (now) => { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - (then || now)) / 1000); then = now; if (dt <= 0) return; tick(dt); if (!document.hidden && !fixed) pace.feed(dt * 1000); if (now - note > 400) { note = now; measure(); labels(); } };
weather(); measure(); labels();
document.addEventListener('visibilitychange', () => document.hidden && node?.port.postMessage([0, 0, 0, 0, 1, 0, 0, 0]));
window.app = { e, sound: () => ({ audio, node }), cover: () => { const px = new Uint8Array(canvas.width * canvas.height * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }, gl, tick, view, keys, on, v, weather, labels, measure, splash, render, boat: () => f32(boat, 32), sea: () => f32(sea, seaN), setScale: (s) => (fixed = s), drawn: () => [R.w, R.h, canvas.width, canvas.height], sky: (n = 144) => { for (let i = 0; i < 24; i++) e.g_sea_step(sea, seaN, 1 / 60); tick(1 / 60); skyAt = 0; skyStep(n); }, F: () => f32(frame, FN), gpu: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) };
tick(1 / 60, 64, 64); skyStep(COLS * ROWS * 3); tick(1 / 60);
$('load').classList.add('gone'); if (!Q.has('manual')) { requestAnimationFrame(loop); setTimeout(() => $('help').classList.add('gone'), 14000); }
