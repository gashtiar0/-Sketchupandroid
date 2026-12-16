// Dynamic components: parametric models that rebuild themselves, and interactive parts (doors/windows open)
import * as THREE from 'three';
import { boxSolid, Solid, addPolygon, pushPull } from './model.js';
import { V, makeSolidObject } from './viewer.js';
import { counterRun, wallCabinets, wardrobeBody, shopCounter, deskBody } from './furniture.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
const box = (w, h, d, x, y, z, m) => makeSolidObject(paint(boxSolid(w, h, d, x, y, z), m));
function pivot(name, x, y, z, kids) { const g = new THREE.Group(); g.userData = { kind: 'group', name, pivot: true, tag: V.currentTag }; g.position.set(x, y, z); kids.forEach(k => g.add(k)); g.updateMatrix(); return g; }

export const DYN = {
  door: {
    name: 'دەرگای زیرەک', p: { w: 0.9, h: 2.1, open: 0 }, axes: { x: 'w', y: 'h' },
    labels: { w: 'پانی', h: 'بەرزی' },
    build(p) {
      const f = 0.06, t = 0.12;
      const leaf = pivot('لەتی دەرگا', f, 0.01, 0.04 + 0.04, [box(p.w, p.h - 0.02, 0.04, 0, 0, -0.04, 'wood'), box(0.12, 0.03, 0.05, p.w - 0.18, p.h * 0.47, 0, 'gold')]);
      leaf.rotation.y = -p.open * Math.PI / 2; leaf.updateMatrix();
      return [box(f, p.h + 0.01, t, 0, 0, 0, 'darkwood'), box(f, p.h + 0.01, t, p.w + f, 0, 0, 'darkwood'), box(p.w + 2 * f, f, t, 0, p.h + 0.01, 0, 'darkwood'), leaf];
    },
  },
  window: {
    name: 'پەنجەرەی زیرەک', p: { w: 1.2, h: 1.2, open: 0 }, axes: { x: 'w', y: 'h' }, labels: { w: 'پانی', h: 'بەرزی' },
    build(p) {
      const f = 0.06, fr = 'white', sw = (p.w - 2 * f) / 2;
      const sash = (x0, dir) => pivot('لەتی پەنجەرە', x0, f, 0.05, [box(sw, p.h - 2 * f, 0.01, dir > 0 ? 0 : -sw, 0, 0, 'glass'), box(0.03, p.h - 2 * f, 0.05, dir > 0 ? 0 : -0.03, 0, -0.02, fr), box(0.03, p.h - 2 * f, 0.05, dir > 0 ? sw - 0.03 : -sw, 0, -0.02, fr)]);
      const L = sash(f, 1), R = sash(p.w - f, -1);
      L.rotation.y = -p.open * Math.PI * 0.45; R.rotation.y = p.open * Math.PI * 0.45; L.updateMatrix(); R.updateMatrix();
      return [box(p.w, f, 0.1, 0, 0, 0, fr), box(p.w, f, 0.1, 0, p.h - f, 0, fr), box(f, p.h, 0.1, 0, 0, 0, fr), box(f, p.h, 0.1, p.w - f, 0, 0, fr), box(p.w + 0.1, 0.04, 0.22, -0.05, -0.04, -0.06, 'marble'), L, R];
    },
  },
  stairs: {
    name: 'پلیکانەی زیرەک', p: { h: 3, w: 1.0, run: 0.28 }, axes: { y: 'h', z: 'w' }, labels: { h: 'بەرزی گشتی', w: 'پانی', run: 'قووڵی پلە' },
    build(p) {
      const n = Math.max(2, Math.round(p.h / 0.17)); const rise = p.h / n;
      const pts = [[0, 0]]; for (let i = 0; i < n; i++) { pts.push([i * p.run, (i + 1) * rise]); pts.push([(i + 1) * p.run, (i + 1) * rise]); } pts.push([n * p.run, 0]);
      const s = new Solid(); const ids = addPolygon(s, pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), new THREE.Vector3(0, 0, 1)); pushPull(s, ids[0], p.w);
      const o = makeSolidObject(paint(s, 'concrete'), n + ' پلە');
      return [o];
    },
    info: p => 'ژمارەی پلە: ' + Math.max(2, Math.round(p.h / 0.17)),
  },
  shelf: {
    name: 'ڕەفەی زیرەک', p: { w: 1.0, h: 1.8, d: 0.3 }, axes: { x: 'w', y: 'h', z: 'd' }, labels: { w: 'پانی', h: 'بەرزی', d: 'قووڵی' },
    build(p) {
      const n = Math.max(2, Math.round(p.h / 0.4)) + 1; const t = 0.03;
      const k = [box(t, p.h, p.d, 0, 0, 0, 'wood'), box(t, p.h, p.d, p.w - t, 0, 0, 'wood'), box(p.w, p.h, 0.01, 0, 0, 0, 'darkwood')];
      for (let i = 0; i < n; i++) k.push(box(p.w - 2 * t, t, p.d, t, i * (p.h - t) / (n - 1), 0, 'wood'));
      return k;
    },
    info: p => 'ژمارەی ڕەف: ' + (Math.max(2, Math.round(p.h / 0.4)) + 1),
  },
  fence: {
    name: 'پەرژینی زیرەک', p: { len: 3, h: 1.1 }, axes: { x: 'len', y: 'h' }, labels: { len: 'درێژی', h: 'بەرزی' },
    build(p) {
      const n = Math.max(2, Math.round(p.len / 0.24)); const k = [box(p.len, 0.08, 0.05, 0, p.h * 0.27, 0, 'wood'), box(p.len, 0.08, 0.05, 0, p.h * 0.73, 0, 'wood')];
      for (let i = 0; i <= n; i++) k.push(box(0.08, p.h, 0.03, i * (p.len - 0.08) / n, 0, 0.05, 'wood'));
      return k;
    },
  },
  table: {
    name: 'مێزی زیرەک', p: { w: 1.6, d: 0.9, h: 0.75 }, axes: { x: 'w', z: 'd', y: 'h' }, labels: { w: 'درێژی', d: 'پانی', h: 'بەرزی' },
    build(p) {
      const k = [box(p.w, 0.04, p.d, 0, p.h - 0.04, 0, 'wood')];
      [[0.05, 0.05], [p.w - 0.11, 0.05], [0.05, p.d - 0.11], [p.w - 0.11, p.d - 0.11]].forEach(([x, z]) => k.push(box(0.06, p.h - 0.04, 0.06, x, 0, z, 'darkwood')));
      if (p.w > 2.4) k.push(box(0.06, p.h - 0.04, 0.06, p.w / 2 - 0.03, 0, 0.05), box(0.06, p.h - 0.04, 0.06, p.w / 2 - 0.03, 0, p.d - 0.11));
      return k;
    },
  },
};

Object.assign(DYN, {
  counter: { name: 'کەوەنتەری چێشتخانە', p: { w: 2.4, h: 0.9, d: 0.6 }, axes: { x: 'w', y: 'h', z: 'd' }, labels: { w: 'درێژی', h: 'بەرزی', d: 'قووڵی' }, build: p => counterRun(p), info: p => 'ژمارەی دەرگا: ' + Math.max(1, Math.round(p.w / 0.6)) },
  wallcab: { name: 'کەوەنتەری دیوار', p: { w: 2.4, h: 0.7, d: 0.35, y: 1.45 }, axes: { x: 'w', z: 'd' }, labels: { w: 'درێژی', h: 'بەرزی', y: 'بەرزی لە زەوی' }, build: p => wallCabinets(p), info: p => 'ژمارەی دەرگا: ' + Math.max(1, Math.round(p.w / 0.6)) },
  wardrobe: { name: 'کەنتۆر', p: { w: 1.5, h: 2.2, d: 0.6 }, axes: { x: 'w', y: 'h', z: 'd' }, labels: { w: 'پانی', h: 'بەرزی', d: 'قووڵی' }, build: p => wardrobeBody(p), info: p => 'ژمارەی دەرگا: ' + Math.max(1, Math.round(p.w / 0.5)) },
  shopcounter: { name: 'کەوەنتەری دوکان', p: { w: 2.0, h: 1.0, d: 0.6 }, axes: { x: 'w', y: 'h', z: 'd' }, labels: { w: 'درێژی', h: 'بەرزی', d: 'قووڵی' }, build: p => shopCounter(p) },
  desk: { name: 'مێزی نووسین', p: { w: 1.4, d: 0.7, h: 0.75 }, axes: { x: 'w', y: 'h', z: 'd' }, labels: { w: 'درێژی', d: 'پانی', h: 'بەرزی' }, build: p => deskBody(p) },
});
export function createDyn(type) {
  const d = DYN[type]; const g = new THREE.Group();
  g.userData = { kind: 'group', name: d.name, comp: d.name, tag: V.currentTag, dyn: { type, p: { ...d.p } } };
  regen(g); return g;
}
export function regen(g) {
  const d = DYN[g.userData.dyn.type]; if (!d) return;
  g.children.slice().forEach(c => { g.remove(c); c.traverse(x => x.geometry?.dispose()); });
  d.build(g.userData.dyn.p).flat(3).forEach(c => g.add(c));
  V.dirty = true;
}
export const isDyn = o => !!(o?.userData?.dyn && DYN[o.userData.dyn.type]);
// convert a scale applied by the scale tool into parameters (like SketchUp's scaled dynamic components)
export function absorbScale(g) {
  if (!isDyn(g)) return false;
  const d = DYN[g.userData.dyn.type]; const p = g.userData.dyn.p; let changed = false;
  for (const ax of ['x', 'y', 'z']) { const k = d.axes[ax]; const s = g.scale[ax]; if (k && Math.abs(s - 1) > 1e-4) { p[k] = Math.max(0.05, p[k] * Math.abs(s)); changed = true; } }
  if (!changed) return false;
  g.scale.set(1, 1, 1); g.updateMatrix(); regen(g); return true;
}
// animate door/window opening
export function interact(g, done) {
  if (!isDyn(g) || !('open' in g.userData.dyn.p)) return false;
  const p = g.userData.dyn.p; const from = p.open, to = from > 0.5 ? 0 : 1; const t0 = performance.now();
  const prev = V.anim;
  V.anim = () => {
    const k = Math.min(1, (performance.now() - t0) / 600); const e = k * k * (3 - 2 * k);
    p.open = from + (to - from) * e;
    const pv = g.children.filter(c => c.userData.pivot);
    if (g.userData.dyn.type === 'door') pv.forEach(c => { c.rotation.y = -p.open * Math.PI / 2; c.updateMatrix(); });
    else pv.forEach((c, i) => { c.rotation.y = (i ? 1 : -1) * p.open * Math.PI * 0.45; c.updateMatrix(); });
    V.dirty = true;
    if (k >= 1) { V.anim = prev; done?.(); }
  };
  return true;
}
