// Furniture catalogue (procedural, editable). Origin: back-left corner on the floor; x = width, z = depth (front = +z), y = up.
import * as THREE from 'three';
import { boxSolid, cylSolid, coneSolid, sphereSolid, Solid, addPolygon, pushPull } from './model.js';
import { makeSolidObject, V } from './viewer.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
export const B = (w, h, d, x, y, z, m) => makeSolidObject(paint(boxSolid(w, h, d, x, y, z), m));
const C = (r, h, x, y, z, m, seg = 16) => makeSolidObject(paint(cylSolid(r, h, seg, x, y, z), m));
const S = (r, x, y, z, m) => makeSolidObject(paint(sphereSolid(r, 10, x, y, z), m));
export function grp(name, kids) { const g = new THREE.Group(); g.userData = { kind: 'group', name, comp: name, tag: V.currentTag || 'بێ تاگ' }; kids.flat().forEach(k => g.add(k)); return g; }
const rot = (o, x, y, z) => { o.rotation.set(x, y, z); o.updateMatrix(); return o; };
const at = (o, x, y, z) => { o.position.set(x, y, z); o.updateMatrix(); return o; };
function profile(pts, depth, m) { const s = new Solid(); const ids = addPolygon(s, pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), new THREE.Vector3(0, 0, 1)); pushPull(s, ids[0], depth); return makeSolidObject(paint(s, m)); }
// handle: horizontal bar on front face (z)
const handleH = (cx, y, z, len = 0.12) => B(len, 0.015, 0.02, cx - len / 2, y, z, 'metal');
const handleV = (x, cy, z, len = 0.14) => B(0.015, len, 0.02, x, cy - len / 2, z, 'metal');
const legs4 = (w, d, h, t, m, inset = 0.03) => [[inset, inset], [w - inset - t, inset], [inset, d - inset - t], [w - inset - t, d - inset - t]].map(([x, z]) => B(t, h, t, x, 0, z, m));

// ---------- parametric builders (used by dynamic components) ----------
export function counterRun(p) { // base cabinets with doors + top drawers
  const { w, h = 0.9, d = 0.6, color = 'white', top = 'marble' } = p;
  const n = Math.max(1, Math.round(w / 0.6)); const cw = w / n; const k = [];
  k.push(B(w, 0.1, d - 0.06, 0, 0, 0, 'black'));
  k.push(B(w, h - 0.14, d - 0.03, 0, 0.1, 0, color));
  k.push(B(w + 0.01, 0.04, d + 0.02, -0.005, h - 0.04, 0, top));
  for (let i = 0; i < n; i++) {
    const x = i * cw + 0.003; const fw = cw - 0.006;
    k.push(B(fw, 0.16, 0.02, x, h - 0.22, d - 0.03, color)); k.push(handleH(x + fw / 2, h - 0.15, d - 0.01));
    k.push(B(fw, h - 0.36, 0.02, x, 0.11, d - 0.03, color)); k.push(handleV(i % 2 ? x + 0.04 : x + fw - 0.055, h - 0.4, d - 0.01));
  }
  return k;
}
export function wallCabinets(p) {
  const { w, h = 0.7, d = 0.35, y = 1.45, color = 'white' } = p;
  const n = Math.max(1, Math.round(w / 0.6)); const cw = w / n; const k = [B(w, h, d - 0.02, 0, y, 0, color)];
  for (let i = 0; i < n; i++) { const x = i * cw + 0.003; const fw = cw - 0.006; k.push(B(fw, h - 0.01, 0.02, x, y + 0.005, d - 0.02, color)); k.push(handleV(i % 2 ? x + 0.04 : x + fw - 0.055, y + 0.12, d)); }
  return k;
}
export function wardrobeBody(p) { // کەنتۆر
  const { w, h = 2.2, d = 0.6, color = 'wood' } = p;
  const n = Math.max(1, Math.round(w / 0.5)); const cw = w / n; const k = [B(w, 0.08, d - 0.04, 0, 0, 0, 'darkwood'), B(w, h - 0.12, d - 0.02, 0, 0.08, 0, color), B(w + 0.04, 0.04, d + 0.02, -0.02, h - 0.04, 0, 'darkwood')];
  for (let i = 0; i < n; i++) {
    const x = i * cw + 0.003; const fw = cw - 0.006;
    k.push(B(fw, h - 0.14, 0.02, x, 0.09, d - 0.02, color));
    k.push(handleV(i % 2 ? x + 0.04 : x + fw - 0.055, h * 0.5, d, 0.3));
  }
  if (w > 1.2) { for (let i = 0; i < Math.min(2, n); i++) { const x = i * cw + 0.003, fw = cw - 0.006; k.push(B(fw, 0.005, 0.021, x, 0.5, d - 0.02, 'darkwood')); } }
  return k;
}
export function shopCounter(p) { // کەوەنتەری دوکان
  const { w, h = 1.0, d = 0.6 } = p; const k = [];
  k.push(B(w, 0.08, d - 0.05, 0, 0, 0, 'black'));
  k.push(B(w, h - 0.12, 0.04, 0, 0.08, d - 0.06, 'darkwood'));
  k.push(B(0.04, h - 0.12, d - 0.06, 0, 0.08, 0, 'darkwood'), B(0.04, h - 0.12, d - 0.06, w - 0.04, 0.08, 0, 'darkwood'));
  k.push(B(w - 0.08, 0.02, d - 0.1, 0.04, 0.5, 0.02, 'wood'), B(w - 0.08, 0.02, d - 0.1, 0.04, 0.12, 0.02, 'wood'));
  const n = Math.max(1, Math.round(w / 0.8)); for (let i = 0; i < n; i++) k.push(B(w / n - 0.05, 0.25, 0.01, i * w / n + 0.025, h - 0.38, d - 0.025, 'gold'));
  k.push(B(w + 0.04, 0.04, d + 0.06, -0.02, h - 0.04, -0.02, 'marble'));
  return k;
}
export function deskBody(p) {
  const { w = 1.4, d = 0.7, h = 0.75 } = p; const k = [B(w, 0.035, d, 0, h - 0.035, 0, 'wood')];
  k.push(B(0.42, h - 0.035, d - 0.04, w - 0.44, 0, 0.02, 'white'));
  [0.06, 0.28, 0.5].forEach(y => { k.push(B(0.4, 0.2, 0.02, w - 0.43, y, d - 0.02, 'white')); k.push(handleH(w - 0.23, y + 0.14, d)); });
  k.push(B(0.04, h - 0.035, d - 0.04, 0.02, 0, 0.02, 'metal'), B(w - 0.5, 0.3, 0.02, 0.04, h - 0.4, 0.05, 'metal'));
  return k;
}

// ---------- static items ----------
const sofa3 = () => grp('قەنەفەی سێ کەسی', [legs4(2.1, 0.9, 0.08, 0.05, 'darkwood'), B(2.1, 0.32, 0.9, 0, 0.08, 0, 'fabric'), B(1.74, 0.14, 0.7, 0.18, 0.4, 0.2, 'fabric'), B(0.58, 0.02, 0.7, 0.18, 0.53, 0.2, 'fabric'), B(0.58, 0.02, 0.7, 0.76, 0.53, 0.2, 'fabric'), B(1.74, 0.45, 0.2, 0.18, 0.4, 0, 'fabric'), B(0.18, 0.3, 0.9, 0, 0.4, 0, 'fabric'), B(0.18, 0.3, 0.9, 1.92, 0.4, 0, 'fabric'), B(0.42, 0.4, 0.14, 0.3, 0.5, 0.18, 'beige'), B(0.42, 0.4, 0.14, 1.38, 0.5, 0.18, 'beige')]);
const sofaL = () => grp('قەنەفەی L', [B(2.6, 0.4, 0.9, 0, 0, 0, 'fabric'), B(0.9, 0.4, 1.0, 1.7, 0, 0.9, 'fabric'), B(2.6, 0.45, 0.2, 0, 0.4, 0, 'fabric'), B(0.2, 0.45, 1.9, 2.4, 0.4, 0, 'fabric'), B(0.18, 0.25, 0.9, 0, 0.4, 0, 'fabric'), B(2.2, 0.08, 0.68, 0.2, 0.4, 0.2, 'beige'), B(0.68, 0.08, 1.0, 1.72, 0.4, 0.9, 'beige')]);
const armchair = () => grp('کورسی دانیشتن', [legs4(0.85, 0.85, 0.1, 0.05, 'darkwood'), B(0.85, 0.3, 0.85, 0, 0.1, 0, 'fabric'), B(0.55, 0.12, 0.65, 0.15, 0.4, 0.2, 'beige'), B(0.55, 0.45, 0.18, 0.15, 0.4, 0, 'fabric'), B(0.15, 0.28, 0.85, 0, 0.4, 0, 'fabric'), B(0.15, 0.28, 0.85, 0.7, 0.4, 0, 'fabric')]);
const coffeeTable = () => grp('مێزی قاوە', [B(1.1, 0.04, 0.6, 0, 0.4, 0, 'wood'), B(1.0, 0.02, 0.5, 0.05, 0.12, 0.05, 'wood'), legs4(1.1, 0.6, 0.4, 0.05, 'darkwood')]);
const sideTable = () => grp('مێزی لاتەنیشت', [C(0.25, 0.03, 0.25, 0.55, 0.25, 'marble', 24), C(0.03, 0.55, 0.25, 0, 0.25, 'gold', 8), C(0.18, 0.02, 0.25, 0, 0.25, 'gold', 20)]);
const tvUnit = () => grp('مێزی تەلەفزیۆن', [B(1.8, 0.45, 0.42, 0, 0.05, 0, 'darkwood'), B(0.6, 0.38, 0.02, 0.03, 0.08, 0.42, 'wood'), B(0.6, 0.38, 0.02, 1.17, 0.08, 0.42, 'wood'), B(1.3, 0.75, 0.05, 0.25, 0.75, 0.15, 'black'), B(1.26, 0.71, 0.01, 0.27, 0.77, 0.2, 'blue'), B(0.3, 0.25, 0.15, 0.75, 0.5, 0.1, 'black')]);
const rug = () => grp('فەرش', [B(2.4, 0.012, 1.7, 0, 0, 0, 'red'), B(2.0, 0.014, 1.3, 0.2, 0, 0.2, 'beige'), B(1.4, 0.016, 0.7, 0.5, 0, 0.5, 'red')]);
const floorLamp = () => grp('چرای سەر زەوی', [C(0.18, 0.03, 0, 0, 0, 'metal'), C(0.015, 1.55, 0, 0.03, 0, 'metal', 8), makeSolidObject(paint(coneSolid(0.24, 0.32, 20, 0, 1.45, 0), 'beige'))]);
const plant = () => grp('ڕووەکی گەورە', [C(0.22, 0.45, 0, 0, 0, 'white', 20), S(0.35, 0, 0.75, 0, 'leaf'), S(0.25, 0.15, 1.05, 0.05, 'leaf'), S(0.22, -0.12, 0.98, -0.08, 'leaf')]);
const curtain = () => { const k = [B(2.2, 0.03, 0.03, 0, 2.5, 0, 'metal')]; for (let i = 0; i < 10; i++) k.push(B(0.11, 2.4, 0.05, i * 0.22, 0.08, (i % 2) * 0.05 + 0.03, 'beige')); return grp('پەردە', k); };
const bookcase = () => { const k = [B(0.9, 2.0, 0.32, 0, 0, 0, 'darkwood')]; [0.05, 0.45, 0.85, 1.25, 1.65].forEach((y, i) => { for (let j = 0; j < 7; j++) k.push(B(0.035 + (j % 3) * 0.01, 0.24 + ((j + i) % 3) * 0.03, 0.22, 0.06 + j * 0.11, y + 0.02, 0.1, ['red', 'blue', 'green', 'beige', 'orange'][(i + j) % 5])); }); return grp('ڕەفەی کتێب', k); };

// bedroom
const bedDouble = () => grp('جێگای دوو کەسی', [B(1.7, 0.32, 2.1, 0, 0, 0, 'darkwood'), B(1.6, 0.22, 2.0, 0.05, 0.32, 0.05, 'white'), B(1.6, 0.05, 1.3, 0.05, 0.53, 0.75, 'blue'), B(1.7, 1.1, 0.08, 0, 0, -0.08, 'darkwood'), B(0.62, 0.14, 0.42, 0.15, 0.54, 0.1, 'white'), B(0.62, 0.14, 0.42, 0.93, 0.54, 0.1, 'white')]);
const bedSingle = () => grp('جێگای یەک کەسی', [B(1.0, 0.3, 2.0, 0, 0, 0, 'wood'), B(0.92, 0.2, 1.92, 0.04, 0.3, 0.04, 'white'), B(0.92, 0.04, 1.2, 0.04, 0.5, 0.76, 'green'), B(1.0, 0.95, 0.06, 0, 0, -0.06, 'wood'), B(0.6, 0.12, 0.38, 0.2, 0.5, 0.1, 'white')]);
const nightstand = () => grp('مێزی سەر جێگا', [B(0.45, 0.5, 0.4, 0, 0.05, 0, 'wood'), legs4(0.45, 0.4, 0.05, 0.04, 'darkwood'), B(0.42, 0.2, 0.02, 0.015, 0.32, 0.4, 'wood'), handleH(0.225, 0.42, 0.42, 0.1), C(0.07, 0.02, 0.3, 0.55, 0.2, 'gold'), C(0.012, 0.25, 0.3, 0.57, 0.2, 'gold', 6), makeSolidObject(paint(coneSolid(0.11, 0.15, 16, 0.3, 0.78, 0.2), 'beige'))]);
const dresser = () => { const k = [B(1.2, 0.8, 0.45, 0, 0.05, 0, 'wood'), legs4(1.2, 0.45, 0.05, 0.05, 'darkwood')]; [0.08, 0.33, 0.58].forEach(y => { k.push(B(1.16, 0.23, 0.02, 0.02, y, 0.45, 'wood')); k.push(handleH(0.6, y + 0.12, 0.47, 0.2)); }); k.push(B(0.8, 0.9, 0.03, 0.2, 0.85, 0.02, 'darkwood'), B(0.72, 0.82, 0.01, 0.24, 0.89, 0.05, 'glass')); return grp('دۆڵابی جل و ئاوێنە', k); };
const vanity = () => grp('مێزی ئارایش', [B(1.0, 0.04, 0.45, 0, 0.72, 0, 'white'), legs4(1.0, 0.45, 0.72, 0.04, 'white'), B(0.6, 0.15, 0.02, 0.2, 0.55, 0.45, 'white'), C(0.32, 0.02, 0.5, 0.9, 0.04, 'gold', 32), rot(at(makeSolidObject(paint(cylSolid(0.3, 0.01, 32), 'glass')), 0.5, 1.15, 0.03), Math.PI / 2, 0, 0)]);
const kidsBed = () => grp('جێگای منداڵ', [B(0.9, 0.25, 1.7, 0, 0, 0, 'pink'), B(0.84, 0.15, 1.64, 0.03, 0.25, 0.03, 'white'), B(0.9, 0.7, 0.05, 0, 0, -0.05, 'pink'), B(0.05, 0.4, 1.0, 0.85, 0.25, 0.3, 'pink'), B(0.55, 0.1, 0.3, 0.17, 0.4, 0.08, 'white')]);

// kitchen
const sinkCounter = () => grp('کەوەنتەری مەغسەڵە', [counterRun({ w: 1.2 }), B(0.7, 0.012, 0.42, 0.25, 0.9, 0.08, 'metal'), B(0.6, 0.01, 0.34, 0.3, 0.902, 0.12, 'black'), C(0.015, 0.3, 0.6, 0.9, 0.06, 'metal', 8), B(0.02, 0.02, 0.15, 0.59, 1.18, 0.06, 'metal')]);
const stove = () => { const k = [B(0.6, 0.86, 0.6, 0, 0, 0, 'metal'), B(0.5, 0.45, 0.02, 0.05, 0.15, 0.6, 'black'), handleH(0.3, 0.66, 0.62, 0.4), B(0.6, 0.02, 0.6, 0, 0.86, 0, 'black')]; [[0.16, 0.16], [0.44, 0.16], [0.16, 0.44], [0.44, 0.44]].forEach(([x, z]) => k.push(C(0.08, 0.015, x, 0.88, z, 'metal', 16))); return grp('تەباخ', k); };
const fridge = () => grp('سەلاجە', [B(0.75, 1.85, 0.7, 0, 0, 0, 'metal'), B(0.73, 0.005, 0.01, 0.01, 1.25, 0.7, 'black'), handleV(0.66, 1.5, 0.72, 0.35), handleV(0.66, 0.8, 0.72, 0.5)]);
const microwave = () => grp('مایکرۆوەیڤ', [B(0.5, 0.3, 0.38, 0, 0, 0, 'black'), B(0.33, 0.24, 0.01, 0.03, 0.03, 0.38, 'glass'), B(0.1, 0.24, 0.01, 0.38, 0.03, 0.38, 'metal')]);
const island = () => grp('دوورگەی چێشتخانە', [counterRun({ w: 1.8, color: 'darkwood' }), B(1.9, 0.04, 1.0, -0.05, 0.9, -0.2, 'marble')]);
const cornerCounter = () => { const a = grp('', counterRun({ w: 2.4 })); const b2 = grp('', counterRun({ w: 1.8 })); at(b2, 0.6, 0, 0); b2.rotation.y = -Math.PI / 2; b2.position.set(0.6, 0, 0.6); b2.updateMatrix(); return grp('کەوەنتەری گۆشە', [a, b2]); };
const barStool = () => grp('کورسی بار', [C(0.2, 0.05, 0, 0.72, 0, 'darkwood', 20), C(0.025, 0.72, 0, 0, 0, 'metal', 8), C(0.2, 0.02, 0, 0, 0, 'metal', 20), makeSolidObject(paint(boxSolid(0.32, 0.015, 0.015, -0.16, 0.3, 0), 'metal'))]);
const diningSet = () => { const k = [B(1.6, 0.04, 0.9, 0, 0.72, 0, 'wood'), legs4(1.6, 0.9, 0.72, 0.06, 'darkwood')]; [[0.25, -0.55, 0], [0.95, -0.55, 0], [0.25, 1.45, Math.PI], [0.95, 1.45, Math.PI]].forEach(([x, z, r]) => { const c = chairObj(); c.position.set(x + (r ? 0.46 : 0), 0, z + (r ? 0 : 0)); c.rotation.y = r; c.updateMatrix(); k.push(c); }); return grp('مێزی نانخواردن و کورسی', k); };
export function chairObj() { return grp('کورسی', [legs4(0.46, 0.46, 0.45, 0.04, 'darkwood', 0), B(0.46, 0.04, 0.46, 0, 0.45, 0, 'wood'), B(0.46, 0.42, 0.04, 0, 0.49, 0, 'wood')]); }

// bathroom
const toilet = () => grp('تەوالێت', [B(0.38, 0.4, 0.5, 0.01, 0, 0.2, 'white'), C(0.2, 0.05, 0.2, 0.4, 0.5, 'white', 24), B(0.4, 0.4, 0.18, 0, 0.4, 0, 'white'), B(0.42, 0.03, 0.2, -0.01, 0.8, -0.01, 'white')]);
const basin = () => grp('مەغسەڵەی حەمام', [B(0.8, 0.55, 0.45, 0, 0.25, 0, 'wood'), B(0.38, 0.5, 0.02, 0.01, 0.27, 0.45, 'wood'), B(0.38, 0.5, 0.02, 0.41, 0.27, 0.45, 'wood'), B(0.82, 0.08, 0.48, -0.01, 0.8, 0, 'white'), C(0.15, 0.01, 0.4, 0.88, 0.25, 'metal', 24), C(0.012, 0.2, 0.4, 0.88, 0.05, 'metal', 8), B(0.7, 0.8, 0.02, 0.05, 1.05, -0.01, 'glass')]);
const bathtub = () => grp('بانیۆ', [B(1.7, 0.55, 0.75, 0, 0, 0, 'white'), B(1.5, 0.02, 0.55, 0.1, 0.54, 0.1, 'water'), C(0.015, 0.2, 0.15, 0.55, 0.05, 'metal', 8)]);
const shower = () => grp('شاوەر', [B(0.9, 0.08, 0.9, 0, 0, 0, 'white'), B(0.01, 1.9, 0.9, 0.89, 0.08, 0, 'glass'), B(0.9, 1.9, 0.01, 0, 0.08, 0.89, 'glass'), C(0.012, 1.1, 0.1, 0.9, 0.05, 'metal', 8), C(0.1, 0.02, 0.18, 2.0, 0.12, 'metal', 16)]);
const towelRack = () => grp('هەڵواسینی خاولی', [B(0.6, 0.02, 0.02, 0, 1.2, 0.08, 'metal'), B(0.5, 0.5, 0.03, 0.05, 0.72, 0.06, 'blue')]);

// office & shop
const officeChair = () => { const k = [C(0.04, 0.4, 0, 0.08, 0, 'metal', 8), B(0.5, 0.08, 0.5, -0.25, 0.48, -0.25, 'black'), B(0.46, 0.55, 0.06, -0.23, 0.58, -0.3, 'black')]; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const l = B(0.3, 0.03, 0.04, 0, 0.06, -0.02, 'metal'); l.rotation.y = a; l.updateMatrix(); k.push(l, C(0.03, 0.06, Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3, 'black', 8)); } return grp('کورسی نووسینگە', k); };
const filingCab = () => { const k = [B(0.45, 1.3, 0.6, 0, 0, 0, 'metal')]; [0.05, 0.37, 0.69, 1.01].forEach(y => { k.push(B(0.41, 0.28, 0.02, 0.02, y, 0.6, 'metal')); k.push(handleH(0.225, y + 0.2, 0.62, 0.12)); }); return grp('دۆڵابی فایل', k); };
const displayShelf = () => { const k = [B(1.0, 1.9, 0.04, 0, 0, 0, 'white'), B(1.0, 0.1, 0.45, 0, 0, 0, 'white')]; [0.4, 0.8, 1.2, 1.6].forEach((y, i) => { k.push(B(1.0, 0.02, 0.4 - i * 0.04, 0, y, 0.04, 'glass')); for (let j = 0; j < 4; j++) k.push(B(0.12, 0.18, 0.12, 0.08 + j * 0.23, y + 0.02, 0.1, ['red', 'yellow', 'green', 'blue'][(i + j) % 4])); }); return grp('ڕەفەی دوکان', k); };
const cashDesk = () => grp('مێزی پارەدان', [shopCounter({ w: 1.4 }), B(0.35, 0.12, 0.3, 0.5, 1.0, 0.05, 'black'), B(0.3, 0.2, 0.02, 0.52, 1.12, 0.05, 'black')]);

export const FURNITURE_CATS = [
  { cat: 'ژووری دانیشتن', icon: 'sofa', items: [
    { id: 'sofa', name: 'قەنەفەی سێ کەسی', make: sofa3 }, { id: 'sofaL', name: 'قەنەفەی L', make: sofaL }, { id: 'armchair', name: 'کورسی دانیشتن', make: armchair },
    { id: 'coffeetable', name: 'مێزی قاوە', make: coffeeTable }, { id: 'sidetable', name: 'مێزی لاتەنیشت', make: sideTable }, { id: 'tvunit', name: 'مێزی تەلەفزیۆن', make: tvUnit },
    { id: 'bookcase', name: 'ڕەفەی کتێب', make: bookcase }, { id: 'rug', name: 'فەرش', make: rug }, { id: 'curtain', name: 'پەردە', make: curtain },
    { id: 'floorlamp', name: 'چرای سەر زەوی', make: floorLamp }, { id: 'plant', name: 'ڕووەکی گەورە', make: plant },
  ] },
  { cat: 'ژووری نووستن', icon: 'bed', items: [
    { id: 'bed', name: 'جێگای دوو کەسی', make: bedDouble }, { id: 'bedsingle', name: 'جێگای یەک کەسی', make: bedSingle }, { id: 'kidsbed', name: 'جێگای منداڵ', make: kidsBed },
    { id: 'wardrobe', name: 'کەنتۆری زیرەک', dyn: 'wardrobe' }, { id: 'nightstand', name: 'مێزی سەر جێگا', make: nightstand },
    { id: 'dresser', name: 'دۆڵابی جل و ئاوێنە', make: dresser }, { id: 'vanity', name: 'مێزی ئارایش', make: vanity },
  ] },
  { cat: 'چێشتخانە', icon: 'wardrobe', items: [
    { id: 'counter', name: 'کەوەنتەری زیرەک', dyn: 'counter' }, { id: 'wallcab', name: 'کەوەنتەری دیوار زیرەک', dyn: 'wallcab' },
    { id: 'cornercounter', name: 'کەوەنتەری گۆشە', make: cornerCounter }, { id: 'sinkcounter', name: 'کەوەنتەری مەغسەڵە', make: sinkCounter },
    { id: 'stove', name: 'تەباخ', make: stove }, { id: 'fridge', name: 'سەلاجە', make: fridge }, { id: 'microwave', name: 'مایکرۆوەیڤ', make: microwave },
    { id: 'island', name: 'دوورگەی چێشتخانە', make: island }, { id: 'diningset', name: 'مێزی نانخواردن و کورسی', make: diningSet },
    { id: 'table', name: 'مێزی زیرەک', dyn: 'table' }, { id: 'chair', name: 'کورسی', make: chairObj }, { id: 'barstool', name: 'کورسی بار', make: barStool },
  ] },
  { cat: 'حەمام', icon: 'pool', items: [
    { id: 'toilet', name: 'تەوالێت', make: toilet }, { id: 'basin', name: 'مەغسەڵەی حەمام', make: basin }, { id: 'bathtub', name: 'بانیۆ', make: bathtub },
    { id: 'shower', name: 'شاوەر', make: shower }, { id: 'towel', name: 'هەڵواسینی خاولی', make: towelRack },
  ] },
  { cat: 'نووسینگە و دوکان', icon: 'table', items: [
    { id: 'desk', name: 'مێزی نووسین زیرەک', dyn: 'desk' }, { id: 'officechair', name: 'کورسی نووسینگە', make: officeChair }, { id: 'filing', name: 'دۆڵابی فایل', make: filingCab },
    { id: 'shopcounter', name: 'کەوەنتەری دوکان زیرەک', dyn: 'shopcounter' }, { id: 'cashdesk', name: 'مێزی پارەدان', make: cashDesk }, { id: 'displayshelf', name: 'ڕەفەی دوکان', make: displayShelf },
    { id: 'shelf', name: 'ڕەفەی زیرەک', dyn: 'shelf' },
  ] },
];
