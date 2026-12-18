// Ready-made starter projects (templates)
import * as THREE from 'three';
import { Solid, boxSolid, addPolygon, pushPull, faceNormal } from './model.js';
import { V, makeSolidObject } from './viewer.js';
import { LIBRARY } from './library.js';
import { createDyn, regen } from './dynamic.js';
import { startShape } from './sculpt.js';
import { rockSolid } from './library.js';
import { terrainGrid } from './features.js';
import { offsetFace } from './model.js';
import { generateKitchen } from './kitchen.js';

const paint = (s, m) => { s.faces.forEach(f => f.m = m); return s; };
const ALIAS = { tv: 'tvunit', lamp: 'floorlamp', kitchen: 'counter', roundtable: 'coffeetable' };
const lib = id0 => { const id = ALIAS[id0] || id0; for (const c of LIBRARY) for (const it of c.items) if (it.id === id) return it.make(); return null; };
function put(o, x, z, rotY = 0, y = 0) { o.position.set(x, y, z); o.rotation.y = rotY; o.updateMatrix(); V.world.add(o); return o; }
function grp(name, kids) { const g = new THREE.Group(); g.userData = { kind: 'group', name, tag: V.currentTag }; kids.forEach(k => g.add(k)); V.world.add(g); return g; }

// wall from (x0,z0) to (x1,z1) (axis aligned), thickness t, height h; openings: [{at, w, h, sill, door, win}]
export function wall(x0, z0, x1, z1, t = 0.2, h = 3, openings = [], mat = 'plaster') {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const s = paint(boxSolid(L, h, t, 0, 0, 0), mat);
  for (const op of openings) {
    const fi = s.faces.findIndex(f => faceNormal(s, f).z > 0.9);
    if (fi < 0) break;
    const y0 = op.sill || 0, y1 = Math.min(h - 0.001, y0 + op.h);
    const ids = addPolygon(s, [new THREE.Vector3(op.at, y0, t), new THREE.Vector3(op.at + op.w, y0, t), new THREE.Vector3(op.at + op.w, y1, t), new THREE.Vector3(op.at, y1, t)], new THREE.Vector3(0, 0, 1));
    if (ids.length) pushPull(s, ids[0], -t);
  }
  const o = makeSolidObject(s, 'دیوار');
  const ang = Math.atan2(-(z1 - z0), x1 - x0);
  o.position.set(x0, 0, z0); o.rotation.y = ang; o.updateMatrix();
  V.world.add(o);
  const u = new THREE.Vector3(Math.cos(ang), 0, -Math.sin(ang)), n = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
  for (const op of openings) {
    if (!op.door && !op.win) continue;
    const c = createDyn(op.door ? 'door' : 'window'); const P = c.userData.dyn.p;
    if (op.door) { P.w = op.w - 0.12; P.h = op.h - 0.07; } else { P.w = op.w; P.h = op.h; }
    regen(c);
    const base = new THREE.Vector3(x0, op.door ? 0 : (op.sill || 0), z0).addScaledVector(u, op.at).addScaledVector(n, t / 2 - 0.06);
    c.position.copy(base); c.rotation.y = ang; c.updateMatrix(); V.world.add(c);
  }
  return o;
}
function floor(x, z, w, d, mat = 'parquet', y = -0.15, th = 0.15) { V.world.add(makeSolidObject(paint(boxSolid(w, th, d, x, y, z), mat), 'زەوی ژوور')); }
function room(W, D, H, opts) {
  const t = 0.2;
  floor(-t, -t, W + 2 * t, D + 2 * t, opts.floor || 'parquet');
  wall(-t, -t, W + t, -t, t, H, opts.back || [], opts.wall);
  wall(W + t, D + t, -t, D + t, t, H, opts.front || [], opts.wall);
  wall(-t, D, -t, 0, t, H, opts.left || [], opts.wall);
  wall(W + t, 0, W + t, D, t, H, opts.right || [], opts.wall);
}

export const TEMPLATES = [
  { id: 'kitL', cat: 'kitchen', view: 'high', name: 'چێشتخانەی L — سپی', desc: '3.6 × 2.6 م، چوارچێوەدار', build() { generateKitchen({ layout: 'L', A: 3.6, B: 2.6, wallCabs: true, upper: false, tall: true, room: true, door: 'shaker', color: 'white', handle: 'bar', top: 'marble', splash: 'oak' }); } },
  { id: 'kitU', cat: 'kitchen', view: 'high', name: 'چێشتخانەی U — گوێز', desc: '4.2 × 2.8 م، کابینەی سەقف', build() { generateKitchen({ layout: 'U', A: 4.2, B: 2.8, C: 2.8, wallCabs: true, upper: true, tall: true, room: true, door: 'flat', color: 'walnut', handle: 'none', top: 'granite', splash: 'white' }); } },
  { id: 'kitI', cat: 'kitchen', view: 'high', name: 'چێشتخانەی ڕاست — کلاسیک', desc: '4 م، دەرگای کەوانەیی', build() { generateKitchen({ layout: 'I', A: 4.0, wallCabs: true, upper: false, tall: true, room: true, door: 'classic', color: 'cream', handle: 'knob', top: 'marble', splash: 'tile' }); } },
  { id: 'kitG', cat: 'kitchen', view: 'high', name: 'چێشتخانەی دوو ڕیز — شین', desc: '3.6 م، دوو ڕیزی بەرامبەر', build() { generateKitchen({ layout: 'G', A: 3.6, gap: 1.2, wallCabs: true, upper: false, tall: true, room: true, door: 'shaker', color: 'navy', handle: 'bar', top: 'white', splash: 'marble' }); } },
  { id: 'empty', cat: '', name: 'پڕۆژەی بەتاڵ', desc: 'دەست پێبکە لە سفرەوە', build() { } },
  {
    id: 'living', cat: 'room', view: 'high', name: 'ژووری دانیشتن', desc: '5×4 م — قەنەفە، تەلەفزیۆن، پەنجەرە', build() {
      room(5, 4, 3, { back: [{ at: 1.9, w: 1.6, h: 1.3, sill: 0.9, win: 1 }], front: [{ at: 0.6, w: 1.0, h: 2.15, door: 1 }] });
      put(lib('sofa'), 1.5, 2.9, Math.PI); put(lib('tv'), 1.7, 0.1, 0); put(lib('roundtable'), 2.5, 2.0); put(lib('lamp'), 4.5, 3.5); put(lib('shelf'), 4.6, 0.6, -Math.PI / 2);
    },
  },
  {
    id: 'bedroom', cat: 'room', view: 'high', name: 'ژووری نووستن', desc: '4×4 م — جێگا، دۆڵاب، پەنجەرە', build() {
      room(4, 4, 3, { right: [{ at: 1.2, w: 1.4, h: 1.3, sill: 0.9, win: 1 }], front: [{ at: 2.9, w: 1.0, h: 2.15, door: 1 }], floor: 'wood' });
      put(lib('bed'), 1.2, 0.15); put(lib('wardrobe'), 0.1, 3.3, 0); put(lib('lamp'), 3.4, 0.5);
    },
  },
  {
    id: 'kitchen', cat: 'room', view: 'high', name: 'چێشتخانە', desc: '4×3.5 م — دۆڵاب، مێز و کورسی', build() {
      room(4, 3.5, 3, { back: [{ at: 1.6, w: 1.0, h: 1.0, sill: 1.2, win: 1 }], front: [{ at: 0.4, w: 1.0, h: 2.15, door: 1 }], floor: 'tile' });
      put(lib('kitchen'), 0.4, 0.05); const t = put(createDyn('table'), 1.2, 1.9); void t;
      [[1.4, 1.4, 0], [2.2, 1.4, 0], [1.4, 3.1, Math.PI], [2.2, 3.1, Math.PI]].forEach(([x, z, r]) => put(lib('chair'), x, z, r));
    },
  },
  {
    id: 'house', cat: 'room', name: 'خانووی یەک نهۆم', desc: '10×8 م — 3 ژوور، سەربان، باخچە', build() {
      const t = 0.25, H = 3.2, W = 10, D = 8;
      floor(-t, -t, W + 2 * t, D + 2 * t, 'tile', -0.3, 0.3);
      wall(-t, -t, W + t, -t, t, H, [{ at: 1.5, w: 1.4, h: 1.3, sill: 1, win: 1 }, { at: 6.5, w: 1.4, h: 1.3, sill: 1, win: 1 }], 'brick');
      wall(W + t, D + t, -t, D + t, t, H, [{ at: 1.5, w: 1.6, h: 1.4, sill: 0.9, win: 1 }, { at: 4.6, w: 1.1, h: 2.2, door: 1 }, { at: 7.4, w: 1.6, h: 1.4, sill: 0.9, win: 1 }], 'brick');
      wall(-t, D, -t, 0, t, H, [{ at: 3.3, w: 1.2, h: 1.3, sill: 1, win: 1 }], 'brick');
      wall(W + t, 0, W + t, D, t, H, [{ at: 3.0, w: 1.2, h: 1.3, sill: 1, win: 1 }], 'brick');
      wall(4, 0, 4, 4.5, 0.15, H, [{ at: 3.2, w: 0.95, h: 2.1, door: 1 }], 'plaster');
      wall(0, 4.5, 4, 4.5, 0.15, H, [{ at: 1.5, w: 0.95, h: 2.1, door: 1 }], 'plaster');
      // roof
      const s = new Solid(); const ov = 0.5, x0 = -t - ov, x1 = W + t + ov, z0 = -t - ov, z1 = D + t + ov;
      const ids = addPolygon(s, [new THREE.Vector3(x0, H, z1), new THREE.Vector3(x1, H, z1), new THREE.Vector3((x0 + x1) / 2, H + 2.2, z1)], new THREE.Vector3(0, 0, 1));
      pushPull(s, ids[0], -(z1 - z0)); V.world.add(makeSolidObject(paint(s, 'roof'), 'سەربان'));
      put(lib('sofa'), 6.5, 6.6, Math.PI); put(lib('bed'), 1.0, 0.4); put(lib('tv'), 6.8, 0.25); put(lib('wardrobe'), 0.2, 3.7, 0); put(lib('roundtable'), 7.5, 4.5);
      // garden
      const g = makeSolidObject(paint(boxSolid(26, 0.05, 22, -8, -0.35, -7), 'grass'), 'باخچە'); V.world.add(g);
      put(lib('tree'), -4, 12); put(lib('tree'), 14, 3); put(lib('pine'), -5, -3); put(lib('car'), 12, 10, -Math.PI / 2); put(lib('person'), 5, 10.5);
      put(lib('bush'), 2, 10); put(lib('bush'), 8, 10);
    },
  },
  {
    id: 'garden', cat: 'nature', name: 'باخچە و مەلەوانگە', desc: 'چیمەن، مەلەوانگە، درەخت، کورسی', build() {
      V.world.add(makeSolidObject(paint(boxSolid(24, 0.05, 18, -12, -0.05, -9), 'grass'), 'چیمەن'));
      put(lib('pool'), -4, -2); put(lib('bench'), -3, 4); put(lib('bench'), 2, 4);
      [[-9, -6], [-8, 5], [8, -6], [9, 6], [0, -7]].forEach(([x, z]) => put(lib('tree'), x, z));
      put(lib('pine'), 10, 0); put(lib('streetlight'), 6, 3); put(lib('person'), 0, 2);
      const f = createDyn('fence'); f.userData.dyn.p.len = 10; regen(f); put(f, -5, 8.5);
    },
  },
  {
    id: 'office', cat: 'room', view: 'high', name: 'نووسینگە', desc: '6×5 م — مێز، کورسی، ڕەفە', build() {
      room(6, 5, 3, { back: [{ at: 0.8, w: 1.6, h: 1.4, sill: 0.9, win: 1 }, { at: 3.6, w: 1.6, h: 1.4, sill: 0.9, win: 1 }], front: [{ at: 0.4, w: 1.0, h: 2.15, door: 1 }], floor: 'concrete', wall: 'white' });
      for (let i = 0; i < 3; i++) { const t = createDyn('table'); Object.assign(t.userData.dyn.p, { w: 1.4, d: 0.7 }); regen(t); put(t, 0.5 + i * 1.9, 1.2); put(lib('chair'), 0.95 + i * 1.9, 2.2, Math.PI); }
      put(lib('shelf'), 0.2, 4.6, 0); put(lib('shelf'), 1.3, 4.6, 0); put(lib('sofa'), 3.2, 3.8);
    },
  },
  {
    id: 'stand', cat: 'print', name: 'ستاندی مۆبایل (پرێنت)', desc: 'نموونەی پرێنتی 3D — داخراو', build() {
      const pts = [[0, 0], [0.09, 0], [0.09, 0.006], [0.02, 0.006], [0.02, 0.016], [0.026, 0.016], [0.026, 0.009], [0.075, 0.009], [0.035, 0.085], [0.029, 0.082], [0.066, 0.012], [0.012, 0.012], [0.012, 0.006], [0, 0.006]];
      const s = new Solid(); const ids = addPolygon(s, pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), new THREE.Vector3(0, 0, 1)); pushPull(s, ids[0], 0.07);
      V.world.add(makeSolidObject(paint(s, 'orange'), 'ستاندی مۆبایل'));
      V.unitsHint = 'mm';
    },
  },
  {
    id: 'sculpt', cat: 'sculpt', name: 'پەیکەرتاشی', desc: 'دەستپێکردن بە سەری پەیکەر', build() { const o = startShape('head'); V.world.add(o); V.sculptTarget = o; V.afterTemplateTool = 'sculpt'; },
  },
  {
    id: 'nature', cat: 'nature', view: 'iso', name: 'سروشت و گرد', desc: 'زەوی ناڕێک، دار و بەرد', build() {
      const s = terrainGrid(40, 1); s.verts.forEach(v => { v.y = 0.25 + 2.2 * Math.exp(-((v.x - 8) ** 2 + (v.z + 6) ** 2) / 60) + 1.2 * Math.exp(-((v.x + 10) ** 2 + (v.z - 8) ** 2) / 40) + 0.15 * Math.sin(v.x * 0.7) * Math.cos(v.z * 0.6); });
      V.world.add(makeSolidObject(s, 'زەوی'));
      const h = (x, z) => 0.25 + 2.2 * Math.exp(-((x - 8) ** 2 + (z + 6) ** 2) / 60) + 1.2 * Math.exp(-((x + 10) ** 2 + (z - 8) ** 2) / 40) + 0.15 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
      [[8, -6, 'pine'], [5, -9, 'pine'], [11, -3, 'pine'], [-10, 8, 'tree'], [-6, 11, 'tree'], [-13, 4, 'smalltree'], [2, 6, 'tree'], [12, 10, 'palm'], [-4, -10, 'bush'], [0, -2, 'bush']].forEach(([x, z, id]) => put(lib(id), x, z, Math.random() * 6, h(x, z) - 0.05));
      [[3, 2, 0.8, 4], [-2, 4, 0.5, 6], [6, 3, 1.2, 8], [-8, -4, 1.6, 12], [9, 0, 0.6, 3]].forEach(([x, z, r, sd]) => { const o = makeSolidObject(paint(rockSolid(r, sd, x, z), 'stone'), 'بەرد'); o.position.y = h(x, z) - 0.1; o.updateMatrix(); V.world.add(o); });
      put(lib('stones'), -1, 0, 0, h(-1, 0)); put(lib('person'), 1, 1, 0, h(1, 1));
    },
  },
  {
    id: 'box', cat: 'print', name: 'قوتووی بچووک (پرێنت)', desc: '6×4×6 سم — بە ناوەوەی بەتاڵ', build() {
      const s = boxSolid(0.06, 0.04, 0.06, 0, 0, 0); const top = s.faces.findIndex(f => faceNormal(s, f).y > 0.9);
      const ids = offsetFace(s, top, 0.003); if (ids.length) pushPull(s, ids[0], -0.035);
      V.world.add(makeSolidObject(paint(s, 'blue'), 'قوتوو'));
    },
  },
  {
    id: 'keychain', cat: 'print', name: 'کلیلبەند (پرێنت)', desc: '5×3 سم — لەگەڵ کون', build() {
      const s = new Solid(); const pts = []; const W = 0.05, H = 0.03, r = 0.006;
      const corner = (cx, cz, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + i / 6 * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r)); } };
      corner(W - r, H - r, 0); corner(r, H - r, Math.PI / 2); corner(r, r, Math.PI); corner(W - r, r, Math.PI * 1.5);
      const ids = addPolygon(s, pts, new THREE.Vector3(0, 1, 0)); pushPull(s, ids[0], 0.004);
      const top = s.faces.findIndex(f => faceNormal(s, f).y > 0.9);
      const hole = []; for (let i = 0; i < 20; i++) { const a = -i / 20 * Math.PI * 2; hole.push(new THREE.Vector3(0.008 + Math.cos(a) * 0.0035, 0.004, 0.015 + Math.sin(a) * 0.0035)); }
      void top; const hid = addPolygon(s, hole, new THREE.Vector3(0, 1, 0)); if (hid.length) pushPull(s, hid[0], -0.004);
      V.world.add(makeSolidObject(paint(s, 'red'), 'کلیلبەند'));
    },
  },
  {
    id: 'sculpt2', cat: 'sculpt', name: 'گڵی خڕ', desc: 'گۆیەک بۆ دروستکردنی هەر شتێک', build() { const o = startShape('sphere'); V.world.add(o); V.sculptTarget = o; V.afterTemplateTool = 'sculpt'; },
  },
];
export const TEMPLATE_CATS = [['kitchen', 'چێشتخانە', 'wardrobe'], ['room', 'خانوو و ژوور', 'home'], ['nature', 'باخچە و سروشت', 'tree'], ['sculpt', 'پەیکەر', 'sculpt'], ['print', 'پرێنتی 3D', 'print']];
