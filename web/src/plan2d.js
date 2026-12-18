// Floor-plan image -> 3D house: detects walls, openings (doors/windows) and rooms from a plan picture.
import * as THREE from 'three';
import { extrudeRegions, boxSolid, polyClip } from './model.js';
import { V, makeSolidObject } from './viewer.js';
import { createDyn, regen } from './dynamic.js';
import { DOC } from './doc.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
function loadImg(url) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('وێنەکە نەخوێندرایەوە')); im.src = url; }); }

// ---- binary morphology helpers (box kernels, separable, prefix sums) ----
function dilate(M, w, h, r) { if (r <= 0) return M.slice(); const T = new Uint8Array(w * h), O = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let c = 0; const row = y * w; for (let x = -r; x < w; x++) { if (x + r < w) c += M[row + x + r]; if (x - r - 1 >= 0) c -= M[row + x - r - 1]; if (x >= 0) T[row + x] = c > 0 ? 1 : 0; } }
  for (let x = 0; x < w; x++) { let c = 0; for (let y = -r; y < h; y++) { if (y + r < h) c += T[(y + r) * w + x]; if (y - r - 1 >= 0) c -= T[(y - r - 1) * w + x]; if (y >= 0) O[y * w + x] = c > 0 ? 1 : 0; } }
  return O; }
function erode(M, w, h, r) { const inv = M.map(v => 1 - v); const d = dilate(inv, w, h, r); return d.map(v => 1 - v); }
function components(M, w, h, val = 1) {
  const lab = new Int32Array(w * h); const comps = []; let id = 0;
  for (let i = 0; i < w * h; i++) {
    if (M[i] !== val || lab[i]) continue; id++; const st = [i]; lab[i] = id; let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, border = false, sx = 0, sy = 0;
    while (st.length) { const j = st.pop(); n++; const x = j % w, y = (j / w) | 0; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border = true;
      if (x > 0 && M[j - 1] === val && !lab[j - 1]) { lab[j - 1] = id; st.push(j - 1); } if (x < w - 1 && M[j + 1] === val && !lab[j + 1]) { lab[j + 1] = id; st.push(j + 1); }
      if (y > 0 && M[j - w] === val && !lab[j - w]) { lab[j - w] = id; st.push(j - w); } if (y < h - 1 && M[j + w] === val && !lab[j + w]) { lab[j + w] = id; st.push(j + w); } }
    comps.push({ id, n, x0, y0, x1, y1, border, cx: sx / n, cy: sy / n });
  }
  return { lab, comps };
}
// mask -> union of rectangles (row runs merged vertically) -> polygon-clipping multipolygon
function maskToPolys(M, w, h, sc, ox, oz) {
  const rects = []; let open = new Map();
  for (let y = 0; y <= h; y++) {
    const runs = []; if (y < h) { let x = 0; while (x < w) { if (M[y * w + x]) { const a = x; while (x < w && M[y * w + x]) x++; runs.push([a, x]); } else x++; } }
    const next = new Map();
    for (const [a, b] of runs) { const k = a + ',' + b; if (open.has(k)) { next.set(k, open.get(k)); open.delete(k); } else next.set(k, y); }
    for (const [k, y0] of open) { const [a, b] = k.split(',').map(Number); rects.push([a, y0, b, y]); }
    open = next;
  }
  if (!rects.length) return [];
  const polys = rects.map(([a, y0, b, y1]) => [[[a * sc - ox, y0 * sc - oz], [b * sc - ox, y0 * sc - oz], [b * sc - ox, y1 * sc - oz], [a * sc - ox, y1 * sc - oz]]]);
  // union in chunks for speed
  let acc = [polys[0]];
  for (let i = 1; i < polys.length; i += 40) { try { acc = polyClip.union(acc, ...polys.slice(i, i + 40)); } catch (e) { console.warn(e); } }
  return acc;
}
function estimateThickness(D, w, h) {
  const hist = new Array(80).fill(0);
  for (let y = 0; y < h; y += 2) { let run = 0; for (let x = 0; x < w; x++) { if (D[y * w + x]) run++; else { if (run > 1 && run < 80) hist[run]++; run = 0; } } }
  for (let x = 0; x < w; x += 2) { let run = 0; for (let y = 0; y < h; y++) { if (D[y * w + x]) run++; else { if (run > 1 && run < 80) hist[run]++; run = 0; } } }
  // weight longer runs (walls) over 1-2px text strokes
  let best = 3, bv = 0; for (let i = 3; i < 60; i++) { const v = hist[i] * i; if (v > bv) { bv = v; best = i; } }
  return best;
}

// opt: { widthM (real width of the drawing), height, wallMat, floor, roof, keepImage }
export async function planToHouse(url, opt = {}) {
  const im = await loadImg(url);
  const maxd = 700; const k = Math.min(1, maxd / Math.max(im.width, im.height));
  const w = Math.max(40, Math.round(im.width * k)), h = Math.max(40, Math.round(im.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  // dark pixels (Otsu-like fixed threshold on luminance, coloured lines count as dark when saturated)
  const D = new Uint8Array(w * h); let dark = 0;
  for (let i = 0; i < w * h; i++) { const r = data[i * 4], gg = data[i * 4 + 1], b = data[i * 4 + 2]; const L = 0.3 * r + 0.59 * gg + 0.11 * b; if (L < (opt.threshold ?? 110)) { D[i] = 1; dark++; } }
  if (dark < w * h * 0.005) throw new Error('هیچ دیوارێک نەدۆزرایەوە — وێنەیەکی ڕوونتر بە هێڵی تاریک هەڵبژێرە');
  const t = estimateThickness(D, w, h);
  // walls = dark areas that survive an opening (removes text, thin dimension lines, hatch)
  const r = Math.max(1, Math.floor(t * 0.35));
  let W = dilate(erode(D, w, h, r), w, h, r);
  // keep only large wall components
  { const { lab, comps } = components(W, w, h, 1); const keep = new Set(comps.filter(cp => cp.n > t * t * 6).map(cp => cp.id)); for (let i = 0; i < W.length; i++) W[i] = keep.has(lab[i]) ? 1 : 0; }
  let bx0 = w, by0 = h, bx1 = 0, by1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (W[y * w + x]) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  if (bx1 <= bx0) throw new Error('هیچ دیوارێک نەدۆزرایەوە');
  const widthM = opt.widthM || 10; const sc = widthM / (bx1 - bx0 + 1); // meters per pixel
  const ox = bx0 * sc, oz = by0 * sc;
  const H = opt.height || 3.0;
  const wallMat = opt.wallMat || 'plaster';
  // ---- openings: gaps inside straight walls, found with 1-D closings along each wall direction ----
  const maxGap = Math.round(3.4 / sc);
  const runV = new Uint16Array(w * h), runH = new Uint16Array(w * h);
  for (let x = 0; x < w; x++) { let y = 0; while (y < h) { if (W[y * w + x]) { const a = y; while (y < h && W[y * w + x]) y++; for (let k = a; k < y; k++) runV[k * w + x] = y - a; } else y++; } }
  for (let y = 0; y < h; y++) { let x = 0; while (x < w) { if (W[y * w + x]) { const a = x; while (x < w && W[y * w + x]) x++; for (let k = a; k < x; k++) runH[y * w + k] = x - a; } else x++; } }
  const G = new Uint8Array(w * h); // gap pixels
  const lim = t * 2.6;
  // horizontal walls: rows where wall pixels are thin vertically
  for (let y = 0; y < h; y++) { let last = -1; for (let x = 0; x < w; x++) { const i = y * w + x; if (W[i] && runV[i] <= lim) { if (last >= 0 && x - last - 1 > 0 && x - last - 1 <= maxGap) { let clean = true; for (let k = last + 1; k < x; k++) if (W[y * w + k]) { clean = false; break; } if (clean) for (let k = last + 1; k < x; k++) G[y * w + k] = 1; } last = x; } else if (W[i]) last = -1; } }
  for (let x = 0; x < w; x++) { let last = -1; for (let y = 0; y < h; y++) { const i = y * w + x; if (W[i] && runH[i] <= lim) { if (last >= 0 && y - last - 1 > 0 && y - last - 1 <= maxGap) { let clean = true; for (let k = last + 1; k < y; k++) if (W[k * w + x]) { clean = false; break; } if (clean) for (let k = last + 1; k < y; k++) G[k * w + x] = 2 | G[k * w + x]; } last = y; } else if (W[i]) last = -1; } }
  // a real wall gap is a thin band (thickness ~t); drop big filled areas (rooms)
  const O = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) O[i] = G[i] ? 1 : 0;
  const closed = new Uint8Array(w * h);
  const { comps: ocomps, lab: olab } = components(O, w, h, 1);
  const goodGap = new Set();
  for (const cp of ocomps) { const bw = cp.x1 - cp.x0 + 1, bh = cp.y1 - cp.y0 + 1; const across = Math.min(bw, bh), along = Math.max(bw, bh); if (across <= t * 2.6 && along >= t * 1.2 && cp.n >= along * across * 0.45) goodGap.add(cp.id); }
  for (let i = 0; i < w * h; i++) closed[i] = W[i] || goodGap.has(olab[i]) ? 1 : 0;
  // outside region = free space connected to the image border once gaps are closed
  const freeClosed = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) freeClosed[i] = closed[i] ? 0 : 1;
  const { lab: flab, comps: fcomps } = components(freeClosed, w, h, 1);
  const outsideIds = new Set(fcomps.filter(cp => cp.border).map(cp => cp.id));
  const openings = [];
  for (const cp of ocomps) {
    if (!goodGap.has(cp.id)) continue;
    const bw = cp.x1 - cp.x0 + 1, bh = cp.y1 - cp.y0 + 1; const along = Math.max(bw, bh);
    if (along * sc < 0.45) continue;
    const horiz = bw >= bh;
    let ext = false; const pad = Math.ceil(t * 1.5);
    for (let y = Math.max(0, cp.y0 - pad); y <= Math.min(h - 1, cp.y1 + pad) && !ext; y++) for (let x = Math.max(0, cp.x0 - pad); x <= Math.min(w - 1, cp.x1 + pad); x++) { const l = flab[y * w + x]; if (l && outsideIds.has(l)) { ext = true; break; } }
    const lenM = along * sc;
    const kind = ext ? (lenM <= 1.15 && opt.extDoors !== false && openings.filter(o => o.kind === 'door' && o.ext).length === 0 ? 'door' : 'window') : (lenM <= 1.2 ? 'door' : 'passage');
    openings.push({ kind, horiz, x0: cp.x0, y0: cp.y0, x1: cp.x1 + 1, y1: cp.y1 + 1, lenM, ext });
  }
  // ---- build walls ----
  const group = new THREE.Group(); group.userData = { kind: 'group', name: 'خانوو لە نەخشە', tag: V.currentTag };
  const wallPolys = maskToPolys(W, w, h, sc, ox, oz);
  if (wallPolys.length) { const s = extrudeRegions(wallPolys, H, wallMat); group.add(makeSolidObject(s, 'دیوارەکان')); }
  // lintels / sills and components for openings
  const T = t * sc; let nd = 0, nw = 0;
  for (const op of openings) {
    const x0 = op.x0 * sc - ox, z0 = op.y0 * sc - oz, x1 = op.x1 * sc - ox, z1 = op.y1 * sc - oz;
    const bw = x1 - x0, bd = z1 - z0;
    const top = op.kind === 'door' ? 2.1 : op.kind === 'window' ? 2.2 : 2.4;
    if (H - top > 0.02) group.add(makeSolidObject(paint(boxSolid(bw, H - top, bd, x0, top, z0), wallMat), 'سەرپەنجەرە'));
    if (op.kind === 'window') group.add(makeSolidObject(paint(boxSolid(bw, 0.9, bd, x0, 0, z0), wallMat), 'ژێر پەنجەرە'));
    if (op.kind === 'passage') continue;
    const comp = createDyn(op.kind === 'door' ? 'door' : 'window'); const P = comp.userData.dyn.p;
    const len = op.horiz ? bw : bd; const thick = op.horiz ? bd : bw;
    if (op.kind === 'door') { P.w = Math.max(0.5, len - 0.12); P.h = 2.03; nd++; } else { P.w = len; P.h = 1.3; nw++; }
    regen(comp);
    // component local: x along width, z = thickness (0..0.12)
    if (op.horiz) { comp.position.set(x0, op.kind === 'door' ? 0 : 0.9, (z0 + z1) / 2 - 0.06); comp.rotation.y = 0; }
    else { comp.position.set((x0 + x1) / 2 - 0.06, op.kind === 'door' ? 0 : 0.9, z1); comp.rotation.y = Math.PI / 2; }
    comp.updateMatrix(); group.add(comp);
  }
  // ---- rooms: enclosed free regions ----
  const rooms = [];
  const free = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) free[i] = closed[i] ? 0 : 1;
  const { lab: rlab, comps: rcomps } = components(free, w, h, 1);
  const minArea = 1.5 / (sc * sc);
  let ri = 0;
  for (const cp of rcomps) {
    if (cp.border || cp.n < minArea) continue;
    ri++;
    const M = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (rlab[i] === cp.id) M[i] = 1;
    // grow under the walls a little so the floor meets the wall faces
    const Mg = dilate(M, w, h, Math.ceil(t / 2));
    const poly = maskToPolys(Mg, w, h, sc, ox, oz);
    const area = cp.n * sc * sc;
    if (opt.floor !== false && poly.length) {
      const fs = extrudeRegions(poly, 0.02, ri % 3 === 0 ? 'tile' : 'parquet', 0);
      const fo = makeSolidObject(fs, 'ژووری ' + ri); fo.userData.room = { name: 'ژووری ' + ri, area: +area.toFixed(2) }; group.add(fo);
    }
    rooms.push({ name: 'ژووری ' + ri, area: +area.toFixed(2), p: [cp.cx * sc - ox, 0.05, cp.cy * sc - oz] });
  }
  // flat roof slab (optional)
  if (opt.roof) { const outer = maskToPolys(closed, w, h, sc, ox, oz); if (outer.length) { const rs = extrudeRegions(outer, 0.2, 'concrete', H); group.add(makeSolidObject(rs, 'سەربان')); } }
  // room labels
  rooms.forEach(r => DOC.texts.push({ p: r.p, text: `${r.name} — ${r.area} م²` }));
  DOC.rooms = rooms;
  return { group, rooms, doors: nd, windows: nw, wallPx: t, wallM: T, sizeM: [widthM, (by1 - by0 + 1) * sc] };
}
