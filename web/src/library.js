// Built-in offline model library (procedural, editable)
import * as THREE from 'three';
import { boxSolid, cylSolid, coneSolid, sphereSolid, Solid, addPolygon, pushPull, geometryToSolid } from './model.js';
import { makeSolidObject } from './viewer.js';
import { createDyn } from './dynamic.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
const part = (s, m, name = '') => makeSolidObject(paint(s, m), name);
function group(name, parts) {
  const g = new THREE.Group(); g.userData = { kind: 'group', name, comp: name, tag: 'بێ تاگ' };
  parts.forEach(p => g.add(p)); return g;
}
const box = (w, h, d, x, y, z, m) => part(boxSolid(w, h, d, x, y, z), m);
function extrudeProfile(pts2, depth, m, plane = 'xy') {
  // pts2 in (u,v) -> plane xy at z=0, extruded along +z
  const s = new Solid();
  const P = pts2.map(([u, v]) => plane === 'xy' ? new THREE.Vector3(u, v, 0) : new THREE.Vector3(u, 0, v));
  const ids = addPolygon(s, P, plane === 'xy' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0));
  pushPull(s, ids[0], depth);
  return paint(s, m);
}

export const LIBRARY = [
  { cat: 'خانوو و بیناسازی', icon: 'home', items: [
    { id: 'door', name: 'دەرگای زیرەک', make: () => createDyn('door') },
    { id: 'window', name: 'پەنجەرەی زیرەک', make: () => createDyn('window') },
    { id: 'window2', name: 'پەنجەرەی ئاسایی', make: windowM },
    { id: 'stairs', name: 'پلیکانەی زیرەک', make: () => createDyn('stairs') },
    { id: 'wall', name: 'دیوار', make: () => group('دیوار', [box(4, 3, 0.2, 0, 0, 0, 'plaster')]) },
    { id: 'column', name: 'ستوون', make: column },
    { id: 'roof', name: 'سەربانی دوو لا', make: gableRoof },
    { id: 'fence', name: 'پەرژینی زیرەک', make: () => createDyn('fence') },
    { id: 'pool', name: 'مەلەوانگە', make: pool },
  ] },
  { cat: 'مۆبیلیات', icon: 'sofa', items: [
    { id: 'sofa', name: 'قەنەفە', make: sofa },
    { id: 'chair', name: 'کورسی', make: chair },
    { id: 'table', name: 'مێزی زیرەک', make: () => createDyn('table') },
    { id: 'roundtable', name: 'مێزی خڕ', make: roundTable },
    { id: 'bed', name: 'جێگای نووستن', make: bed },
    { id: 'wardrobe', name: 'دۆڵاب', make: wardrobe },
    { id: 'kitchen', name: 'چێشتخانە', make: kitchen },
    { id: 'shelf', name: 'ڕەفەی زیرەک', make: () => createDyn('shelf') },
    { id: 'tv', name: 'تەلەفزیۆن', make: tv },
    { id: 'lamp', name: 'چرا', make: lamp },
    { id: 'pot', name: 'گوڵدان', make: flowerPot },
  ] },
  { cat: 'دار و بەرد', icon: 'tree', items: [
    { id: 'tree', name: 'درەخت', make: tree },
    { id: 'pine', name: 'سنەوبەر', make: pine },
    { id: 'palm', name: 'دارخورما', make: palm },
    { id: 'smalltree', name: 'داری بچووک', make: smallTree },
    { id: 'bush', name: 'دەوەن', make: () => group('دەوەن', [part(sphereSolid(0.5, 10, 0, 0.45, 0), 'leaf')]) },
    { id: 'rock', name: 'بەرد', make: () => group('بەرد', [part(rockSolid(0.6, 3), 'stone')]) },
    { id: 'bigrock', name: 'بەردی گەورە', make: () => group('بەردی گەورە', [part(rockSolid(1.6, 11), 'stone')]) },
    { id: 'stones', name: 'کۆمەڵە بەرد', make: stones },
    { id: 'path', name: 'ڕێگای بەرد', make: stonePath },
  ] },
  { cat: 'پەیکەر', icon: 'sculpt', sculpt: true, items: [
    { id: 's_head', name: 'سەر', sculpt: 'head' },
    { id: 's_sphere', name: 'گۆ', sculpt: 'sphere' },
    { id: 's_box', name: 'سندوق', sculpt: 'box' },
    { id: 's_cyl', name: 'لوولە', sculpt: 'cyl' },
    { id: 's_plane', name: 'ڕووتەخت', sculpt: 'plane' },
  ] },
  { cat: 'خەڵک و ئۆتۆمبێل', icon: 'car', items: [
    { id: 'person', name: 'مرۆڤ', make: person },
    { id: 'car', name: 'ئۆتۆمبێل', make: car },
    { id: 'bench', name: 'کورسی پارک', make: bench },
    { id: 'streetlight', name: 'گڵۆپی شەقام', make: streetLight },
  ] },
  { cat: 'شێوە سەرەتاییەکان', icon: 'cube', items: [
    { id: 'cube', name: 'شەشپاڵوو', make: () => group('شەشپاڵوو', [box(1, 1, 1, -0.5, 0, -0.5, null)]) },
    { id: 'cyl', name: 'لوولە', make: () => group('لوولە', [part(cylSolid(0.5, 1, 24), null)]) },
    { id: 'cone', name: 'قوچەک', make: () => group('قوچەک', [part(coneSolid(0.5, 1, 24), null)]) },
    { id: 'sphere', name: 'گۆ', make: () => group('گۆ', [part(sphereSolid(0.5, 12, 0, 0.5, 0), null)]) },
    { id: 'pyramid', name: 'هەرەم', make: () => group('هەرەم', [part(coneSolid(0.7, 1, 4), null)]) },
  ] },
];

function rnd(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
export function rockSolid(r, seed = 1, x = 0, z = 0) {
  const R = rnd(seed); const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position; const v = new THREE.Vector3();
  const cache = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const k = v.toArray().map(n => n.toFixed(4)).join();
    if (!cache.has(k)) cache.set(k, 0.7 + R() * 0.5);
    const f = cache.get(k); v.multiplyScalar(f); v.y = v.y < 0 ? v.y * 0.25 : v.y * 0.7; v.x *= 1.15;
    p.setXYZ(i, v.x + x, v.y + r * 0.2, v.z + z);
  }
  return sphereFromGeo(g);
}
function sphereFromGeo(g) { return geometryToSolid(g, null, false, false); }
function palm() {
  const k = [];
  for (let i = 0; i < 6; i++) { const c = part(cylSolid(0.16 - i * 0.012, 0.75, 8, i * 0.06, i * 0.72, 0), 'darkwood'); k.push(c); }
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2; const l = part(boxSolid(1.8, 0.04, 0.45, 0, 0, -0.22), 'leaf');
    l.position.set(0.36, 4.3, 0); l.rotation.set(0, a, -0.35); l.updateMatrix(); k.push(l);
  }
  return group('دارخورما', k);
}
function smallTree() { return group('داری بچووک', [part(cylSolid(0.07, 1.0, 8), 'darkwood'), part(sphereSolid(0.6, 10, 0, 1.5, 0), 'leaf')]); }
function flowerPot() { return group('گوڵدان', [part(cylSolid(0.18, 0.35, 16), 'orange'), part(sphereSolid(0.28, 8, 0, 0.55, 0), 'leaf'), part(sphereSolid(0.08, 6, 0.1, 0.78, 0.05), 'pink'), part(sphereSolid(0.07, 6, -0.12, 0.72, -0.05), 'red')]); }
function stones() { const k = []; [[0, 0, 0.35, 2], [0.6, 0.2, 0.25, 5], [-0.4, 0.5, 0.2, 7], [0.2, -0.5, 0.3, 9], [-0.6, -0.3, 0.18, 13]].forEach(([x, z, r, sd]) => k.push(part(rockSolid(r, sd, x, z), 'stone'))); return group('کۆمەڵە بەرد', k); }
function stonePath() { const k = []; for (let i = 0; i < 8; i++) { const s = cylSolid(0.28, 0.05, 10, (i % 2) * 0.25, 0, i * 0.7); k.push(part(s, 'stone')); } return group('ڕێگای بەرد', k); }

function chair() {
  const p = [];
  [[0, 0], [0.42, 0], [0, 0.42], [0.42, 0.42]].forEach(([x, z]) => p.push(box(0.04, 0.45, 0.04, x, 0, z, 'darkwood')));
  p.push(box(0.46, 0.04, 0.46, 0, 0.45, 0, 'wood'));
  p.push(box(0.46, 0.45, 0.04, 0, 0.49, 0, 'wood'));
  return group('کورسی', p);
}
function table(w, d) {
  const p = [box(w, 0.04, d, 0, 0.72, 0, 'wood')];
  [[0.05, 0.05], [w - 0.11, 0.05], [0.05, d - 0.11], [w - 0.11, d - 0.11]].forEach(([x, z]) => p.push(box(0.06, 0.72, 0.06, x, 0, z, 'darkwood')));
  return group('مێز', p);
}
function roundTable() { return group('مێزی خڕ', [part(cylSolid(0.6, 0.04, 32, 0, 0.72, 0), 'marble'), part(cylSolid(0.05, 0.72, 12), 'metal'), part(cylSolid(0.3, 0.03, 24), 'metal')]); }
function sofa() {
  return group('قەنەفە', [box(2, 0.42, 0.9, 0, 0, 0, 'fabric'), box(2, 0.45, 0.2, 0, 0.42, 0, 'fabric'), box(0.18, 0.25, 0.9, 0, 0.42, 0, 'fabric'), box(0.18, 0.25, 0.9, 1.82, 0.42, 0, 'fabric')]);
}
function bed() {
  return group('جێگای نووستن', [box(1.6, 0.3, 2.05, 0, 0, 0, 'darkwood'), box(1.55, 0.22, 2.0, 0.025, 0.3, 0.025, 'white'), box(1.6, 1.0, 0.06, 0, 0, -0.06, 'darkwood'), box(0.6, 0.12, 0.4, 0.15, 0.52, 0.1, 'beige'), box(0.6, 0.12, 0.4, 0.85, 0.52, 0.1, 'beige')]);
}
function wardrobe() { return group('دۆڵاب', [box(1.8, 2.2, 0.6, 0, 0, 0, 'wood'), box(0.02, 2.1, 0.01, 0.89, 0.05, 0.6, 'darkwood'), box(0.03, 0.25, 0.03, 0.8, 1.0, 0.61, 'metal'), box(0.03, 0.25, 0.03, 0.97, 1.0, 0.61, 'metal')]); }
function kitchen() {
  return group('چێشتخانە', [box(2.4, 0.86, 0.6, 0, 0, 0, 'white'), box(2.4, 0.04, 0.62, 0, 0.86, 0, 'marble'), box(2.4, 0.7, 0.35, 0, 1.5, 0, 'white'), box(0.5, 0.02, 0.4, 1.6, 0.9, 0.1, 'metal')]);
}
function tv() { return group('تەلەفزیۆن', [box(1.6, 0.45, 0.4, 0, 0, 0, 'darkwood'), box(1.2, 0.7, 0.05, 0.2, 0.6, 0.15, 'black'), box(0.2, 0.15, 0.15, 0.7, 0.45, 0.1, 'black')]); }
function lamp() { return group('چرا', [part(cylSolid(0.15, 0.03, 16), 'metal'), part(cylSolid(0.015, 1.5, 8), 'metal'), part(coneSolid(0.22, 0.3, 16, 0, 1.4, 0), 'beige')]); }
function shelf() { const p = [box(0.03, 1.8, 0.3, 0, 0, 0, 'wood'), box(0.03, 1.8, 0.3, 0.97, 0, 0, 'wood')]; for (let i = 0; i < 5; i++) p.push(box(0.94, 0.03, 0.3, 0.03, i * 0.44, 0, 'wood')); return group('ڕەفە', p); }
function door() {
  return group('دەرگا', [box(0.06, 2.1, 0.12, 0, 0, 0, 'darkwood'), box(0.06, 2.1, 0.12, 0.96, 0, 0, 'darkwood'), box(1.02, 0.06, 0.12, 0, 2.1, 0, 'darkwood'), box(0.9, 2.08, 0.04, 0.06, 0.01, 0.04, 'wood'), box(0.12, 0.03, 0.05, 0.8, 1.0, 0.08, 'gold')]);
}
function windowM() {
  const fr = 'white';
  return group('پەنجەرە', [box(1.2, 0.06, 0.1, 0, 0, 0, fr), box(1.2, 0.06, 0.1, 0, 1.14, 0, fr), box(0.06, 1.2, 0.1, 0, 0, 0, fr), box(0.06, 1.2, 0.1, 1.14, 0, 0, fr), box(0.04, 1.08, 0.08, 0.58, 0.06, 0.01, fr), box(1.08, 1.08, 0.01, 0.06, 0.06, 0.045, 'glass'), box(1.3, 0.04, 0.2, -0.05, -0.04, -0.05, 'marble')]);
}
function stairs(n, w, rise, run) {
  const pts = [[0, 0]];
  for (let i = 0; i < n; i++) { pts.push([i * run, (i + 1) * rise]); pts.push([(i + 1) * run, (i + 1) * rise]); }
  pts.push([n * run, 0]);
  return group('پلیکانە', [makeSolidObject(extrudeProfile(pts, w, 'concrete'))]);
}
function column() { return group('ستوون', [box(0.5, 0.1, 0.5, -0.25, 0, -0.25, 'stone'), part(cylSolid(0.18, 2.8, 24, 0, 0.1, 0), 'marble'), box(0.5, 0.1, 0.5, -0.25, 2.9, -0.25, 'stone')]); }
function fence() { const p = [box(3, 0.08, 0.05, 0, 0.3, 0, 'wood'), box(3, 0.08, 0.05, 0, 0.8, 0, 'wood')]; for (let i = 0; i <= 12; i++) p.push(box(0.08, 1.1, 0.03, i * 0.24, 0, 0.05, 'wood')); return group('پەرژین', p); }
function gableRoof() {
  const s = extrudeProfile([[0, 0], [6, 0], [3, 1.8]], 8, 'roof');
  return group('سەربان', [makeSolidObject(s)]);
}
function pool() { return group('مەلەوانگە', [box(8, 0.2, 0.3, 0, 0, 0, 'tile'), box(8, 0.2, 0.3, 0, 0, 3.7, 'tile'), box(0.3, 0.2, 3.4, 0, 0, 0.3, 'tile'), box(0.3, 0.2, 3.4, 7.7, 0, 0.3, 'tile'), box(7.4, 0.12, 3.4, 0.3, 0, 0.3, 'water')]); }
function tree() { return group('درەخت', [part(cylSolid(0.15, 2.2, 10), 'darkwood'), part(sphereSolid(1.3, 12, 0, 3.2, 0), 'leaf'), part(sphereSolid(0.9, 12, 0.7, 2.7, 0.3), 'leaf')]); }
function pine() { return group('سنەوبەر', [part(cylSolid(0.12, 1, 8), 'darkwood'), part(coneSolid(1.2, 2.2, 12, 0, 0.8, 0), 'leaf'), part(coneSolid(0.9, 1.8, 12, 0, 2.0, 0), 'leaf'), part(coneSolid(0.6, 1.4, 12, 0, 3.1, 0), 'leaf')]); }
function bench() { const p = [box(1.8, 0.05, 0.45, 0, 0.42, 0, 'wood'), box(1.8, 0.35, 0.05, 0, 0.55, 0, 'wood')]; [0.1, 1.62].forEach(x => p.push(box(0.08, 0.42, 0.45, x, 0, 0, 'metal'))); return group('کورسی پارک', p); }
function car() {
  const body = extrudeProfile([[0, 0.3], [4.3, 0.3], [4.3, 0.85], [3.3, 0.95], [2.7, 1.45], [1.2, 1.45], [0.7, 0.95], [0, 0.85]], 1.75, 'red');
  const p = [makeSolidObject(body)];
  [[0.85, 0], [3.4, 0], [0.85, 1.75], [3.4, 1.75]].forEach(([x, z]) => {
    const w = part(cylSolid(0.32, 0.22, 20), 'black'); w.rotation.x = Math.PI / 2; w.position.set(x, 0.32, z + (z ? 0.11 : -0.11)); w.updateMatrix(); p.push(w);
  });
  const glass = box(1.3, 0.4, 1.6, 1.35, 1.0, 0.075, 'glass'); p.push(glass);
  return group('ئۆتۆمبێل', p);
}
function person() {
  const pts = [[0, 0], [0.12, 0], [0.18, 0.8], [0.24, 0], [0.36, 0], [0.34, 0.95], [0.42, 1.45], [0.4, 1.0], [0.48, 1.0], [0.46, 1.5], [0.32, 1.55], [0.3, 1.6], [0.32, 1.7], [0.18, 1.78], [0.06, 1.7], [0.06, 1.6], [0.04, 1.55], [-0.1, 1.5], [-0.12, 1.0], [-0.04, 1.0], [-0.06, 1.45], [0.02, 0.95]];
  const s = new Solid(); addPolygon(s, pts.map(([x, y]) => new THREE.Vector3(x - 0.18, y, 0)), new THREE.Vector3(0, 0, 1)); paint(s, 'blue');
  return group('مرۆڤ', [makeSolidObject(s)]);
}
function streetLight() { return group('گڵۆپی شەقام', [part(cylSolid(0.08, 5, 12), 'metal'), box(1.0, 0.06, 0.08, 0, 4.9, -0.04, 'metal'), box(0.4, 0.1, 0.25, 0.75, 4.82, -0.125, 'yellow')]); }
