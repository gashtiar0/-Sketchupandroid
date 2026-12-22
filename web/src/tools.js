// Interactive modeling tools
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { V, makeSolidObject, rebuild, hitFaces, screenRay, toScreen, visibleTop, allSolids, isVisibleObj, makeLabel, refreshSelectionLook } from './viewer.js';
import { Solid, addPolygon, pushPull, offsetFace, faceNormal, faceCenter, faceArea, planeBasis, followMe, edgeMap, visibleEdges, loopEdges } from './model.js';
import { absorbScale, interact, isDyn } from './dynamic.js';
import { findJoint, toggleJoint } from './joints.js';
import { isBox, hasMov, boxInteract, zoneAt, highlightZone, clearZoneHL } from './boxes.js';
import { DOC, commit, fmt, fmtArea, parseLen, normDigits, rebuildAnnotations, setSelection, serObject, deser, onChange } from './doc.js';

export const UI = { hint() { }, vcb() { }, toast() { }, prompt: async () => null, refresh() { }, paintMat: 'brick', paintAll: false, sample: false, multi: false, copyMode: false };
export const T = { current: null, name: 'select' };
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// ---------- overlay helpers ----------
const ovLineMat = new THREE.LineBasicMaterial({ color: 0x111111, depthTest: false, transparent: true });
const ovFaceMat = new THREE.MeshBasicMaterial({ color: 0x1e88ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthTest: false });
const axisCols = { x: 0xd62828, y: 0x1f4fd6, z: 0x2a9d3a };
function clearOverlay() { V.overlay.children.slice().forEach(c => { c.geometry?.dispose(); if (c.element) c.element.remove(); V.overlay.remove(c); }); V.dirty = true; }
function ovLine(pts, color, closed) {
  const arr = closed ? [...pts, pts[0]] : pts;
  const g = new THREE.BufferGeometry().setFromPoints(arr);
  const m = color ? new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }) : ovLineMat;
  const l = new THREE.Line(g, m); l.renderOrder = 999; V.overlay.add(l); V.dirty = true; return l;
}
function ovPoly(pts) {
  if (pts.length < 3) return;
  const n = new THREE.Vector3(); for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
  if (n.lengthSq() < 1e-12) return; n.normalize();
  const B = planeBasis(n);
  const sh = pts.map(p => new THREE.Vector2(p.dot(B.u), p.dot(B.v)));
  let tris; try { tris = THREE.ShapeUtils.triangulateShape(sh, []); } catch (e) { return; }
  const pos = []; tris.forEach(t => t.forEach(i => pos.push(pts[i].x, pts[i].y, pts[i].z)));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, ovFaceMat); m.renderOrder = 998; V.overlay.add(m);
}
function ovLabel(text, p) { const l = makeLabel(text, 'lbl live'); l.position.copy(p); V.overlay.add(l); V.dirty = true; }

// ---------- snap marker ----------
let snapEl;
const SNAP_TXT = { edge: 'سەر لێوار', end: 'کۆتایی', mid: 'ناوەڕاست', face: 'سەر ڕووکار', x: 'تەوەری سوور', y: 'تەوەری شین', z: 'تەوەری سەوز', ground: 'زەوی', origin: 'سەرەتا', center: 'ناوەند' };
const SNAP_COL = { edge: '#c2185b', end: '#1faa3a', mid: '#00b7c7', face: '#2563eb', x: '#d62828', y: '#1f4fd6', z: '#2a9d3a', ground: '#777', origin: '#f39c12', center: '#8e44ad' };
function showSnap(s, x, y) {
  if (!snapEl) return;
  if (!s) { snapEl.style.display = 'none'; return; }
  const sc = toScreen(s.p);
  snapEl.style.display = 'block'; snapEl.style.left = sc.x + 'px'; snapEl.style.top = sc.y + 'px';
  snapEl.style.setProperty('--c', SNAP_COL[s.type] || '#333');
  snapEl.dataset.t = SNAP_TXT[s.type] || '';
}

// ---------- snapping ----------
function snapPoints(obj) {
  if (obj.userData.snapCache && obj.userData.snapCache.ver === obj.children[0]?.uuid) return obj.userData.snapCache;
  const s = obj.userData.solid; const ends = s.verts; const mids = [];
  for (const [a, b] of visibleEdges(s)) mids.push(new THREE.Vector3().addVectors(s.verts[a], s.verts[b]).multiplyScalar(0.5));
  const used = new Set(); s.faces.forEach(f => [f.o, ...f.h].forEach(l => l.forEach(i => used.add(i)))); s.lines.forEach(l => l.forEach(i => used.add(i)));
  const c = { ver: obj.children[0]?.uuid, ends: [...used].map(i => ends[i]), mids };
  obj.userData.snapCache = c; return c;
}
const _w = new THREE.Vector3();
export function snapPick(x, y, opt = {}) {
  const R = 22; let best = null, bd = R;
  const consider = (p, type, obj) => { const s = toScreen(p); if (s.behind) return; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = { p: p.clone(), type, obj }; } };
  for (const obj of allSolids()) {
    if (!isVisibleObj(obj) || opt.exclude?.has(obj)) continue;
    const sp = snapPoints(obj); const mw = obj.matrixWorld;
    sp.ends.forEach(v => consider(_w.copy(v).applyMatrix4(mw), 'end', obj));
    if (bd > 10) sp.mids.forEach(v => consider(_w.copy(v).applyMatrix4(mw), 'mid', obj));
  }
  if (!best) { // on-edge snapping
    const r0 = screenRay(x, y).ray; let ed = 12;
    for (const obj of allSolids()) {
      if (!isVisibleObj(obj) || opt.exclude?.has(obj)) continue;
      const s = obj.userData.solid; const mw = obj.matrixWorld;
      for (const [a, b] of visibleEdges(s)) {
        const A = s.verts[a].clone().applyMatrix4(mw), Bv = s.verts[b].clone().applyMatrix4(mw);
        const sa = toScreen(A), sb = toScreen(Bv); if (sa.behind || sb.behind) continue;
        const dx = sb.x - sa.x, dy = sb.y - sa.y, L2 = dx * dx + dy * dy; if (L2 < 1) continue;
        let t = ((x - sa.x) * dx + (y - sa.y) * dy) / L2; if (t < 0.02 || t > 0.98) continue;
        const d = Math.hypot(sa.x + dx * t - x, sa.y + dy * t - y);
        if (d < ed) {
          const dir = Bv.clone().sub(A); const len = dir.length(); dir.normalize();
          let tt = lineParam(r0, A, dir); tt = Math.max(0, Math.min(len, tt));
          ed = d; best = { p: A.clone().addScaledVector(dir, tt), type: 'edge', obj };
        }
      }
    }
    if (best) bd = 0;
  }
  consider(new THREE.Vector3(), 'origin');
  (opt.extra || []).forEach(p => consider(p, 'end'));
  if (opt.center) consider(opt.center, 'center');
  const r = screenRay(x, y);
  const hit = opt.noFace ? null : hitFaces(x, y);
  let res = best;
  if (!res && opt.from) {
    let ab = 18;
    for (const [ax, dir] of [['x', X], ['y', Y], ['z', Z]]) {
      if (opt.plane && Math.abs(dir.dot(opt.plane.normal)) > 0.01) continue;
      const p = closestOnLine(r.ray, opt.from, dir); if (!p) continue;
      const s = toScreen(p); const d = Math.hypot(s.x - x, s.y - y);
      if (d < ab) { ab = d; res = { p, type: ax, axis: dir }; }
    }
  }
  if (!res && opt.plane) {
    const p = r.ray.intersectPlane(opt.plane, new THREE.Vector3());
    if (p) res = { p: gridSnap(p, opt.plane), type: 'face' };
  }
  if (!res && hit) res = { p: hit.point, type: 'face' };
  if (!res) {
    const pl = new THREE.Plane(Y, 0); const p = r.ray.intersectPlane(pl, new THREE.Vector3());
    if (p) res = { p: gridSnap(p, pl), type: 'ground' };
  }
  if (res && opt.plane && opt.project) res.p = opt.plane.projectPoint(res.p, new THREE.Vector3());
  if (res) res.hit = hit;
  return res;
}
function gridSnap(p, plane) {
  if (!DOC.settings.snap || Math.abs(plane.normal.y) < 0.999) return p;
  const g = DOC.settings.grid; return new THREE.Vector3(Math.round(p.x / g) * g, p.y, Math.round(p.z / g) * g);
}
function closestOnLine(ray, o, dir) {
  const w0 = new THREE.Vector3().subVectors(ray.origin, o);
  const a = ray.direction.dot(ray.direction), b = ray.direction.dot(dir), c = dir.dot(dir);
  const d = ray.direction.dot(w0), e = dir.dot(w0);
  const den = a * c - b * b; if (Math.abs(den) < 1e-9) return null;
  const t = (a * e - b * d) / den; const s = (b * e - c * d) / den;
  if (s < 0) return null;
  return o.clone().addScaledVector(dir, t);
}
function lineParam(ray, o, dir) { // param t of closest point on line o+t*dir
  const w0 = new THREE.Vector3().subVectors(ray.origin, o);
  const a = ray.direction.dot(ray.direction), b = ray.direction.dot(dir), c = dir.dot(dir);
  const d = ray.direction.dot(w0), e = dir.dot(w0); const den = a * c - b * b;
  if (Math.abs(den) < 1e-9) return 0; return (a * e - b * d) / den;
}

// drawing plane from first pick
function planeFromPick(pk) {
  if (pk.hit && (pk.type === 'face' || pk.type === 'end' || pk.type === 'mid' || pk.type === 'edge') && pk.hit.obj && Math.abs(pk.hit.normal.dot(pk.p.clone().sub(pk.hit.point))) < 1e-3) {
    const h = pk.hit; const n = h.normal.clone().normalize();
    const s = h.obj.userData.solid; const f = s.faces[h.fi];
    const a = s.verts[f.o[0]].clone().applyMatrix4(h.obj.matrixWorld), b = s.verts[f.o[1]].clone().applyMatrix4(h.obj.matrixWorld);
    let u = b.sub(a).normalize();
    // prefer horizontal/axis aligned u
    if (Math.abs(n.y) > 0.99) u = X.clone(); else if (Math.abs(n.y) < 0.01) u = new THREE.Vector3().crossVectors(Y, n).normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    return { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, pk.p), n, u, v, obj: h.obj };
  }
  if ((pk.type === 'end' || pk.type === 'mid' || pk.type === 'edge') && pk.obj && pk.obj.userData.solid.faces.length) {
    // choose the face of that object containing the point that best faces the camera
    const obj = pk.obj; const s = obj.userData.solid; obj.updateMatrixWorld();
    const lp = obj.worldToLocal(pk.p.clone()); const camDir = new THREE.Vector3(); V.camera.getWorldDirection(camDir);
    let best = null, bd = 0.05;
    s.faces.forEach((f, fi) => {
      const nl = faceNormal(s, f); if (Math.abs(nl.dot(lp) - nl.dot(s.verts[f.o[0]])) > 1e-4) return;
      const nw = nl.clone().transformDirection(obj.matrixWorld); const d = -nw.dot(camDir);
      if (d > bd) { bd = d; best = { fi, nw }; }
    });
    if (best) {
      const n = best.nw; let u = Math.abs(n.y) > 0.99 ? X.clone() : new THREE.Vector3().crossVectors(Y, n).normalize();
      if (Math.abs(n.y) >= 0.01 && Math.abs(n.y) <= 0.99) { const f = s.faces[best.fi]; u = s.verts[f.o[1]].clone().sub(s.verts[f.o[0]]).transformDirection(obj.matrixWorld); }
      const v = new THREE.Vector3().crossVectors(n, u).normalize();
      return { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, pk.p), n, u, v, obj };
    }
  }
  const n = Y.clone();
  return { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, pk.p), n, u: X.clone(), v: Z.clone(), obj: null };
}
// commit a polygon (world pts) on plane info
function commitPolygon(pts, P, name = '') {
  if (P.obj && P.obj.parent) {
    const obj = P.obj; obj.updateMatrixWorld();
    const inv = obj.matrixWorld.clone().invert();
    const lp = pts.map(p => p.clone().applyMatrix4(inv));
    const nl = P.n.clone().transformDirection(inv);
    addPolygon(obj.userData.solid, lp, nl);
    rebuild(obj);
    return obj;
  }
  const s = new Solid(); addPolygon(s, pts, P.n);
  const obj = makeSolidObject(s, name); V.world.add(obj);
  return obj;
}

// ---------- tool definitions ----------
const tools = {};
let state = {};
let tc; let tcDragged = false; let tcStart = null;

tools.select = {
  hint: 'دەست لێدە بۆ هەڵبژاردن. ڕاکێشان لە شوێنی بەتاڵ = هەڵبژاردنی چوارگۆشە',
  down(c) { state = { sx: c.x, sy: c.y, hit: hitFaces(c.x, c.y, { sculpt: true }) }; },
  drag(c) {
    if (state.hit) return;
    let box = document.getElementById('selbox');
    box.style.display = 'block';
    const x0 = Math.min(state.sx, c.x), y0 = Math.min(state.sy, c.y);
    Object.assign(box.style, { left: x0 + 'px', top: y0 + 'px', width: Math.abs(c.x - state.sx) + 'px', height: Math.abs(c.y - state.sy) + 'px' });
    box.classList.toggle('cross', c.x < state.sx);
  },
  up(c, tap) {
    const box = document.getElementById('selbox'); box.style.display = 'none';
    if (tap) {
      const h = hitFaces(c.x, c.y, { sculpt: true });
      const top = h ? visibleTop(h.obj) : null;
      const sel = UI.multi ? new Set(V.selection) : new Set();
      if (top) { if (UI.multi && sel.has(top)) sel.delete(top); else sel.add(top); }
      setSelection([...sel]);
      if (top && !UI.multi) UI.radial?.(top, c.x, c.y, h); else UI.radialClose?.();
      if (h && !h.sculpt) { const s = h.obj.userData.solid; V.lastFace = { obj: h.obj, fi: h.fi, area: faceArea(s, s.faces[h.fi]) }; } else V.lastFace = null;
      onChange();
      return;
    }
    if (state.hit) return;
    const cross = c.x < state.sx;
    const x0 = Math.min(state.sx, c.x), x1 = Math.max(state.sx, c.x), y0 = Math.min(state.sy, c.y), y1 = Math.max(state.sy, c.y);
    const res = UI.multi ? new Set(V.selection) : new Set();
    V.world.children.forEach(o => {
      if (!o.userData?.kind || !isVisibleObj(o)) return;
      const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return;
      let inside = true, any = false;
      for (let i = 0; i < 8; i++) {
        const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
        const s = toScreen(p); const inn = s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
        inside = inside && inn; any = any || inn;
      }
      if (inside || (cross && any)) res.add(o);
    });
    setSelection([...res]);
  },
};

// ----- line -----
tools.line = {
  hint: 'خاڵ دابنێ بۆ کێشانی هێڵ. گەڕانەوە بۆ خاڵی یەکەم = ڕووکار. ✓ بۆ کۆتایی',
  vcbLabel: 'درێژی',
  start() { state = { pts: [] }; },
  hover(c) { this.preview(c); },
  down(c) { this.preview(c); },
  drag(c) { this.preview(c); },
  preview(c) {
    const from = state.pts[state.pts.length - 1];
    const pk = snapPick(c.x, c.y, { from, extra: state.pts.slice(0, 1) });
    state.cur = pk; showSnap(pk);
    clearOverlay();
    if (state.pts.length) ovLine([...state.pts], null);
    if (from && pk) {
      ovLine([from, pk.p], pk.axis ? axisCols[pk.type] : 0x333333);
      ovLabel(fmt(from.distanceTo(pk.p)), from.clone().add(pk.p).multiplyScalar(0.5));
      UI.vcb('درێژی', fmt(from.distanceTo(pk.p)));
    }
  },
  up(c) {
    const pk = state.cur || snapPick(c.x, c.y, {}); if (!pk) return;
    this.addPoint(pk.p, pk);
  },
  addPoint(p, pk) {
    const pts = state.pts;
    if (!pts.length) state.first = pk;
    if (pts.length >= 3 && p.distanceTo(pts[0]) < 1e-6) { this.close(); return; }
    if (pts.length && p.distanceTo(pts[pts.length - 1]) < 1e-6) { this.finish(); return; }
    pts.push(p.clone()); state.dir = null;
    clearOverlay(); ovLine(pts, null);
  },
  close() {
    const pts = state.pts;
    const n = new THREE.Vector3(); for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
    n.normalize();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, pts[0]);
    if (pts.some(p => Math.abs(plane.distanceToPoint(p)) > 1e-3)) { UI.toast('خاڵەکان لەسەر یەک ڕووتەخت نین'); this.finish(); return; }
    let P = planeFromPick(state.first);
    if (!P.obj || Math.abs(Math.abs(P.n.dot(n)) - 1) > 1e-3 || Math.abs(P.plane.distanceToPoint(pts[1])) > 1e-3) P = { n: n.y < -0.5 ? n.negate() : n, obj: null };
    commitPolygon(pts, P); commit();
    state = { pts: [] }; clearOverlay();
  },
  finish() {
    const pts = state.pts;
    if (pts.length >= 2) {
      const s = new Solid(); pts.forEach(p => s.verts.push(p.clone()));
      for (let i = 0; i < pts.length - 1; i++) s.lines.push([i, i + 1]);
      V.world.add(makeSolidObject(s, 'هێڵ')); commit();
    }
    state = { pts: [] }; clearOverlay(); UI.vcb('درێژی', '');
  },
  vcb(t) {
    const L = parseLen(t); const from = state.pts[state.pts.length - 1];
    if (!from || isNaN(L) || !state.cur) return;
    const dir = state.cur.p.clone().sub(from); if (dir.lengthSq() < 1e-12) return;
    this.addPoint(from.clone().addScaledVector(dir.normalize(), L), {});
  },
  done() { this.finish(); },
  cancel() { clearOverlay(); },
  stop() { this.finish(); },
};

// ----- rect / circle / polygon / arc (plane shapes) -----
function shapeTool(kind) {
  return {
    hint: { rect: 'گۆشەی یەکەم دابنێ، پاشان ڕابکێشە بۆ گۆشەی دووەم', circle: 'ناوەند دابنێ، پاشان ڕابکێشە بۆ نیوەتیرە', polygon: 'ناوەند دابنێ، ڕابکێشە. ژمارەی لا: بنووسە 6s', arc: 'سەرەتا و کۆتایی کەوانە دابنێ، پاشان چەمانەوە' }[kind],
    vcbLabel: { rect: 'پانی، درێژی', circle: 'نیوەتیرە', polygon: 'نیوەتیرە', arc: 'چەمانەوە' }[kind],
    start() { state = {}; },
    hover(c) { if (state.P) this.preview(c); else showSnap(snapPick(c.x, c.y, {}), c.x, c.y); },
    down(c) {
      if (!state.P) {
        const pk = snapPick(c.x, c.y, {}); if (!pk) return;
        state.P = planeFromPick(pk); state.p1 = pk.p.clone(); state.downAt = Date.now();
        if (kind === 'arc') state.pts = [pk.p.clone()];
      }
    },
    drag(c) { this.preview(c); },
    preview(c) {
      const pk = snapPick(c.x, c.y, { plane: state.P.plane, project: true, from: state.p1 });
      if (!pk) return; showSnap(pk); state.p2 = pk.p; clearOverlay();
      const pts = this.points(pk.p);
      if (pts) { ovPoly(pts); ovLine(pts, 0x1e88ff, kind !== 'arc' || true); }
    },
    points(p2) {
      const { P, p1 } = state; const d = p2.clone().sub(p1);
      if (kind === 'rect') {
        const du = d.dot(P.u), dv = d.dot(P.v);
        state.size = [du, dv];
        UI.vcb('پانی، درێژی', fmt(Math.abs(du)) + ' ، ' + fmt(Math.abs(dv)));
        if (Math.abs(du) < 1e-6 || Math.abs(dv) < 1e-6) return null;
        return [p1.clone(), p1.clone().addScaledVector(P.u, du), p1.clone().addScaledVector(P.u, du).addScaledVector(P.v, dv), p1.clone().addScaledVector(P.v, dv)];
      }
      if (kind === 'circle' || kind === 'polygon') {
        const r = d.length(); if (r < 1e-6) return null;
        const n = kind === 'circle' ? DOC.settings.segments : (state.sides || 6);
        const u = d.clone().normalize(), v = new THREE.Vector3().crossVectors(P.n, u);
        UI.vcb('نیوەتیرە', fmt(r)); state.r = r; state.dirU = u;
        const pts = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push(p1.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r)); }
        return pts;
      }
      if (kind === 'arc') {
        if (state.pts.length < 2) { UI.vcb('درێژی', fmt(p1.distanceTo(p2))); return [p1, p2]; }
        const [a, b] = state.pts; const chord = b.clone().sub(a); const c = chord.length(); if (c < 1e-6) return null;
        const cu = chord.clone().normalize(); const perp = new THREE.Vector3().crossVectors(P.n, cu);
        const h = p2.clone().sub(a).dot(perp); state.h = h; UI.vcb('چەمانەوە', fmt(Math.abs(h)));
        return arcPts(a, b, h, P.n);
      }
    },
    up(c, tap) {
      if (!state.P) return;
      if (kind === 'arc') {
        const pk = snapPick(c.x, c.y, { plane: state.P.plane, project: true, from: state.p1 }); if (!pk) return;
        if (state.pts.length === 1) { if (pk.p.distanceTo(state.pts[0]) < 1e-6) return; state.pts.push(pk.p); return; }
        const pts = this.points(pk.p); if (pts) this.make(pts);
        return;
      }
      const moved = state.p2 && state.p2.distanceTo(state.p1) > 1e-6;
      if (tap && !state.second && !(moved && Date.now() - state.downAt > 350)) { state.second = true; return; }
      const pk = snapPick(c.x, c.y, { plane: state.P.plane, project: true, from: state.p1 });
      const pts = pk && this.points(pk.p);
      if (pts) this.make(pts);
    },
    make(pts) {
      commitPolygon(pts, state.P, ''); commit();
      state = {}; clearOverlay(); showSnap(null);
    },
    vcb(t) {
      t = normDigits(t).trim();
      const sm = t.match(/^(\d+)\s*s$/i);
      if (sm) { if (kind === 'circle') DOC.settings.segments = Math.max(3, +sm[1]); else state.sides = Math.max(3, +sm[1]); UI.toast('ژمارەی لاکان: ' + sm[1]); return; }
      if (!state.P) return;
      if (kind === 'rect') {
        const parts = t.split(/[,\s*x×]+/).filter(Boolean).map(parseLen);
        if (parts.length < 2 || parts.some(isNaN)) return;
        const [su, sv] = state.size || [1, 1];
        const p2 = state.p1.clone().addScaledVector(state.P.u, parts[0] * Math.sign(su || 1)).addScaledVector(state.P.v, parts[1] * Math.sign(sv || 1));
        const pts = this.points(p2); if (pts) this.make(pts);
      } else if (kind === 'arc') {
        const h = parseLen(t); if (isNaN(h) || !state.pts || state.pts.length < 2) return;
        this.make(arcPts(state.pts[0], state.pts[1], h * Math.sign(state.h || 1), state.P.n));
      } else {
        const r = parseLen(t); if (isNaN(r)) return;
        const u = state.dirU || state.P.u; const p2 = state.p1.clone().addScaledVector(u, r);
        const pts = this.points(p2); if (pts) this.make(pts);
      }
    },
    cancel() { state = {}; clearOverlay(); },
    stop() { state = {}; clearOverlay(); },
  };
}
function arcPts(a, b, h, n) {
  const chord = b.clone().sub(a); const c = chord.length();
  const cu = chord.clone().normalize(); const perp = new THREE.Vector3().crossVectors(n, cu);
  if (Math.abs(h) < 1e-6) return null;
  const r = (c * c / 4 + h * h) / (2 * Math.abs(h));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const center = mid.clone().addScaledVector(perp, Math.sign(h) * (Math.abs(h) - r));
  const va = a.clone().sub(center), vb = b.clone().sub(center);
  const e1 = va.clone().normalize(), e2 = new THREE.Vector3().crossVectors(n, e1).normalize();
  let ang = Math.atan2(vb.dot(e2), vb.dot(e1));
  const bulgeDir = perp.clone().multiplyScalar(Math.sign(h));
  // choose sweep direction passing through bulge point
  const top = mid.clone().addScaledVector(perp, h).sub(center);
  let at = Math.atan2(top.dot(e2), top.dot(e1));
  const norm = x => (x % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  let sweep = norm(ang); if (norm(at) > sweep) sweep = sweep - 2 * Math.PI;
  const seg = Math.max(6, Math.round(DOC.settings.segments * Math.abs(sweep) / (2 * Math.PI)));
  const pts = [];
  for (let i = 0; i <= seg; i++) { const t = sweep * i / seg; pts.push(center.clone().addScaledVector(e1, Math.cos(t) * r).addScaledVector(e2, Math.sin(t) * r)); }
  void bulgeDir;
  return pts;
}
tools.rect = shapeTool('rect');
tools.circle = shapeTool('circle');
tools.polygon = shapeTool('polygon');
tools.arc = shapeTool('arc');

// ----- push / pull -----
tools.pushpull = {
  hint: 'ڕووکارێک ڕابکێشە بۆ دروستکردنی تەنی سێ ڕەهەندی',
  vcbLabel: 'دووری',
  start() { state = {}; },
  hover(c) { const h = hitFaces(c.x, c.y); this.hl(h); },
  hl(h) { clearOverlay(); if (!h) return; const s = h.obj.userData.solid; const f = s.faces[h.fi]; const mw = h.obj.matrixWorld; ovPoly(f.o.map(i => s.verts[i].clone().applyMatrix4(mw))); },
  down(c) {
    const h = hitFaces(c.x, c.y); if (!h) { state = { last: state.last }; return; }
    const obj = h.obj; obj.updateMatrixWorld();
    const p0 = obj.worldToLocal(h.point.clone()), p1 = obj.worldToLocal(h.point.clone().add(h.normal));
    state = { obj, fi: h.fi, start: h.point.clone(), n: h.normal.clone(), snap: obj.userData.solid.clone(), k: p0.distanceTo(p1), d: 0, last: state.last };
    this.hl(h);
  },
  drag(c) {
    if (!state.obj) return;
    const r = screenRay(c.x, c.y);
    let d = lineParam(r.ray, state.start, state.n);
    const pk = snapPick(c.x, c.y, { noFace: true, exclude: new Set([state.obj]) });
    if (pk && (pk.type === 'end' || pk.type === 'mid')) d = pk.p.clone().sub(state.start).dot(state.n);
    this.apply(d);
  },
  apply(d) {
    const s = state.snap.clone(); state.d = d;
    pushPull(s, state.fi, d * state.k);
    state.obj.userData.solid = s; rebuild(state.obj); clearOverlay();
    UI.vcb('دووری', fmt(d));
  },
  up(c, tap) {
    if (!state.obj) return;
    if (tap && Math.abs(state.d) < 1e-6) { state.pending = true; UI.hint('دووری بنووسە و Enter دابگرە'); return; }
    state.last = { obj: state.obj, fi: state.fi, snap: state.snap, k: state.k, d: state.d };
    commit(); state = { last: state.last };
  },
  vcb(t) {
    const d = parseLen(t); if (isNaN(d)) return;
    if (state.pending && state.obj) { this.apply(d); state.last = { ...state, d }; commit(); state = { last: state.last }; return; }
    const L = state.last; if (!L || !L.obj.parent) return;
    const s = L.snap.clone(); pushPull(s, L.fi, d * L.k * Math.sign(L.d || 1)); L.obj.userData.solid = s; rebuild(L.obj); commit();
  },
  cancel() { if (state.obj) { state.obj.userData.solid = state.snap; rebuild(state.obj); } state = {}; },
  stop() { clearOverlay(); },
};

// ----- offset -----
tools.offset = {
  hint: 'ڕووکارێک هەڵبژێرە و ڕابکێشە بۆ ناوەوە بۆ دروستکردنی لێوار',
  vcbLabel: 'دووری',
  start() { state = {}; },
  hover(c) { tools.pushpull.hover(c); },
  down(c) {
    const h = hitFaces(c.x, c.y); if (!h) return;
    const obj = h.obj; const s = obj.userData.solid;
    const cen = faceCenter(s, s.faces[h.fi]).applyMatrix4(obj.matrixWorld);
    state = { obj, fi: h.fi, start: h.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(h.normal, h.point), dir: cen.sub(h.point).normalize(), snap: s.clone(), d: 0 };
  },
  drag(c) {
    if (!state.obj) return;
    const p = screenRay(c.x, c.y).ray.intersectPlane(state.plane, new THREE.Vector3()); if (!p) return;
    this.apply(p.sub(state.start).dot(state.dir));
  },
  apply(d) {
    const s = state.snap.clone(); state.d = d;
    if (Math.abs(d) > 1e-5) offsetFace(s, state.fi, d);
    state.obj.userData.solid = s; rebuild(state.obj); clearOverlay(); UI.vcb('دووری', fmt(d));
  },
  up(c, tap) { if (!state.obj) return; if (tap) { state.pending = true; return; } commit(); state.last = { ...state }; state = { last: state.last }; },
  vcb(t) {
    const d = parseLen(t); if (isNaN(d)) return;
    if (state.obj) { this.apply(d); commit(); state = {}; return; }
    const L = state.last; if (!L) return; state = { ...L }; this.apply(d); commit(); state = {};
  },
  cancel() { if (state.obj) { state.obj.userData.solid = state.snap; rebuild(state.obj); } state = {}; },
};

// ----- move / rotate / scale via gizmo -----
function gizmoTool(mode, hint, label) {
  return {
    hint, vcbLabel: label,
    start() { tc.setMode(mode); attach(); },
    down() { tcDragged = tc.dragging; },
    up(c, tap) { if (tcDragged || !tap) return; tools.select.up(c, true); attach(); },
    vcb(t) {
      const sel = [...V.selection]; if (!sel.length || !V.lastTransform) return;
      const L = V.lastTransform; t = normDigits(t).trim();
      const am = t.match(/^([x*×/])\s*(\d+)$/i);
      if (am && mode === 'translate' && L.copies) { arrayCopies(L, am[1] === '/' ? -(+am[2]) : +am[2]); return; }
      const v = mode === 'rotate' ? parseFloat(t) : mode === 'scale' ? parseFloat(t) : parseLen(t);
      if (isNaN(v)) return;
      L.objs.forEach((o, i) => {
        o.matrix.copy(L.starts[i]); o.matrix.decompose(o.position, o.quaternion, o.scale);
        if (mode === 'translate') o.position.addScaledVector(L.axisDir, v);
        if (mode === 'rotate') { const q = new THREE.Quaternion().setFromAxisAngle(L.axisDir, THREE.MathUtils.degToRad(v) * (L.sign || 1)); const piv = L.pivot; o.position.sub(piv).applyQuaternion(q).add(piv); o.quaternion.premultiply(q); }
        if (mode === 'scale') { const ax = L.axisKey; if (!ax || ax === 'XYZ') o.scale.multiplyScalar(v); else for (const ch of ax) o.scale[ch.toLowerCase()] *= v; }
        o.updateMatrix();
      });
      V.dirty = true; commit();
    },
    stop() { tc.detach(); },
  };
}
function attach() {
  const sel = [...V.selection];
  if (sel.length) tc.attach(sel[0]); else tc.detach();
  V.dirty = true;
}
function arrayCopies(L, n) {
  const base = L.originals; const off = L.objs.map((o, i) => o.position.clone().sub(base[i].position));
  const mk = (o, i, f) => { const c = deser(serObject(o)); c.position.copy(base[i].position).addScaledVector(off[i], f); c.updateMatrix(); V.world.add(c); };
  if (n < 0) { const k = -n; L.objs.forEach((o, i) => { for (let j = 1; j < k; j++) mk(o, i, j / k); }); }
  else L.objs.forEach((o, i) => { for (let j = 2; j <= n; j++) mk(o, i, j); });
  commit(); UI.toast('کۆپی کرا');
}
tools.move = gizmoTool('translate', 'شتێک هەڵبژێرە و تیرەکان ڕابکێشە. کۆپی: دوگمەی + پاشان x5', 'دووری');
tools.rotate = gizmoTool('rotate', 'شتێک هەڵبژێرە و بازنەکان ڕابکێشە بۆ سووڕاندن', 'گۆشە°');
tools.scale = gizmoTool('scale', 'شتێک هەڵبژێرە و چوارگۆشەکان ڕابکێشە بۆ گەورەکردن', 'ڕێژە');

// ----- paint -----
tools.paint = {
  hint: 'ماتریاڵێک هەڵبژێرە پاشان دەست لە ڕووکار بدە',
  up(c, tap) {
    if (!tap) return;
    const h = hitFaces(c.x, c.y); if (!h) return;
    const s = h.obj.userData.solid;
    if (UI.sample) { UI.paintMat = s.faces[h.fi].m || 'white'; UI.sample = false; UI.refresh(); UI.toast('ماتریاڵ وەرگیرا'); return; }
    const m = UI.paintMat === 'default' ? null : UI.paintMat;
    if (UI.paintAll) { const top = visibleTop(h.obj); top.traverse(o => { if (o.userData?.kind === 'solid') { o.userData.solid.faces.forEach(f => f.m = m); rebuild(o); } }); }
    else { s.faces[h.fi].m = m; rebuild(h.obj); }
    commit();
  },
};
// ----- eraser -----
tools.eraser = {
  hint: 'دەست لە شتێک بدە بۆ سڕینەوەی',
  up(c, tap) {
    if (!tap) return;
    const h = hitFaces(c.x, c.y, { sculpt: true });
    let top = h ? visibleTop(h.obj) : null;
    if (!top) { const pk = snapPick(c.x, c.y, { noFace: true }); if (pk?.obj && pk.obj.userData.solid.faces.length === 0) top = visibleTop(pk.obj); }
    if (!top) return;
    V.world.remove(top); V.selection.delete(top); commit();
  },
};
// ----- tape measure / protractor / dimension / text -----
function pointTool(n, hint, label, done) {
  return {
    hint, vcbLabel: label,
    start() { state = { pts: [] }; },
    hover(c) { this.move(c); },
    drag(c) { this.move(c); },
    move(c) {
      const from = state.pts[state.pts.length - 1];
      const pk = snapPick(c.x, c.y, { from }); state.cur = pk; showSnap(pk);
      clearOverlay(); if (!pk) return;
      const pts = [...state.pts, pk.p];
      if (pts.length >= 2) { ovLine(pts, 0x0d47a1); this.live?.(pts); }
    },
    up(c) {
      const pk = state.cur || snapPick(c.x, c.y, {}); if (!pk) return;
      state.pts.push(pk.p.clone());
      if (state.pts.length >= n) { done(state.pts); state = { pts: [] }; }
    },
    live(pts) {
      if (n === 2 || (n === 3 && label === 'دووری')) { const d = pts[0].distanceTo(pts[1]); UI.vcb(label, fmt(d)); ovLabel(fmt(d), pts[0].clone().add(pts[1]).multiplyScalar(0.5)); }
      if (label === 'گۆشە' && pts.length === 3) { const a = angleOf(pts); UI.vcb('گۆشە', a.toFixed(1) + '°'); ovLabel(a.toFixed(1) + '°', pts[0]); }
    },
    cancel() { state = { pts: [] }; clearOverlay(); },
    stop() { clearOverlay(); },
  };
}
const angleOf = p => THREE.MathUtils.radToDeg(p[1].clone().sub(p[0]).angleTo(p[2].clone().sub(p[0])));
tools.tape = pointTool(2, 'دوو خاڵ دیاری بکە بۆ پێوانی دووری', 'دووری', pts => {
  const d = pts[0].distanceTo(pts[1]); UI.vcb('دووری', fmt(d)); UI.toast('دووری: ' + fmt(d) + '  |  Δ ' + ['x', 'y', 'z'].map(k => fmt(Math.abs(pts[1][k] - pts[0][k]))).join(' ، '));
});
tools.protractor = pointTool(3, 'خاڵی سەر، پاشان دوو لای گۆشەکە دیاری بکە', 'گۆشە', pts => { UI.toast('گۆشە: ' + angleOf(pts).toFixed(2) + '°'); });
tools.dim = pointTool(3, 'دوو خاڵ دیاری بکە، پاشان شوێنی هێڵی پێوانە', 'دووری', pts => {
  const [a, b, p] = pts; const ab = b.clone().sub(a).normalize();
  const off = p.clone().sub(b); off.addScaledVector(ab, -off.dot(ab));
  DOC.dims.push({ a: a.toArray(), b: b.toArray(), off: off.toArray() }); rebuildAnnotations(); commit(); clearOverlay();
});
tools.text = {
  hint: 'دەست لە شوێنێک بدە بۆ نووسینی تێبینی',
  async up(c, tap) {
    if (!tap) return; const pk = snapPick(c.x, c.y, {}); if (!pk) return;
    const t = await UI.prompt('دەقی تێبینی:', ''); if (!t) return;
    DOC.texts.push({ p: pk.p.toArray(), text: t }); rebuildAnnotations(); commit();
  },
};

// ----- follow me -----
tools.followme = {
  hint: 'یەکەم: دەست لە ڕووکاری پڕۆفایل بدە. دووەم: دەست لە ڕێگاکە (هێڵ یان ڕووکار) بدە',
  start() { state = {}; },
  up(c, tap) {
    if (!tap) return;
    if (!state.profile) {
      const h = hitFaces(c.x, c.y); if (!h) return;
      state.profile = h; tools.pushpull.hl(h); UI.hint('ئێستا دەست لە ڕێگاکە بدە'); return;
    }
    let path = null, closed = false, pathObj = null;
    const pk = snapPick(c.x, c.y, { exclude: new Set([state.profile.obj]) });
    const lineObj = pk?.obj && pk.obj.userData.solid.lines.length ? pk.obj : null;
    if (lineObj) { pathObj = lineObj; const r = polylineFromLines(lineObj); path = r.pts; closed = r.closed; }
    else {
      const h = hitFaces(c.x, c.y);
      if (h && h.obj !== state.profile.obj) { pathObj = h.obj; const s = h.obj.userData.solid; path = s.faces[h.fi].o.map(i => s.verts[i].clone().applyMatrix4(h.obj.matrixWorld)); closed = true; }
    }
    if (!path || path.length < 2) { UI.toast('ڕێگا نەدۆزرایەوە'); return; }
    const P = state.profile; const s = P.obj.userData.solid; const f = s.faces[P.fi];
    const prof = f.o.map(i => s.verts[i].clone().applyMatrix4(P.obj.matrixWorld));
    const res = followMe(prof, P.normal, path, closed);
    V.world.add(makeSolidObject(res, 'Follow Me'));
    if (s.faces.length === 1) V.world.remove(visibleTop(P.obj));
    if (pathObj && pathObj.userData.solid.faces.length === 0) V.world.remove(visibleTop(pathObj));
    commit(); clearOverlay(); state = {}; UI.hint(this.hint);
  },
  stop() { clearOverlay(); },
};
function polylineFromLines(obj) {
  const s = obj.userData.solid; const adj = new Map();
  s.lines.forEach(([a, b]) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); });
  let start = [...adj.keys()].find(k => adj.get(k).length === 1); const closed = start === undefined;
  if (closed) start = s.lines[0][0];
  const order = [start]; const seen = new Set([start]); let cur = start;
  for (;;) { const nx = adj.get(cur).find(k => !seen.has(k)); if (nx === undefined) break; order.push(nx); seen.add(nx); cur = nx; }
  return { pts: order.map(i => s.verts[i].clone().applyMatrix4(obj.matrixWorld)), closed };
}

// ----- section plane -----
tools.section = {
  hint: 'دەست لە ڕووکارێک بدە و ڕابکێشە بۆ بڕینی مۆدێل',
  vcbLabel: 'دووری',
  down(c) {
    const h = hitFaces(c.x, c.y); if (!h) return;
    state = { start: h.point.clone(), n: h.normal.clone() };
    V.section = new THREE.Plane(h.normal.clone().negate(), h.normal.dot(h.point) - 0.002);
    import('./viewer.js').then(m => m.applyStyle());
  },
  drag(c) {
    if (!state.start) return;
    const d = lineParam(screenRay(c.x, c.y).ray, state.start, state.n);
    V.section.constant = state.n.dot(state.start) + d - 0.002;
    UI.vcb('دووری', fmt(d)); V.dirty = true;
  },
  up() { state = {}; },
};

// ----- freehand (pen / finger sketch) -----
tools.freehand = {
  hint: 'بە قەڵەم یان پەنجە بە ئازادی بکێشە. گەڕانەوە بۆ خاڵی سەرەتا = ڕووکار',
  start() { state = {}; },
  hover(c) { showSnap(snapPick(c.x, c.y, {})); },
  down(c) { const pk = snapPick(c.x, c.y, {}); if (!pk) return; state = { P: planeFromPick(pk), pts: [pk.p.clone()], lx: c.x, ly: c.y }; },
  drag(c) {
    if (!state.P) return;
    if (Math.hypot(c.x - state.lx, c.y - state.ly) < 4) return; state.lx = c.x; state.ly = c.y;
    const p = screenRay(c.x, c.y).ray.intersectPlane(state.P.plane, new THREE.Vector3()); if (!p) return;
    state.pts.push(p); clearOverlay(); ovLine(state.pts, 0x1e88ff);
  },
  up() {
    const pts = state.pts; if (!pts || pts.length < 3) { state = {}; clearOverlay(); return; }
    const simp = simplify(pts, 0.004 * pts[0].distanceTo(V.camera.position));
    const closed = simp.length > 3 && simp[0].distanceTo(simp[simp.length - 1]) < 0.06 * pts[0].distanceTo(V.camera.position) / 3;
    if (closed) { simp.pop(); commitPolygon(simp, state.P, 'کێشانی دەستی'); }
    else { const s = new Solid(); simp.forEach(p => s.verts.push(p.clone())); for (let i = 0; i < simp.length - 1; i++) s.lines.push([i, i + 1]); V.world.add(makeSolidObject(s, 'کێشانی دەستی')); }
    commit(); state = {}; clearOverlay();
  },
  cancel() { state = {}; clearOverlay(); },
};
function simplify(pts, tol) { // Douglas-Peucker
  if (pts.length < 3) return pts.slice();
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const A = pts[a], Bp = pts[b]; const ab = Bp.clone().sub(A); const L = ab.lengthSq() || 1e-12;
    for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, pts[i].clone().sub(A).dot(ab) / L)); const d = pts[i].distanceTo(A.clone().addScaledVector(ab, t)); if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = true; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]);
}

// ----- interact (dynamic components) -----
tools.interact = {
  hint: 'دەست لە دەرگا یان پەنجەرەی زیرەک بدە بۆ کردنەوە و داخستن',
  up(c, tap) {
    if (!tap) return; const h = hitFaces(c.x, c.y); if (!h) return;
    const jo = findJoint(h.obj); if (jo) { toggleJoint(jo, () => commit()); return; }
    let o = h.obj; while (o && o !== V.world && !isDyn(o)) o = o.parent;
    if (o && o !== V.world && hasMov(o)) { if (!boxInteract(o, h.obj, () => commit())) UI.toast('ئەم باکسە دەرگا یان چەکمەجەی نییە'); return; }
    if (!o || o === V.world || !interact(o, () => commit())) UI.toast('ئەمە کۆمپۆنێنتی زیرەک نییە');
  },
};
// ----- space tool: pick an interior space of a cabinet box and fill it -----
tools.space = {
  hint: 'دەست لە بۆشایی ناو باکسێکی کابینە بدە ← چەکمەجە، دەرگا یان ڕەف زیاد بکە',
  stop() { clearZoneHL(); },
  up(c, tap) {
    if (!tap) return; const h = hitFaces(c.x, c.y); let o = h?.obj; while (o && o !== V.world && !isBox(o)) o = o.parent;
    if (!o || o === V.world) { clearZoneHL(); UI.toast('دەست لە باکسێکی کابینە بدە'); return; }
    const zi = zoneAt(o, h.point); UI.space = { g: o, zi }; highlightZone(o, zi, makeLabel); UI.openSpace?.();
  },
};
// ----- position camera / walk / look around -----
const EYE = () => DOC.settings.eye || 1.7;
function camLook(pos, dir) { V.persp.position.copy(pos); V.controls.target.copy(pos).addScaledVector(dir, 0.5); V.controls.update(); V.dirty = true; }
function floorAt(p) {
  const rc = new THREE.Raycaster(p.clone().add(new THREE.Vector3(0, 0.5, 0)), new THREE.Vector3(0, -1, 0));
  const meshes = []; V.world.traverse(o => { if (o.userData?.isFaces && isVisibleObj(o)) meshes.push(o); });
  const h = rc.intersectObjects(meshes, false)[0]; return h ? h.point.y : 0;
}
function ensurePersp() { if (V.parallel) { V.parallel = false; import('./viewer.js').then(m => { m.setParallel(false); T.setCamera(V.camera); }); } }
tools.position = {
  hint: 'دەست لە شوێنێک بدە بۆ وەستان لەوێ (بەرزی چاو)',
  vcbLabel: 'بەرزی چاو',
  up(c, tap) {
    if (!tap) return; const pk = snapPick(c.x, c.y, {}); if (!pk) return; ensurePersp();
    const dir = new THREE.Vector3(); V.persp.getWorldDirection(dir); dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1); dir.normalize();
    camLook(pk.p.clone().setY(pk.p.y + EYE()), dir);
    setTool('walk');
  },
  vcb(t) { const v = parseLen(t); if (!isNaN(v) && v > 0) { DOC.settings.eye = v; UI.toast('بەرزی چاو: ' + fmt(v)); } },
};
tools.walk = {
  hint: 'پەنجە بەرەو سەرەوە = ڕۆیشتن، چەپ و ڕاست = سووڕانەوە',
  vcbLabel: 'بەرزی چاو',
  start() { ensurePersp(); },
  down(c) { state = { x: c.x, y: c.y }; this.loop(); },
  drag(c) { if (state.x == null) return; state.dx = (c.x - state.x); state.dy = (c.y - state.y); },
  loop() {
    const step = () => {
      if (state.x == null) return;
      const dir = V.controls.target.clone().sub(V.persp.position); dir.y = 0; if (dir.lengthSq() < 1e-9) dir.set(0, 0, -1); dir.normalize();
      const yaw = -(state.dx || 0) * 0.00012 * 16; dir.applyAxisAngle(Y, yaw);
      const sp = -(state.dy || 0) * 0.0009 * 16 * 0.25;
      const pos = V.persp.position.clone().addScaledVector(dir, sp);
      pos.y = floorAt(pos) + EYE();
      camLook(pos, dir);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  up() { state = {}; },
  cancel() { state = {}; },
  vcb(t) { tools.position.vcb(t); const p = V.persp.position.clone(); p.y = floorAt(p) + EYE(); const d = V.controls.target.clone().sub(V.persp.position).setY(0).normalize(); camLook(p, d); },
};
tools.look = {
  hint: 'ڕابکێشە بۆ سەیرکردنی دەوروبەر لە شوێنی خۆت',
  start() { ensurePersp(); },
  down(c) { state = { x: c.x, y: c.y, dir: V.controls.target.clone().sub(V.persp.position).normalize() }; },
  drag(c) {
    if (!state.dir) return;
    const d = state.dir.clone(); const yaw = (c.x - state.x) * 0.005, pitch = (c.y - state.y) * 0.004;
    d.applyAxisAngle(Y, yaw); const right = new THREE.Vector3().crossVectors(d, Y).normalize();
    const d2 = d.clone().applyAxisAngle(right, pitch); if (Math.abs(d2.y) < 0.97) d.copy(d2);
    camLook(V.persp.position.clone(), d);
  },
  up() { state = {}; },
};

// ----- orbit / pan -----
tools.orbit = { hint: 'بە یەک پەنجە بسووڕێنە، بە دوو پەنجە زووم و جوڵاندن' };
tools.pan = { hint: 'بە یەک پەنجە دیمەن بجوڵێنە' };

// ---------- tool switching & pointer routing ----------
export function applyPenMode() { V.controls.enableRotate = T.name === 'orbit' || (UI.penMode && T.name !== 'pan'); V.controls.touches.ONE = T.name === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; }
export function setTool(name) {
  const old = tools[T.name]; old?.stop?.();
  clearOverlay(); showSnap(null);
  T.name = name; T.current = tools[name]; state = {};
  const c = V.controls;
  c.touches.ONE = name === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  c.mouseButtons.LEFT = name === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  c.enableRotate = name === 'orbit' || (UI.penMode && name !== 'pan');
  if (name === 'pan') c.enablePan = true;
  if (!['move', 'rotate', 'scale'].includes(name)) tc.detach();
  T.current.start?.();
  UI.hint(T.current.hint || ''); UI.vcb(T.current.vcbLabel || '', '');
  UI.refresh();
}
export function initTools() {
  const el = V.renderer.domElement;
  snapEl = document.getElementById('snap');
  tc = new TransformControls(V.camera, el);
  tc.setSize(1.3);
  V.gizmo = tc.getHelper(); V.scene.add(V.gizmo);
  tc.addEventListener('dragging-changed', e => {
    V.controls.enabled = !e.value;
    if (e.value) {
      tcDragged = true;
      let objs = [...V.selection];
      let originals = null;
      if (UI.copyMode && T.name === 'move') {
        originals = objs;
        const copies = objs.map(o => { const c = deser(serObject(o)); V.world.add(c); return c; });
        // move the originals' copies: keep originals in place, attach gizmo to copy
        objs.forEach((o, i) => { copies[i].matrix.copy(o.matrix); copies[i].matrix.decompose(copies[i].position, copies[i].quaternion, copies[i].scale); });
        // swap: gizmo moves the original object (already attached); copies stay at original place
        originals = copies;
      }
      tcStart = { objs, starts: objs.map(o => o.matrix.clone()), pos0: objs[0].position.clone(), q0: objs[0].quaternion.clone(), s0: objs[0].scale.clone(), originals };
    } else if (tcStart) {
      const L = { objs: tcStart.objs, starts: tcStart.starts, axisKey: tc.axis, copies: !!tcStart.originals, originals: tcStart.originals, pivot: tcStart.pos0.clone() };
      const o0 = tcStart.objs[0];
      if (tc.mode === 'translate') { const dv = o0.position.clone().sub(tcStart.pos0); L.axisDir = dv.lengthSq() > 1e-12 ? dv.normalize() : X.clone(); }
      if (tc.mode === 'rotate') { const q = o0.quaternion.clone().multiply(tcStart.q0.clone().invert()); const ax = new THREE.Vector3(q.x, q.y, q.z); L.axisDir = ax.lengthSq() > 1e-12 ? ax.normalize() : Y.clone(); }
      if (tc.mode === 'scale') L.objs.forEach(o => absorbScale(o));
      V.lastTransform = L; tcStart = null; commit();
    }
  });
  tc.addEventListener('objectChange', () => {
    if (!tcStart) return;
    const o0 = tcStart.objs[0];
    const delta = o0.matrix.clone().multiply(tcStart.starts[0].clone().invert());
    o0.updateMatrix();
    const d2 = o0.matrix.clone().multiply(tcStart.starts[0].clone().invert());
    tcStart.objs.slice(1).forEach((o, i) => { o.matrix.copy(d2).multiply(tcStart.starts[i + 1]); o.matrix.decompose(o.position, o.quaternion, o.scale); });
    void delta;
    if (tc.mode === 'translate') UI.vcb('دووری', fmt(o0.position.distanceTo(tcStart.pos0)));
    if (tc.mode === 'rotate') UI.vcb('گۆشە°', THREE.MathUtils.radToDeg(o0.quaternion.angleTo(tcStart.q0)).toFixed(1));
    V.dirty = true;
  });
  tc.addEventListener('change', () => { V.dirty = true; });
  const updSnap = () => { tc.setTranslationSnap(DOC.settings.snap ? DOC.settings.grid : null); tc.setRotationSnap(DOC.settings.snap ? THREE.MathUtils.degToRad(DOC.settings.angleSnap) : null); };
  updSnap(); T.updateSnap = updSnap;
  T.setCamera = cam => { tc.camera = cam; V.dirty = true; };

  const ptrs = new Map(); let g = null;
  // Pointer routing. Pen mode (stylus): the pen works the tools, fingers move the camera (palm rejection).
  const host = V.container;
  const toolPtr = e => !(UI.penMode && e.pointerType === 'touch');
  const penSeen = e => {
    if (e.pointerType === 'pen' && !UI.penMode && !UI.penAsked) { UI.penAsked = true; UI.penMode = true; applyPenMode(); UI.toast('قەڵەم ناسرایەوە: قەڵەم بۆ کێشان، پەنجە بۆ سووڕاندنی دیمەن'); UI.refresh(); }
  };
  host.addEventListener('pointerdown', e => {
    if (e.target !== el) return;
    penSeen(e);
    if (!toolPtr(e)) return; // finger in pen mode -> camera only
    if (UI.penMode && e.pointerType === 'pen') V.controls.enabled = false;
    ptrs.set(e.pointerId, e);
    if (ptrs.size > 1) { if (g && g.active) { T.current.cancel?.(); clearOverlay(); } g = null; return; }
    if (e.button && e.button !== 0 && e.pointerType !== 'pen') return;
    g = { x: e.clientX, y: e.clientY, t: Date.now(), active: true, moved: false };
    T.current.down?.({ x: e.clientX, y: e.clientY, e, pressure: e.pointerType === 'pen' ? e.pressure || 0.5 : 1 });
  }, true);
  host.addEventListener('pointermove', e => {
    if (e.target !== el && !ptrs.has(e.pointerId)) return;
    if (!toolPtr(e)) return;
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, e);
    if (ptrs.size > 1) return;
    const thr = e.pointerType === 'pen' ? 3 : 8;
    if (g && g.active) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > thr) g.moved = true;
      if (g.moved && !tc.dragging) T.current.drag?.({ x: e.clientX, y: e.clientY, e, pressure: e.pointerType === 'pen' ? e.pressure || 0.5 : 1 });
    } else if (e.pointerType === 'mouse' || e.pointerType === 'pen') T.current.hover?.({ x: e.clientX, y: e.clientY, e }); // pen hover (S Pen) shows previews
  }, true);
  const end = e => {
    if (e.pointerType === 'pen' && UI.penMode) V.controls.enabled = true;
    const had = ptrs.has(e.pointerId); ptrs.delete(e.pointerId);
    if (!had || !g || !g.active) { if (!ptrs.size) g = null; return; }
    const tap = !g.moved && Date.now() - g.t < 600;
    g.active = false;
    if (!tc.dragging) T.current.up?.({ x: e.clientX, y: e.clientY, e }, tap);
    g = null;
    if (e.pointerType === 'touch') showSnap(null);
  };
  host.addEventListener('pointerup', end, true);
  host.addEventListener('pointercancel', e => { if (e.pointerType === 'pen' && UI.penMode) V.controls.enabled = true; ptrs.delete(e.pointerId); if (g) T.current.cancel?.(); g = null; }, true);
  el.addEventListener('contextmenu', e => e.preventDefault());
  setTool('select');
}
export const getTools = () => tools;
export { refreshSelectionLook };
