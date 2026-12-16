// Solid inspector, material report, sandbox terrain, geo-location terrain, match photo
import * as THREE from 'three';
import Delaunator from 'delaunator';
import { Solid, edgeMap, faceNormal, faceArea, triangulateFace, loopEdges, addPolygon, pushPull } from './model.js';
import { V, makeSolidObject, rebuild, isVisibleObj, hitFaces, screenRay } from './viewer.js';
import { DOC, fmt, fmtArea, commit } from './doc.js';
import { matById, customMaterials, invalidateMaterial } from './materials.js';

// ================= Solid Inspector =================
const ek = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
function weld(s) {
  const map = new Map(); const remap = []; const q = 1e5; const nv = [];
  s.verts.forEach((v, i) => { const k = Math.round(v.x * q) + ',' + Math.round(v.y * q) + ',' + Math.round(v.z * q); if (!map.has(k)) { map.set(k, nv.length); nv.push(v); } remap[i] = map.get(k); });
  const fix = l => { const r = []; l.forEach(i => { const j = remap[i]; if (r[r.length - 1] !== j) r.push(j); }); while (r.length > 1 && r[0] === r[r.length - 1]) r.pop(); return r; };
  s.faces.forEach(f => { f.o = fix(f.o); f.h = f.h.map(fix).filter(h => h.length >= 3); });
  s.faces = s.faces.filter(f => f.o.length >= 3);
  s.lines = s.lines.map(l => l.map(i => remap[i])).filter(l => l[0] !== l[1]);
  s.verts = nv;
}
export function inspectSolid(s) {
  const em = edgeMap(s); const issues = { border: 0, nonManifold: 0, lines: s.lines.length, degenerate: 0, flipped: 0 };
  for (const e of em.values()) { if (e.faces.length === 1) issues.border++; else if (e.faces.length > 2) issues.nonManifold++; }
  s.faces.forEach(f => { if (faceArea(s, f) < 1e-9) issues.degenerate++; });
  // orientation consistency: a shared edge should be used in opposite directions
  const dir = new Map();
  s.faces.forEach(f => [f.o, ...f.h].forEach(l => loopEdges(l).forEach(([a, b]) => { const k = a + '>' + b; dir.set(k, (dir.get(k) || 0) + 1); })));
  for (const [k, c] of dir) if (c > 1) issues.flipped++;
  issues.ok = !issues.border && !issues.nonManifold && !issues.lines && !issues.degenerate && !issues.flipped && s.faces.length >= 4;
  return issues;
}
export function solidVolume(s) {
  let v = 0;
  s.faces.forEach(f => triangulateFace(s, f).forEach(([a, b, c]) => { v += s.verts[a].dot(new THREE.Vector3().crossVectors(s.verts[b], s.verts[c])) / 6; }));
  return v;
}
export function repairSolid(s) {
  weld(s);
  s.lines = [];
  s.faces = s.faces.filter(f => faceArea(s, f) > 1e-9);
  // make orientation consistent (BFS over shared edges)
  const em = edgeMap(s); const n = s.faces.length; const seen = new Array(n).fill(false);
  const neighbors = i => { const r = []; const f = s.faces[i]; [f.o, ...f.h].forEach(l => loopEdges(l).forEach(([a, b]) => em.get(ek(a, b))?.faces.forEach(j => { if (j !== i) r.push([j, a, b]); }))); return r; };
  const uses = (f, a, b) => [f.o, ...f.h].some(l => loopEdges(l).some(([x, y]) => x === a && y === b));
  const flip = f => { f.o.reverse(); f.h.forEach(h => h.reverse()); };
  for (let st = 0; st < n; st++) {
    if (seen[st]) continue; seen[st] = true; const q = [st];
    while (q.length) { const i = q.shift(); for (const [j, a, b] of neighbors(i)) { if (seen[j]) continue; if (uses(s.faces[j], a, b)) flip(s.faces[j]); seen[j] = true; q.push(j); } }
  }
  // fill holes: follow border edges into loops
  const em2 = edgeMap(s); const next = new Map();
  s.faces.forEach(f => [f.o, ...f.h].forEach(l => loopEdges(l).forEach(([a, b]) => { if (em2.get(ek(a, b)).faces.length === 1) next.set(b, a); })));
  const used = new Set(); let filled = 0;
  for (const startV of next.keys()) {
    if (used.has(startV)) continue; const loop = [startV]; used.add(startV); let cur = next.get(startV); let guard = 0;
    while (cur !== undefined && cur !== startV && !used.has(cur) && guard++ < 10000) { loop.push(cur); used.add(cur); cur = next.get(cur); }
    if (cur !== startV || loop.length < 3) continue;
    // planar? -> one face; else fan triangles
    const f = { o: loop, h: [], m: null }; const nn = faceNormal(s, f); const d0 = nn.dot(s.verts[loop[0]]);
    if (loop.every(i => Math.abs(nn.dot(s.verts[i]) - d0) < 1e-4)) s.faces.push(f);
    else { const c = new THREE.Vector3(); loop.forEach(i => c.add(s.verts[i])); c.divideScalar(loop.length); const ci = s.verts.push(c) - 1; loop.forEach((a, k) => s.faces.push({ o: [a, loop[(k + 1) % loop.length], ci], h: [], m: null })); }
    filled++;
  }
  if (solidVolume(s) < 0) s.faces.forEach(f => { f.o.reverse(); f.h.forEach(h => h.reverse()); });
  return filled;
}

// ================= Report (CSV for Excel) =================
export function buildReport() {
  V.world.updateMatrixWorld(true);
  const rows = [['ناو', 'جۆر', 'تاگ', 'ژمارە', 'پانی (م)', 'قووڵی (م)', 'بەرزی (م)', 'ڕووبەر (م²)', 'قەبارە (م³)', 'ماتریاڵەکان']];
  const groups = new Map(); const matArea = new Map();
  const r3 = x => +x.toFixed(3);
  V.world.children.forEach(top => {
    if (!top.userData?.kind || !isVisibleObj(top)) return;
    let area = 0, vol = 0; const mats = new Set();
    top.traverse(o => {
      if (o.userData?.kind !== 'solid') return;
      const s = o.userData.solid; const sc = o.getWorldScale(new THREE.Vector3()); const k2 = Math.abs(sc.x * sc.y * sc.z) ** (2 / 3);
      s.faces.forEach(f => { const a = faceArea(s, f) * k2; area += a; const mn = f.m ? (matById(f.m)?.name || f.m) : 'بنەڕەت'; mats.add(mn); matArea.set(mn, (matArea.get(mn) || 0) + a); });
      if (inspectSolid(s).ok) vol += Math.abs(solidVolume(s)) * Math.abs(sc.x * sc.y * sc.z);
    });
    const b = new THREE.Box3().setFromObject(top); const sz = b.getSize(new THREE.Vector3());
    const name = top.userData.name || (top.userData.kind === 'group' ? 'گروپ' : top.userData.kind === 'sculpt' ? 'پەیکەر' : 'تەن');
    const type = top.userData.dyn ? 'کۆمپۆنێنتی زیرەک' : top.userData.comp ? 'کۆمپۆنێنت' : top.userData.kind === 'group' ? 'گروپ' : top.userData.kind === 'sculpt' ? 'پەیکەر' : 'تەن';
    const key = name + '|' + type + '|' + [sz.x, sz.z, sz.y].map(r3).join('x');
    if (!groups.has(key)) groups.set(key, { name, type, tag: top.userData.tag, n: 0, sz, area: 0, vol: 0, mats });
    const g = groups.get(key); g.n++; g.area += area; g.vol += vol;
  });
  for (const g of groups.values()) rows.push([g.name, g.type, g.tag, g.n, r3(g.sz.x), r3(g.sz.z), r3(g.sz.y), r3(g.area), r3(g.vol), [...g.mats].join(' / ')]);
  rows.push([]); rows.push(['کۆی ڕووبەری ماتریاڵەکان']); rows.push(['ماتریاڵ', 'ڕووبەر (م²)']);
  for (const [m, a] of matArea) rows.push([m, r3(a)]);
  const csv = '﻿' + rows.map(r => r.map(c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  return { rows, csv };
}

// ================= Sandbox =================
export function terrainGrid(size, cell) {
  const n = Math.max(2, Math.min(120, Math.round(size / cell)));
  const s = new Solid(); s.soft = true; s.terrain = true;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) s.verts.push(new THREE.Vector3(-size / 2 + i * size / n, 0, -size / 2 + j * size / n));
  const id = (i, j) => j * (n + 1) + i;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { s.faces.push({ o: [id(i, j), id(i, j + 1), id(i + 1, j + 1)], h: [], m: 'grass' }); s.faces.push({ o: [id(i, j), id(i + 1, j + 1), id(i + 1, j)], h: [], m: 'grass' }); }
  return s;
}
export function terrainFromContours(objs) {
  const pts = []; const seen = new Set();
  objs.forEach(top => top.traverse(o => {
    if (o.userData?.kind !== 'solid') return; o.updateMatrixWorld();
    const s = o.userData.solid;
    // densify edges so long contour lines give enough samples
    const segs = [...s.lines]; s.faces.forEach(f => loopEdges(f.o).forEach(e => segs.push(e)));
    segs.forEach(([a, b]) => {
      const A = s.verts[a].clone().applyMatrix4(o.matrixWorld), B = s.verts[b].clone().applyMatrix4(o.matrixWorld);
      const k = Math.max(1, Math.ceil(A.distanceTo(B) / 0.5));
      for (let i = 0; i <= k; i++) { const p = A.clone().lerp(B, i / k); const key = Math.round(p.x * 100) + ',' + Math.round(p.z * 100); if (!seen.has(key)) { seen.add(key); pts.push(p); } }
    });
  }));
  if (pts.length < 3) return null;
  const d = Delaunator.from(pts.map(p => [p.x, p.z]));
  const s = new Solid(); s.soft = true; s.verts = pts;
  for (let i = 0; i < d.triangles.length; i += 3) { const a = d.triangles[i], b = d.triangles[i + 1], c = d.triangles[i + 2]; const f = { o: [a, c, b], h: [], m: 'grass' }; if (faceNormal(s, f).y < 0) f.o.reverse(); s.faces.push(f); }
  return s;
}
// Smoove brush: raise/lower terrain vertices
export const SB = { radius: 3, height: 0.5, mode: 'up' };
export const smooveTool = {
  hint: 'دەست لە زەوی بدە بۆ بەرزکردنەوە یان نزمکردنەوە. ژمارە = بەرزی',
  vcbLabel: 'بەرزی',
  down(c) { this.at(c); }, drag(c) { this.at(c, true); },
  at(c, dragging) {
    const h = hitFaces(c.x, c.y); if (!h) return;
    const now = performance.now(); if (dragging && now - (this.t || 0) < 60) return; this.t = now;
    const o = h.obj; const s = o.userData.solid; const lp = o.worldToLocal(h.point.clone());
    const amt = (SB.mode === 'up' ? 1 : SB.mode === 'down' ? -1 : 0) * SB.height * (dragging ? 0.25 : 1);
    s.verts.forEach(v => {
      const d = Math.hypot(v.x - lp.x, v.z - lp.z); if (d > SB.radius) return;
      const f = 0.5 + 0.5 * Math.cos(Math.PI * d / SB.radius);
      if (SB.mode === 'flat') v.y += (lp.y - v.y) * f * 0.5; else v.y += amt * f;
    });
    rebuild(o); this.dirty = true;
  },
  up() { if (this.dirty) { this.dirty = false; commit(); } },
  vcb(t) { const v = parseFloat(t); if (!isNaN(v)) SB.height = Math.abs(v); },
};

// ================= Geo-location terrain =================
export const GEO = {
  elevUrl: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
  imgUrl: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
};
const loadImg = url => new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('نەتوانرا نەخشە دابەزێنرێت — ئینتەرنێت بپشکنە')); im.src = url; });
function lonLatToTile(lon, lat, z) {
  const n = 2 ** z; const x = (lon + 180) / 360 * n; const r = lat * Math.PI / 180;
  const y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; return [x, y];
}
export async function geoTerrain({ lat, lon, zoom = 16, tiles = 3, res = 96, imagery = true, onProgress }) {
  const [fx, fy] = lonLatToTile(lon, lat, zoom);
  const cx = Math.floor(fx), cy = Math.floor(fy); const h = Math.floor(tiles / 2);
  const T = 256; const W = tiles * T;
  const ec = document.createElement('canvas'); ec.width = ec.height = W; const eg = ec.getContext('2d', { willReadFrequently: true });
  const ic = document.createElement('canvas'); ic.width = ic.height = W * 2; const ig = ic.getContext('2d');
  let done = 0; const total = tiles * tiles * (imagery ? 2 : 1);
  const jobs = [];
  for (let j = 0; j < tiles; j++) for (let i = 0; i < tiles; i++) {
    const tx = cx - h + i, ty = cy - h + j;
    jobs.push(loadImg(GEO.elevUrl(zoom, tx, ty)).then(im => { eg.drawImage(im, i * T, j * T, T, T); onProgress?.(++done / total); }));
    if (imagery) jobs.push(loadImg(GEO.imgUrl(zoom, tx, ty)).then(im => { ig.drawImage(im, i * T * 2, j * T * 2, T * 2, T * 2); onProgress?.(++done / total); }).catch(() => { }));
  }
  await Promise.all(jobs);
  const data = eg.getImageData(0, 0, W, W).data;
  const elev = (px, py) => { px = Math.max(0, Math.min(W - 1, Math.round(px))); py = Math.max(0, Math.min(W - 1, Math.round(py))); const k = (py * W + px) * 4; return data[k] * 256 + data[k + 1] + data[k + 2] / 256 - 32768; };
  const mpp = 156543.03392 * Math.cos(lat * Math.PI / 180) / 2 ** zoom; // meters per pixel
  const size = W * mpp;
  // the geo point sits at the origin
  const ox = (fx - (cx - h)) * T, oy = (fy - (cy - h)) * T;
  const base = elev(ox, oy);
  const s = new Solid(); s.soft = true; s.terrain = true;
  const n = res;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const px = i / n * (W - 1), py = j / n * (W - 1);
    s.verts.push(new THREE.Vector3((px - ox) * mpp, elev(px, py) - base, (py - oy) * mpp));
  }
  let matId = 'grass';
  if (imagery) {
    matId = 'geo' + Date.now();
    customMaterials.push({ id: matId, name: 'وێنەی ئاسمانی', color: '#ffffff', img: ic.toDataURL('image/jpeg', 0.82), topProj: { x0: -ox * mpp, z0: -oy * mpp, w: size, h: size } });
  }
  const id = (i, j) => j * (n + 1) + i;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { s.faces.push({ o: [id(i, j), id(i, j + 1), id(i + 1, j + 1)], h: [], m: matId }); s.faces.push({ o: [id(i, j), id(i + 1, j + 1), id(i + 1, j)], h: [], m: matId }); }
  const minY = Math.min(...s.verts.map(v => v.y)), maxY = Math.max(...s.verts.map(v => v.y));
  return { solid: s, size, base, relief: maxY - minY };
}

// ================= Match photo =================
export function setMatchPhoto(dataUrl, opacity = 1) {
  if (!dataUrl) { if (V.photo) { V.photo.dispose(); V.photo = null; } V.scene.background = new THREE.Color(V.bgColor || 0xe9eef3); V.dirty = true; return; }
  new THREE.TextureLoader().load(dataUrl, t => {
    t.colorSpace = THREE.SRGBColorSpace; V.photo?.dispose?.(); V.photo = t;
    if (!V.bgColor) V.bgColor = '#' + (V.scene.background?.isColor ? V.scene.background.getHexString() : 'e9eef3');
    V.scene.background = t; V.grid.visible = false; V.dirty = true;
  });
}

// ================= Photos: reference image planes & photo -> 3D shape =================
function loadImageData(dataUrl, max = 260) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const w = Math.max(2, Math.round(im.width * k)), h = Math.max(2, Math.round(im.height * k)); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h); res({ img: im, w, h, data: g.getImageData(0, 0, w, h).data, aspect: im.width / im.height }); }; im.onerror = () => rej(new Error('وێنەکە نەخوێندرایەوە')); im.src = dataUrl; });
}
async function shrinkDataUrl(dataUrl, max = 1600) {
  const { img } = await loadImageData(dataUrl, 4);
  const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85);
}
// a flat picture you can trace over. mode: 'ground' (plans, site photos) or 'wall' (standing)
export async function imagePlane(dataUrl, widthM, mode = 'ground') {
  const url = await shrinkDataUrl(dataUrl); const { aspect } = await loadImageData(url, 8);
  const w = widthM, h = widthM / aspect; const id = 'img' + Date.now();
  const s = new Solid();
  let pts, n, proj;
  if (mode === 'ground') { pts = [[0, 0, 0], [w, 0, 0], [w, 0, h], [0, 0, h]]; n = [0, 1, 0]; proj = { o: [0, 0, h], u: [1, 0, 0], v: [0, 0, -1], w, h }; }
  else { pts = [[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0]]; n = [0, 0, 1]; proj = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], w, h }; }
  customMaterials.push({ id, name: 'وێنە', color: '#ffffff', img: url, proj });
  s.verts = pts.map(p => new THREE.Vector3(...p)); s.faces.push({ o: [0, 1, 2, 3], h: [], m: id });
  if (new THREE.Vector3(...n).dot(faceNormal(s, s.faces[0])) < 0) s.faces[0].o.reverse();
  return s;
}
// photo -> silhouette -> extruded 3D shape (works best with a plain background or transparent PNG)
export async function imageToShape(dataUrl, widthM, depthM, opt = {}) {
  const url = await shrinkDataUrl(dataUrl, 1200);
  const { w, h, data } = await loadImageData(url, 220);
  // background colour = average of the border pixels
  let br = 0, bg = 0, bb = 0, bn = 0; const px = (x, y) => (y * w + x) * 4;
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const k = px(x, y); br += data[k]; bg += data[k + 1]; bb += data[k + 2]; bn++; }
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { const k = px(x, y); br += data[k]; bg += data[k + 1]; bb += data[k + 2]; bn++; }
  br /= bn; bg /= bn; bb /= bn;
  const hasAlpha = (() => { for (let i = 3; i < data.length; i += 4) if (data[i] < 200) return true; return false; })();
  const thr = opt.threshold ?? 60;
  const M = new Uint8Array((w + 2) * (h + 2)); const W2 = w + 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = px(x, y); const on = hasAlpha ? data[k + 3] > 128 : Math.hypot(data[k] - br, data[k + 1] - bg, data[k + 2] - bb) > thr;
    M[(y + 1) * W2 + x + 1] = on ? 1 : 0;
  }
  // keep the largest connected blob, fill its holes
  const lab = new Int32Array(M.length); let best = 0, bestN = 0, cur = 0;
  for (let i = 0; i < M.length; i++) { if (!M[i] || lab[i]) continue; cur++; let n = 0; const st = [i]; lab[i] = cur; while (st.length) { const j = st.pop(); n++; for (const d of [1, -1, W2, -W2]) { const q = j + d; if (q >= 0 && q < M.length && M[q] && !lab[q]) { lab[q] = cur; st.push(q); } } } if (n > bestN) { bestN = n; best = cur; } }
  if (bestN < 20) throw new Error('شێوەیەک لە وێنەکەدا نەدۆزرایەوە — وێنەیەک بە پاشبنەمای سادە هەڵبژێرە');
  for (let i = 0; i < M.length; i++) M[i] = lab[i] === best ? 1 : 0;
  // outline: Moore-neighbour tracing
  let start = -1; for (let i = 0; i < M.length; i++) if (M[i]) { start = i; break; }
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const contour = []; let cx = start % W2, cy = Math.floor(start / W2), dir = 6; const sx = cx, sy = cy; let guard = 0;
  do {
    contour.push([cx, cy]); let found = false;
    for (let k = 0; k < 8; k++) { const d = (dir + 6 + k) % 8; const nx = cx + dirs[d][0], ny = cy + dirs[d][1]; if (M[ny * W2 + nx]) { cx = nx; cy = ny; dir = d; found = true; break; } }
    if (!found) break;
  } while ((cx !== sx || cy !== sy) && guard++ < 20000);
  // simplify (Douglas-Peucker in pixels)
  const dp = (pts, tol) => { const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true; const st = [[0, pts.length - 1]]; while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; for (let i = a + 1; i < b; i++) { const [x0, y0] = pts[a], [x1, y1] = pts[b], [x, y] = pts[i]; const L = Math.hypot(x1 - x0, y1 - y0) || 1e-9; const d = Math.abs((y1 - y0) * x - (x1 - x0) * y + x1 * y0 - y1 * x0) / L; if (d > md) { md = d; mi = i; } } if (md > tol) { keep[mi] = true; st.push([a, mi], [mi, b]); } } return pts.filter((_, i) => keep[i]); };
  let poly = dp(contour, opt.detail ?? 0.9); if (poly.length < 3) throw new Error('شێوەکە زۆر بچووکە');
  const sc = widthM / w; const H = h * sc;
  const pts3 = poly.map(([x, y]) => new THREE.Vector3((x - 1) * sc, H - (y - 1) * sc, 0));
  const s = new Solid(); const ids = addPolygon(s, pts3, new THREE.Vector3(0, 0, 1));
  if (!ids.length) throw new Error('شێوەکە دروست نەبوو');
  const id = 'img' + Date.now();
  customMaterials.push({ id, name: 'وێنەی شێوە', color: '#ffffff', img: url, proj: { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], w: widthM, h: H } });
  s.faces[ids[0]].m = id;
  pushPull(s, ids[0], depthM);
  s.faces.forEach(f => { if (f.m !== id) f.m = opt.sideMat || 'white'; });
  s.soft = true;
  return s;
}
