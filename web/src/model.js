// Core geometry: polygon-face solids with push/pull, offset, draw-on-face, follow-me
import * as THREE from 'three';
import pc from 'polygon-clipping';

export const EPS = 1e-5;
let _uid = 1;
export const uid = () => 'o' + Date.now().toString(36) + (_uid++).toString(36);

export class Solid {
  constructor() {
    this.verts = [];   // THREE.Vector3 (local)
    this.faces = [];   // {o:[idx], h:[[idx]], m:matId|null}
    this.lines = [];   // [a,b] free edges
    this.soft = false; // hide smooth edges
  }
  clone() {
    const s = new Solid();
    s.verts = this.verts.map(v => v.clone());
    s.faces = this.faces.map(f => ({ o: [...f.o], h: f.h.map(h => [...h]), m: f.m }));
    s.lines = this.lines.map(l => [...l]);
    s.soft = this.soft;
    return s;
  }
  toJSON() {
    return {
      v: this.verts.flatMap(v => [r6(v.x), r6(v.y), r6(v.z)]),
      f: this.faces.map(f => (f.h.length ? { o: f.o, h: f.h, m: f.m } : { o: f.o, m: f.m })),
      l: this.lines, s: this.soft ? 1 : 0,
    };
  }
  static fromJSON(j) {
    const s = new Solid();
    for (let i = 0; i < j.v.length; i += 3) s.verts.push(new THREE.Vector3(j.v[i], j.v[i + 1], j.v[i + 2]));
    s.faces = (j.f || []).map(f => ({ o: f.o, h: f.h || [], m: f.m ?? null }));
    s.lines = j.l || [];
    s.soft = !!j.s;
    return s;
  }
  compact() {
    const used = new Map(); const nv = [];
    const map = i => { if (!used.has(i)) { used.set(i, nv.length); nv.push(this.verts[i]); } return used.get(i); };
    this.faces.forEach(f => { f.o = f.o.map(map); f.h = f.h.map(h => h.map(map)); });
    this.lines = this.lines.map(l => l.map(map));
    this.verts = nv;
  }
}
const r6 = x => Math.round(x * 1e6) / 1e6;

// ---------- vector helpers ----------
export function loopNormal(verts, loop) {
  const n = new THREE.Vector3();
  for (let i = 0; i < loop.length; i++) {
    const a = verts[loop[i]], b = verts[loop[(i + 1) % loop.length]];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.lengthSq() > 1e-18 ? n.normalize() : n.set(0, 1, 0);
}
export const faceNormal = (s, f) => loopNormal(s.verts, f.o);
export function pointsNormal(pts) {
  const n = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.lengthSq() > 1e-18 ? n.normalize() : null;
}
export function planeBasis(n) {
  const a = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(a, n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  return { u, v, n: n.clone() };
}
const to2 = (p, B) => [p.dot(B.u), p.dot(B.v)];
function signedArea2(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export function faceArea(s, f) {
  const n = faceNormal(s, f), B = planeBasis(n);
  let a = Math.abs(signedArea2(f.o.map(i => to2(s.verts[i], B))));
  f.h.forEach(h => a -= Math.abs(signedArea2(h.map(i => to2(s.verts[i], B)))));
  return a;
}
export function faceCenter(s, f) { const c = new THREE.Vector3(); f.o.forEach(i => c.add(s.verts[i])); return c.divideScalar(f.o.length); }

// ---------- triangulation ----------
export function triangulateFace(s, f) {
  const n = faceNormal(s, f), B = planeBasis(n);
  const contour = f.o.map(i => new THREE.Vector2(...to2(s.verts[i], B)));
  const holes = f.h.map(h => h.map(i => new THREE.Vector2(...to2(s.verts[i], B))));
  const idx = [...f.o, ...f.h.flat()];
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { tris = []; }
  const out = [];
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  for (const t of tris) {
    let [a, b, c] = t.map(k => idx[k]);
    ab.subVectors(s.verts[b], s.verts[a]); ac.subVectors(s.verts[c], s.verts[a]);
    if (ab.cross(ac).dot(n) < 0) [b, c] = [c, b];
    out.push([a, b, c]);
  }
  return out;
}

// ---------- edges ----------
const ek = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
export function loopEdges(loop) { const e = []; for (let i = 0; i < loop.length; i++) e.push([loop[i], loop[(i + 1) % loop.length]]); return e; }
export function edgeMap(s) {
  const m = new Map();
  s.faces.forEach((f, fi) => [f.o, ...f.h].forEach(l => loopEdges(l).forEach(([a, b]) => {
    const k = ek(a, b); if (!m.has(k)) m.set(k, { a, b, faces: [] }); m.get(k).faces.push(fi);
  })));
  return m;
}
// returns list of [a,b] edges to draw (index pairs)
export function visibleEdges(s) {
  const m = edgeMap(s); const out = [];
  const normals = s.faces.map(f => faceNormal(s, f));
  for (const e of m.values()) {
    if (e.faces.length === 2) {
      const d = normals[e.faces[0]].dot(normals[e.faces[1]]);
      if (d > 0.9999 && s.soft) continue;                 // coplanar triangle seams
      if (d > 0.9 && d < 0.99995 && s.soft) continue;     // smooth curved surfaces
    }
    out.push([e.a, e.b]);
  }
  s.lines.forEach(l => out.push(l));
  return out;
}

// ---------- vertex lookup ----------
function vertIndex(s) {
  const map = new Map(); const q = 1e4;
  const key = v => Math.round(v.x * q) + ',' + Math.round(v.y * q) + ',' + Math.round(v.z * q);
  s.verts.forEach((v, i) => { const k = key(v); if (!map.has(k)) map.set(k, i); });
  return p => { const k = key(p); if (map.has(k)) return map.get(k); const i = s.verts.length; s.verts.push(p.clone()); map.set(k, i); return i; };
}

// ---------- polygon helpers (2D clipping) ----------
function facePoly2(s, f, B) {
  const ring = l => l.map(i => to2(s.verts[i], B));
  return [[ring(f.o), ...f.h.map(ring)]];
}
function mpArea(mp) { let a = 0; for (const poly of mp) { a += Math.abs(signedArea2(poly[0])); for (let i = 1; i < poly.length; i++) a -= Math.abs(signedArea2(poly[i])); } return a; }
function cleanRing(r) {
  const out = r.slice(0, r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? -1 : undefined);
  // remove collinear duplicates
  const res = [];
  for (let i = 0; i < out.length; i++) {
    const p = out[(i - 1 + out.length) % out.length], c = out[i], n = out[(i + 1) % out.length];
    const cr = (c[0] - p[0]) * (n[1] - c[1]) - (c[1] - p[1]) * (n[0] - c[0]);
    const len = Math.hypot(c[0] - p[0], c[1] - p[1]);
    if (len < 1e-7) continue;
    if (Math.abs(cr) < 1e-10) continue;
    res.push(c);
  }
  return res;
}
// convert multipolygon (2D) to faces, oriented toward normal `want`
function mpToFaces(s, mp, B, d, want, m, vi) {
  const faces = [];
  for (const poly of mp) {
    const rings = poly.map(cleanRing).filter(r => r.length >= 3);
    if (!rings.length) continue;
    const toIdx = r => r.map(([x, y]) => vi(B.u.clone().multiplyScalar(x).addScaledVector(B.v, y).addScaledVector(B.n, d)));
    let o = toIdx(rings[0]);
    let h = rings.slice(1).map(toIdx);
    o = dedupLoop(o); h = h.map(dedupLoop).filter(x => x.length >= 3);
    if (o.length < 3) continue;
    if (loopNormal(s.verts, o).dot(want) < 0) o.reverse();
    h = h.map(x => (loopNormal(s.verts, x).dot(want) > 0 ? x.reverse() : x));
    faces.push({ o, h, m });
  }
  return faces;
}
function dedupLoop(l) { const r = []; l.forEach(i => { if (r[r.length - 1] !== i) r.push(i); }); while (r.length > 1 && r[0] === r[r.length - 1]) r.pop(); return r; }

function safeClip(op, a, ...b) { try { return pc[op](a, ...b); } catch (e) { console.warn('clip fail', e); return null; } }

// Draw a planar polygon (local points) into solid; splits coplanar faces it overlaps.
// Returns indices of resulting faces covering the polygon.
export function addPolygon(s, pts, normal, mat = null) {
  if (pts.length < 3) return [];
  const n = normal.clone().normalize();
  const B = planeBasis(n);
  const d = n.dot(pts[0]);
  let P = [[pts.map(p => to2(p, B))]];
  if (signedArea2(P[0][0]) < 0) P[0][0].reverse();
  const vi = vertIndex(s);
  const removed = new Set(); const added = []; const resultFaces = [];
  let rest = P;
  s.faces.forEach((g, gi) => {
    const ng = faceNormal(s, g);
    if (Math.abs(ng.dot(n)) < 1 - 1e-6) return;
    if (Math.abs(n.dot(s.verts[g.o[0]]) - d) > 1e-4) return;
    const G = facePoly2(s, g, B);
    const inter = safeClip('intersection', G, P);
    if (!inter || mpArea(inter) < 1e-9) return;
    const diff = safeClip('difference', G, P);
    if (!diff) return;
    removed.add(gi);
    added.push(...mpToFaces(s, diff, B, d, ng, g.m, vi));
    const pieces = mpToFaces(s, inter, B, d, ng, mat ?? g.m, vi);
    resultFaces.push(...pieces);
    rest = safeClip('difference', rest, G) || rest;
  });
  if (rest && mpArea(rest) > 1e-9) resultFaces.push(...mpToFaces(s, rest, B, d, n, mat, vi));
  const keep = s.faces.filter((_, i) => !removed.has(i));
  s.faces = [...keep, ...added];
  const start = s.faces.length;
  s.faces.push(...resultFaces);
  return resultFaces.map((_, i) => start + i);
}

// ---------- push / pull ----------
export function pushPull(s, fi, dist) {
  const F = s.faces[fi];
  if (!F || Math.abs(dist) < 1e-7) return fi;
  const n = faceNormal(s, F);
  const em = edgeMap(s);
  const normals = s.faces.map(f => faceNormal(s, f));
  const outer = loopEdges(F.o);
  const canStretch = outer.every(([a, b]) => (em.get(ek(a, b))?.faces || []).some(g => g !== fi && Math.abs(normals[g].dot(n)) < 1e-3));
  if (canStretch) {
    new Set([...F.o, ...F.h.flat()]).forEach(i => s.verts[i].addScaledVector(n, dist));
    return fi;
  }
  const lone = outer.every(([a, b]) => (em.get(ek(a, b))?.faces || []).every(g => g === fi));
  const off = n.clone().multiplyScalar(dist);
  const map = new Map();
  const nv = i => { if (!map.has(i)) { map.set(i, s.verts.length); s.verts.push(s.verts[i].clone().add(off)); } return map.get(i); };
  const capO = F.o.map(nv), capH = F.h.map(h => h.map(nv));
  const flip = lone && dist < 0;
  const sides = [];
  for (const loop of [F.o, ...F.h]) for (const [a, b] of loopEdges(loop)) {
    const q = [a, b, nv(b), nv(a)]; if (flip) q.reverse();
    sides.push({ o: q, h: [], m: F.m });
  }
  const extra = [];
  if (lone) {
    const base = { o: [...F.o].reverse(), h: F.h.map(h => [...h].reverse()), m: F.m };
    if (dist > 0) { s.faces[fi] = { o: capO, h: capH, m: F.m }; extra.push(base); }
    else { s.faces[fi] = { o: [...capO].reverse(), h: capH.map(h => [...h].reverse()), m: F.m }; extra.push(F); }
  } else s.faces[fi] = { o: capO, h: capH, m: F.m };
  s.faces.push(...sides, ...extra);
  if (!lone) return checkThrough(s, fi);
  return fi;
}
// if cap lies on an opposite face of the same solid, punch a hole
function checkThrough(s, ci) {
  const C = s.faces[ci]; const nc = faceNormal(s, C); const B = planeBasis(nc);
  const d = nc.dot(s.verts[C.o[0]]);
  const PC = facePoly2(s, C, B); const ac = mpArea(PC);
  for (let gi = 0; gi < s.faces.length; gi++) {
    if (gi === ci) continue;
    const g = s.faces[gi]; const ng = faceNormal(s, g);
    if (ng.dot(nc) > -0.9999) continue;
    if (Math.abs(nc.dot(s.verts[g.o[0]]) - d) > 1e-4) continue;
    const G = facePoly2(s, g, B);
    const inter = safeClip('intersection', G, PC);
    if (!inter || mpArea(inter) < ac * 0.999) continue;
    const diff = safeClip('difference', G, PC);
    if (!diff) continue;
    const vi = vertIndex(s);
    const nf = mpToFaces(s, diff, B, d, ng, g.m, vi);
    s.faces = s.faces.filter((_, i) => i !== gi && i !== ci).concat(nf);
    return -1;
  }
  return ci;
}

// ---------- offset ----------
export function insetLoop2(pts, d) {
  const n = pts.length; const out = [];
  const area = signedArea2(pts); const sgn = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const e1 = norm2([p1[0] - p0[0], p1[1] - p0[1]]), e2 = norm2([p2[0] - p1[0], p2[1] - p1[1]]);
    const n1 = [-e1[1] * sgn, e1[0] * sgn], n2 = [-e2[1] * sgn, e2[0] * sgn]; // inward normals
    const a = [p0[0] + n1[0] * d, p0[1] + n1[1] * d], b = [p1[0] + n2[0] * d, p1[1] + n2[1] * d];
    const cr = e1[0] * e2[1] - e1[1] * e2[0];
    if (Math.abs(cr) < 1e-9) { out.push([p1[0] + n1[0] * d, p1[1] + n1[1] * d]); continue; }
    const t = ((b[0] - a[0]) * e2[1] - (b[1] - a[1]) * e2[0]) / cr;
    out.push([a[0] + e1[0] * t, a[1] + e1[1] * t]);
  }
  return out;
}
const norm2 = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
export function offsetFace(s, fi, d) {
  const F = s.faces[fi]; const n = faceNormal(s, F); const B = planeBasis(n);
  const dd = n.dot(s.verts[F.o[0]]);
  const ring = F.o.map(i => to2(s.verts[i], B));
  const inner = insetLoop2(ring, d);
  if (signedArea2(inner) * signedArea2(ring) <= 0) return [];
  const pts = inner.map(([x, y]) => B.u.clone().multiplyScalar(x).addScaledVector(B.v, y).addScaledVector(B.n, dd));
  if (d < 0) { // outward offset: draw bigger polygon around
    return addPolygon(s, pts, n, F.m);
  }
  return addPolygon(s, pts, n, F.m);
}

// ---------- primitives ----------
export function boxSolid(w, h, d, x = 0, y = 0, z = 0, m = null) {
  const s = new Solid();
  const ids = addPolygon(s, [new THREE.Vector3(x, y, z), new THREE.Vector3(x + w, y, z), new THREE.Vector3(x + w, y, z + d), new THREE.Vector3(x, y, z + d)], new THREE.Vector3(0, 1, 0), m);
  pushPull(s, ids[0], h);
  return s;
}
export function cylSolid(r, h, seg = 24, x = 0, y = 0, z = 0, m = null) {
  const s = new Solid();
  const pts = [];
  for (let i = 0; i < seg; i++) { const a = -i / seg * Math.PI * 2; pts.push(new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); }
  const ids = addPolygon(s, pts, new THREE.Vector3(0, 1, 0), m);
  pushPull(s, ids[0], h);
  s.soft = true;
  return s;
}
export function coneSolid(r, h, seg = 16, x = 0, y = 0, z = 0, m = null) {
  const s = new Solid();
  const base = []; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; base.push(s.verts.push(new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r)) - 1); }
  const top = s.verts.push(new THREE.Vector3(x, y + h, z)) - 1;
  s.faces.push({ o: [...base], h: [], m });
  for (let i = 0; i < seg; i++) s.faces.push({ o: [base[(i + 1) % seg], base[i], top], h: [], m });
  if (faceNormal(s, s.faces[0]).y > 0) { s.faces.forEach(f => f.o.reverse()); }
  s.soft = true;
  return s;
}
export function sphereSolid(r, seg = 12, x = 0, y = 0, z = 0, m = null) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.translate(x, y, z);
  return geometryToSolid(g, m, true);
}

// ---------- from triangle geometry (imports / CSG) with coplanar merge ----------
export function geometryToSolid(geom, m = null, soft = true, mergeCoplanar = true) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  const pos = g.attributes.position;
  const s = new Solid(); s.soft = soft;
  const vi = vertIndex(s);
  const tris = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    const ia = vi(a), ib = vi(b), ic = vi(c);
    if (ia === ib || ib === ic || ia === ic) continue;
    const nn = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (nn.lengthSq() < 1e-16) continue;
    tris.push({ t: [ia, ib, ic], n: nn.normalize(), mat: groupMat(g, i, m, geom.userData?.matIds) });
  }
  if (!mergeCoplanar || tris.length > 6000) {
    s.faces = tris.map(t => ({ o: t.t, h: [], m: t.mat }));
    return s;
  }
  // group by plane
  const groups = new Map();
  for (const t of tris) {
    const d = t.n.dot(s.verts[t.t[0]]);
    const k = [Math.round(t.n.x * 1e3), Math.round(t.n.y * 1e3), Math.round(t.n.z * 1e3), Math.round(d * 1e3), t.mat].join(',');
    if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t);
  }
  for (const list of groups.values()) {
    if (list.length === 1) { s.faces.push({ o: list[0].t, h: [], m: list[0].mat }); continue; }
    const n = list[0].n; const B = planeBasis(n); const d = n.dot(s.verts[list[0].t[0]]);
    const polys = list.map(t => [t.t.map(i => to2(s.verts[i], B))]);
    let u = null;
    try { u = pc.union(...polys); } catch (e) { u = null; }
    if (!u) { list.forEach(t => s.faces.push({ o: t.t, h: [], m: t.mat })); continue; }
    s.faces.push(...mpToFaces(s, u, B, d, n, list[0].mat, vi));
  }
  return s;
}
function groupMat(g, i, def, ids) {
  if (!g.groups || !g.groups.length || !ids) return def;
  for (const gr of g.groups) if (i >= gr.start && i < gr.start + gr.count) return ids[gr.materialIndex] ?? def;
  return def;
}

// Solid -> BufferGeometry (for CSG / export)
export function solidToGeometry(s, withGroups = false) {
  const pos = [], nor = [], matList = [];
  const byMat = new Map();
  s.faces.forEach(f => {
    const n = faceNormal(s, f);
    const tris = triangulateFace(s, f);
    if (!byMat.has(f.m)) byMat.set(f.m, []);
    byMat.get(f.m).push(...tris.map(t => ({ t, n })));
  });
  const g = new THREE.BufferGeometry();
  let start = 0, mi = 0;
  for (const [m, list] of byMat) {
    for (const { t, n } of list) for (const i of t) { const v = s.verts[i]; pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); }
    if (withGroups) g.addGroup(start, list.length * 3, mi);
    matList.push(m); start += list.length * 3; mi++;
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.userData.matIds = matList;
  return g;
}

// ---------- follow me ----------
export function followMe(profilePts, profileNormal, pathPts, closed) {
  // profilePts world, pathPts world
  const s = new Solid();
  const P = pathPts.map(p => p.clone());
  if (closed && P.length > 2 && P[0].distanceTo(P[P.length - 1]) < 1e-6) P.pop();
  const nSeg = closed ? P.length : P.length - 1;
  const dir = i => new THREE.Vector3().subVectors(P[(i + 1) % P.length], P[i]).normalize();
  // move profile so it starts at first path point plane
  const rings = [];
  let cur = profilePts.map(p => p.clone());
  const miter = k => {
    if (!closed && (k === 0 || k === P.length - 1)) return k === 0 ? dir(0) : dir(P.length - 2);
    const a = dir((k - 1 + P.length) % P.length), b = dir(k % P.length);
    const m = a.clone().add(b); return m.lengthSq() < 1e-9 ? b : m.normalize();
  };
  // project initial ring onto start miter plane along first direction
  const projectRing = (ring, along, k) => {
    const m = miter(k); const p0 = P[k % P.length];
    return ring.map(p => { const t = m.dot(new THREE.Vector3().subVectors(p0, p)) / (m.dot(along) || 1e-9); return p.clone().addScaledVector(along, t); });
  };
  cur = projectRing(cur, dir(0), 0);
  rings.push(cur);
  for (let k = 1; k <= nSeg; k++) {
    const along = dir(k - 1);
    if (closed && k === nSeg) break;
    cur = projectRing(cur, along, k);
    rings.push(cur);
  }
  const idx = rings.map(r => r.map(p => s.verts.push(p) - 1));
  const n = profilePts.length;
  const R = idx.length;
  const segs = closed ? R : R - 1;
  for (let k = 0; k < segs; k++) {
    const A = idx[k], Bn = idx[(k + 1) % R];
    for (let i = 0; i < n; i++) s.faces.push({ o: [A[i], A[(i + 1) % n], Bn[(i + 1) % n], Bn[i]], h: [], m: null });
  }
  if (!closed) { s.faces.push({ o: [...idx[0]].reverse(), h: [], m: null }); s.faces.push({ o: [...idx[R - 1]], h: [], m: null }); }
  // orientation: make faces point outward using centroid heuristic on caps / sides majority
  const c = new THREE.Vector3(); s.verts.forEach(v => c.add(v)); c.divideScalar(s.verts.length);
  let score = 0;
  s.faces.forEach(f => { score += Math.sign(faceNormal(s, f).dot(faceCenter(s, f).sub(c))); });
  if (score < 0) s.faces.forEach(f => f.o.reverse());
  s.soft = true;
  return s;
}

// mirror solid along axis (local)
export function mirrorSolid(s, axis) {
  s.verts.forEach(v => { v[axis] = -v[axis]; });
  s.faces.forEach(f => { f.o.reverse(); f.h.forEach(h => h.reverse()); });
}

export function solidBounds(s) { const b = new THREE.Box3(); s.verts.forEach(v => b.expandByPoint(v)); return b; }

// extrude 2D regions (x,z multipolygon, polygon-clipping format) on the ground up to a height
export function extrudeRegions(mp, height, mat = null, y0 = 0) {
  const s = new Solid(); const n = new THREE.Vector3(0, 1, 0); const B = planeBasis(n); const vi = vertIndex(s);
  // basis for +y: u=(0,0,1) v=(1,0,0) -> 2D coords are (z, x)
  const conv = mp.map(poly => poly.map(ring => ring.map(([x, z]) => [z, x])));
  const faces = mpToFaces(s, conv, B, y0, n, mat, vi);
  const start = s.faces.length; s.faces.push(...faces);
  for (let i = start; i < s.faces.length && i < start + faces.length; i++) pushPull(s, i, height);
  return s;
}
export { pc as polyClip };
