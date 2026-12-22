// Kitchen designer (ARC-style): parametric cabinets, door styles, automatic layouts, wall runs,
// per-wall measurement sheets and a workshop cut list.
import * as THREE from 'three';
import { boxSolid, cylSolid, Solid, addPolygon, pushPull } from './model.js';
import { V, makeSolidObject } from './viewer.js';
import { DYN, regen } from './dynamic.js';
import { DOC } from './doc.js';
import { matById } from './materials.js';
import { withCleanScene, dimLine } from './layout.js';
import { applyStyle } from './viewer.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
const B = (w, h, d, x, y, z, m) => makeSolidObject(paint(boxSolid(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001), x, y, z), m));

// ---------- standard sizes (meters) ----------
export const K = { plinth: 0.10, baseH: 0.72, topT: 0.04, baseD: 0.58, topD: 0.62, wallY: 1.45, wallH: 0.70, wallD: 0.33, tallH: 2.15, tallD: 0.60, upperH: 0.40, t: 0.018 };

// ---------- module catalogue ----------
export const MODULES = [
  { kind: 'base1', name: 'کابینەی یەک دەرگا', cls: 'base', w: 0.45 },
  { kind: 'base2', name: 'کابینەی دوو دەرگا', cls: 'base', w: 0.8 },
  { kind: 'drawers3', name: 'سێ چەکمەجە', cls: 'base', w: 0.6 },
  { kind: 'drawers4', name: 'چوار چەکمەجە', cls: 'base', w: 0.5 },
  { kind: 'sink', name: 'کابینەی مەغسەڵە', cls: 'base', w: 0.8 },
  { kind: 'stove', name: 'کابینەی فڕن و تەباخ', cls: 'base', w: 0.6 },
  { kind: 'dw', name: 'قاپشۆر', cls: 'base', w: 0.6 },
  { kind: 'corner', name: 'کابینەی گۆشە', cls: 'base', w: 0.9 },
  { kind: 'opencorner', name: 'ڕەفی کراوەی کۆتایی', cls: 'base', w: 0.3 },
  { kind: 'filler', name: 'پڕکەرەوە', cls: 'base', w: 0.05 },
  { kind: 'wall1', name: 'کابینەی دیوار یەک دەرگا', cls: 'wall', w: 0.45 },
  { kind: 'wall2', name: 'کابینەی دیوار دوو دەرگا', cls: 'wall', w: 0.8 },
  { kind: 'wallglass', name: 'کابینەی دیواری شووشە', cls: 'wall', w: 0.6 },
  { kind: 'wallopen', name: 'ڕەفی کراوەی دیوار', cls: 'wall', w: 0.6 },
  { kind: 'hood', name: 'ساحیبە (هود)', cls: 'wall', w: 0.6 },
  { kind: 'upper', name: 'کابینەی سەرەوەی سەقف', cls: 'upper', w: 0.8 },
  { kind: 'fridge', name: 'کابینەی سەلاجە', cls: 'tall', w: 0.75 },
  { kind: 'oven', name: 'کابینەی فڕنی بەرز', cls: 'tall', w: 0.6 },
  { kind: 'pantry', name: 'کۆگای بەرز', cls: 'tall', w: 0.6 },
];
export const modByKind = k => MODULES.find(m => m.kind === k);
export const DOOR_STYLES = [['flat', 'ساف (مۆدێرن)'], ['shaker', 'چوارچێوەدار'], ['classic', 'کلاسیکی کەوانەیی'], ['glass', 'شووشەدار']];
export const HANDLES = [['bar', 'دەسکی درێژ'], ['knob', 'دوگمە'], ['none', 'بێ دەسک (گۆلا)']];
export const COLORS = ['white', 'cream', 'beige', 'gray', 'navy', 'olive', 'oak', 'walnut', 'black'];
export const TOPS = ['marble', 'granite', 'concrete', 'white', 'oak'];

// ---------- door / front builder ----------
export function front(k, w, h, x, y, z, st, opt = {}) {
  const T = 0.018, col = st.color, style = opt.forceFlat ? (st.door === 'flat' ? 'flat' : 'shaker') : st.door;
  if (style === 'flat' || w < 0.12 || h < 0.12) { k.push(B(w, h, T, x, y, z, col)); }
  else {
    const f = Math.min(0.065, w * 0.18, h * 0.18);
    k.push(B(w, h, 0.012, x, y, z, col));
    k.push(B(w, f, 0.008, x, y, z + 0.012, col), B(w, f, 0.008, x, y + h - f, z + 0.012, col), B(f, h - 2 * f, 0.008, x, y + f, z + 0.012, col), B(f, h - 2 * f, 0.008, x + w - f, y + f, z + 0.012, col));
    if (style === 'glass' || opt.glass) k.push(B(w - 2 * f, h - 2 * f, 0.004, x + f, y + f, z + 0.012, 'glass'));
    else if (style === 'classic' && h > 0.35) {
      // raised panel with arched top
      const pw = w - 2 * f - 0.03, ph = h - 2 * f - 0.03, px = x + f + 0.015, py = y + f + 0.015; const r = Math.min(pw / 2, ph * 0.3);
      const pts = [[0, 0], [pw, 0], [pw, ph - r]];
      for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; pts.push([pw / 2 + Math.cos(a) * pw / 2, ph - r + Math.sin(a) * r]); }
      pts.push([0, ph - r]);
      const s = new Solid(); const ids = addPolygon(s, pts.map(([u, v]) => new THREE.Vector3(px + u, py + v, z + 0.012)), new THREE.Vector3(0, 0, 1));
      if (ids.length) { pushPull(s, ids[0], 0.006); k.push(makeSolidObject(paint(s, col))); }
    }
  }
  // handle
  const hz = z + T + 0.002;
  if (st.handle === 'bar') {
    if (opt.drawer) k.push(B(Math.min(0.16, w * 0.5), 0.012, 0.02, x + w / 2 - Math.min(0.16, w * 0.5) / 2, y + h - 0.05, hz, 'metal'));
    else k.push(B(0.012, Math.min(0.18, h * 0.4), 0.02, opt.left ? x + w - 0.045 : x + 0.035, opt.top ? y + 0.04 : y + h - 0.04 - Math.min(0.18, h * 0.4), hz, 'metal'));
  } else if (st.handle === 'knob') {
    const kx = opt.drawer ? x + w / 2 - 0.0125 : (opt.left ? x + w - 0.055 : x + 0.03); const ky = opt.drawer ? y + h - 0.06 : (opt.top ? y + 0.05 : y + h - 0.08);
    k.push(B(0.025, 0.025, 0.025, kx, ky, hz, 'gold'));
  }
}
// pair of doors (or one) across width
function doors(k, w, h, x, y, z, st, opt = {}) {
  const g = 0.003; const n = opt.n || (w > 0.55 ? 2 : 1); const dw = (w - g * (n + 1)) / n;
  for (let i = 0; i < n; i++) front(k, dw, h - 2 * g, x + g + i * (dw + g), y + g, z, st, { ...opt, left: n === 2 ? i === 0 : true });
}

// ---------- cabinet builder ----------
export function buildCabinet(p) {
  const st = { door: p.door || 'shaker', color: p.color || 'white', handle: p.handle || 'bar', top: p.top || 'marble' };
  const m = modByKind(p.kind) || MODULES[0]; const w = p.w; const k = []; const t = K.t; const carc = p.carcass || st.color;
  if (m.cls === 'base') {
    const H = K.baseH, D = K.baseD, y0 = K.plinth;
    if (p.kind === 'filler') { k.push(B(w, H, 0.02, 0, y0, D - 0.02, st.color), B(w, K.plinth, 0.02, 0, 0, D - 0.06, 'black'), B(w, K.topT, K.topD, 0, y0 + H, 0, st.top)); return k; }
    k.push(B(w, K.plinth, D - 0.06, 0, 0, 0, 'black'));
    if (p.kind === 'opencorner') { k.push(B(t, H, D, 0, y0, 0, st.color), B(t, H, D, w - t, y0, 0, st.color), B(w - 2 * t, t, D - 0.02, t, y0, 0, st.color), B(w - 2 * t, t, D - 0.04, t, y0 + H / 2, 0, st.color), B(w, K.topT, K.topD, 0, y0 + H, 0, st.top)); return k; }
    k.push(B(w, H, D - 0.02, 0, y0, 0, carc));
    const fz = D - 0.02;
    if (p.kind === 'base1') doors(k, w, H, 0, y0, fz, st, { n: 1 });
    else if (p.kind === 'base2' || p.kind === 'corner') { if (p.kind === 'corner') { k.push(B(w - 0.45, H, 0.02, 0, y0, fz, st.color)); doors(k, 0.45, H, w - 0.45, y0, fz, st, { n: 1 }); } else doors(k, w, H, 0, y0, fz, st); }
    else if (p.kind === 'drawers3' || p.kind === 'drawers4') { const n = p.kind === 'drawers3' ? 3 : 4; const hs = n === 3 ? [0.18, 0.27, 0.27] : [0.15, 0.19, 0.19, 0.19]; let y = y0 + H; hs.forEach(hh => { const hh2 = hh * H / 0.72; y -= hh2; front(k, w - 0.006, hh2 - 0.004, 0.003, y + 0.002, fz, st, { drawer: true, forceFlat: true }); }); }
    else if (p.kind === 'sink') { doors(k, w, H, 0, y0, fz, st); }
    else if (p.kind === 'stove') { k.push(B(w - 0.006, 0.12, 0.02, 0.003, y0 + H - 0.125, fz, st.color)); k.push(B(w - 0.006, 0.56, 0.02, 0.003, y0 + 0.02, fz, 'black'), B(w - 0.1, 0.32, 0.004, 0.05, y0 + 0.13, fz + 0.02, 'glass'), B(w - 0.14, 0.015, 0.025, 0.07, y0 + 0.5, fz + 0.02, 'metal')); }
    else if (p.kind === 'dw') { front(k, w - 0.006, H - 0.006, 0.003, y0 + 0.003, fz, st, { drawer: true, forceFlat: true }); }
    // countertop
    k.push(B(w, K.topT, K.topD, 0, y0 + H, 0, st.top));
    if (p.kind === 'sink') { const sw = Math.min(w - 0.16, 0.6); k.push(B(sw, 0.006, 0.42, (w - sw) / 2, y0 + H + K.topT, 0.1, 'metal'), B(sw - 0.06, 0.004, 0.34, (w - sw) / 2 + 0.03, y0 + H + K.topT + 0.006, 0.14, 'black')); k.push(makeSolidObject(paint(cylSolid(0.015, 0.3, 8, w / 2, y0 + H + K.topT, 0.06), 'metal')), B(0.02, 0.02, 0.16, w / 2 - 0.01, y0 + H + K.topT + 0.28, 0.05, 'metal')); }
    if (p.kind === 'stove') { k.push(B(w - 0.04, 0.008, 0.5, 0.02, y0 + H + K.topT, 0.06, 'black')); [[0.15, 0.18], [w - 0.15, 0.18], [0.15, 0.42], [w - 0.15, 0.42]].forEach(([x, z]) => k.push(makeSolidObject(paint(cylSolid(0.07, 0.006, 16, x, y0 + H + K.topT + 0.008, z), 'metal')))); }
    if (p.splash) k.push(B(w, K.wallY - (y0 + H + K.topT), 0.015, 0, y0 + H + K.topT, 0, p.splash));
    return k;
  }
  if (m.cls === 'wall' || m.cls === 'upper') {
    const H = m.cls === 'upper' ? K.upperH : K.wallH, D = K.wallD, y0 = m.cls === 'upper' ? K.wallY + K.wallH : K.wallY;
    if (p.kind === 'hood') { k.push(B(w, 0.06, 0.5, 0, y0, 0, 'metal'), B(w * 0.9, 0.12, 0.46, w * 0.05, y0 + 0.06, 0.02, 'metal'), B(0.3, H - 0.18 + 0.2, 0.25, w / 2 - 0.15, y0 + 0.18, 0.02, 'metal')); return k; }
    if (p.kind === 'wallopen') { k.push(B(t, H, D, 0, y0, 0, st.color), B(t, H, D, w - t, y0, 0, st.color), B(w, t, D, 0, y0, 0, st.color), B(w, t, D, 0, y0 + H - t, 0, st.color), B(w - 2 * t, t, D - 0.02, t, y0 + H / 2, 0, st.color), B(w, H, 0.01, 0, y0, 0, carc)); return k; }
    k.push(B(w, H, D - 0.02, 0, y0, 0, carc));
    doors(k, w, H, 0, y0, D - 0.02, st, { top: true, glass: p.kind === 'wallglass', n: p.kind === 'wall1' ? 1 : undefined });
    return k;
  }
  // tall
  const H = K.tallH, D = K.tallD;
  k.push(B(w, K.plinth, D - 0.06, 0, 0, 0, 'black'), B(w, H - K.plinth, D - 0.02, 0, K.plinth, 0, carc));
  const fz = D - 0.02, y0 = K.plinth, HH = H - K.plinth;
  if (p.kind === 'fridge') { doors(k, w, 0.45, 0, y0 + HH - 0.45, fz, st, { n: 1, top: true }); doors(k, w, HH - 0.45, 0, y0, fz, st, { n: 1 }); }
  else if (p.kind === 'oven') {
    doors(k, w, 0.5, 0, y0 + HH - 0.5, fz, st, { n: 1, top: true });
    k.push(B(w - 0.03, 0.42, 0.02, 0.015, y0 + HH - 0.95, fz, 'black'), B(w - 0.1, 0.25, 0.004, 0.05, y0 + HH - 0.88, fz + 0.02, 'glass'));
    k.push(B(w - 0.03, 0.58, 0.02, 0.015, y0 + HH - 1.55, fz, 'black'), B(w - 0.1, 0.36, 0.004, 0.05, y0 + HH - 1.45, fz + 0.02, 'glass'), B(w - 0.14, 0.015, 0.025, 0.07, y0 + HH - 1.04, fz + 0.02, 'metal'));
    const rest = HH - 1.56; if (rest > 0.1) front(k, w - 0.006, rest - 0.006, 0.003, y0 + 0.003, fz, st, { drawer: true, forceFlat: true });
  } else { doors(k, w, HH * 0.62, 0, y0 + HH * 0.38, fz, st, { n: w > 0.55 ? 2 : 1, top: true }); doors(k, w, HH * 0.38, 0, y0, fz, st, { n: w > 0.55 ? 2 : 1 }); }
  return k;
}

// register as dynamic component
DYN.cab = {
  name: 'کابینە', p: { kind: 'base2', w: 0.8 }, axes: { x: 'w' }, labels: { w: 'پانی' },
  build: p => buildCabinet(p),
  info: p => (modByKind(p.kind)?.name || '') + ' — ' + Math.round(p.w * 1000) + ' mm',
};
export function makeCabinet(kind, w, style = {}, extra = {}) {
  const g = new THREE.Group(); const m = modByKind(kind);
  g.userData = { kind: 'group', name: m.name, comp: m.name, tag: V.currentTag || 'بێ تاگ', dyn: { type: 'cab', p: { kind, w: w || m.w, ...currentStyle(), ...style, ...extra } } };
  regen(g); return g;
}
export function currentStyle() { const k = DOC.kitchen || {}; return { door: k.door || 'shaker', color: k.color || 'white', handle: k.handle || 'bar', top: k.top || 'marble', splash: k.splash || null }; }
export const isCab = o => o?.userData?.dyn?.type === 'cab';
export const allCabs = () => V.world.children.filter(isCab);

// ---------- walls / runs ----------
function wallFrame(w) { const th = w.rot; return { O: new THREE.Vector3(...w.O), u: new THREE.Vector3(Math.cos(th), 0, -Math.sin(th)), n: new THREE.Vector3(Math.sin(th), 0, Math.cos(th)), rot: th }; }
function place(o, wall, s) { const f = wallFrame(wall); o.position.copy(f.O).addScaledVector(f.u, s); o.rotation.set(0, f.rot, 0); o.updateMatrix(); }
// fill a length with standard widths
function fillRun(L, req) {
  const out = []; let used = req.reduce((a, r) => a + r.w, 0); let rest = L - used;
  const extra = [];
  while (rest >= 0.3) { const w = rest >= 1.2 ? 0.8 : rest >= 0.9 ? Math.min(0.9, rest - 0.3 >= 0.3 ? 0.6 : rest) : rest >= 0.6 ? rest : rest; const kind = w >= 0.55 ? 'base2' : 'base1'; const ww = Math.min(w, 1.0); extra.push({ kind, w: +ww.toFixed(3) }); rest -= ww; }
  // put extra base cabinets between required ones (after the 2nd item)
  const mid = Math.min(2, req.length); out.push(...req.slice(0, mid), ...extra, ...req.slice(mid));
  if (rest > 0.005) out.push({ kind: 'filler', w: +rest.toFixed(3) });
  return out;
}
const fitWall = mods => mods.map(m => {
  if (m.kind === 'filler') return { kind: 'filler', w: m.w };
  if (['sink', 'base2', 'base1', 'drawers3', 'drawers4', 'dw', 'opencorner'].includes(m.kind)) return { kind: m.kind === 'sink' ? 'wallglass' : m.w >= 0.55 ? 'wall2' : 'wall1', w: m.w };
  if (m.kind === 'stove') return { kind: 'hood', w: m.w };
  if (m.kind === 'corner') return { kind: 'wall2', w: m.w };
  return null;
});

// build a whole kitchen. opt: {layout:'I'|'L'|'U'|'G', A, B, C, gap, wallCabs, upper, tall, room, door, color, handle, top, splash}
export function generateKitchen(opt) {
  DOC.kitchen = { door: opt.door, color: opt.color, handle: opt.handle, top: opt.top, splash: opt.splash || null, layout: opt.layout, walls: [] };
  const A = opt.A, Bl = opt.B || 2.4, C = opt.C || 2.4, G = opt.gap || 2.4;
  const walls = [];
  walls.push({ id: 'A', name: 'دیواری A', O: [0, 0, 0], rot: 0, len: A, start: (opt.layout === 'L' || opt.layout === 'U') ? K.tallD : 0, end: opt.layout === 'U' ? A - K.tallD : A });
  if (opt.layout === 'L' || opt.layout === 'U') walls.push({ id: 'B', name: 'دیواری B', O: [0, 0, Bl], rot: Math.PI / 2, len: Bl, start: 0, end: Bl });
  if (opt.layout === 'U') walls.push({ id: 'C', name: 'دیواری C', O: [A, 0, 0], rot: -Math.PI / 2, len: C, start: 0, end: C });
  if (opt.layout === 'G') walls.push({ id: 'C', name: 'دیواری بەرامبەر', O: [A, 0, G + K.topD], rot: Math.PI, len: A, start: 0, end: A });
  DOC.kitchen.walls = walls;
  const style = { door: opt.door, color: opt.color, handle: opt.handle, top: opt.top, splash: opt.splash || null };
  const add = (kind, w, wall, s) => { const c = makeCabinet(kind, w, style, { wall: wall.id }); place(c, wall, s); V.world.add(c); return c; };
  for (const wall of walls) {
    const L = wall.end - wall.start; let req = [];
    if (wall.id === 'A') {
      if (opt.tall && L > 3) req.push({ kind: 'fridge', w: 0.75 });
      req.push({ kind: 'drawers3', w: 0.6 }, { kind: 'sink', w: 0.8 }, { kind: 'dw', w: 0.6 });
      if (opt.layout === 'I' || opt.layout === 'G') req.push({ kind: 'stove', w: 0.6 });
    } else if (wall.id === 'B') {
      if (opt.tall && L > 2.4) req.push({ kind: 'oven', w: 0.6 });
      req.push({ kind: 'stove', w: 0.6 }, { kind: 'drawers3', w: 0.6 });
    } else {
      if (opt.layout === 'U') req.push({ kind: 'drawers4', w: 0.5 });
      if (opt.tall && L > 2.4) req.push({ kind: 'pantry', w: 0.6 });
      if (opt.layout === 'G') req = [{ kind: 'drawers3', w: 0.6 }, { kind: 'base2', w: 0.8 }];
    }
    let total = req.reduce((a, r) => a + r.w, 0); while (total > L && req.length) { const r = req.pop(); total -= r.w; }
    let run = fillRun(L, req);
    // corners: B ends with a corner unit; C starts with one (U)
    if (wall.id === 'B') { const last = run.findLastIndex(r => r.kind === 'base2' || r.kind === 'base1'); if (last >= 0 && run[last].w + (run[run.length - 1].kind === 'filler' ? run[run.length - 1].w : 0) >= 0.85) { const fw = run[run.length - 1].kind === 'filler' ? run.pop().w : 0; const cw = run[last].w + fw; run.splice(last, 1); run.push({ kind: 'corner', w: +cw.toFixed(3) }); } }
    if (wall.id === 'C' && opt.layout === 'U') { const i = run.findIndex(r => r.kind === 'base2' || r.kind === 'base1'); if (i >= 0) { const cw = run[i].w; run.splice(i, 1); run.unshift({ kind: 'corner', w: cw }); } }
    if (wall.id === 'B') run = run.slice(); // ok
    let s = wall.start; const isTall = r => modByKind(r.kind)?.cls === 'tall';
    const wallRow = [];
    for (const r of run) {
      add(r.kind, r.w, wall, s);
      if (!isTall(r)) wallRow.push({ ...r, s }); s += r.w;
    }
    if (opt.wallCabs && !(opt.layout === 'G' && wall.id === 'C')) {
      const wm = fitWall(wallRow);
      wallRow.forEach((r, i) => { const m = wm[i]; if (!m || m.kind === 'filler') return; add(m.kind, r.w, wall, r.s); if (opt.upper && m.kind !== 'hood') add('upper', r.w, wall, r.s); });
    }
  }
  if (opt.room) buildRoom(opt);
  return walls;
}
function buildRoom(opt) {
  const t = 0.15, H = 2.9; const A = opt.A, Bl = opt.layout === 'L' || opt.layout === 'U' ? opt.B : 3.2, C = opt.layout === 'U' ? opt.C : 3.2;
  const depth = Math.max(Bl, C, opt.layout === 'G' ? opt.gap + K.topD * 2 : 3.2) + 0.6;
  const R = o => { o.userData.kroom = true; V.world.add(o); };
  R(makeSolidObject(paint(boxSolid(A + 2 * t, 0.05, depth + t, -t, -0.05, -t), 'tile'), 'زەوی'));
  R(makeSolidObject(paint(boxSolid(A + 2 * t, H, t, -t, 0, -t), 'plaster'), 'دیوار'));
  R(makeSolidObject(paint(boxSolid(t, H, depth, -t, 0, 0), 'plaster'), 'دیوار'));
  if (opt.layout === 'U' || opt.layout === 'G') R(makeSolidObject(paint(boxSolid(t, H, depth, A, 0, 0), 'plaster'), 'دیوار'));
}

// re-pack every wall run after widths changed
export function packRuns() {
  const walls = DOC.kitchen?.walls || []; let n = 0;
  for (const wall of walls) {
    const f = wallFrame(wall);
    const cabs = allCabs().filter(c => c.userData.dyn.p.wall === wall.id);
    const groups = { base: [], wall: [], upper: [] };
    cabs.forEach(c => { const cls = modByKind(c.userData.dyn.p.kind)?.cls; const key = cls === 'tall' ? 'base' : cls; groups[key]?.push(c); });
    for (const key of Object.keys(groups)) {
      const list = groups[key].sort((a, b) => a.position.clone().sub(f.O).dot(f.u) - b.position.clone().sub(f.O).dot(f.u));
      let s = wall.start; list.forEach(c => { place(c, wall, s); s += c.userData.dyn.p.w; n++; });
    }
  }
  V.dirty = true; return n;
}
export function restyleAll(style) {
  Object.assign(DOC.kitchen ||= { walls: [] }, style);
  allCabs().forEach(c => { Object.assign(c.userData.dyn.p, style); regen(c); });
}
// add a module to the end of a wall run (or at the view target when there is no kitchen)
export function appendModule(kind, wallId) {
  const m = modByKind(kind); const walls = DOC.kitchen?.walls || [];
  const wall = walls.find(w => w.id === wallId) || walls[0];
  const c = makeCabinet(kind, m.w, {}, { wall: wall?.id });
  if (wall) {
    const f = wallFrame(wall); const cls = m.cls === 'tall' ? 'base' : m.cls;
    const same = allCabs().filter(o => o.userData.dyn.p.wall === wall.id && ((modByKind(o.userData.dyn.p.kind).cls === 'tall' ? 'base' : modByKind(o.userData.dyn.p.kind).cls) === cls));
    const end = same.reduce((a, o) => Math.max(a, o.position.clone().sub(f.O).dot(f.u) + o.userData.dyn.p.w), wall.start);
    place(c, wall, end);
  } else { const t = V.controls.target; c.position.set(t.x, 0, t.z); c.updateMatrix(); }
  V.world.add(c); return c;
}

// ---------- cut list (workshop) ----------
export function cutList() {
  const rows = []; const T = 18; const mm = x => Math.round(x * 1000);
  const walls = DOC.kitchen?.walls || [{ id: '-' }];
  const cabsByWall = w => allCabs().filter(c => (c.userData.dyn.p.wall || '-') === w.id);
  let no = 0;
  for (const wall of walls) {
    const f = wallFrame(wall.O ? wall : { O: [0, 0, 0], rot: 0 });
    const cabs = cabsByWall(wall).sort((a, b) => a.position.clone().sub(f.O).dot(f.u) - b.position.clone().sub(f.O).dot(f.u));
    let baseLen = 0;
    for (const c of cabs) {
      const p = c.userData.dyn.p; const m = modByKind(p.kind); no++; c.userData.cabNo = no;
      const W = mm(p.w); const col = matById(p.color)?.name || p.color; const add = (part, l, w, n, mat = col, th = T) => rows.push({ wall: wall.name || wall.id, no, cab: m.name, w: W, part, l: Math.round(l), wd: Math.round(w), th, n, mat });
      if (p.kind === 'filler') { add('پڕکەرەوە', mm(K.baseH), W, 1); baseLen += p.w; continue; }
      if (p.kind === 'hood') { add('ساحیبە (کڕین)', W, 0, 1, 'ئامێر', 0); continue; }
      const cls = m.cls; const H = mm(cls === 'base' ? K.baseH : cls === 'wall' ? K.wallH : cls === 'upper' ? K.upperH : K.tallH - K.plinth);
      const D = mm(cls === 'base' ? K.baseD : cls === 'tall' ? K.tallD : K.wallD) - 20;
      if (cls === 'base') baseLen += p.w;
      const carc = matById(p.carcass || p.color)?.name || col;
      add('لا (جەمسەر)', H, D, 2, carc);
      add('بنکە', W - 2 * T, D, 1, carc);
      if (cls === 'base') add('کەمەری سەرەوە', W - 2 * T, 100, 2, carc); else add('سەرەوە', W - 2 * T, D, 1, carc);
      add('پشت (HDF 3mm)', W - 2, H - 2, 1, 'HDF', 3);
      const shelves = cls === 'tall' ? 4 : ['base1', 'base2', 'sink', 'corner', 'wall1', 'wall2', 'wallglass', 'wallopen', 'upper'].includes(p.kind) ? 1 : 0;
      if (shelves) add('ڕەف', W - 2 * T - 2, D - 20, shelves, carc);
      const gap = 3;
      if (p.kind === 'drawers3' || p.kind === 'drawers4') {
        const hs = p.kind === 'drawers3' ? [0.18, 0.27, 0.27] : [0.15, 0.19, 0.19, 0.19];
        hs.forEach(h => add('ڕووی چەکمەجە', W - gap, mm(h * K.baseH / 0.72) - 4, 1));
        add('لای چەکمەجە', 500, 150, hs.length * 2, carc, 16); add('پشت و پێشی ناوەوەی چەکمەجە', W - 2 * T - 26 - 32, 150, hs.length * 2, carc, 16); add('بنکەی چەکمەجە', W - 2 * T - 26, 500, hs.length, 'HDF', 3);
      } else if (p.kind === 'dw') add('ڕووی قاپشۆر', W - gap, H - gap, 1);
      else if (p.kind === 'stove') add('ڕووی سەرەوە', W - gap, 120, 1);
      else if (p.kind === 'corner') { add('پانێڵی گۆشە', W - 450, H, 1); add('دەرگا', 450 - gap, H - gap, 1); }
      else if (p.kind === 'fridge') { add('دەرگای سەرەوە', W - gap, 450 - gap, 1); add('دەرگای خوارەوە', W - gap, H - 450 - gap, 1); }
      else if (p.kind === 'oven') { add('دەرگای سەرەوە', W - gap, 500 - gap, 1); add('ڕووی چەکمەجە', W - gap, H - 1560, 1); }
      else if (p.kind === 'pantry') { const nd = p.w > 0.55 ? 2 : 1; add('دەرگای سەرەوە', (W - gap * (nd + 1)) / nd, H * 0.62 - gap, nd); add('دەرگای خوارەوە', (W - gap * (nd + 1)) / nd, H * 0.38 - gap, nd); }
      else if (!['opencorner', 'wallopen'].includes(p.kind)) { const nd = p.kind === 'base1' || p.kind === 'wall1' ? 1 : (p.w > 0.55 ? 2 : 1); add(p.kind === 'wallglass' ? 'دەرگای شووشەدار' : 'دەرگا', (W - gap * (nd + 1)) / nd, H - 2 * gap, nd); }
    }
    if (baseLen > 0) {
      const top = matById(cabs[0]?.userData.dyn.p.top)?.name || 'مەڕمەڕ';
      rows.push({ wall: wall.name || wall.id, no: '', cab: 'گشتی', w: mm(baseLen), part: 'کاونتەر (سەرەوەی مەڕمەڕ)', l: mm(baseLen), wd: mm(K.topD), th: 40, n: 1, mat: top });
      rows.push({ wall: wall.name || wall.id, no: '', cab: 'گشتی', w: mm(baseLen), part: 'پاشنە (پلینث)', l: mm(baseLen), wd: mm(K.plinth), th: 16, n: 1, mat: 'ڕەش' });
    }
  }
  return rows;
}
export function cutListCSV(rows) {
  const head = ['دیوار', 'ژمارە', 'کابینە', 'پانی کابینە mm', 'پارچە', 'درێژی mm', 'پانی mm', 'ئەستووری mm', 'ژمارەی پارچە', 'ماتریاڵ'];
  const esc = c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\ufeff' + [head, ...rows.map(r => [r.wall, r.no, r.cab, r.w, r.part, r.l, r.wd, r.th, r.n, r.mat])].map(r => r.map(esc).join(',')).join('\r\n');
}

// ---------- measurement sheets (per wall elevation + plan + cut list) ----------
export function kitchenSheets(opt = {}) {
  const walls = DOC.kitchen?.walls || [];
  if (!walls.length || !allCabs().length) throw new Error('هێشتا چێشتخانەیەک دروست نەکراوە');
  const dpi = 150, pxmm = dpi / 25.4; const W = Math.round(297 * pxmm), H = Math.round(210 * pxmm); const sc = dpi / 150;
  const pages = []; const rows = cutList();
  const cm = x => (x * 100).toFixed(1).replace(/\.0$/, '');
  return withCleanScene(() => {
    const { renderer, scene } = V;
    V.style.mode = 'hidden'; V.style.edges = true; V.style.xray = false; V.style.shadows = false; applyStyle();
    walls.forEach((wall, wi) => {
      const f = wallFrame(wall);
      const mine = allCabs().filter(c => c.userData.dyn.p.wall === wall.id);
      if (!mine.length) return;
      const hidden = []; V.world.children.forEach(o => { if (!mine.includes(o) && o.visible) { o.visible = false; hidden.push(o); } });
      const box = new THREE.Box3(); mine.forEach(o => box.expandByObject(o));
      // along-wall extent
      let s0 = 1e9, s1 = -1e9; mine.forEach(c => { const s = c.position.clone().sub(f.O).dot(f.u); s0 = Math.min(s0, s); s1 = Math.max(s1, s + c.userData.dyn.p.w); });
      const top = box.max.y; const len = s1 - s0;
      const m = 10 * pxmm, tb = 20 * pxmm; const vw = W - 2 * m - 60 * sc, vh = H - 2 * m - tb - 70 * sc;
      const scale = Math.min(vw / (len * 1000 * pxmm), vh / (top * 1000 * pxmm)) * 0.82; // page mm per real mm
      const halfW = vw / 2 / pxmm / scale / 1000, halfH = vh / 2 / pxmm / scale / 1000;
      const centerS = (s0 + s1) / 2; const c = f.O.clone().addScaledVector(f.u, centerS); c.y = top / 2;
      const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.01, 100);
      cam.position.copy(c).addScaledVector(f.n, 20); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateProjectionMatrix();
      renderer.setPixelRatio(1); renderer.setSize(Math.round(vw), Math.round(vh), false); V.camera = cam; renderer.render(scene, cam);
      const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.strokeStyle = '#000'; g.lineWidth = 2 * sc; g.strokeRect(m, m, W - 2 * m, H - 2 * m);
      const ox = m + 30 * sc, oy = m + 40 * sc; g.drawImage(renderer.domElement, ox, oy, vw, vh);
      const P = (s, y) => { const v = f.O.clone().addScaledVector(f.u, s).setY(y).addScaledVector(f.n, 0.7).project(cam); return [ox + (v.x + 1) / 2 * vw, oy + (1 - v.y) / 2 * vh]; };
      g.save();
      // base / tall chain (below)
      const lower = mine.filter(o => ['base', 'tall'].includes(modByKind(o.userData.dyn.p.kind).cls)).map(o => ({ s: o.position.clone().sub(f.O).dot(f.u), w: o.userData.dyn.p.w, o })).sort((a, b) => a.s - b.s);
      lower.forEach(r => dimLine(g, P(r.s, 0), P(r.s + r.w, 0), 22 * sc, cm(r.w), sc * 0.85));
      dimLine(g, P(s0, 0), P(s1, 0), 50 * sc, cm(len), sc);
      const upper = mine.filter(o => ['wall', 'upper'].includes(modByKind(o.userData.dyn.p.kind).cls)).map(o => ({ s: o.position.clone().sub(f.O).dot(f.u), w: o.userData.dyn.p.w, cls: modByKind(o.userData.dyn.p.kind).cls })).filter(r => r.cls === 'wall').sort((a, b) => a.s - b.s);
      upper.forEach(r => dimLine(g, P(r.s + r.w, top), P(r.s, top), 22 * sc, cm(r.w), sc * 0.85));
      // heights on the right
      const hasWall = upper.length > 0, hasUpper = mine.some(o => modByKind(o.userData.dyn.p.kind).cls === 'upper');
      const levels = [0, K.plinth, K.plinth + K.baseH + K.topT]; if (hasWall) levels.push(K.wallY, K.wallY + K.wallH); if (hasUpper) levels.push(K.wallY + K.wallH + K.upperH);
      if (mine.some(o => modByKind(o.userData.dyn.p.kind).cls === 'tall') && !levels.includes(K.tallH)) levels.push(K.tallH);
      levels.sort((a, b) => a - b);
      for (let i = 0; i < levels.length - 1; i++) dimLine(g, P(s1, levels[i]), P(s1, levels[i + 1]), 22 * sc, cm(levels[i + 1] - levels[i]), sc * 0.85);
      dimLine(g, P(s0, levels[levels.length - 1]), P(s0, 0), 22 * sc, cm(levels[levels.length - 1]), sc);
      // cabinet numbers (match cut list)
      mine.forEach(o => { const p = o.userData.dyn.p; const sx = o.position.clone().sub(f.O).dot(f.u); const cls = modByKind(p.kind).cls; const y = cls === 'base' ? K.plinth + K.baseH * 0.5 : cls === 'tall' ? K.tallH * 0.5 : cls === 'upper' ? K.wallY + K.wallH + K.upperH / 2 : K.wallY + K.wallH / 2; const [x, yy] = P(sx + p.w / 2, y); g.fillStyle = '#ff8a00'; g.beginPath(); g.arc(x, yy, 11 * sc, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `bold ${11 * sc}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(o.userData.cabNo || ''), x, yy); });
      g.restore();
      // title block
      const ty = H - m - tb; g.lineWidth = 2 * sc; g.strokeRect(m, ty, W - 2 * m, tb);
      g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = '#000'; g.font = `bold ${18 * sc}px sans-serif`; g.textBaseline = 'alphabetic';
      g.fillText(`${wall.name} — درێژی ${cm(len)} سم`, W - m - 10 * sc, ty + tb / 2 + 6 * sc);
      g.font = `${12 * sc}px sans-serif`; g.textAlign = 'left'; g.direction = 'ltr';
      g.fillText(`${opt.title || DOC.name}   |   ${new Date().toLocaleDateString('en-GB')}   |   cm   |   ${wi + 1}/${walls.length}`, m + 10 * sc, ty + tb / 2 + 5 * sc);
      g.direction = 'rtl'; g.textAlign = 'right'; g.font = `bold ${15 * sc}px sans-serif`; g.fillStyle = '#1e4fbf'; g.fillText('نەخشەی پێوانە', W - m - 10 * sc, m + 24 * sc);
      pages.push(page);
      hidden.forEach(o => o.visible = true);
    });
    // plan page
    {
      const box = new THREE.Box3(); allCabs().forEach(o => box.expandByObject(o));
      const m = 10 * pxmm; const vw = W - 2 * m - 40 * sc, vh = H - 2 * m - 60 * sc; const sz = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
      const k = Math.max(sz.x / vw, sz.z / vh) * 1.25; const cam = new THREE.OrthographicCamera(-vw / 2 * k, vw / 2 * k, vh / 2 * k, -vh / 2 * k, 0.01, 100);
      cam.position.set(c.x, 30, c.z); cam.up.set(0, 0, -1); cam.lookAt(c); cam.updateProjectionMatrix();
      renderer.setSize(Math.round(vw), Math.round(vh), false); V.camera = cam; renderer.render(scene, cam);
      const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#000'; g.lineWidth = 2 * sc; g.strokeRect(m, m, W - 2 * m, H - 2 * m); g.drawImage(renderer.domElement, m + 20 * sc, m + 40 * sc, vw, vh);
      const P = v => { const p = v.clone().project(cam); return [m + 20 * sc + (p.x + 1) / 2 * vw, m + 40 * sc + (1 - p.y) / 2 * vh]; };
      walls.forEach(w => { const f = wallFrame(w); const a = f.O.clone().addScaledVector(f.u, w.start), b = f.O.clone().addScaledVector(f.u, w.end); dimLine(g, P(a), P(b), -26 * sc, cm(w.end - w.start), sc); const mid = P(a.clone().add(b).multiplyScalar(0.5).addScaledVector(f.n, 0.3)); g.fillStyle = '#1e4fbf'; g.font = `bold ${14 * sc}px sans-serif`; g.textAlign = 'center'; g.fillText(w.id, mid[0], mid[1]); });
      g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = '#000'; g.font = `bold ${16 * sc}px sans-serif`; g.fillText('نەخشەی سەرەوە (پلان)', W - m - 10 * sc, m + 24 * sc);
      pages.push(page);
    }
    // cut list pages
    const per = 26; for (let i = 0; i < rows.length; i += per) {
      const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      const m = 10 * pxmm; g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = '#000'; g.font = `bold ${16 * sc}px sans-serif`;
      g.fillText('لیستی بڕینی پارچەکان بۆ وەرشە (mm)', W - m, m + 10 * sc);
      const cols = [['دیوار', 0.09], ['ژ', 0.04], ['کابینە', 0.17], ['پارچە', 0.2], ['درێژی', 0.08], ['پانی', 0.08], ['ئەستووری', 0.08], ['ژمارە', 0.07], ['ماتریاڵ', 0.19]];
      const tw = W - 2 * m; let y = m + 30 * sc; const rh = 22 * sc;
      const drawRow = (vals, head) => { let x = W - m; g.fillStyle = head ? '#16212e' : (Math.floor((y - m) / rh) % 2 ? '#f3f6fa' : '#fff'); g.fillRect(m, y, tw, rh); vals.forEach((v, j) => { const cw = tw * cols[j][1]; g.fillStyle = head ? '#fff' : '#111'; g.font = `${head ? 'bold ' : ''}${11 * sc}px sans-serif`; g.textAlign = 'right'; g.direction = 'rtl'; g.fillText(String(v), x - 5 * sc, y + rh * 0.68); x -= cw; g.strokeStyle = '#ccd'; g.lineWidth = 1; g.strokeRect(x, y, cw, rh); }); y += rh; };
      drawRow(cols.map(c => c[0]), true);
      rows.slice(i, i + per).forEach(r => drawRow([r.wall, r.no, r.cab, r.part, r.l, r.wd || '', r.th || '', r.n, r.mat]));
      g.font = `${10 * sc}px sans-serif`; g.fillStyle = '#666'; g.textAlign = 'left'; g.direction = 'ltr'; g.fillText(`Skechup — ${Math.floor(i / per) + 1}/${Math.ceil(rows.length / per)}`, m, H - m / 2);
      pages.push(page);
    }
    return { pages, pw: 297, ph: 210, rows };
  });
}

export function clearKitchen() { V.world.children.filter(o => isCab(o) || o.userData?.kroom).forEach(o => V.world.remove(o)); }
