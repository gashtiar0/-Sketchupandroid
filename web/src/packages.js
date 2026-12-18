// Professional packages: furniture catalogue (render + views + parts list + price) and architect presentation board
import * as THREE from 'three';
import { jsPDF } from 'jspdf';
import { V, applyStyle } from './viewer.js';
import { DOC, fmt } from './doc.js';
import { matById } from './materials.js';
import { faceArea, solidBounds } from './model.js';
import { realisticRender } from './render.js';
import { withCleanScene, renderView, pickScale, proj, dimLine, buildSheets } from './layout.js';

const loadImg = url => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = url; });
const cm = x => (x * 100).toFixed(1).replace(/\.0$/, '');
function rtlText(g, txt, x, y, font, color = '#000', align = 'right') { g.font = font; g.fillStyle = color; g.direction = 'rtl'; g.textAlign = align; g.fillText(txt, x, y); }
function table(g, x, y, w, cols, rows, sc, head = true) {
  const rh = 22 * sc; let yy = y;
  const draw = (vals, isHead, i) => { g.fillStyle = isHead ? '#16212e' : (i % 2 ? '#f3f6fa' : '#fff'); g.fillRect(x, yy, w, rh); let xx = x + w; vals.forEach((v, j) => { const cw = w * cols[j][1]; rtlText(g, String(v ?? ''), xx - 6 * sc, yy + rh * 0.68, `${isHead ? 'bold ' : ''}${11 * sc}px sans-serif`, isHead ? '#fff' : '#111'); xx -= cw; g.strokeStyle = '#d5dbe3'; g.lineWidth = 1; g.strokeRect(xx, yy, cw, rh); }); yy += rh; };
  if (head) draw(cols.map(c => c[0]), true, 0);
  rows.forEach((r, i) => draw(r, false, i));
  return yy;
}

// ---------- parts list of a furniture object (every solid = one part) ----------
export function partsList(top) {
  top.updateMatrixWorld(true); const map = new Map();
  top.traverse(o => {
    if (o.userData?.kind !== 'solid') return; const s = o.userData.solid; if (!s.faces.length) return;
    const b = solidBounds(s); const sc = o.getWorldScale(new THREE.Vector3()); const sz = b.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(Math.abs(sc.x), Math.abs(sc.y), Math.abs(sc.z)));
    const d = [sz.x, sz.y, sz.z].map(v => Math.round(v * 1000)).sort((a, b) => b - a);
    const counts = {}; s.faces.forEach(f => { const a = faceArea(s, f); counts[f.m || 'default'] = (counts[f.m || 'default'] || 0) + a; });
    const mat = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    const mname = mat && mat !== 'default' ? (matById(mat)?.name || mat) : 'بنەڕەت';
    const name = o.userData.name || (d[2] <= 30 ? 'تەختە' : 'پارچە');
    const key = d.join('x') + '|' + mname;
    if (!map.has(key)) map.set(key, { name, L: d[0], W: d[1], T: d[2], mat: mname, n: 0, area: (sz.x * sz.y + sz.y * sz.z + sz.x * sz.z) * 2 });
    map.get(key).n++;
  });
  return [...map.values()].sort((a, b) => b.L * b.W - a.L * a.W);
}
export function partsCSV(products) {
  const rows = [['بەرهەم', 'پارچە', 'درێژی mm', 'پانی mm', 'ئەستووری mm', 'ژمارە', 'ماتریاڵ']];
  products.forEach(p => partsList(p).forEach(r => rows.push([p.userData.name || 'بەرهەم', r.name, r.L, r.W, r.T, r.n, r.mat])));
  return '\ufeff' + rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\r\n');
}

// ---------- furniture catalogue (A4 portrait page per product) ----------
export async function furnitureCatalog(products, info = {}, onStep) {
  const dpi = 150, pxmm = dpi / 25.4; const W = Math.round(210 * pxmm), H = Math.round(297 * pxmm); const sc = dpi / 150; const m = 12 * pxmm;
  const pages = [];
  const p0 = V.persp.position.clone(), t0 = V.controls.target.clone();
  for (let pi = 0; pi < products.length; pi++) {
    const prod = products[pi]; onStep?.(pi + 1, products.length);
    const hidden = []; V.world.children.forEach(o => { if (o !== prod && o.visible) { o.visible = false; hidden.push(o); } });
    const box = new THREE.Box3().setFromObject(prod); const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3()); const r = sz.length() / 2;
    // hero camera (3/4 view)
    const dir = new THREE.Vector3(0.75, 0.5, 1.0).normalize().applyQuaternion(prod.getWorldQuaternion(new THREE.Quaternion()));
    const dist = r / Math.sin(THREE.MathUtils.degToRad(V.persp.fov / 2)) * 0.95;
    V.persp.position.copy(c).addScaledVector(dir, dist); V.controls.target.copy(c); V.controls.update();
    const hero = await loadImg(await realisticRender({ preset: 'studio', width: 1400, aspect: 4 / 3 }));
    const views = withCleanScene(() => ['front', 'right', 'top'].map(k => { const vw = Math.round((W - 2 * m - 20 * sc) / 3), vh = Math.round(vw * 0.85); const den = pickScale(box, [k], vw, vh, pxmm); const { canvas, cam } = renderView(k, vw, vh, box, den, pxmm, 'hidden'); return { k, canvas, cam, vw, vh, den }; }));
    hidden.forEach(o => o.visible = true);
    const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    // header band
    g.fillStyle = info.color || '#16212e'; g.fillRect(0, 0, W, 34 * pxmm);
    rtlText(g, info.company || 'وەرشەی مۆبیلیات', W - m, 15 * pxmm, `bold ${24 * sc}px sans-serif`, '#fff');
    rtlText(g, [info.phone, info.address].filter(Boolean).join('  •  '), W - m, 25 * pxmm, `${13 * sc}px sans-serif`, '#ffd7a8');
    if (info.logo) { try { const lg = await loadImg(info.logo); const lh = 24 * pxmm, lw = lh * lg.width / lg.height; g.drawImage(lg, m, 5 * pxmm, Math.min(lw, 60 * pxmm), lh); } catch (e) { } }
    // title
    let y = 34 * pxmm + 14 * pxmm;
    rtlText(g, prod.userData.name || 'بەرهەم', W - m, y, `bold ${22 * sc}px sans-serif`);
    if (info.code) rtlText(g, (info.codePrefix || 'کۆد: ') + (info.code + '-' + String(pi + 1).padStart(2, '0')), m, y, `${12 * sc}px sans-serif`, '#666', 'left');
    y += 6 * pxmm;
    // hero image
    const hw = W - 2 * m, hh = hw * 3 / 4 * 0.78; const crop = hero.height * 0.78;
    g.drawImage(hero, 0, (hero.height - crop) / 2, hero.width, crop, m, y, hw, hh); g.strokeStyle = '#e3e8ee'; g.lineWidth = 2; g.strokeRect(m, y, hw, hh);
    y += hh + 8 * pxmm;
    // three views with dimensions
    const titles = { front: 'ڕووی پێشەوە', right: 'لای ڕاست', top: 'سەرەوە' };
    views.forEach((v, i) => {
      const x = W - m - (i + 1) * v.vw - i * 10 * sc; g.drawImage(v.canvas, x, y);
      const P = p => { const q = proj(p, v.cam, v.vw, v.vh); return [x + q[0], y + q[1]]; };
      const b0 = box.min, b1 = box.max;
      if (v.k === 'front') { dimLine(g, P(new THREE.Vector3(b0.x, b0.y, b1.z)), P(new THREE.Vector3(b1.x, b0.y, b1.z)), 16 * sc, cm(sz.x), sc * 0.85); dimLine(g, P(new THREE.Vector3(b1.x, b0.y, b1.z)), P(new THREE.Vector3(b1.x, b1.y, b1.z)), 16 * sc, cm(sz.y), sc * 0.85); }
      if (v.k === 'right') dimLine(g, P(new THREE.Vector3(b1.x, b0.y, b1.z)), P(new THREE.Vector3(b1.x, b0.y, b0.z)), 16 * sc, cm(sz.z), sc * 0.85);
      if (v.k === 'top') { dimLine(g, P(new THREE.Vector3(b0.x, b1.y, b1.z)), P(new THREE.Vector3(b1.x, b1.y, b1.z)), 16 * sc, cm(sz.x), sc * 0.85); }
      rtlText(g, titles[v.k], x + v.vw / 2, y + v.vh + 14 * sc, `bold ${12 * sc}px sans-serif`, '#333', 'center');
    });
    y += views[0].vh + 26 * sc;
    // info table
    const mats = new Set(); prod.traverse(o => { if (o.userData?.kind === 'solid') o.userData.solid.faces.forEach(f => f.m && mats.add(matById(f.m)?.name || f.m)); });
    const price = info.prices?.[pi] ?? info.price;
    const rows = [['پێوانە (پانی × قووڵی × بەرزی)', `${cm(sz.x)} × ${cm(sz.z)} × ${cm(sz.y)} سم`], ['ماتریاڵەکان', [...mats].join('، ') || '—']];
    if (price) rows.push(['نرخ', price + ' ' + (info.currency || 'دینار')]);
    if (info.notes) rows.push(['تێبینی', info.notes]);
    y = table(g, m, y, W - 2 * m, [['زانیاری', 0.35], ['', 0.65]], rows, sc, false) + 10 * sc;
    // parts list (first rows)
    const parts = partsList(prod);
    rtlText(g, 'پارچەکان (بۆ دروستکردن) — mm', W - m, y + 12 * sc, `bold ${13 * sc}px sans-serif`, '#1e4fbf'); y += 20 * sc;
    const maxRows = Math.max(0, Math.floor((H - m - 18 * sc - y) / (22 * sc)) - 1);
    table(g, m, y, W - 2 * m, [['پارچە', 0.3], ['درێژی', 0.13], ['پانی', 0.13], ['ئەستووری', 0.13], ['ژمارە', 0.1], ['ماتریاڵ', 0.21]], parts.slice(0, maxRows).map(p => [p.name, p.L, p.W, p.T, p.n, p.mat]), sc);
    if (parts.length > maxRows) rtlText(g, `+ ${parts.length - maxRows} پارچەی تر لە فایلی Excel دا`, W - m, H - m, `${11 * sc}px sans-serif`, '#666');
    g.font = `${10 * sc}px sans-serif`; g.fillStyle = '#999'; g.textAlign = 'left'; g.direction = 'ltr'; g.fillText(`Skechup  •  ${pi + 1}/${products.length}`, m, H - m / 2);
    pages.push(page);
  }
  V.persp.position.copy(p0); V.controls.target.copy(t0); V.controls.update(); V.dirty = true;
  return { pages, pw: 210, ph: 297, portrait: true };
}

// ---------- room areas ----------
export function roomAreas() {
  const rooms = [];
  V.world.traverse(o => { if (o.userData?.room) { const r = o.userData.room; rooms.push({ name: r.name, area: r.area, obj: o }); } });
  if (!rooms.length && DOC.rooms) DOC.rooms.forEach(r => rooms.push({ ...r }));
  return rooms;
}

// ---------- architect presentation board (A3 landscape) ----------
export async function architectBoard(info = {}, onStep) {
  const dpi = 120, pxmm = dpi / 25.4; const W = Math.round(420 * pxmm), H = Math.round(297 * pxmm); const sc = dpi / 150; const m = 12 * pxmm;
  const pages = []; const step = (n, t) => onStep?.(n, t);
  const header = (g, title) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#16212e'; g.fillRect(0, H - 22 * pxmm, W, 22 * pxmm);
    rtlText(g, info.project || DOC.name, W - m, H - 9 * pxmm, `bold ${22 * sc}px sans-serif`, '#fff');
    rtlText(g, [info.client && 'خاوەن: ' + info.client, info.engineer && 'ئەندازیار: ' + info.engineer, info.office].filter(Boolean).join('   |   '), m, H - 9 * pxmm, `${13 * sc}px sans-serif`, '#ffd7a8', 'left');
    if (title) rtlText(g, title, W - m, m + 8 * pxmm, `bold ${20 * sc}px sans-serif`, '#1e4fbf');
  };
  // 1. cover: exterior render (day) + small night/sunset
  step(1, 4);
  const day = await loadImg(await realisticRender({ preset: info.coverPreset || 'day', width: 1800, aspect: 16 / 9 }));
  const alt = await loadImg(await realisticRender({ preset: info.altPreset || 'sunset', width: 900, aspect: 16 / 9 }));
  {
    const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d'); header(g, '');
    const bw = W - 2 * m, bh = (H - 22 * pxmm - 2 * m) * 0.98; const big = bw * 0.68;
    g.drawImage(day, m + bw - big, m, big, big * 9 / 16);
    const sw = bw - big - 8 * pxmm; g.drawImage(alt, m, m, sw, sw * 9 / 16);
    rtlText(g, info.project || DOC.name, m + sw, m + sw * 9 / 16 + 18 * pxmm, `bold ${30 * sc}px sans-serif`, '#16212e');
    let yy = m + sw * 9 / 16 + 30 * pxmm; const rooms = roomAreas(); const tot = rooms.reduce((a, r) => a + r.area, 0);
    const lines = [info.location && 'شوێن: ' + info.location, rooms.length && `ژمارەی ژوور: ${rooms.length}`, tot && `ڕووبەری ناوەوە: ${tot.toFixed(1)} م²`, info.landArea && `ڕووبەری زەوی: ${info.landArea} م²`, new Date().toLocaleDateString('en-GB')].filter(Boolean);
    lines.forEach(l => { rtlText(g, l, m + sw, yy, `${15 * sc}px sans-serif`, '#333'); yy += 9 * pxmm; });
    void bh; pages.push(page);
  }
  // 2. plan + area schedule
  step(2, 4);
  {
    const box = new THREE.Box3(); V.world.traverse(o => { if (o.userData?.kind === 'solid' && o.visible) box.expandByObject(o); });
    const vw = Math.round((W - 2 * m) * 0.66), vh = Math.round(H - 22 * pxmm - 2 * m - 16 * pxmm);
    const res = withCleanScene(() => { const den = pickScale(box, ['top'], vw, vh, pxmm); return { ...renderView('top', vw, vh, box, den, pxmm, 'hidden'), den }; });
    const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d'); header(g, 'نەخشەی سەرەوە و ڕووبەرەکان');
    const ox = W - m - vw, oy = m + 14 * pxmm; g.drawImage(res.canvas, ox, oy); g.strokeStyle = '#d5dbe3'; g.strokeRect(ox, oy, vw, vh);
    const sz = box.getSize(new THREE.Vector3()); const P = p => { const q = proj(p, res.cam, vw, vh); return [ox + q[0], oy + q[1]]; };
    dimLine(g, P(new THREE.Vector3(box.min.x, box.max.y, box.max.z)), P(new THREE.Vector3(box.max.x, box.max.y, box.max.z)), 18 * sc, fmt(sz.x), sc);
    dimLine(g, P(new THREE.Vector3(box.max.x, box.max.y, box.max.z)), P(new THREE.Vector3(box.max.x, box.max.y, box.min.z)), 18 * sc, fmt(sz.z), sc);
    const rooms = roomAreas();
    rooms.forEach(r => { const p = r.p ? new THREE.Vector3(...r.p) : new THREE.Box3().setFromObject(r.obj).getCenter(new THREE.Vector3()); const [x, y] = P(p.setY(box.max.y)); rtlText(g, r.name, x, y, `bold ${12 * sc}px sans-serif`, '#16212e', 'center'); rtlText(g, r.area.toFixed(1) + ' م²', x, y + 15 * sc, `${11 * sc}px sans-serif`, '#1e4fbf', 'center'); });
    rtlText(g, `پێوەر 1:${res.den}`, ox + vw - 8, oy + vh - 8, `${11 * sc}px sans-serif`, '#666');
    const tx = m, tw = W - 2 * m - vw - 10 * pxmm; let y = oy;
    rtlText(g, 'خشتەی ڕووبەرەکان', tx + tw, y + 10 * sc, `bold ${15 * sc}px sans-serif`, '#16212e'); y += 18 * sc;
    const tot = rooms.reduce((a, r) => a + r.area, 0);
    y = table(g, tx, y, tw, [['ژوور', 0.6], ['ڕووبەر م²', 0.4]], [...rooms.map(r => [r.name, r.area.toFixed(2)]), ['کۆی گشتی', tot.toFixed(2)]], sc);
    if (!rooms.length) rtlText(g, 'بۆ ڕووبەری ژوورەکان: نەخشە لە وێنەوە هاوردە بکە', tx + tw, y + 20 * sc, `${11 * sc}px sans-serif`, '#888');
    rtlText(g, `قەبارەی گشتی: ${fmt(sz.x)} × ${fmt(sz.z)} — بەرزی ${fmt(sz.y)}`, tx + tw, y + 40 * sc, `${12 * sc}px sans-serif`, '#333');
    pages.push(page);
  }
  // 3. elevations sheet (reuse LayOut)
  step(3, 4);
  try { const s = buildSheets({ paper: 'A3', title: info.project || DOC.name, designer: info.engineer || '', views: ['front', 'right', 'back', 'left'], extraPersp: false, dpi: 120 }); pages.push(...s.pages); } catch (e) { console.warn(e); }
  // 4. gallery of saved scenes (up to 4)
  step(4, 4);
  if (DOC.scenes?.length) {
    const p0 = V.persp.position.clone(), t0 = V.controls.target.clone();
    const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d'); header(g, 'دیمەنەکان');
    const cw = (W - 2 * m - 8 * pxmm) / 2, ch = cw * 9 / 16;
    const list = DOC.scenes.slice(0, 4);
    for (let i = 0; i < list.length; i++) { const sc0 = list[i]; V.persp.position.fromArray(sc0.pos); V.controls.target.fromArray(sc0.target); V.controls.update(); const im = await loadImg(await realisticRender({ preset: info.galleryPreset || 'day', width: 1000, aspect: 16 / 9, jpeg: true })); const x = W - m - (i % 2 + 1) * cw - (i % 2) * 8 * pxmm, y = m + 14 * pxmm + Math.floor(i / 2) * (ch + 10 * pxmm); g.drawImage(im, x, y, cw, ch); rtlText(g, sc0.name, x + cw - 6, y + ch + 6 * pxmm, `bold ${12 * sc}px sans-serif`, '#333'); }
    V.persp.position.copy(p0); V.controls.target.copy(t0); V.controls.update();
    pages.push(page);
  }
  V.dirty = true;
  return { pages, pw: 420, ph: 297 };
}
export function pagesToPDF(res) {
  const portrait = res.ph > res.pw;
  const doc = new jsPDF({ orientation: portrait ? 'portrait' : 'landscape', unit: 'mm', format: [res.pw, res.ph] });
  res.pages.forEach((c, i) => {
    const land = c.width > c.height; const pw = land ? Math.max(res.pw, res.ph) : Math.min(res.pw, res.ph), ph = land ? Math.min(res.pw, res.ph) : Math.max(res.pw, res.ph);
    const fw = c.width > c.height ? (c.width / c.height > 1.45 ? 420 : 297) : 210; const fh = fw === 420 ? 297 : fw === 297 ? 210 : 297;
    void pw; void ph;
    if (i) doc.addPage([fw, fh], c.width > c.height ? 'landscape' : 'portrait');
    else if (fw !== res.pw) { doc.deletePage(1); doc.addPage([fw, fh], c.width > c.height ? 'landscape' : 'portrait'); }
    doc.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, fw, fh);
  });
  return doc.output('blob');
}
