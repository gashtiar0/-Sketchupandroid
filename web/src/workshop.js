// Workshop: board cutting diagrams (nesting on standard sheets) and a price estimate / quotation
import { boxesCutList } from './boxes.js';
import { cutList as kitchenCutList, allCabs, modByKind } from './kitchen.js';

export const SHEET_SIZES = [[2440, 1220], [2800, 2070], [2750, 1830], [3050, 1220]];
export const DEF_PRICES = {
  cur: 'IQD', sheet: 45000, hdf: 12000, edge: 500, edge4: 750, runner: 15000, tandem: 45000, under: 30000, hinge: 2500, handle: 3000, knob: 1500,
  leg: 1000, led: 7000, gola: 8000, rail: 6000, pin: 50, lock: 4000, flap: 35000, push: 4000, labor: 20, sw: 2440, sh: 1220, kerf: 4, rotate: true, customer: '', notes: '',
};
export const PRICE_LABELS = [
  ['sheet', 'پەڕەی تەختەی ١٦-١٨ ملم'], ['hdf', 'پەڕەی HDF / پشت'], ['edge', 'لێوار (ئێدج) — مەتر'], ['runner', 'ڕانەری چەکمەجە (جووت)'], ['tandem', 'چەکمەجەی ئاسن (Tandembox)'], ['under', 'ڕانەری ژێرەوە (جووت)'],
  ['hinge', 'مەفصەڵ (دانە)'], ['handle', 'دەسک'], ['knob', 'دوگمە'], ['leg', 'پێی کابینە'], ['led', 'شریتی LED'], ['gola', 'گۆلا — مەتر'], ['rail', 'ڕاگری جل'], ['pin', 'بزماری ڕەف'], ['lock', 'قفڵ'], ['flap', 'میکانیزمی فلاپ'], ['push', 'Push-to-open'],
];
export function getPrices() { try { return { ...DEF_PRICES, ...JSON.parse(localStorage.getItem('sk_prices') || '{}') }; } catch (e) { return { ...DEF_PRICES }; } }
export function savePrices(p) { try { localStorage.setItem('sk_prices', JSON.stringify(p)); } catch (e) { } }
export const money = (v, cur) => Math.round(v).toLocaleString('en-US') + ' ' + (cur === 'USD' ? '$' : cur === 'IQD' ? 'د.ع' : cur);

function hwPrice(item, spec, P) {
  const s = item + ' ' + spec;
  if (/Tandembox|Rider/.test(s)) return P.tandem;
  if (/ژێرەوە|Undermount/.test(s)) return P.under;
  if (/ڕانەر/.test(s)) return P.runner;
  if (/مەفصەڵ/.test(s)) return P.hinge;
  if (/دوگمە/.test(s)) return P.knob;
  if (/دەسک/.test(s)) return P.handle;
  if (/پێی/.test(s)) return P.leg;
  if (/گۆلا/.test(s)) return P.gola * ((parseFloat(spec) || 600) / 1000);
  if (/ڕاگری جل/.test(s)) return P.rail;
  if (/بزمار/.test(s)) return P.pin;
  if (/قفڵ/.test(s)) return P.lock;
  if (/فلاپ|Aventos/.test(s)) return P.flap;
  if (/Push/.test(s)) return P.push;
  if (/LED/.test(s)) return P.led;
  return 0;
}
const edgeLen = r => (r.edge === '٤ لا' ? 2 * (r.l + r.wd) : r.edge === 'پێشەوە' ? r.l : 0) / 1000 * r.n;

// ---------- nesting (MaxRects, best short side fit) ----------
function packSheets(parts, W, H, kerf, rotate) {
  const sheets = []; const items = parts.slice().sort((a, b) => Math.max(b.l, b.w) - Math.max(a.l, a.w) || b.l * b.w - a.l * a.w);
  const newSheet = () => { const s = { free: [{ x: 0, y: 0, w: W, h: H }], placed: [] }; sheets.push(s); return s; };
  const fits = (f, w, h) => w <= f.w && h <= f.h;
  for (const it of items) {
    const L = it.l + kerf, Wd = it.w + kerf; let best = null;
    for (const s of sheets) for (const f of s.free) for (const [w, h, rot] of rotate ? [[L, Wd, false], [Wd, L, true]] : [[L, Wd, false]]) {
      if (!fits(f, w, h)) continue; const sc = Math.min(f.w - w, f.h - h);
      if (!best || sc < best.sc) best = { s, f, w, h, rot, sc };
    }
    if (!best) {
      if ((it.l > W || it.w > H) && (!rotate || it.l > H || it.w > W)) { it.oversize = true; continue; }
      const s = newSheet(); const f = s.free[0]; const r = (rotate && !fits(f, L, Wd)) ? [Wd, L, true] : [L, Wd, false]; best = { s, f, w: r[0], h: r[1], rot: r[2] };
    }
    const { s, w, h } = best; const x = best.f.x, y = best.f.y; s.placed.push({ ...it, x, y, pw: w - kerf, ph: h - kerf, rot: best.rot });
    // split every free rect that overlaps the placed one (MaxRects)
    const nf = [];
    for (const f of s.free) {
      if (x >= f.x + f.w || x + w <= f.x || y >= f.y + f.h || y + h <= f.y) { nf.push(f); continue; }
      if (x > f.x) nf.push({ x: f.x, y: f.y, w: x - f.x, h: f.h });
      if (x + w < f.x + f.w) nf.push({ x: x + w, y: f.y, w: f.x + f.w - x - w, h: f.h });
      if (y > f.y) nf.push({ x: f.x, y: f.y, w: f.w, h: y - f.y });
      if (y + h < f.y + f.h) nf.push({ x: f.x, y: y + h, w: f.w, h: f.y + f.h - y - h });
    }
    s.free = nf.filter((a, i) => !nf.some((b, j) => j !== i && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (j < i || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h)));
  }
  return sheets;
}
// kitchen cabinets (from the kitchen designer): their parts plus an estimate of the hardware
function kitchenParts() {
  const cabs = allCabs(); if (!cabs.length) return { rows: [], hw: [] };
  let rows = []; try { rows = kitchenCutList().filter(r => r.l > 0 && r.wd > 0 && r.th > 0).map(r => ({ ...r, edge: /دەرگا|ڕوو|چەکمەجە/.test(r.part) ? '٤ لا' : /لا|بنکە|سەرەوە|ڕەف/.test(r.part) ? 'پێشەوە' : '' })); } catch (e) { rows = []; }
  const D = { base1: 1, base2: 2, sink: 2, corner: 1, wall1: 1, wall2: 2, wallglass: 1, upper: 2, fridge: 2, pantry: 2, oven: 1 }, R = { drawers3: 3, drawers4: 4, stove: 1, oven: 1 };
  let doors = 0, drawers = 0, legs = 0;
  cabs.forEach(c => { const k = c.userData.dyn.p.kind; doors += D[k] || 0; drawers += R[k] || 0; const cls = modByKind(k)?.cls; if (cls === 'base' || cls === 'tall') legs += 4; });
  const hw = [];
  if (doors) hw.push({ item: 'مەفصەڵ (هینج)', spec: '110°', n: doors * 2 }, { item: 'دەسک', spec: '160 mm', n: doors });
  if (drawers) hw.push({ item: 'ڕانەری تەواو (Ball bearing)', spec: '500 mm', n: drawers }, { item: 'دەسک', spec: '160 mm', n: drawers });
  if (legs) hw.push({ item: 'پێی کابینە', spec: '100 mm', n: legs });
  return { rows, hw };
}
export function nesting(P = getPrices()) {
  const bx = boxesCutList(); const kp = kitchenParts(); const rows = bx.rows.concat(kp.rows); const hw = bx.hw.slice();
  kp.hw.forEach(x => { const e = hw.find(y => y.item === x.item && y.spec === x.spec); if (e) e.n += x.n; else hw.push({ ...x }); });
  const groups = {};
  rows.forEach(r => { if (!r.l || !r.wd) return; const key = r.mat + '|' + r.th; (groups[key] ||= []); for (let i = 0; i < r.n; i++) groups[key].push({ name: r.part, cab: r.no, l: r.l, w: r.wd, th: r.th, mat: r.mat }); });
  const out = [];
  for (const [key, parts] of Object.entries(groups)) {
    const [mat, th] = key.split('|');
    // a part longer than the chosen board (a wardrobe side to the ceiling) needs a bigger standard board
    const fitsIn = (W, H) => parts.every(p => (p.l <= W && p.w <= H) || (P.rotate && p.l <= H && p.w <= W));
    let sw = P.sw, sh = P.sh;
    if (!fitsIn(sw, sh)) { const big = [[sw, sh], ...SHEET_SIZES].sort((a, b) => a[0] * a[1] - b[0] * b[1]).find(([W, H]) => fitsIn(W, H) || fitsIn(H, W)); if (big) { [sw, sh] = fitsIn(big[0], big[1]) ? big : [big[1], big[0]]; } }
    parts.forEach(p => delete p.oversize);
    const sheets = packSheets(parts, sw, sh, P.kerf, P.rotate);
    const over = parts.filter(p => p.oversize); over.forEach(p => sheets.push({ placed: [{ ...p, x: 0, y: 0, pw: Math.min(p.l, sw), ph: Math.min(p.w, sh), rot: false }], free: [] }));
    const used = parts.reduce((a, p) => a + p.l * p.w, 0); const eff = sheets.length ? used / (sheets.length * sw * sh) : 0;
    out.push({ mat, th: +th, sheets, parts: parts.length, eff, over, sw, sh });
  }
  return { groups: out, rows, hw };
}
export function estimate(P = getPrices()) {
  const n = nesting(P); const lines = [];
  n.groups.forEach(g => { const thin = g.th <= 6; const k = (g.sw * g.sh) / (P.sw * P.sh); lines.push({ kind: 'sheet', name: `پەڕەی ${g.mat} — ${g.th} ملم (${g.sw}×${g.sh})`, qty: g.sheets.length, unit: (thin ? P.hdf : P.sheet) * (k > 1.05 ? k : 1) }); });
  const edge = n.rows.reduce((a, r) => a + edgeLen(r), 0);
  if (edge) lines.push({ kind: 'edge', name: 'لێوار (ئێدج) — مەتر', qty: Math.ceil(edge * 1.1), unit: P.edge });
  n.hw.forEach(x => lines.push({ kind: 'hw', name: x.item + (x.spec ? ' — ' + x.spec : ''), qty: x.n, unit: hwPrice(x.item, x.spec, P) }));
  const materials = lines.reduce((a, l) => a + l.qty * l.unit, 0); const labor = materials * (P.labor || 0) / 100;
  return { ...n, lines, edge, materials, labor, total: materials + labor, P };
}

// ---------- drawing (pages for PDF, A4 landscape) ----------
const PW = 297, PH = 210, S = 5; // mm, px per mm
const PAL = ['#ffd6a5', '#caffbf', '#9bf6ff', '#bdb2ff', '#ffc6ff', '#fdffb6', '#a0c4ff', '#ffadad'];
function page(title, sub) {
  const c = document.createElement('canvas'); c.width = PW * S; c.height = PH * S; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#1e293b'; g.fillRect(0, 0, c.width, 70);
  g.fillStyle = '#fff'; g.font = 'bold 30px "Noto Sans Arabic", sans-serif'; g.textAlign = 'right'; g.direction = 'rtl'; g.fillText(title, c.width - 30, 45);
  g.font = '20px "Noto Sans Arabic", sans-serif'; g.textAlign = 'left'; g.direction = 'ltr'; g.fillText(sub || '', 30, 45);
  return { c, g };
}
export function cutDiagramPages(P = getPrices(), title = 'Skechup') {
  const n = nesting(P); const pages = []; let k = 0;
  n.groups.forEach(gr => gr.sheets.forEach((sh, si) => {
    const SW = gr.sw || P.sw, SH = gr.sh || P.sh;
    const { c, g } = page(`نەخشەی بڕین — ${gr.mat} ${gr.th} ملم — پەڕەی ${si + 1}/${gr.sheets.length}`, `${title}   ${SW}×${SH} mm   kerf ${P.kerf}`);
    const mx = 40, my = 100, aw = c.width - 2 * mx, ah = c.height - my - 70; const sc = Math.min(aw / SW, ah / SH);
    g.fillStyle = '#e9eef5'; g.fillRect(mx, my, SW * sc, SH * sc); g.strokeStyle = '#334'; g.lineWidth = 2; g.strokeRect(mx, my, SW * sc, SH * sc);
    let used = 0;
    sh.placed.forEach((p, i) => {
      const x = mx + p.x * sc, y = my + p.y * sc, w = p.pw * sc, h = p.ph * sc; used += p.l * p.w;
      g.fillStyle = PAL[(p.cab - 1 + PAL.length) % PAL.length]; g.fillRect(x, y, w, h); g.strokeStyle = '#334'; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.direction = 'rtl';
      const fs = Math.max(10, Math.min(20, Math.min(w, h) / 4)); g.font = `bold ${fs}px "Noto Sans Arabic", sans-serif`;
      if (w > 40 && h > 24) { g.fillText(`${p.name} (${p.cab})`, x + w / 2, y + h / 2 - fs * 0.2, w - 6); g.font = `${fs * 0.85}px sans-serif`; g.direction = 'ltr'; g.fillText(`${p.l}×${p.w}`, x + w / 2, y + h / 2 + fs, w - 6); }
    });
    const eff = used / (SW * SH) * 100;
    g.fillStyle = '#334'; g.font = '20px "Noto Sans Arabic", sans-serif'; g.textAlign = 'right'; g.direction = 'rtl';
    g.fillText(`${sh.placed.length} پارچە — بەکارهێنان ${eff.toFixed(1)}٪ — ژمارەی ناو کەوانە = ژمارەی کابینە`, c.width - 40, c.height - 30);
    pages.push(c); k++;
  }));
  return { pages, pw: PW, ph: PH, groups: n.groups };
}
export function quotePages(P = getPrices(), title = 'Skechup') {
  const E = estimate(P); const pages = []; const rowsPer = 16; const chunks = [];
  for (let i = 0; i < E.lines.length; i += rowsPer) chunks.push(E.lines.slice(i, i + rowsPer)); if (!chunks.length) chunks.push([]);
  chunks.forEach((ch, ci) => {
    const { c, g } = page('نرخنامە — ' + title, new Date().toLocaleDateString('en-GB') + (P.customer ? '   ' : '')); const W = c.width;
    g.textAlign = 'right'; g.direction = 'rtl'; g.fillStyle = '#111'; g.font = '22px "Noto Sans Arabic", sans-serif';
    if (P.customer) g.fillText('کڕیار: ' + P.customer, W - 40, 105);
    const cols = [[W - 40, 'کەلوپەل'], [560, 'ژمارە'], [400, 'نرخی دانە'], [180, 'کۆ']]; let y = 145;
    g.fillStyle = '#eef2f8'; g.fillRect(30, y - 28, W - 60, 40); g.fillStyle = '#111'; g.font = 'bold 20px "Noto Sans Arabic", sans-serif'; cols.forEach(([x, t]) => g.fillText(t, x, y));
    g.font = '18px "Noto Sans Arabic", sans-serif';
    ch.forEach(l => { y += 34; g.fillText(l.name, cols[0][0], y, 640); g.fillText(String(l.qty), cols[1][0], y); g.fillText(money(l.unit, P.cur), cols[2][0], y); g.fillText(money(l.qty * l.unit, P.cur), cols[3][0], y); g.strokeStyle = '#e2e8f0'; g.beginPath(); g.moveTo(30, y + 10); g.lineTo(W - 30, y + 10); g.stroke(); });
    if (ci === chunks.length - 1) {
      y = Math.max(y + 60, c.height - 190); g.font = 'bold 22px "Noto Sans Arabic", sans-serif';
      g.fillText('کۆی کەرەستە: ' + money(E.materials, P.cur), W - 40, y); g.fillText(`دەستکرد (${P.labor}٪): ` + money(E.labor, P.cur), W - 40, y + 36);
      g.fillStyle = '#1d4ed8'; g.font = 'bold 30px "Noto Sans Arabic", sans-serif'; g.fillText('کۆی گشتی: ' + money(E.total, P.cur), W - 40, y + 82);
      if (P.notes) { g.fillStyle = '#444'; g.font = '18px "Noto Sans Arabic", sans-serif'; g.textAlign = 'left'; g.direction = 'rtl'; g.fillText(P.notes, 40, y, 600); }
    }
    pages.push(c);
  });
  return { pages, pw: PW, ph: PH, E };
}
export function quoteCSV(P = getPrices()) {
  const E = estimate(P); const esc = c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const L = [['کەلوپەل', 'ژمارە', 'نرخی دانە', 'کۆ'].map(esc).join(',')];
  E.lines.forEach(l => L.push([l.name, l.qty, Math.round(l.unit), Math.round(l.qty * l.unit)].map(esc).join(',')));
  L.push(''); L.push([esc('کۆی کەرەستە'), '', '', Math.round(E.materials)].join(',')); L.push([esc('دەستکرد'), '', '', Math.round(E.labor)].join(',')); L.push([esc('کۆی گشتی'), '', '', Math.round(E.total)].join(','));
  return '\ufeff' + L.join('\n');
}
