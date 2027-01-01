// Easy designer: ready-made rooms (kitchen, wardrobe, bedroom, kids room, entrance, TV wall) built from a few choices
import * as THREE from 'three';
import { V, makeSolidObject, makeLabel } from './viewer.js';
import { boxSolid } from './model.js';
import { regen, DYN } from './dynamic.js';
import { makeBox } from './boxes.js';
import { generateKitchen, clearKitchen, allCabs, modByKind, K } from './kitchen.js';
import { DOC } from './doc.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
const slab = (w, h, d, x, y, z, m, name) => { const o = makeSolidObject(paint(boxSolid(w, h, d, x, y, z), m), name || ''); o.userData.easy = true; return o; };

export const CATS = [
  { id: 'kitchen', name: 'چێشتخانە', tabs: ['ready', 'size', 'uppers', 'appl', 'colors'] },
  { id: 'wardrobe', name: 'کەنتۆر', tabs: ['ready', 'size', 'doors', 'inner', 'colors'] },
  { id: 'bedroom', name: 'ژووری نووستن', tabs: ['ready', 'size', 'bed', 'furn', 'colors'] },
  { id: 'kids', name: 'ژووری منداڵان', tabs: ['ready', 'size', 'bed', 'furn', 'colors'] },
  { id: 'entrance', name: 'دەروازەی ماڵ', tabs: ['ready', 'size', 'furn', 'colors'] },
  { id: 'tv', name: 'دیواری تیڤی', tabs: ['ready', 'size', 'furn', 'colors'] },
  { id: 'office', name: 'نووسینگە', tabs: ['ready', 'size', 'furn', 'colors'] },
  { id: 'library', name: 'کتێبخانە', tabs: ['ready', 'size', 'furn', 'colors'] },
];
export const DEFAULTS = {
  kitchen: { shape: 'L', A: 3.6, B: 3.0, C: 3.0, H: 2.8, window: 'sink', uppers: 'short', rows: 'one', fronts: 'mdf', door: 'flat', color: 'white', body: 'white', top: 'marble', handle: 'bar', tall: true, dw: true, hood: true, splash: true },
  wardrobe: { shape: 'line', mirror: false, W: 2.0, W2: 1.2, H: 2.8, D: 0.6, doors: 'plain', inner: 'balanced', sections: {}, body: 'white', front: 'cream', handle: 'bar', door: 'flat', lit: true },
  bedroom: { W: 4.0, L: 4.2, H: 2.8, bed: 'double', night: true, wardrobe: true, dresser: true, desk: false, tv: false, head: 'panel', body: 'white', front: 'taupe', frame: 'oak', handle: 'bar' },
  kids: { W: 4.0, L: 4.2, H: 2.8, bed: 'two', night: true, wardrobe: true, dresser: false, desk: true, tv: false, head: 'stars', body: 'white', front: 'sage', frame: 'white', handle: 'knob' },
  entrance: { W: 2.4, L: 2.0, H: 2.8, shoes: true, bench: true, coat: true, mirror: true, console: false, body: 'white', front: 'oak', handle: 'push' },
  tv: { W: 3.6, L: 4.0, H: 2.8, unit: 'long', panel: 'wood', side: 'shelves', uppers: true, tvSize: 65, body: 'white', front: 'walnut', handle: 'push' },
  office: { W: 3.2, L: 3.2, H: 2.8, desk: true, bookcase: true, files: true, uppers: false, body: 'white', front: 'oak', handle: 'bar' },
  library: { W: 3.6, L: 3.0, H: 2.8, cases: 3, doors: 'low', lit: true, ladder: false, body: 'walnut', front: 'walnut', handle: 'bar' },
};
export const READY = {
  kitchen: [
    { name: 'ڕاست — سپی', c: { shape: 'I', A: 3.6, color: 'white', body: 'white', top: 'marble' } },
    { name: 'L — بەڕوو و سپی', c: { shape: 'L', A: 3.6, B: 3.0, color: 'white', top: 'marble', uppers: 'stagger', upperColor: 'oak' } },
    { name: 'U — خۆڵەمێشی', c: { shape: 'U', A: 3.6, B: 3.0, C: 3.0, color: 'ggray', fronts: 'gloss', top: 'white' } },
    { name: 'L — کرێمی کلاسیک', c: { shape: 'L', door: 'shaker', color: 'cream', top: 'granite', handle: 'knob' } },
    { name: 'ڕاست — تا سەقف', c: { shape: 'I', A: 4.2, uppers: 'ceiling', color: 'navy', top: 'marble' } },
    { name: 'U — ڕەشی بریقەدار', c: { shape: 'U', color: 'gblack', fronts: 'gloss', top: 'marble', handle: 'none' } },
  ],
  wardrobe: [
    { name: 'دوو دەرگا', c: { W: 1.0, doors: 'plain' } },
    { name: 'چوار دەرگا + ئاوێنە', c: { W: 2.0, doors: 'mirrorMid' } },
    { name: 'شووشەی ناوەڕاست', c: { W: 2.0, doors: 'glassMid', front: 'white' } },
    { name: 'شەش دەرگا', c: { W: 3.0, doors: 'plain', front: 'taupe' } },
    { name: 'گۆشەیی L', c: { shape: 'L', W: 2.0, W2: 1.5, doors: 'glassSide' } },
    { name: 'گۆشەی لار', c: { shape: 'angled', W: 2.0, W2: 1.5, front: 'walnut' } },
  ],
  bedroom: [
    { name: 'دوو کەسی مۆدێرن', c: { bed: 'double', front: 'taupe' } },
    { name: 'گەورە + تیڤی', c: { bed: 'king', tv: true, front: 'walnut', frame: 'walnut' } },
    { name: 'سپی و بەڕوو', c: { front: 'white', frame: 'oak' } },
    { name: 'ساکار', c: { dresser: false, head: 'none' } },
  ],
  kids: [
    { name: 'دوو جێگا', c: { bed: 'two' } },
    { name: 'یەک جێگا + مێز', c: { bed: 'single', desk: true, front: 'cream' } },
    { name: 'پەمەیی', c: { bed: 'two', front: 'pink', head: 'stars' } },
    { name: 'شین', c: { bed: 'single', front: 'blue', desk: true } },
  ],
  entrance: [{ name: 'تەواو', c: {} }, { name: 'ساکار', c: { coat: false, console: true } }, { name: 'گوێز', c: { front: 'walnut' } }],
  tv: [{ name: 'درێژ + ڕەف', c: {} }, { name: 'تا سەقف', c: { uppers: true, side: 'closed' } }, { name: 'مەڕمەڕ', c: { panel: 'marble', front: 'white' } }],
  office: [{ name: 'نووسینگەی ماڵ', c: {} }, { name: 'بە دۆڵابی سەرەوە', c: { uppers: true } }],
  library: [{ name: 'ڕووناک', c: {} }, { name: 'دەرگاداری خوارەوە', c: { doors: 'low', front: 'white', body: 'white' } }, { name: 'کراوە', c: { doors: 'none' } }],
};
export const SECTION_TYPES = [
  ['hang', 'ڕاگری جل'], ['hang2', 'دوو ڕاگری جل'], ['shelves', 'ڕەف'], ['lit', 'ڕەفی ڕووناک'], ['drawers', 'چەکمەجە + جل'], ['glass', 'شووشەی ڕووناک'], ['open', 'کراوە'],
];
export const INNER = [['balanced', 'هاوسەنگ', 'باشترین'], ['hang', 'جلی هەڵواسراوی زیاتر'], ['shelves', 'ڕەفی زیاتر'], ['drawers', 'چەکمەجەی زیاتر'], ['two', 'بۆ دوو کەس']];
export const DOORSTYLES = [['plain', 'هەمووی ئاسایی'], ['mirrorMid', 'ئاوێنە لە ناوەڕاست'], ['glassMid', 'شووشە لە ناوەڕاست'], ['glassSide', 'شووشە لە لایەک']];

// ---------- scene bookkeeping ----------
export const EZ = { cat: null, cfg: null, labels: null };
export function clearEasy() {
  clearKitchen();
  V.world.children.filter(o => o.userData?.easy || o.userData?.kroom).forEach(o => V.world.remove(o));
  if (EZ.labels) { EZ.labels.traverse(o => o.element?.remove()); V.scene.remove(EZ.labels); EZ.labels = null; }
}
const mark = o => { o.userData.easy = true; o.traverse(c => { if (c.userData?.kind) c.userData.tag = V.currentTag || 'بێ تاگ'; }); V.world.add(o); return o; };
function put(o, x, z, rotY = 0) { o.position.set(x, 0, z); o.rotation.set(0, rotY, 0); o.updateMatrix(); return mark(o); }
function box(over) { const g = makeBox({ name: over.name || 'کابینە', p: {} }, over); return g; }
function bed(p) { const g = new THREE.Group(); g.userData = { kind: 'group', name: 'جێگا', comp: DYN.bed.name, dyn: { type: 'bed', p: { ...DYN.bed.p, ...p } } }; regen(g); return g; }
function label(text, x, y, z) { EZ.labels ||= (() => { const g = new THREE.Group(); V.scene.add(g); return g; })(); const l = makeLabel(text, 'lbl ezl'); l.position.set(x, y, z); EZ.labels.add(l); }
const m2 = v => v.toFixed(2) + ' م';
function room(W, L, H, opt = {}) {
  const t = 0.12; const R = o => { o.userData.kroom = true; V.world.add(o); };
  R(slab(W + 2 * t, 0.04, L + t, -t, -0.04, -t, opt.floor || 'tile', 'زەوی'));
  R(slab(W + 2 * t, H, t, -t, 0, -t, opt.wall || 'plaster', 'دیوار'));
  if (opt.left !== false) R(slab(t, H, L, -t, 0, 0, opt.wall || 'plaster', 'دیوار'));
  if (opt.right && opt.forceRight) R(slab(t, H, L, W, 0, 0, opt.wall || 'plaster', 'دیوار'));
}
function windowOn(x0, w, y0, h) { // a window on the back wall
  const f = 0.05; [[x0, y0, w, f], [x0, y0 + h - f, w, f], [x0, y0, f, h], [x0 + w - f, y0, f, h]].forEach(([x, y, ww, hh]) => V.world.add(Object.assign(slab(ww, hh, 0.06, x, y, 0.0, 'black', 'پەنجەرە'), {})));
  const g = slab(w - 2 * f, h - 2 * f, 0.01, x0 + f, y0 + f, 0.02, 'glass', 'شووشە'); g.userData.kroom = true; V.world.add(g);
  V.world.children.slice(-5).forEach(o => o.userData.kroom = true);
}

// ---------- wardrobe ----------
function sectionPlan(n, inner) {
  const pat = { balanced: ['hang', 'lit', 'drawers', 'hang2'], hang: ['hang', 'hang2', 'hang', 'drawers'], shelves: ['shelves', 'lit', 'shelves', 'hang'], drawers: ['drawers', 'drawers', 'lit', 'drawers'], two: ['hang', 'drawers', 'lit', 'drawers', 'hang'] }[inner] || ['hang'];
  if (inner === 'two') { const half = Math.ceil(n / 2); return Array.from({ length: n }, (_, i) => { const k = i < half ? i : n - 1 - i; return ['hang', 'drawers', 'lit'][k % 3]; }); }
  return Array.from({ length: n }, (_, i) => pat[i % pat.length]);
}
function sectionZones(type, lit) {
  switch (type) {
    case 'hang': return { split: '1:5', zones: [{ kind: 'shelves', n: 1 }, { kind: 'rail', lit }] };
    case 'hang2': return { split: '1', zones: [{ kind: 'rail2', lit }] };
    case 'shelves': return { split: '1', zones: [{ kind: 'shelves', n: 5 }] };
    case 'lit': return { split: '1', zones: [{ kind: 'shelves', n: 5, lit: true }] };
    case 'drawers': return { split: '3:1', zones: [{ kind: 'rail', lit }, { kind: 'drawers', ratio: '1:1:1', type: 'C', depth: 0.45, face: 'inset', gap: 0.002, ft: 0.018, bt: 0.005, outset: 0, brand: 'Blum', layout: 'v' }] };
    case 'glass': return { split: '1', zones: [{ kind: 'shelves', n: 5, lit: true, glass: true }] };
    default: return { split: '1', zones: [{ kind: 'empty' }] };
  }
}
function wardrobeRun(c, W, startIdx, place) {
  const doorsN = Math.max(1, Math.round(W / 0.5)); const mods = []; let left = doorsN;
  while (left > 0) { const d = left >= 2 ? 2 : 1; mods.push(d); left -= d; }
  const plan = sectionPlan(mods.length, c.inner); let x = 0; const H = c.H - 0.02; const out = [];
  mods.forEach((d, i) => {
    const idx = startIdx + i; const type = c.sections[idx] || plan[i]; const w = W * d / doorsN; const z = sectionZones(type, c.lit);
    const mid = mods.length > 2 ? Math.floor(mods.length / 2) : -1;
    let kinds = Array(d).fill('plain');
    if (c.doors === 'mirrorMid' && (i === mid || (mods.length <= 2 && i === mods.length - 1))) kinds = Array(d).fill('mirror');
    if (c.doors === 'glassMid' && (i === mid || (mods.length <= 2 && i === 0))) kinds = Array(d).fill('glass');
    if (c.doors === 'glassSide' && i === 0) kinds = Array(d).fill('glass');
    if (type === 'glass') kinds = Array(d).fill('glass');
    const g = box({ name: 'بەشی کەنتۆر ' + (idx + 1), w, h: H - 0.08, d: c.D, base: 'plinth', baseH: 0.08, back: 'hdf', top: 'full', dir: 'v', ...z, fullDoors: type === 'open' ? 0 : d, doorKinds: kinds, carcass: c.body, front: c.front, handle: c.handle, door: c.door });
    g.userData.ezIdx = idx; place(g, x, w); x += w; out.push(g);
  });
  return out;
}
function buildWardrobe(c) {
  const W = c.W, D = c.D, H = c.H; const L = c.shape === 'line' ? 2.6 : Math.max(2.6, c.W2 + D + 0.6);
  room(Math.max(W + 0.6, 2.4), L, H, { right: c.shape !== 'line' && c.mirror, forceRight: c.shape !== 'line' && c.mirror, left: c.shape === 'line' || !c.mirror });
  const off = c.shape === 'line' ? 0.3 : 0;
  // wing A along the back wall
  const shiftA = c.shape === 'line' ? 0 : (c.mirror ? 0 : D);
  const WA = c.shape === 'line' ? W : W - D;
  const gA = wardrobeRun(c, WA, 0, (g, x, w) => put(g, off + shiftA + (c.mirror && c.shape === 'line' ? WA - x - w : x), 0));
  if (c.shape !== 'line') {
    // wing B along a side wall
    const nA = gA.length;
    wardrobeRun(c, c.W2, nA, (g, x, w) => {
      if (!c.mirror) put(g, 0, D + x + w, Math.PI / 2); else put(g, W, D + x, -Math.PI / 2);
    });
    // corner block (filled, or an angled door)
    const cx = c.mirror ? W - D : 0;
    if (c.shape === 'angled') {
      const f = slab(D * 1.41, c.H - 0.1, 0.018, 0, 0.08, 0, c.front, 'دەرگای لار'); f.position.set(c.mirror ? W : 0, 0, D); f.rotation.y = c.mirror ? Math.PI * 0.75 : Math.PI / 4; f.updateMatrix(); mark(f);
      mark(slab(D, c.H - 0.02, D, cx, 0, 0, c.body, 'گۆشە'));
    } else mark(slab(D, c.H - 0.02, D, cx, 0, 0, c.front, 'گۆشەی کەنتۆر'));
  }
  label(m2(W), off + W / 2, 0.02, D + 0.05); label(m2(H), off + W + 0.05, H / 2, D);
  if (c.shape !== 'line') label(m2(c.W2), c.mirror ? W + 0.05 : -0.05, 0.02, D + c.W2 / 2);
}

// ---------- kitchen ----------
function buildKitchen(c) {
  const gloss = c.fronts === 'gloss'; const col = gloss && !c.color.startsWith('g') ? ({ white: 'gwhite', cream: 'gcream', beige: 'gbeige', gray: 'ggray', black: 'gblack' }[c.color] || c.color) : c.color;
  const layout = c.shape; const A = c.A, B = c.B, C = c.C;
  generateKitchen({ layout, A, B, C, wallCabs: c.uppers !== 'none', upper: c.uppers === 'ceiling' || c.rows === 'two', tall: c.tall, room: false, door: gloss ? 'flat' : c.door, color: col, handle: c.handle, top: c.top, splash: c.splash ? 'tile' : null });
  room(A, Math.max(layout === 'I' ? 3.2 : B, layout === 'U' ? C : 0) + 0.6, c.H, { right: layout === 'U', forceRight: layout === 'U' });
  const cabs = allCabs(); cabs.forEach(o => o.userData.easy = true);
  // upper style
  const walls = cabs.filter(o => modByKind(o.userData.dyn.p.kind)?.cls === 'wall');
  if (c.uppers === 'stagger') walls.forEach((o, i) => { if (i % 2) { o.position.y += 0.12; o.updateMatrix(); } });
  if (c.upperColor) walls.concat(cabs.filter(o => modByKind(o.userData.dyn.p.kind)?.cls === 'upper')).forEach(o => { o.userData.dyn.p.color = c.upperColor; regen(o); });
  if (!c.dw) cabs.filter(o => o.userData.dyn.p.kind === 'dw').forEach(o => { o.userData.dyn.p.kind = 'base1'; regen(o); });
  if (!c.hood) cabs.filter(o => o.userData.dyn.p.kind === 'hood').forEach(o => { o.userData.dyn.p.kind = 'wall1'; regen(o); });
  if (c.body && c.body !== col) cabs.forEach(o => { o.userData.dyn.p.carcass = c.body; regen(o); });
  if (c.window === 'sink') {
    const sink = cabs.find(o => o.userData.dyn.p.kind === 'sink' && (o.userData.dyn.p.wall || 'A') === 'A');
    if (sink) {
      const sx = sink.position.x, sw = sink.userData.dyn.p.w;
      cabs.filter(o => ['wallglass', 'wall1', 'wall2', 'upper'].includes(o.userData.dyn.p.kind) && (o.userData.dyn.p.wall || 'A') === 'A' && Math.abs(o.position.x - sx) < 0.05).forEach(o => V.world.remove(o));
      windowOn(sx + 0.05, Math.max(0.6, sw - 0.1), 1.05, 1.1);
    }
  }
  label(m2(A), A / 2, 0.02, K.topD + 0.1); if (layout !== 'I') label(m2(B), -0.05, 0.02, B / 2); if (layout === 'U') label(m2(C), A + 0.05, 0.02, C / 2);
  label(m2(c.H), A + 0.05, c.H / 2, 0.1);
}

// ---------- rooms ----------
const night = (c, name) => box({ name: name || 'مێزی تەنیشت جێگا', w: 0.45, h: 0.45, d: 0.4, base: 'legs', baseH: 0.12, zones: [{ kind: 'drawers', ratio: '1:1', type: 'C', depth: 0.35, face: 'overlay', gap: 0.002, ft: 0.018, bt: 0.005, outset: 0, brand: 'Blum', layout: 'v' }], carcass: c.body, front: c.front, handle: c.handle });
function simpleWardrobe(c, W, H) { return box({ name: 'کەنتۆر', w: W, h: H - 0.1, d: 0.6, base: 'plinth', baseH: 0.08, dir: 'h', split: W > 1.2 ? '1:1:1' : '1:1', zones: W > 1.2 ? [{ kind: 'rail' }, { kind: 'shelves', n: 5 }, { kind: 'rail2' }] : [{ kind: 'rail' }, { kind: 'shelves', n: 5 }], fullDoors: Math.max(2, Math.round(W / 0.5)), carcass: c.body, front: c.front, handle: c.handle }); }
function headPanel(c, W, x, style) {
  if (style === 'none') return;
  mark(slab(W, 1.3, 0.03, x, 0.3, 0.001, style === 'stars' ? c.front : (c.frame || 'oak'), 'پانێڵی سەری جێگا'));
  if (style === 'stars') for (let i = 0; i < 9; i++) mark(slab(0.05, 0.05, 0.01, x + 0.15 + (i * 0.37) % (W - 0.3), 1.8 + ((i * 53) % 40) / 100, 0.002, 'led', 'ئەستێرە'));
  else mark(slab(W - 0.2, 0.01, 0.02, x + 0.1, 1.58, 0.03, 'led', 'LED'));
}
function buildBedroom(c, kids) {
  const W = c.W, L = c.L; room(W, L, c.H, { right: true });
  const frame = c.frame || 'oak';
  if (c.bed === 'two') {
    const bw = 0.9; const gap = 0.7; const x0 = (W - (2 * bw + 0.05 + gap)) / 2;
    put(bed({ w: bw, l: 2.0, head: 0.85, frame, drawers: 1 }), x0, 0); put(bed({ w: bw, l: 2.0, head: 0.85, frame, drawers: 1 }), x0 + bw + 0.05 + gap, 0);
    headPanel(c, 2 * bw + gap + 0.6, x0 - 0.3, c.head);
    if (c.night) put(night(c), x0 + bw + 0.05 + (gap - 0.45) / 2, 0.02);
  } else {
    const bw = c.bed === 'king' ? 1.8 : c.bed === 'single' ? 0.9 : 1.6; const x0 = c.bed === 'single' ? 0.5 : (W - bw) / 2;
    put(bed({ w: bw, l: 2.0, head: c.bed === 'king' ? 1.2 : 1.0, frame, drawers: 1 }), x0, 0);
    headPanel(c, bw + (c.night ? 1.2 : 0.4), x0 - (c.night ? 0.6 : 0.2), c.head);
    if (c.night) { if (c.bed !== 'single') put(night(c), x0 - 0.52, 0.02); put(night(c), x0 + bw + 0.1, 0.02); }
  }
  const ww = Math.min(L - 1.2, kids ? 1.5 : 2.0);
  if (c.wardrobe) put(simpleWardrobe(c, ww, c.H), 0, 0.6 + ww, Math.PI / 2);
  if (c.dresser) put(box({ name: 'دۆڵابی چەکمەجە', w: 1.2, h: 0.8, d: 0.45, base: 'legs', baseH: 0.1, dir: 'h', split: '1:1', zones: [{ kind: 'drawers', ratio: '1:1:1', depth: 0.4 }, { kind: 'drawers', ratio: '1:1:1', depth: 0.4 }], carcass: c.body, front: c.front, handle: c.handle }), W, 0.8, -Math.PI / 2);
  if (c.desk) {
    const dz = L - 2.0; // desk along the right wall, top 1.2 m long
    mark(slab(0.6, 0.04, 1.2, W - 0.6, 0.72, dz, c.front, 'مێزی نووسین'));
    put(box({ name: 'چەکمەجەی مێز', w: 0.45, h: 0.62, d: 0.55, base: 'legs', baseH: 0.07, zones: [{ kind: 'drawers', ratio: '1:1:1', depth: 0.5 }], carcass: c.body, front: c.front, handle: c.handle }), W, dz + 1.2, -Math.PI / 2).position;
    mark(slab(0.6, 0.72, 0.03, W - 0.6, 0, dz, c.body, 'قاچی مێز'));
    const sh = put(box({ name: 'ڕەفی سەر مێز', w: 1.2, h: 0.35, d: 0.28, base: 'none', dir: 'h', split: '1:1:1', zones: [{ kind: 'empty' }, { kind: 'doors', n: 1 }, { kind: 'empty' }], carcass: c.body, front: c.front, handle: 'push' }), W, dz + 1.2, -Math.PI / 2);
    sh.position.y = 1.45; sh.updateMatrix();
  }
  if (c.tv) { put(box({ name: 'مێزی تیڤی', w: 1.6, h: 0.45, d: 0.42, base: 'none', dir: 'h', split: '1:1', zones: [{ kind: 'flap' }, { kind: 'drawers', ratio: '1:1', depth: 0.38 }], carcass: c.body, front: c.front, handle: 'push' }), (W - 1.6) / 2 + 1.6, L, Math.PI); mark(slab(1.3, 0.75, 0.04, (W - 1.3) / 2, 0.9, L - 0.06, 'gblack', 'تیڤی')); }
  label(m2(W), W / 2, 0.02, L + 0.05); label(m2(L), W + 0.05, 0.02, L / 2);
}
function buildEntrance(c) {
  const W = c.W; room(W, c.L, c.H, { right: true }); let x = 0;
  if (c.coat) { put(box({ name: 'دۆڵابی قەمسەڵە', w: 0.6, h: c.H - 0.1, d: 0.45, base: 'plinth', baseH: 0.08, zones: [{ kind: 'rail' }], fullDoors: 1, carcass: c.body, front: c.front, handle: c.handle }), x, 0); x += 0.6; }
  if (c.shoes) { const w = Math.min(1.2, W - x - (c.mirror ? 0.2 : 0)); const sh = put(box({ name: 'دۆڵابی پێڵاو', w, h: 0.9, d: 0.35, base: 'none', zones: [{ kind: 'flap' }, { kind: 'flap' }], split: '1:1', dir: 'v', carcass: c.body, front: c.front, handle: c.handle }), x, 0); sh.position.y = 0.15; sh.updateMatrix();
    if (c.mirror) mark(slab(Math.min(0.9, w), 1.0, 0.01, x + (w - Math.min(0.9, w)) / 2, 1.25, 0.002, 'mirror', 'ئاوێنە')); x += w; }
  if (c.bench && x < W - 0.5) { const w = Math.min(1.0, W - x); put(box({ name: 'کورسی', w, h: 0.45, d: 0.4, base: 'none', back: 'none', zones: [{ kind: 'drawers', ratio: '1', depth: 0.35 }], carcass: c.body, front: c.front, handle: c.handle }), x, 0); mark(slab(w, 0.06, 0.4, x, 0.45, 0, 'fabric', 'دۆشەک')); x += w; }
  if (c.console) put(box({ name: 'کۆنسۆڵ', w: 1.0, h: 0.8, d: 0.35, base: 'legs', baseH: 0.15, zones: [{ kind: 'drawers', ratio: '1' }], carcass: c.body, front: c.front, handle: c.handle }), W, 1.0, -Math.PI / 2);
  label(m2(W), W / 2, 0.02, c.L + 0.05);
}
function buildTV(c) {
  const W = c.W; room(W, c.L, c.H, { right: true });
  const uw = Math.min(W - 0.2, c.side === 'none' ? W - 0.4 : W - 1.4); const ux = (W - uw) / 2;
  const tu = put(box({ name: 'مێزی تیڤی', w: uw, h: 0.4, d: 0.42, base: 'none', dir: 'h', split: '1:1:1', zones: [{ kind: 'flap' }, { kind: 'drawers', ratio: '1:1', depth: 0.38 }, { kind: 'flap' }], carcass: c.body, front: c.front, handle: 'push' }), ux, 0);
  tu.position.y = 0.2; tu.updateMatrix();
  const pm = c.panel === 'marble' ? 'marble' : c.panel === 'stone' ? 'stone' : c.front;
  mark(slab(Math.min(uw, 2.2), c.H - 0.9, 0.03, (W - Math.min(uw, 2.2)) / 2, 0.75, 0.001, pm, 'پانێڵی دیوار'));
  mark(slab(Math.min(uw, 2.2) - 0.1, 0.01, 0.02, (W - Math.min(uw, 2.2)) / 2 + 0.05, c.H - 0.2, 0.035, 'led', 'LED'));
  const tvw = c.tvSize * 0.0221, tvh = tvw * 9 / 16; mark(slab(tvw, tvh, 0.04, (W - tvw) / 2, 1.1, 0.04, 'gblack', 'تیڤی'));
  if (c.side !== 'none') { const sw = (W - uw) / 2 - 0.05; [0.02, W - sw - 0.02].forEach(x => put(box({ name: 'ڕەفی تەنیشت', w: sw, h: c.H - 0.1, d: 0.35, base: 'plinth', baseH: 0.08, zones: [c.side === 'closed' ? { kind: 'doors', n: 1 } : { kind: 'shelves', n: 5, lit: true }], fullDoors: 0, carcass: c.body, front: c.front, handle: 'push' }), x, 0)); }
  if (c.uppers) { const up = put(box({ name: 'دۆڵابی سەرەوە', w: uw, h: 0.4, d: 0.35, base: 'none', dir: 'h', split: '1:1:1', zones: [{ kind: 'flap' }, { kind: 'flap' }, { kind: 'flap' }], carcass: c.body, front: c.front, handle: 'push' }), ux, 0); up.position.y = c.H - 0.45; up.updateMatrix(); }
  label(m2(W), W / 2, 0.02, 0.5); label(c.tvSize + '"', W / 2, 1.1 + tvh + 0.08, 0.05);
}
function buildOffice(c) {
  const W = c.W; room(W, c.L, c.H, { right: true });
  if (c.bookcase) put(box({ name: 'ڕەفی کتێب', w: Math.min(W - 0.4, 2.4), h: c.H - 0.1, d: 0.35, base: 'plinth', baseH: 0.08, dir: 'h', split: '1:1:1', zones: [{ kind: 'shelves', n: 5, lit: true }, { kind: 'shelves', n: 5, lit: true }, { kind: 'shelves', n: 5, lit: true }], carcass: c.body, front: c.front, handle: c.handle }), 0.2, 0);
  if (c.desk) { mark(slab(1.6, 0.04, 0.75, (W - 1.6) / 2, 0.72, 1.3, c.front, 'مێزی نووسین')); put(box({ name: 'چەکمەجەی مێز', w: 0.45, h: 0.6, d: 0.6, base: 'legs', baseH: 0.08, zones: [{ kind: 'drawers', ratio: '1:1:2', type: 'L', depth: 0.5 }], carcass: c.body, front: c.front, handle: c.handle }), (W - 1.6) / 2 + 1.15, 1.35); mark(slab(0.04, 0.72, 0.7, (W - 1.6) / 2, 0, 1.32, c.body, 'قاچی مێز')); }
  if (c.files) put(box({ name: 'دۆڵابی فایل', w: 0.9, h: 0.75, d: 0.45, base: 'plinth', dir: 'h', split: '1:1', zones: [{ kind: 'drawers', ratio: '1:1:2', type: 'L', depth: 0.4 }, { kind: 'doors', n: 1 }], carcass: c.body, front: c.front, handle: c.handle }), W, 0.6, -Math.PI / 2);
  label(m2(W), W / 2, 0.02, c.L + 0.05);
}
function buildLibrary(c) {
  const W = c.W; room(W, c.L, c.H, { right: true }); const n = Math.max(1, Math.min(6, c.cases)); const w = Math.min(0.9, (W - 0.2) / n); const x0 = (W - n * w) / 2;
  for (let i = 0; i < n; i++) put(box({ name: 'ڕەفی کتێب ' + (i + 1), w, h: c.H - 0.1, d: 0.35, base: 'plinth', baseH: 0.08, split: c.doors === 'low' ? '4:1' : '1', zones: c.doors === 'low' ? [{ kind: 'shelves', n: 4, lit: c.lit }, { kind: 'doors', n: w > 0.6 ? 2 : 1 }] : [{ kind: 'shelves', n: 5, lit: c.lit }], carcass: c.body, front: c.front, handle: c.handle }), x0 + i * w, 0);
  label(m2(W), W / 2, 0.02, 0.5);
}

export function buildEasy(cat, cfg) {
  clearEasy(); EZ.cat = cat; EZ.cfg = cfg;
  if (cat === 'wardrobe') buildWardrobe(cfg);
  else if (cat === 'kitchen') buildKitchen(cfg);
  else if (cat === 'bedroom') buildBedroom(cfg, false);
  else if (cat === 'kids') buildBedroom(cfg, true);
  else if (cat === 'entrance') buildEntrance(cfg);
  else if (cat === 'tv') buildTV(cfg);
  else if (cat === 'office') buildOffice(cfg);
  else if (cat === 'library') buildLibrary(cfg);
  V.dirty = true;
}
// doors off/on to see inside
export function showInside(on) { V.world.traverse(o => { const u = o.userData; if (u?.mov && (u.movKind === 'door' || u.movKind === 'flap')) o.visible = !on; }); V.dirty = true; }
export function easyBounds() { const b = new THREE.Box3(); V.world.children.forEach(o => { if (o.userData?.kind && !o.userData.kroom) b.expandByObject(o); }); return b; }
