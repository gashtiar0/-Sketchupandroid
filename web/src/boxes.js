// Cabinet builder (ArchiWood-style): stackable carcass boxes, a "space" tool that fills each interior
// space with drawers / doors / shelves / rails, opening animation, and a workshop parts + hardware list.
import * as THREE from 'three';
import { boxSolid, cylSolid } from './model.js';
import { V, makeSolidObject } from './viewer.js';
import { DYN, regen } from './dynamic.js';
import { front } from './kitchen.js';
import { matById } from './materials.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
const B = (w, h, d, x, y, z, m) => makeSolidObject(paint(boxSolid(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001), x, y, z), m));
const C = (r, h, x, y, z, m) => makeSolidObject(paint(cylSolid(r, h, 12, x, y, z), m));

export const DRAWER_TYPES = [
  ['A', 'چەکمەجەی ئاسن', 'Tandembox — لای ئاسن، بنکە و پشتی دار'],
  ['B', 'چەکمەجەی دار', 'لای تەختەی ١٦ ملم و ڕانەری لاتەنیشت'],
  ['C', 'ڕانەری ژێرەوە', 'Undermount — شاراوە و بێدەنگ'],
  ['L', 'چەکمەجەی قفڵدار', 'وەک دار، لەگەڵ قفڵ'],
];
export const INSERTS = [
  ['drawers', 'چەکمەجە'], ['doors', 'دەرگا'], ['shelves', 'ڕەف'], ['rail', 'ڕاگری جل'], ['rail2', 'دوو ڕاگری جل'], ['flap', 'دەرگای سەرەوە (فلاپ)'], ['panel', 'پانێڵی جێگیر'], ['empty', 'بەتاڵ'],
];
export const BRANDS = ['Blum', 'Hettich', 'DTC', 'GTV', 'Hafele'];
export const BOX_HANDLES = [['bar', 'دەسکی درێژ'], ['knob', 'دوگمە'], ['gola', 'گۆلا (بێ دەسک)'], ['push', 'پاڵنان (Push)']];

export const DEF_INSERT = {
  drawers: { type: 'A', ratio: '1:1:1', face: 'overlay', layout: 'v', depth: 0.45, ft: 0.018, gap: 0.0015, bt: 0.005, outset: 0, brand: 'Blum' },
  doors: { n: 0, hinge: 'left', face: 'overlay', glass: false, gap: 0.002, brand: 'Blum' },
  shelves: { n: 2 }, rail: {}, rail2: {}, panel: { face: 'overlay', gap: 0.002 }, flap: { face: 'overlay', gap: 0.002, brand: 'Blum' }, empty: {},
};
export const newInsert = type => ({ kind: type, ...JSON.parse(JSON.stringify(DEF_INSERT[type] || {})) });

const ratioList = (s, fallbackN = 1) => {
  const r = String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).split(/[:\s,/]+/).map(Number).filter(x => x > 0);
  if (r.length === 1 && Number.isInteger(r[0]) && r[0] > 1 && r[0] <= 12 && !/:/.test(String(s))) return Array(r[0]).fill(1); // "3" = three equal
  return r.length ? r : Array(fallbackN).fill(1);
};
const splitBy = (len, ratios, gap) => { const tot = ratios.reduce((a, b) => a + b, 0); const avail = len - gap * (ratios.length - 1); return ratios.map(r => avail * r / tot); };

// ---------- geometry of a box ----------
export function boxFrame(p) {
  const t = p.t || 0.018; const y0 = p.base === 'none' ? 0 : (p.baseH || 0.1);
  const bk = p.back === 'none' ? 0 : p.back === 'board' ? t : 0.003;
  const topT = p.top === 'none' ? 0 : t;
  return { t, y0, bk, inX0: t, inX1: p.w - t, inY0: y0 + t, inY1: y0 + p.h - topT, inZ0: bk, inZ1: p.d };
}
// interior spaces (zones) between fixed dividers
export function zones(p) {
  const f = boxFrame(p); const n = Math.max(1, (p.zones || []).length); const rs = ratioList(p.split, n).slice(0, n);
  while (rs.length < n) rs.push(1);
  const t = f.t; const out = [];
  if (p.dir === 'h') {
    const ws = splitBy(f.inX1 - f.inX0, rs, t); let x = f.inX0;
    ws.forEach((w, i) => { out.push({ i, x0: x, x1: x + w, y0: f.inY0, y1: f.inY1, z0: f.inZ0, z1: f.inZ1, edge: { l: i === 0, r: i === n - 1, b: true, t: true } }); x += w + t; });
  } else { // vertical stack, listed top → bottom
    const hs = splitBy(f.inY1 - f.inY0, rs, t); let y = f.inY1;
    hs.forEach((hh, i) => { out.push({ i, x0: f.inX0, x1: f.inX1, y0: y - hh, y1: y, z0: f.inZ0, z1: f.inZ1, edge: { l: true, r: true, t: i === 0, b: i === n - 1 } }); y -= hh + t; });
  }
  return out;
}
// the area a front covers (overlay covers the panels around the space, inset sits inside it)
function frontArea(p, z, face, gap) {
  const t = boxFrame(p).t;
  if (face === 'inset') return { x0: z.x0 + gap, x1: z.x1 - gap, y0: z.y0 + gap, y1: z.y1 - gap, z: z.z1 - (p.ftIn || 0.018) };
  const ex = e => (e ? t : t / 2) - gap / 2;
  const topEdgeFull = z.edge.t && p.top !== 'none';
  return { x0: z.x0 - ex(z.edge.l), x1: z.x1 + ex(z.edge.r), y0: z.y0 - ex(z.edge.b), y1: z.y1 + (topEdgeFull ? ex(true) : z.edge.t ? t - gap / 2 : ex(false)), z: z.z1 };
}
const style = p => ({ door: p.door || 'flat', color: p.front || 'white', handle: p.handle === 'gola' || p.handle === 'push' ? 'none' : (p.handle || 'bar') });
function moveGroup(key, kids, kind, extra) {
  const g = new THREE.Group(); g.userData = { kind: 'group', name: kind === 'slide' ? 'چەکمەجە' : 'دەرگا', pivot: true, mov: key, movKind: kind, ...extra };
  kids.forEach(k => g.add(k)); return g;
}
function shift(objs, dx, dy, dz) { objs.forEach(o => { o.position.x += dx; o.position.y += dy; o.position.z += dz; o.updateMatrix(); }); return objs; }
export function applyMov(g, v) {
  const u = g.userData;
  if (u.movKind === 'slide') g.position.set(0, 0, v * u.dist);
  else if (u.movKind === 'slidex') g.position.set(v * u.dist, 0, 0);
  else if (u.movKind === 'door') { g.position.set(u.px, 0, u.pz); g.rotation.set(0, u.sign * v * Math.PI * 0.55, 0); }
  else if (u.movKind === 'flap') { g.position.set(0, u.py, u.pz); g.rotation.set(-v * Math.PI * 0.42, 0, 0); }
  g.updateMatrix();
}

function buildDrawers(k, p, z, ins, key, os) {
  const gap = ins.gap ?? 0.0015; const fa = frontArea({ ...p, ftIn: ins.ft }, z, ins.face, gap);
  const st = style(p); const ft = ins.ft || 0.018; const horiz = ins.layout === 'h';
  const rs = ratioList(ins.ratio, 3);
  const sizes = splitBy(horiz ? fa.x1 - fa.x0 : fa.y1 - fa.y0, rs, gap * 2);
  const zw = z.x1 - z.x0, zd = z.z1 - z.z0; const depth = Math.min(ins.depth || 0.45, zd - 0.01);
  const type = ins.type || 'A'; const clr = type === 'C' ? 0.005 : 0.0125; const sideT = type === 'A' ? 0.015 : 0.016;
  let pos = horiz ? fa.x0 : fa.y1;
  sizes.forEach((s, i) => {
    const kids = [];
    const fx = horiz ? pos : fa.x0, fw = horiz ? s : fa.x1 - fa.x0; const fh = horiz ? fa.y1 - fa.y0 : s; const fy = horiz ? fa.y0 : pos - s;
    const fz = fa.z + (ins.outset || 0);
    front(kids, fw, fh, fx, fy, fz, st, { drawer: true, forceFlat: true });
    if (p.handle === 'gola') kids.push(B(fw, 0.012, 0.006, fx, fy + fh - 0.012, fz + ft, 'black'));
    // drawer body inside the space
    const bx0 = horiz ? Math.max(z.x0, fx) + clr : z.x0 + clr, bx1 = horiz ? Math.min(z.x1, fx + fw) - clr : z.x1 - clr;
    const by0 = Math.max(z.y0 + 0.012, fy + 0.012); const bh = Math.max(0.06, Math.min(fh - 0.04, 0.25, z.y1 - by0 - 0.01));
    const bw = bx1 - bx0, bz0 = z.z1 - depth; const sideM = type === 'A' ? 'gray' : (p.carcass || 'oak');
    kids.push(B(sideT, bh, depth, bx0, by0, bz0, sideM), B(sideT, bh, depth, bx1 - sideT, by0, bz0, sideM));
    kids.push(B(bw - 2 * sideT, bh * (type === 'A' ? 0.85 : 1), 0.016, bx0 + sideT, by0, bz0, p.carcass || 'oak'));
    kids.push(B(bw - 2 * sideT, ins.bt || 0.005, depth - 0.016, bx0 + sideT, by0 + (type === 'C' ? 0.012 : 0), bz0 + 0.016, type === 'A' ? 'white' : 'oak'));
    if (type !== 'A') kids.push(B(bw - 2 * sideT, bh * 0.8, 0.016, bx0 + sideT, by0, z.z1 - 0.016 - 0.002, p.carcass || 'oak'));
    if (type === 'L') kids.push(C(0.009, 0.01, fx + fw / 2, fy + fh - 0.03, fz + ft, 'gold'));
    const g = moveGroup(key + 'd' + i, kids, 'slide', { dist: depth * 0.82 });
    applyMov(g, os[key + 'd' + i] || 0); k.push(g);
    // fixed runners on the carcass
    if (type !== 'C') k.push(B(0.0125, 0.03, depth, z.x0, by0 + 0.01, bz0, 'metal'), B(0.0125, 0.03, depth, z.x1 - 0.0125, by0 + 0.01, bz0, 'metal'));
    else k.push(B(0.03, 0.01, depth, bx0 + 0.01, by0, bz0, 'metal'), B(0.03, 0.01, depth, bx1 - 0.04, by0, bz0, 'metal'));
    pos += horiz ? s + gap * 2 : -(s + gap * 2);
  });
}
function buildDoors(k, p, z, ins, key, os) {
  const gap = ins.gap ?? 0.002; const fa = frontArea({ ...p, ftIn: 0.018 }, z, ins.face, gap);
  const W = fa.x1 - fa.x0; const n = ins.n || (W > 0.62 ? 2 : 1); const dw = (W - gap * 2 * (n - 1)) / n; const st = { ...style(p), door: ins.glass ? 'glass' : style(p).door };
  for (let i = 0; i < n; i++) {
    const x = fa.x0 + i * (dw + gap * 2); const leftHinge = n === 2 ? i === 0 : n > 2 ? i < n / 2 : ins.hinge !== 'right';
    const dk = (ins.kinds || [])[i]; const st2 = dk === 'glass' ? { ...st, door: 'glass' } : dk === 'mirror' ? { ...st, door: 'flat', color: 'mirror' } : st;
    const kids = []; front(kids, dw, fa.y1 - fa.y0, x, fa.y0, fa.z, st2, { left: !leftHinge, glass: ins.glass || dk === 'glass' });
    if (p.handle === 'gola' && z.edge.t) kids.push(B(dw, 0.012, 0.006, x, fa.y1 - 0.012, fa.z + 0.018, 'black'));
    const px = leftHinge ? x : x + dw, pz = fa.z + 0.018;
    shift(kids, -px, 0, -pz);
    const g = moveGroup(key + 'o' + i, kids, 'door', { px, pz, sign: leftHinge ? -1 : 1 });
    applyMov(g, os[key + 'o' + i] || 0); k.push(g);
  }
}
function buildFlap(k, p, z, ins, key, os) {
  const gap = ins.gap ?? 0.002; const fa = frontArea({ ...p, ftIn: 0.018 }, z, ins.face, gap);
  const kids = []; front(kids, fa.x1 - fa.x0, fa.y1 - fa.y0, fa.x0, fa.y0, fa.z, style(p), { drawer: true });
  const py = fa.y1, pz = fa.z; shift(kids, 0, -py, -pz);
  const g = moveGroup(key + 'f', kids, 'flap', { py, pz }); applyMov(g, os[key + 'f'] || 0); k.push(g);
}
// a few hanging clothes so a wardrobe reads as a wardrobe
const CL = ['navy', 'beige', 'gray', 'white', 'olive', 'fabric', 'cream', 'black'];
function clothes(k, z, top, bottom) {
  const w = z.x1 - z.x0; const n = Math.max(2, Math.floor(w / 0.06)); const cz = (z.z0 + z.z1) / 2;
  for (let i = 0; i < n; i++) { if ((i * 7) % 5 === 0) continue; const len = Math.max(0.3, Math.min(top - bottom, 0.55 + ((i * 37) % 40) / 100)); k.push(B(0.018, len, 0.42, z.x0 + 0.03 + i * (w - 0.06) / n, top - len, cz - 0.21, CL[(i * 3) % CL.length])); }
}
export function buildBox(p) {
  const k = []; const f = boxFrame(p); const t = f.t; const c = p.carcass || 'oak'; const H = p.h, W = p.w, D = p.d; const y0 = f.y0;
  // base
  if (p.base === 'legs') [[0.05, 0.05], [W - 0.05, 0.05], [0.05, D - 0.06], [W - 0.05, D - 0.06]].forEach(([x, zz]) => k.push(C(0.017, y0, x, 0, zz, 'black')));
  else if (p.base === 'plinth') k.push(B(W - 0.004, y0, 0.016, 0.002, 0, D - 0.06, 'black'), B(W - 0.004, y0, 0.016, 0.002, 0, 0.02, 'black'));
  // carcass
  k.push(B(t, H, D, 0, y0, 0, c), B(t, H, D, W - t, y0, 0, c), B(W - 2 * t, t, D, t, y0, 0, c));
  if (p.top === 'full' || !p.top) k.push(B(W - 2 * t, t, D, t, y0 + H - t, 0, c));
  else if (p.top === 'rails') k.push(B(W - 2 * t, t, 0.1, t, y0 + H - t, D - 0.1, c), B(W - 2 * t, t, 0.1, t, y0 + H - t, 0, c));
  if (p.back !== 'none') k.push(B(W - 2 * t, H - 2 * t + (p.top === 'none' ? t : 0), f.bk, t, y0 + t, 0, p.back === 'board' ? c : 'white'));
  if (p.worktop) k.push(B(W, 0.04, D + 0.03, 0, y0 + H, 0, p.worktop));
  const zs = zones(p); const os = p.os || {};
  if (p.fullDoors) { // doors that cover the whole front, over the inner spaces
    const whole = { x0: f.inX0, x1: f.inX1, y0: f.inY0, y1: f.inY1, z0: f.inZ0, z1: f.inZ1 + (p.sliding ? 0 : 0), edge: { l: true, r: true, t: true, b: true } };
    buildDoors(k, p, whole, { n: p.fullDoors, face: 'overlay', glass: !!p.glassDoors, gap: 0.002, kinds: p.doorKinds }, 'fd', os);
  }
  zs.forEach((z, i) => {
    if (i > 0) { // fixed divider
      const pz = zs[i - 1];
      if (p.dir === 'h') k.push(B(t, z.y1 - z.y0, z.z1 - z.z0, pz.x1, z.y0, z.z0, c)); else k.push(B(z.x1 - z.x0, t, z.z1 - z.z0, z.x0, z.y1, z.z0, c));
    }
    const ins = (p.zones || [])[i] || { kind: 'empty' }; const key = 'z' + i;
    if (ins.kind === 'drawers') buildDrawers(k, p, z, ins, key, os);
    else if (ins.kind === 'doors') buildDoors(k, p, z, ins, key, os);
    else if (ins.kind === 'flap') buildFlap(k, p, z, ins, key, os);
    else if (ins.kind === 'panel') { const fa = frontArea({ ...p, ftIn: 0.018 }, z, ins.face || 'overlay', ins.gap ?? 0.002); front(k, fa.x1 - fa.x0, fa.y1 - fa.y0, fa.x0, fa.y0, fa.z, { ...style(p), handle: 'none' }, { drawer: true, forceFlat: true }); }
    else if (ins.kind === 'shelves') { const n = Math.max(1, ins.n || 1); for (let j = 1; j <= n; j++) { const sy = z.y0 + j * (z.y1 - z.y0) / (n + 1) - t / 2; k.push(B(z.x1 - z.x0 - 0.002, t, z.z1 - z.z0 - 0.02, z.x0 + 0.001, sy, z.z0, ins.glass ? 'glass' : c)); if (ins.lit) k.push(B(z.x1 - z.x0 - 0.04, 0.006, 0.012, z.x0 + 0.02, sy - 0.006, z.z1 - 0.06, 'led')); } if (ins.lit) k.push(B(z.x1 - z.x0 - 0.04, 0.006, 0.012, z.x0 + 0.02, z.y1 - 0.006, z.z1 - 0.06, 'led')); }
    else if (ins.kind === 'rail' || ins.kind === 'rail2') {
      if (ins.kind === 'rail2') { const my = (z.y0 + z.y1) / 2; k.push(B(z.x1 - z.x0 - 0.002, t, z.z1 - z.z0 - 0.02, z.x0 + 0.001, my, z.z0, c)); const r2 = makeSolidObject(paint(cylSolid(0.0125, z.x1 - z.x0, 12, 0, 0, 0), 'metal')); r2.rotation.z = -Math.PI / 2; r2.position.set(z.x0, my - 0.06, (z.z0 + z.z1) / 2); r2.updateMatrix(); k.push(r2); clothes(k, z, my - 0.07, z.y0 + 0.05); clothes(k, z, z.y1 - 0.07, my + 0.1); }
      else if (ins.clothes !== false) clothes(k, z, z.y1 - 0.07, z.y0 + 0.35);
      if (ins.lit) k.push(B(z.x1 - z.x0 - 0.04, 0.006, 0.012, z.x0 + 0.02, z.y1 - 0.006, z.z1 - 0.06, 'led'));
      const r = makeSolidObject(paint(cylSolid(0.0125, z.x1 - z.x0, 12, 0, 0, 0), 'metal')); r.rotation.z = -Math.PI / 2; r.position.set(z.x0, z.y1 - 0.06, (z.z0 + z.z1) / 2); r.updateMatrix(); k.push(r); }
  });
  return k;
}

DYN.box = {
  name: 'باکسی کابینە', p: { w: 0.6, h: 0.72, d: 0.56, t: 0.018, base: 'legs', baseH: 0.1, top: 'full', back: 'hdf', dir: 'v', split: '1', zones: [{ kind: 'empty' }], carcass: 'oak', front: 'white', handle: 'bar', door: 'flat', os: {} },
  axes: { x: 'w', y: 'h', z: 'd' }, labels: { w: 'پانی', h: 'بەرزی', d: 'قووڵی', t: 'ئەستووری تەختە', baseH: 'بەرزی پێ' },
  build: p => buildBox(p),
  info: p => `${Math.round(p.w * 1000)} × ${Math.round(p.h * 1000)} × ${Math.round(p.d * 1000)} mm — ${(p.zones || []).length} بۆشایی`,
};
// parametric bed with storage drawers
DYN.bed = {
  name: 'جێگای نووستن', p: { w: 1.6, l: 2.0, h: 0.42, head: 1.0, drawers: 1, frame: 'oak', cloth: 'white', os: {} },
  axes: { x: 'w', z: 'l' }, labels: { w: 'پانی', l: 'درێژی', h: 'بەرزی جێگا', head: 'بەرزی سەرەوە' },
  build(p) {
    const k = []; const c = p.frame || 'oak'; const t = 0.025, W = p.w + 2 * t, L = p.l + t, H = p.h;
    k.push(B(W, p.head, 0.05, 0, 0, 0, c));                          // headboard
    k.push(B(t, H - 0.05, L, 0, 0.05, 0.05, c), B(t, H - 0.05, L, W - t, 0.05, 0.05, c), B(W, H - 0.05, t, 0, 0.05, L + 0.05 - t, c));
    k.push(B(W - 2 * t, 0.02, L - t, t, H - 0.16, 0.05, c));        // slats board
    k.push(B(p.w - 0.02, 0.22, p.l - 0.04, t + 0.01, H - 0.14, 0.07, p.cloth || 'white')); // mattress
    k.push(B(p.w * 0.38, 0.12, 0.4, t + 0.06, H + 0.08, 0.12, 'white'), B(p.w * 0.38, 0.12, 0.4, W - t - 0.06 - p.w * 0.38, H + 0.08, 0.12, 'white')); // pillows
    [[0.03, 0.08], [W - 0.07, 0.08], [0.03, L], [W - 0.07, L]].forEach(([x, z]) => k.push(B(0.04, 0.05, 0.04, x, 0, z, 'black')));
    if (p.drawers) { // two drawers on each long side
      const dl = (L - 0.15) / 2, dh = Math.min(0.2, H - 0.2);
      [0, 1].forEach(side => [0, 1].forEach(j => {
        const key = 'b' + side + j; const x = side ? W : 0; const dir = side ? 1 : -1;
        const kids = [B(0.018, dh, dl - 0.006, side ? x : x - 0.018, 0.07, 0.1 + j * dl, c), B(0.014, 0.012, 0.15, side ? x + 0.018 : x - 0.032, 0.07 + dh - 0.05, 0.1 + j * dl + dl / 2 - 0.075, 'metal'),
          B(0.4, dh - 0.03, dl - 0.05, side ? x - 0.4 : x, 0.08, 0.12 + j * dl, 'oak')];
        const g = new THREE.Group(); g.userData = { kind: 'group', name: 'چەکمەجە', pivot: true, mov: key, movKind: 'slidex', dist: dir * 0.45 }; kids.forEach(o => g.add(o));
        applyMov(g, (p.os || {})[key] || 0); k.push(g);
      }));
    }
    return k;
  },
  info: p => `${Math.round(p.w * 100)} × ${Math.round(p.l * 100)} سم`,
};
export const hasMov = o => !!o?.children?.some(c => c.userData?.mov) || o?.userData?.dyn?.type === 'box' || o?.userData?.dyn?.type === 'bed';
export const isBox = o => o?.userData?.dyn?.type === 'box';
export const allBoxes = () => { const r = []; V.world.traverse(o => { if (isBox(o)) r.push(o); }); return r; };
export const totalH = p => p.h + (p.base === 'none' ? 0 : p.baseH || 0.1) + (p.worktop ? 0.04 : 0);

// ---------- presets (the catalogue) ----------
const Z = (kind, o = {}) => ({ ...newInsert(kind), ...o });
export const BOX_CATS = [['base', 'چێشتخانە'], ['wall', 'دیوار'], ['tall', 'بەرز'], ['ward', 'کەنتۆر'], ['bed', 'نووستن'], ['living', 'دانیشتن'], ['bath', 'حەمام'], ['office', 'نووسینگە'], ['open', 'ڕەف']];
export const BOX_PRESETS = [
  { id: 'b_empty', cat: 'base', name: 'باکسی بەتاڵ', p: {} },
  { id: 'b_d3', cat: 'base', name: 'سێ چەکمەجە', p: { zones: [Z('drawers', { ratio: '1:2:2' })] } },
  { id: 'b_d4', cat: 'base', name: 'چوار چەکمەجە', p: { w: 0.5, zones: [Z('drawers', { ratio: '1:1:1:1' })] } },
  { id: 'b_d2', cat: 'base', name: 'دوو چەکمەجەی گەورە', p: { w: 0.8, zones: [Z('drawers', { ratio: '1:1', type: 'C' })] } },
  { id: 'b_door1', cat: 'base', name: 'یەک دەرگا', p: { w: 0.45, zones: [Z('doors', { n: 1 })] } },
  { id: 'b_door2', cat: 'base', name: 'دوو دەرگا', p: { w: 0.8, zones: [Z('doors', { n: 2 })] } },
  { id: 'b_dd', cat: 'base', name: 'چەکمەجە + دەرگا', p: { split: '1:4', zones: [Z('drawers', { ratio: '1' }), Z('doors')] } },
  { id: 'b_sink', cat: 'base', name: 'ژێر مەغسەڵە', p: { w: 0.8, top: 'rails', back: 'none', zones: [Z('doors', { n: 2 })] } },
  { id: 'w_door2', cat: 'wall', name: 'دیوار دوو دەرگا', p: { w: 0.8, h: 0.7, d: 0.33, base: 'none', zones: [Z('doors', { n: 2 })] } },
  { id: 'w_door1', cat: 'wall', name: 'دیوار یەک دەرگا', p: { w: 0.4, h: 0.7, d: 0.33, base: 'none', zones: [Z('doors', { n: 1 })] } },
  { id: 'w_glass', cat: 'wall', name: 'دیواری شووشە', p: { w: 0.6, h: 0.7, d: 0.33, base: 'none', zones: [Z('doors', { glass: true })] } },
  { id: 'w_flap', cat: 'wall', name: 'دەرگای سەرەوە', p: { w: 0.8, h: 0.4, d: 0.33, base: 'none', zones: [Z('flap')] } },
  { id: 'w_open', cat: 'wall', name: 'ڕەفی کراوە', p: { w: 0.6, h: 0.7, d: 0.3, base: 'none', zones: [Z('shelves', { n: 1 })] } },
  { id: 't_pantry', cat: 'tall', name: 'کۆگای بەرز', p: { h: 2.0, split: '3:2', zones: [Z('doors', { n: 1 }), Z('doors', { n: 1 })] } },
  { id: 't_oven', cat: 'tall', name: 'جێی فڕن', p: { h: 2.0, split: '3:3:3', zones: [Z('doors', { n: 1 }), Z('empty'), Z('drawers', { ratio: '1:1' })] } },
  { id: 't_dr', cat: 'tall', name: 'بەرز + چەکمەجە', p: { h: 2.0, split: '5:3', zones: [Z('shelves', { n: 3 }), Z('drawers', { ratio: '1:1:1' })] } },
  { id: 'b_spice', cat: 'base', name: 'باریکی بەهارات', p: { w: 0.3, zones: [Z('drawers', { ratio: '1:1:1:1:1' })] } },
  { id: 'b_oven', cat: 'base', name: 'ژێر فڕن', p: { split: '5:1', top: 'rails', zones: [Z('empty'), Z('drawers', { ratio: '1' })] } },
  { id: 'b_island', cat: 'base', name: 'دوورگەی ناوەڕاست', p: { w: 1.8, h: 0.8, d: 0.9, base: 'plinth', dir: 'h', split: '1:1:1', worktop: 'marble', zones: [Z('drawers', { ratio: '1:2:2', depth: 0.6 }), Z('doors'), Z('drawers', { ratio: '1:2:2', depth: 0.6 })] } },
  { id: 'w_tall', cat: 'wall', name: 'دیواری درێژ', p: { w: 0.6, h: 0.9, d: 0.33, base: 'none', zones: [Z('doors', { n: 2 })] } },
  { id: 'w_micro', cat: 'wall', name: 'جێی مایکرۆوەیڤ', p: { w: 0.6, h: 0.9, d: 0.38, base: 'none', split: '1:1', zones: [Z('doors', { n: 1 }), Z('empty')] } },
  { id: 't_fridge', cat: 'tall', name: 'جێی سەلاجە', p: { w: 0.75, h: 2.1, d: 0.6, back: 'none', split: '1:5', zones: [Z('doors', { n: 1 }), Z('empty')] } },
  { id: 'k_ward2', cat: 'ward', name: 'کەنتۆری دوو دەرگا', p: { w: 1.0, h: 2.2, d: 0.6, base: 'plinth', dir: 'h', split: '1:1', fullDoors: 2, zones: [Z('rail'), Z('shelves', { n: 4 })] } },
  { id: 'k_ward3', cat: 'ward', name: 'کەنتۆری سێ دەرگا', p: { w: 1.5, h: 2.2, d: 0.6, base: 'plinth', dir: 'h', split: '2:1', fullDoors: 3, zones: [Z('rail'), Z('shelves', { n: 4 })] } },
  { id: 'k_ward4', cat: 'ward', name: 'کەنتۆری چوار دەرگا', p: { w: 2.0, h: 2.3, d: 0.6, base: 'plinth', dir: 'h', split: '1:1:1', fullDoors: 4, zones: [Z('rail'), Z('shelves', { n: 5 }), Z('rail')] } },
  { id: 'k_kids', cat: 'ward', name: 'کەنتۆری منداڵ', p: { w: 0.9, h: 1.6, d: 0.5, split: '3:1', front: 'cream', zones: [Z('doors', { n: 2 }), Z('drawers', { ratio: '1' })] } },
  { id: 'k_dr6', cat: 'ward', name: 'دۆڵابی ٦ چەکمەجە', p: { w: 1.2, h: 0.8, d: 0.45, dir: 'h', split: '1:1', zones: [Z('drawers', { ratio: '1:1:1', depth: 0.4 }), Z('drawers', { ratio: '1:1:1', depth: 0.4 })] } },
  { id: 'bd_double', cat: 'bed', dyn: 'bed', name: 'جێگای دوو کەسی', p: { w: 1.6, l: 2.0 } },
  { id: 'bd_single', cat: 'bed', dyn: 'bed', name: 'جێگای یەک کەسی', p: { w: 0.9, l: 2.0, head: 0.85 } },
  { id: 'bd_king', cat: 'bed', dyn: 'bed', name: 'جێگای گەورە', p: { w: 1.8, l: 2.0, head: 1.2, frame: 'walnut' } },
  { id: 'r_vanity', cat: 'bed', name: 'مێزی ئارایش', p: { w: 1.0, h: 0.75, d: 0.45, dir: 'h', split: '1:2:1', zones: [Z('drawers', { ratio: '1:1:1', depth: 0.4 }), Z('drawers', { ratio: '1', depth: 0.4 }), Z('drawers', { ratio: '1:1:1', depth: 0.4 })] } },
  { id: 'l_side', cat: 'living', name: 'سایدبۆرد', p: { w: 1.6, h: 0.8, d: 0.45, dir: 'h', split: '1:1:1', zones: [Z('doors', { n: 1 }), Z('drawers', { ratio: '1:1:1', depth: 0.4 }), Z('doors', { n: 1 })] } },
  { id: 'l_vitrine', cat: 'living', name: 'ڤیترینی شووشە', p: { w: 0.8, h: 1.8, d: 0.4, base: 'plinth', fullDoors: 2, glassDoors: true, zones: [Z('shelves', { n: 3 })] } },
  { id: 'l_tvwall', cat: 'living', name: 'یەکەی تیڤی بەرز', p: { w: 2.2, h: 0.5, d: 0.4, base: 'none', dir: 'h', split: '1:2:1', zones: [Z('flap'), Z('empty'), Z('flap')] } },
  { id: 'h_vanity', cat: 'bath', name: 'ژێر دەستشۆر', p: { w: 0.8, h: 0.5, d: 0.45, base: 'none', worktop: 'white', zones: [Z('drawers', { ratio: '1:1', type: 'C', depth: 0.4 })] } },
  { id: 'h_mirror', cat: 'bath', name: 'دۆڵابی ئاوێنە', p: { w: 0.7, h: 0.7, d: 0.15, base: 'none', zones: [Z('doors', { n: 2, glass: true })] } },
  { id: 'h_tall', cat: 'bath', name: 'دۆڵابی بەرزی حەمام', p: { w: 0.4, h: 1.6, d: 0.3, base: 'none', split: '3:1', zones: [Z('doors', { n: 1 }), Z('shelves', { n: 1 })] } },
  { id: 'f_file', cat: 'office', name: 'دۆڵابی فایل', p: { w: 0.45, h: 0.65, d: 0.55, zones: [Z('drawers', { ratio: '1:1:2', type: 'L', depth: 0.5 })] } },
  { id: 'f_book', cat: 'office', name: 'ڕەف + دەرگا', p: { w: 0.8, h: 2.0, d: 0.4, base: 'plinth', split: '3:2', zones: [Z('shelves', { n: 3 }), Z('doors', { n: 2 })] } },
  { id: 'f_low', cat: 'office', name: 'دۆڵابی نزم', p: { w: 1.2, h: 0.75, d: 0.45, dir: 'h', split: '1:1', zones: [Z('doors', { n: 2 }), Z('shelves', { n: 1 })] } },
  { id: 'b_corner', cat: 'base', name: 'گۆشەی کوێر', p: { w: 1.0, dir: 'h', split: '1:1', zones: [Z('panel'), Z('doors', { n: 1, hinge: 'right' })] } },
  { id: 'b_trash', cat: 'base', name: 'جێی خۆڵ (چەکمەجەی قووڵ)', p: { w: 0.45, zones: [Z('drawers', { ratio: '1', type: 'C' })] } },
  { id: 'b_dw', cat: 'base', name: 'جێی قاپشۆر', p: { w: 0.6, back: 'none', base: 'none', top: 'none', zones: [Z('panel')] } },
  { id: 'w_corner', cat: 'wall', name: 'گۆشەی دیوار', p: { w: 0.6, h: 0.7, d: 0.33, base: 'none', dir: 'h', split: '1:1', zones: [Z('panel'), Z('doors', { n: 1, hinge: 'right' })] } },
  { id: 'w_hood', cat: 'wall', name: 'سەر ساحیبە', p: { w: 0.6, h: 0.35, d: 0.33, base: 'none', zones: [Z('flap')] } },
  { id: 't_glass', cat: 'tall', name: 'بەرزی شووشە + چەکمەجە', p: { w: 0.6, h: 2.1, split: '3:1', zones: [Z('doors', { n: 1, glass: true }), Z('drawers', { ratio: '1:1' })] } },
  { id: 't_broom', cat: 'tall', name: 'دۆڵابی گسک و پاککردنەوە', p: { w: 0.45, h: 2.1, fullDoors: 1, zones: [Z('shelves', { n: 2 })] } },
  { id: 'o_wall', cat: 'open', name: 'ڕەفی دیوار', p: { w: 1.0, h: 0.25, d: 0.25, base: 'none', back: 'none', zones: [Z('empty')] } },
  { id: 'r_ward', cat: 'ward', name: 'کەنتۆری دوو بەش', p: { w: 1.2, h: 2.1, d: 0.6, dir: 'h', split: '1:1', base: 'plinth', zones: [Z('rail'), Z('shelves', { n: 4 })] } },
  { id: 'r_wardd', cat: 'ward', name: 'کەنتۆر + چەکمەجە', p: { w: 1.0, h: 2.1, d: 0.6, split: '4:1', base: 'plinth', zones: [Z('rail'), Z('drawers', { ratio: '1:1' })] } },
  { id: 'r_night', cat: 'bed', name: 'مێزی تەنیشت جێگا', p: { w: 0.45, h: 0.45, d: 0.4, baseH: 0.12, zones: [Z('drawers', { ratio: '1:1', depth: 0.35 })] } },
  { id: 'r_dresser', cat: 'bed', name: 'دۆڵابی چەکمەجە', p: { w: 0.9, h: 0.8, d: 0.45, zones: [Z('drawers', { ratio: '1:1:1:1', depth: 0.4 })] } },
  { id: 'r_tv', cat: 'living', name: 'مێزی تیڤی', p: { w: 1.8, h: 0.45, d: 0.42, dir: 'h', split: '1:1:1', zones: [Z('flap'), Z('shelves', { n: 1 }), Z('drawers', { ratio: '1:1', depth: 0.38 })] } },
  { id: 'r_shoe', cat: 'living', name: 'دۆڵابی پێڵاو', p: { w: 0.8, h: 1.0, d: 0.35, zones: [Z('doors', { n: 2 })] } },
  { id: 'o_book', cat: 'open', name: 'ڕەفی کتێب', p: { w: 0.8, h: 1.8, d: 0.3, base: 'plinth', zones: [Z('shelves', { n: 4 })] } },
  { id: 'o_cube', cat: 'open', name: 'چوارگۆشەی کراوە', p: { w: 0.4, h: 0.4, d: 0.35, base: 'none', zones: [Z('empty')] } },
  { id: 'o_grid', cat: 'open', name: 'ڕەفی ٣ بەش', p: { w: 1.2, h: 0.8, d: 0.35, base: 'none', dir: 'h', split: '1:1:1', zones: [Z('shelves', { n: 1 }), Z('shelves', { n: 1 }), Z('shelves', { n: 1 })] } },
];
export function makeBox(preset, over = {}) {
  const pr = typeof preset === 'string' ? BOX_PRESETS.find(x => x.id === preset) : preset;
  const type = pr?.dyn || 'box';
  if (type !== 'box') ['carcass', 'front', 'handle', 'door'].forEach(k => delete over[k]);
  const p = JSON.parse(JSON.stringify({ ...DYN[type].p, ...(pr?.p || {}), ...over }));
  const g = new THREE.Group();
  g.userData = { kind: 'group', name: pr?.name || DYN[type].name, comp: DYN[type].name, tag: V.currentTag || 'بێ تاگ', dyn: { type, p } };
  regen(g); return g;
}
// place a new box on top of / next to another one
export function stackPos(sel, nb, mode) {
  const p = sel.userData.dyn.p; const pos = sel.position.clone(); const rot = sel.rotation.y;
  const u = new THREE.Vector3(Math.cos(rot), 0, -Math.sin(rot));
  if (mode === 'top') { pos.y += totalH(p); nb.userData.dyn.p.base = 'none'; nb.userData.dyn.p.w = p.w; nb.userData.dyn.p.d = p.d; regen(nb); }
  else if (mode === 'side') { pos.addScaledVector(u, p.w); if (nb.userData.dyn.p.base !== 'none' && p.base !== 'none') { nb.userData.dyn.p.base = p.base; nb.userData.dyn.p.baseH = p.baseH; regen(nb); } }
  nb.position.copy(pos); nb.rotation.set(0, rot, 0); nb.updateMatrix();
}

// ---------- opening animation ----------
export function toggleMov(g, key, done) {
  const p = g.userData.dyn.p; p.os ||= {};
  if (!g.children.some(c => c.userData?.mov)) regen(g);
  let movs = g.children.filter(c => c.userData?.mov && (key ? c.userData.mov === key : true));
  if (!movs.length) return false;
  const anyOpen = movs.some(m => (p.os[m.userData.mov] || 0) > 0.5);
  const to = anyOpen ? 0 : 1; const from = {}; movs.forEach(m => from[m.userData.mov] = p.os[m.userData.mov] || 0);
  const t0 = performance.now(); const prev = V.anim;
  V.anim = () => {
    const kk = Math.min(1, (performance.now() - t0) / 650); const e = kk * kk * (3 - 2 * kk);
    movs.forEach(m => { const k = m.userData.mov; const v = from[k] + (to - from[k]) * e; p.os[k] = v; applyMov(m, v); });
    V.dirty = true; if (kk >= 1) { V.anim = prev; done?.(); }
  };
  return true;
}
export function boxInteract(g, hitObj, done) {
  let o = hitObj; while (o && o !== g && !o.userData?.mov) o = o.parent;
  return toggleMov(g, o && o !== g ? o.userData.mov : null, done);
}
// which interior space a local point falls in
export function zoneAt(g, worldPoint) {
  const lp = g.worldToLocal(worldPoint.clone()); const zs = zones(g.userData.dyn.p);
  let best = 0, bd = 1e9;
  zs.forEach((z, i) => { const dx = Math.max(z.x0 - lp.x, 0, lp.x - z.x1), dy = Math.max(z.y0 - lp.y, 0, lp.y - z.y1); const d = dx + dy; if (d < bd) { bd = d; best = i; } });
  return best;
}

// ---------- workshop parts + hardware ----------
export function boxParts(p) {
  const mm = x => Math.round(x * 1000); const rows = []; const hw = []; const f = boxFrame(p); const T = mm(f.t);
  const mt = p.mt || 'MDF'; const cm = mt + ' ' + (matById(p.carcass)?.name || p.carcass), fm = (p.fmt || mt) + ' ' + (matById(p.front)?.name || p.front);
  const add = (part, l, w, n, mat = cm, th = T, edge = '') => rows.push({ part, l: Math.round(l), wd: Math.round(w), th, n, mat, edge });
  const hwAdd = (item, spec, n) => { const e = hw.find(x => x.item === item && x.spec === spec); if (e) e.n += n; else hw.push({ item, spec, n }); };
  const W = mm(p.w), H = mm(p.h), D = mm(p.d);
  add('لا (جەمسەر)', H, D, 2, cm, T, 'پێشەوە');
  add('بنکە', W - 2 * T, D, 1, cm, T, 'پێشەوە');
  if (p.top === 'full' || !p.top) add('سەرەوە', W - 2 * T, D, 1, cm, T, 'پێشەوە');
  else if (p.top === 'rails') add('کەمەری سەرەوە', W - 2 * T, 100, 2);
  if (p.back === 'hdf') add('پشت (HDF)', W - 2 * T + 16, H - 2 * T + 16, 1, 'HDF', 3);
  else if (p.back === 'board') add('پشت', W - 2 * T, H - 2 * T, 1);
  if (p.base === 'legs') hwAdd('پێی کابینە', mm(p.baseH || 0.1) + ' mm', 4);
  else if (p.base === 'plinth') add('پاشنە (پلینث)', W, mm(p.baseH || 0.1), 2, 'ڕەش', 16);
  const zs = zones(p);
  if (p.fullDoors) { const fwAll = W - 4, n = p.fullDoors; add(p.glassDoors ? 'دەرگای شووشەدار' : 'دەرگا', H - 4, Math.round((fwAll - 4 * (n - 1)) / n), n, fm, 18, '٤ لا'); hwAdd('مەفصەڵ (هینج) Blum', 'Full overlay 110°', n * (H < 900 ? 2 : H < 1600 ? 3 : 4)); if (p.handle === 'bar' || p.handle === 'knob') hwAdd(p.handle === 'bar' ? 'دەسک' : 'دوگمە', p.handle === 'bar' ? '160 mm' : '', n); }
  zs.forEach((z, i) => {
    if (i > 0) { if (p.dir === 'h') add('دابەشکەری ستوونی', mm(z.y1 - z.y0), mm(z.z1 - z.z0), 1, cm, T, 'پێشەوە'); else add('ڕەفی جێگیر', mm(z.x1 - z.x0), mm(z.z1 - z.z0), 1, cm, T, 'پێشەوە'); }
    const ins = (p.zones || [])[i]; if (!ins) return; const zw = mm(z.x1 - z.x0), zh = mm(z.y1 - z.y0), zd = mm(z.z1 - z.z0);
    if (ins.kind === 'shelves') { add('ڕەفی جووڵاو', zw - 2, zd - 20, ins.n || 1, cm, T, 'پێشەوە'); hwAdd('بزماری ڕەف', '5 mm', 4 * (ins.n || 1)); }
    if (ins.kind === 'rail' || ins.kind === 'rail2') { hwAdd('ڕاگری جل (لوولە)', zw + ' mm', ins.kind === 'rail2' ? 2 : 1); if (ins.kind === 'rail2') add('ڕەفی ناوەڕاست', zw - 2, zd - 20, 1, cm, T, 'پێشەوە'); }
    if (ins.lit) hwAdd('شریتی LED', zw + ' mm', ins.kind === 'shelves' ? (ins.n || 1) + 1 : 1);
    if (ins.kind === 'doors' || ins.kind === 'flap' || ins.kind === 'drawers') {
      const fa = frontArea({ ...p, ftIn: ins.ft || 0.018 }, z, ins.face || 'overlay', ins.gap ?? 0.002);
      const fw = mm(fa.x1 - fa.x0), fh = mm(fa.y1 - fa.y0); const g = mm((ins.gap ?? 0.002) * 2);
      if (ins.kind === 'doors') {
        const n = ins.n || (fa.x1 - fa.x0 > 0.62 ? 2 : 1); const dw = Math.round((fw - g * (n - 1)) / n);
        add(ins.glass ? 'دەرگای شووشەدار' : 'دەرگا', fh, dw, n, fm, 18, '٤ لا');
        const hinges = fh < 900 ? 2 : fh < 1600 ? 3 : 4; hwAdd('مەفصەڵ (هینج) ' + (ins.brand || 'Blum'), ins.face === 'inset' ? 'Inset' : 'Full overlay 110°', hinges * n);
        if (p.handle === 'bar' || p.handle === 'knob') hwAdd(p.handle === 'bar' ? 'دەسک' : 'دوگمە', p.handle === 'bar' ? '160 mm' : '', n);
        if (p.handle === 'push') hwAdd('Push-to-open', ins.brand || 'Blum', n);
      }
      if (ins.kind === 'panel') add('پانێڵی ڕوو', fh, fw, 1, fm, 18, '٤ لا');
      if (ins.kind === 'flap') { add('دەرگای سەرەوە (فلاپ)', fw, fh, 1, fm, 18, '٤ لا'); hwAdd('میکانیزمی فلاپ (Aventos) ' + (ins.brand || 'Blum'), fw + ' mm', 1); }
      if (ins.kind === 'drawers') {
        const rs = ratioList(ins.ratio, 3); const horiz = ins.layout === 'h';
        const sizes = splitBy(horiz ? fw : fh, rs, g); const depth = mm(Math.min(ins.depth || 0.45, z.z1 - z.z0 - 0.01));
        const runL = [270, 300, 350, 400, 450, 500, 550, 600].filter(x => x <= depth).pop() || 270;
        const type = ins.type || 'A'; const clr = type === 'C' ? 10 : 25;
        sizes.forEach(s => {
          const fW = horiz ? Math.round(s) : fw, fH = horiz ? fh : Math.round(s);
          add('ڕووی چەکمەجە', fH, fW, 1, fm, mm(ins.ft || 0.018), '٤ لا');
          const bw = (horiz ? Math.min(fW, zw) : zw) - clr; const bh = Math.max(60, Math.min(fH - 40, 250));
          if (type === 'A') { add('پشتی چەکمەجە', bw - 30, Math.round(bh * 0.85), 1, cm, 16); add('بنکەی چەکمەجە', bw - 30, runL - 16, 1, 'HDF/MDF', mm(ins.bt || 0.005)); hwAdd('چەکمەجەی ئاسن (Rider/Tandembox) ' + (ins.brand || 'Blum'), runL + ' mm × ' + bh + ' mm', 1); }
          else {
            add('لای چەکمەجە', runL, bh, 2, cm, 16); add('پشت و پێشی ناوەوە', bw - 32, Math.round(bh * 0.8), 2, cm, 16); add('بنکەی چەکمەجە', bw - 32 + 16, runL - 16, 1, 'HDF', mm(ins.bt || 0.005));
            hwAdd((type === 'C' ? 'ڕانەری ژێرەوە (Undermount) ' : 'ڕانەری تەواو (Ball bearing) ') + (ins.brand || 'Blum'), runL + ' mm', 1);
            if (type === 'L') hwAdd('قفڵی چەکمەجە', '', 1);
          }
          if (p.handle === 'bar' || p.handle === 'knob') hwAdd(p.handle === 'bar' ? 'دەسک' : 'دوگمە', p.handle === 'bar' ? '160 mm' : '', 1);
          if (p.handle === 'push') hwAdd('Push-to-open', ins.brand || 'Blum', 1);
        });
      }
    }
  });
  if (p.handle === 'gola') hwAdd('پرۆفایلی گۆلا (ئەلەمنیۆم)', W + ' mm', zs.filter((z, i) => ['drawers', 'doors'].includes(p.zones?.[i]?.kind)).length || 1);
  return { rows, hw };
}
export function boxesCutList() {
  const out = []; const hw = [];
  allBoxes().forEach((g, i) => {
    const p = g.userData.dyn.p; const name = g.userData.name || 'باکس'; const r = boxParts(p);
    r.rows.forEach(x => out.push({ no: i + 1, cab: name, size: `${Math.round(p.w * 1000)}×${Math.round(p.h * 1000)}×${Math.round(p.d * 1000)}`, ...x }));
    r.hw.forEach(x => { const e = hw.find(y => y.item === x.item && y.spec === x.spec); if (e) e.n += x.n; else hw.push({ ...x }); });
  });
  return { rows: out, hw };
}
export function boxesCSV() {
  const { rows, hw } = boxesCutList();
  const esc = c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const L = [['ژمارە', 'کابینە', 'قەبارە mm', 'پارچە', 'درێژی mm', 'پانی mm', 'ئەستووری mm', 'ژمارەی پارچە', 'ماتریاڵ', 'لێوار (ئێدج)'].map(esc).join(',')];
  rows.forEach(r => L.push([r.no, r.cab, r.size, r.part, r.l, r.wd, r.th, r.n, r.mat, r.edge].map(esc).join(',')));
  L.push(''); L.push(['کەلوپەلی ئاسن (هاردوێر)', 'جۆر / قەبارە', 'ژمارە'].map(esc).join(','));
  hw.forEach(x => L.push([x.item, x.spec, x.n].map(esc).join(',')));
  const area = rows.reduce((a, r) => a + (r.th >= 15 ? r.l * r.wd * r.n / 1e6 : 0), 0);
  L.push(''); L.push(esc('کۆی ڕووبەری تەختە (م²)') + ',' + area.toFixed(2) + ',' + esc('نزیکەی ' + Math.ceil(area / (2.8 * 2.07) * 1.15) + ' پەڕە تەختە (2800×2070)'));
  return '\ufeff' + L.join('\n');
}

// ---------- blue highlight of a selected interior space, with its sizes ----------
let HL = null;
export function clearZoneHL() { if (HL) { HL.traverse(o => { o.geometry?.dispose(); if (o.element) o.element.remove(); }); HL.parent?.remove(HL); HL = null; V.dirty = true; } }
export function highlightZone(g, zi, makeLabel) {
  clearZoneHL(); const z = zones(g.userData.dyn.p)[zi]; if (!z) return;
  const w = z.x1 - z.x0, h = z.y1 - z.y0, d = z.z1 - z.z0;
  const grp = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: 0x2f6bff, transparent: true, opacity: 0.32, depthWrite: false }));
  m.position.set(z.x0 + w / 2, z.y0 + h / 2, z.z0 + d / 2); grp.add(m);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x1d4ed8 })); e.position.copy(m.position); grp.add(e);
  const lab = (t, x, y, zz) => { const l = makeLabel(t, 'lbl zl'); l.position.set(x, y, zz); grp.add(l); };
  const mm = v => Math.round(v * 1000);
  lab('پانی ' + mm(w), z.x0 + w / 2, z.y0 + 0.02, z.z1); lab('بەرزی ' + mm(h), z.x0 + 0.03, z.y0 + h / 2, z.z1); lab('قووڵی ' + mm(d), z.x1 - 0.02, z.y1 - 0.03, z.z0 + d / 2);
  g.updateMatrixWorld(true); grp.matrixAutoUpdate = false; grp.matrix.copy(g.matrixWorld); grp.renderOrder = 5;
  V.scene.add(grp); HL = grp; V.dirty = true;
}
