// Sculpt mode: brush-based mesh sculpting (figures / organic shapes)
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { V, hitFaces, screenRay } from './viewer.js';
import { solidToGeometry } from './model.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export const SC = { brush: 'draw', radius: 0.12, strength: 0.5, sym: true, invert: false };
const clayMat = new THREE.MeshStandardMaterial({ color: 0xcdb7a3, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });
const clayMats = {};
function clayFor(color) { if (!color) return clayMat; if (!clayMats[color]) clayMats[color] = new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide }); return clayMats[color]; }

function prep(geo) {
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
  let g = mergeVertices(geo, 1e-5);
  if (!g.index) g = mergeVertices(g, 1e-5);
  g.computeVertexNormals();
  return g;
}
export function makeSculptObject(geo, name = 'پەیکەر', color) {
  const g = new THREE.Group();
  g.userData = { kind: 'sculpt', name, tag: V.currentTag || 'بێ تاگ', color };
  const mesh = new THREE.Mesh(geo, clayFor(color)); mesh.userData.isSculpt = true; mesh.castShadow = mesh.receiveShadow = true;
  geo.computeBoundsTree();
  g.add(mesh);
  return g;
}
export function startShape(kind) {
  let geo;
  if (kind === 'sphere') geo = new THREE.IcosahedronGeometry(0.5, 40);
  else if (kind === 'box') geo = new THREE.BoxGeometry(1, 1, 1, 32, 32, 32);
  else if (kind === 'cyl') geo = new THREE.CylinderGeometry(0.35, 0.35, 1, 72, 40);
  else if (kind === 'plane') { geo = new THREE.PlaneGeometry(1.5, 1.5, 100, 100); geo.rotateX(-Math.PI / 2); }
  else if (kind === 'head') { geo = new THREE.IcosahedronGeometry(0.5, 40); geo.scale(0.82, 1, 0.92); }
  geo = prep(geo);
  geo.translate(0, kind === 'plane' ? 0 : 0.5, 0);
  return makeSculptObject(geo);
}
export function solidToSculpt(top) {
  top.updateMatrixWorld(true);
  const parts = [];
  top.traverse(o => { if (o.userData?.kind === 'solid' && o.userData.solid.faces.length) { const g = solidToGeometry(o.userData.solid); g.applyMatrix4(o.matrixWorld); parts.push(g); } });
  if (!parts.length) return null;
  const pos = []; parts.forEach(g => pos.push(...g.attributes.position.array));
  let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo = prep(geo);
  const size = new THREE.Box3().setFromBufferAttribute(geo.attributes.position).getSize(new THREE.Vector3()).length();
  for (let i = 0; i < 6 && maxEdge(geo) > size / 50 && geo.index.count / 3 < 120000; i++) geo = subdivideGeo(geo);
  return makeSculptObject(geo, top.userData.name || 'پەیکەر');
}
function maxEdge(g) { const p = g.attributes.position, ix = g.index.array; let m = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(); for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { a.fromBufferAttribute(p, ix[i + k]); b.fromBufferAttribute(p, ix[i + (k + 1) % 3]); m = Math.max(m, a.distanceTo(b)); } return m; }
export function subdivideGeo(geo) {
  const p = geo.attributes.position; const ix = geo.index.array;
  const pos = Array.from(p.array); const mid = new Map(); const out = [];
  const m = (a, b) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let r = mid.get(k); if (r === undefined) { r = pos.length / 3; pos.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2); mid.set(k, r); } return r; };
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2]; const ab = m(a, b), bc = m(b, c), ca = m(c, a); out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
  g.computeVertexNormals();
  return g;
}
export function subdivideObject(obj) {
  const mesh = obj.children.find(c => c.userData.isSculpt);
  if (mesh.geometry.index.count / 3 > 150000) return false;
  const g = subdivideGeo(mesh.geometry); mesh.geometry.disposeBoundsTree?.(); mesh.geometry.dispose();
  mesh.geometry = g; g.computeBoundsTree(); delete mesh.userData.adj; V.dirty = true; return true;
}
function adjacency(mesh) {
  if (mesh.userData.adj) return mesh.userData.adj;
  const n = mesh.geometry.attributes.position.count; const ix = mesh.geometry.index.array;
  const sets = Array.from({ length: n }, () => []);
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = ix[i + k], b = ix[i + (k + 1) % 3]; if (!sets[a].includes(b)) sets[a].push(b); if (!sets[b].includes(a)) sets[b].push(a); }
  mesh.userData.adj = sets; return sets;
}

// ---- serialization ----
const b64 = arr => { const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s, T) => { const bin = atob(s); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new T(u8.buffer); };
export function serSculpt(o) {
  const g = o.children.find(c => c.userData.isSculpt).geometry;
  return { p: b64(new Float32Array(g.attributes.position.array)), i: b64(new Uint32Array(g.index.array)), c: o.userData.color };
}
export function deserSculpt(j, name) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(unb64(j.p, Float32Array), 3));
  g.setIndex(new THREE.BufferAttribute(unb64(j.i, Uint32Array), 1));
  g.computeVertexNormals();
  return makeSculptObject(g, name, j.c);
}
export function setSculptColor(o, color) { o.userData.color = color; o.children.find(c => c.userData.isSculpt).material = clayFor(color); V.dirty = true; }

// ---- brush tool ----
let st = null;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
function hitSculpt(c, obj) {
  const h = hitFaces(c.x, c.y, { sculpt: true });
  if (!h || !h.sculpt || h.model || (obj && h.obj !== obj)) return null;
  return h;
}
function apply(mesh, pW, nW, pressure = 1) {
  const obj = mesh.parent; obj.updateMatrixWorld();
  const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
  const p = pW.clone().applyMatrix4(inv); const n = nW.clone().transformDirection(inv);
  const scale = mesh.getWorldScale(new THREE.Vector3()).x || 1;
  const R = SC.radius / scale; const R2 = R * R;
  const pos = mesh.geometry.attributes.position; const nor = mesh.geometry.attributes.normal;
  const k = SC.strength * (SC.invert ? -1 : 1) * Math.min(1.5, Math.max(0.15, pressure * (pressure < 1 ? 1.6 : 1)));
  const centers = [[p, n]];
  if (SC.sym) centers.push([new THREE.Vector3(-p.x, p.y, p.z), new THREE.Vector3(-n.x, n.y, n.z)]);
  const adj = (SC.brush === 'smooth' || SC.brush === 'flatten') ? adjacency(mesh) : null;
  for (const [c, cn] of centers) {
    const idx = [];
    for (let i = 0; i < pos.count; i++) {
      const dx = pos.getX(i) - c.x, dy = pos.getY(i) - c.y, dz = pos.getZ(i) - c.z; const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < R2) idx.push([i, d2]);
    }
    for (const [i, d2] of idx) {
      const t = 1 - Math.sqrt(d2) / R; const f = t * t * (3 - 2 * t);
      tmp.fromBufferAttribute(pos, i);
      if (SC.brush === 'draw') tmp.addScaledVector(cn, k * f * R * 0.08);
      else if (SC.brush === 'inflate') { tmp2.fromBufferAttribute(nor, i); tmp.addScaledVector(tmp2, k * f * R * 0.06); }
      else if (SC.brush === 'pinch') { tmp2.copy(c).sub(tmp); tmp2.addScaledVector(cn, -tmp2.dot(cn)); tmp.addScaledVector(tmp2, Math.abs(k) * f * 0.15 * (SC.invert ? -1 : 1)); }
      else if (SC.brush === 'crease') { tmp.addScaledVector(cn, -k * f * R * 0.06); tmp2.copy(c).sub(tmp); tmp2.addScaledVector(cn, -tmp2.dot(cn)); tmp.addScaledVector(tmp2, Math.abs(k) * f * 0.12); }
      else if (SC.brush === 'flatten') { const off = tmp2.copy(tmp).sub(c).dot(cn); tmp.addScaledVector(cn, -off * Math.abs(k) * f * 0.5); }
      else if (SC.brush === 'smooth') {
        const nb = adj[i]; if (!nb.length) continue; tmp2.set(0, 0, 0);
        for (const j of nb) { tmp2.x += pos.getX(j); tmp2.y += pos.getY(j); tmp2.z += pos.getZ(j); }
        tmp2.divideScalar(nb.length); tmp.lerp(tmp2, Math.min(1, Math.abs(k) * f));
      }
      pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
  }
  finish(mesh);
}
function finish(mesh) {
  mesh.geometry.attributes.position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.boundsTree?.refit(); mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
  V.dirty = true;
}
export const sculptTool = {
  hint: 'بە یەک پەنجە پەیکەر بتاشە — بە دوو پەنجە دیمەن بجوڵێنە',
  start() { st = null; },
  down(c) {
    const h = hitSculpt(c, V.sculptTarget); if (!h) { st = null; return; }
    V.sculptTarget = h.obj; const mesh = h.obj.children.find(x => x.userData.isSculpt);
    st = { mesh, last: h.point.clone() };
    if (SC.brush === 'grab') {
      const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
      const p = h.point.clone().applyMatrix4(inv); const scale = mesh.getWorldScale(new THREE.Vector3()).x || 1; const R = SC.radius / scale;
      const pos = mesh.geometry.attributes.position; const sel = [];
      const cs = [p]; if (SC.sym) cs.push(new THREE.Vector3(-p.x, p.y, p.z));
      cs.forEach((cc, ci) => { for (let i = 0; i < pos.count; i++) { tmp.fromBufferAttribute(pos, i); const d = tmp.distanceTo(cc); if (d < R) { const t = 1 - d / R; sel.push([i, t * t * (3 - 2 * t), ci, tmp.clone()]); } } });
      const camDir = new THREE.Vector3(); V.camera.getWorldDirection(camDir);
      st.grab = { sel, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camDir.negate(), h.point), start: h.point.clone(), inv };
    } else apply(mesh, h.point, h.normal, c.pressure ?? 1);
  },
  drag(c) {
    if (!st) return;
    if (st.grab) {
      const p = screenRay(c.x, c.y).ray.intersectPlane(st.grab.plane, new THREE.Vector3()); if (!p) return;
      const dW = p.sub(st.grab.start); const d = dW.clone().transformDirection(st.grab.inv).multiplyScalar(dW.length() / (mesh => mesh.getWorldScale(new THREE.Vector3()).x || 1)(st.mesh));
      const pos = st.mesh.geometry.attributes.position;
      for (const [i, w, ci, orig] of st.grab.sel) pos.setXYZ(i, orig.x + d.x * w * (ci ? -1 : 1), orig.y + d.y * w, orig.z + d.z * w);
      finish(st.mesh); return;
    }
    const h = hitSculpt(c, st.mesh.parent); if (!h) return;
    if (h.point.distanceTo(st.last) < SC.radius * 0.15) return;
    st.last.copy(h.point); apply(st.mesh, h.point, h.normal, c.pressure ?? 1);
  },
  up() { if (st) { st = null; sculptTool.onCommit?.(); } },
  cancel() { st = null; },
};
