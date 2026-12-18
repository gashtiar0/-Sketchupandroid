// Import / export
import * as THREE from 'three';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { V, makeSolidObject, isVisibleObj } from './viewer.js';
import { Solid, geometryToSolid, solidToGeometry, addPolygon, pointsNormal } from './model.js';
import { getMaterial, customMaterials, matById } from './materials.js';
import { DOC, serialize, deserialize, commit } from './doc.js';

// ---------- saving ----------
export async function saveFile(name, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  if (window.Android && window.Android.saveFile) {
    const b64 = await blobToB64(blob);
    const r = window.Android.saveFile(b64, name, mime || blob.type || 'application/octet-stream');
    return r || name;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return name;
}
function blobToB64(blob) { return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); }
const safe = n => (n || 'model').replace(/[\\/:*?"<>|]/g, '_');

// export scene of visible solids as plain meshes in world space
function exportScene(includeEdges = false) {
  const root = new THREE.Group();
  V.world.updateMatrixWorld(true);
  V.world.traverse(o => {
    if (o.userData?.kind !== 'solid' || !isVisibleObj(o)) return;
    const s = o.userData.solid; if (!s.faces.length) return;
    const g = solidToGeometry(s, true); g.applyMatrix4(o.matrixWorld);
    const mats = g.userData.matIds.map(id => { const m = getMaterial(id).clone(); m.name = id ? (matById(id)?.name || id) : 'default'; m.onBeforeCompile = () => { }; return m; });
    const mesh = new THREE.Mesh(g, mats); mesh.name = o.userData.name || 'object'; root.add(mesh);
  });
  V.world.traverse(o => {
    if (o.userData?.kind === 'model' && isVisibleObj(o)) { o.updateMatrixWorld(true); o.traverse(m => { if (m.isMesh) { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); root.add(new THREE.Mesh(g, m.material)); } }); return; }
    if (o.userData?.kind !== 'sculpt' || !isVisibleObj(o)) return;
    const m = o.children.find(c => c.userData.isSculpt); const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld);
    const mesh = new THREE.Mesh(g, m.material.clone()); mesh.name = o.userData.name || 'sculpt'; root.add(mesh);
  });
  return root;
}
export async function exportAs(fmt) {
  const base = safe(DOC.name);
  if (fmt === 'skj') return saveFile(base + '.skj', JSON.stringify(serialize()), 'application/json');
  const sc = exportScene();
  if (fmt === 'obj') return saveFile(base + '.obj', new OBJExporter().parse(sc), 'text/plain');
  if (fmt === 'stl') return saveFile(base + '.stl', new Blob([new STLExporter().parse(sc, { binary: true })]), 'model/stl');
  if (fmt === 'glb') {
    const buf = await new GLTFExporter().parseAsync(sc, { binary: true });
    return saveFile(base + '.glb', new Blob([buf]), 'model/gltf-binary');
  }
  if (fmt === 'dxf') return saveFile(base + '.dxf', toDXF(), 'application/dxf');
  if (fmt === 'png') { V.dirty = true; V.renderer.render(V.scene, V.camera); return new Promise(r => V.renderer.domElement.toBlob(b => r(saveFile(base + '.png', b, 'image/png')), 'image/png')); }
}

// ---------- DXF ----------
function toDXF() {
  const out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC'];
  out.push('0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(DOC.tags.length));
  DOC.tags.forEach((t, i) => out.push('0', 'LAYER', '2', layerName(t.name), '70', '0', '62', String(7), '6', 'CONTINUOUS'));
  out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const c = v => [v.x, -v.z, v.y].map(n => n.toFixed(6));
  V.world.updateMatrixWorld(true);
  V.world.traverse(o => {
    if (o.userData?.kind !== 'solid' || !isVisibleObj(o)) return;
    const s = o.userData.solid; const L = layerName(o.userData.tag);
    const g = solidToGeometry(s); const p = g.attributes.position; const mw = o.matrixWorld;
    for (let i = 0; i < p.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mw), b = new THREE.Vector3().fromBufferAttribute(p, i + 1).applyMatrix4(mw), cc = new THREE.Vector3().fromBufferAttribute(p, i + 2).applyMatrix4(mw);
      const [A, B, C] = [c(a), c(b), c(cc)];
      out.push('0', '3DFACE', '8', L, '10', A[0], '20', A[1], '30', A[2], '11', B[0], '21', B[1], '31', B[2], '12', C[0], '22', C[1], '32', C[2], '13', C[0], '23', C[1], '33', C[2]);
    }
    const seen = new Set();
    const edges = [];
    s.faces.forEach(f => [f.o, ...f.h].forEach(l => l.forEach((x, k) => edges.push([x, l[(k + 1) % l.length]]))));
    s.lines.forEach(l => edges.push(l));
    edges.forEach(([x, y]) => {
      const k = x < y ? x + '_' + y : y + '_' + x; if (seen.has(k)) return; seen.add(k);
      const A = c(s.verts[x].clone().applyMatrix4(mw)), B = c(s.verts[y].clone().applyMatrix4(mw));
      out.push('0', 'LINE', '8', L, '10', A[0], '20', A[1], '30', A[2], '11', B[0], '21', B[1], '31', B[2]);
    });
  });
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}
const layerName = n => (n || '0').replace(/[<>/\\":;?*|=']/g, '_');

function parseDXF(text) {
  const lines = text.split(/\r?\n/); const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([parseInt(lines[i]), lines[i + 1].trim()]);
  const ents = []; let inEnt = false; let cur = null;
  for (const [c, v] of pairs) {
    if (c === 2 && v === 'ENTITIES') { inEnt = true; continue; }
    if (!inEnt) continue;
    if (c === 0) { if (cur) ents.push(cur); if (v === 'ENDSEC') { inEnt = false; cur = null; continue; } cur = { type: v, codes: [] }; }
    else if (cur) cur.codes.push([c, v]);
  }
  const s = new Solid();
  const P = (x, y, z) => new THREE.Vector3(+x, +(z || 0), -(+y));
  const add = p => s.verts.push(p) - 1;
  let poly = null;
  const finishPoly = (pts, closed) => {
    if (pts.length < 2) return;
    if (closed && pts.length >= 3) { const n = pointsNormal(pts); if (n) { addPolygon(s, pts, n.y < -0.5 ? n.negate() : n); return; } }
    const ids = pts.map(add); for (let i = 0; i < ids.length - 1; i++) s.lines.push([ids[i], ids[i + 1]]); if (closed) s.lines.push([ids[ids.length - 1], ids[0]]);
  };
  for (const e of ents) {
    const g = k => e.codes.filter(([c]) => c === k).map(([, v]) => v);
    const g1 = (k, d = 0) => (g(k)[0] ?? d);
    if (e.type === 'LINE') { const a = add(P(g1(10), g1(20), g1(30))), b = add(P(g1(11), g1(21), g1(31))); s.lines.push([a, b]); }
    else if (e.type === 'LWPOLYLINE') { const xs = g(10), ys = g(20); const el = g1(38); finishPoly(xs.map((x, i) => P(x, ys[i], el)), (+g1(70)) & 1); }
    else if (e.type === '3DFACE') {
      const pts = [0, 1, 2, 3].map(i => P(g1(10 + i), g1(20 + i), g1(30 + i)));
      if (pts[3].distanceTo(pts[2]) < 1e-9) pts.pop();
      const ids = pts.map(add); if (pointsNormal(pts)) s.faces.push({ o: ids, h: [], m: null });
    }
    else if (e.type === 'CIRCLE') { const c = P(g1(10), g1(20), g1(30)); const r = +g1(40); const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(c.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))); } finishPoly(pts, true); }
    else if (e.type === 'POLYLINE') poly = { pts: [], closed: (+g1(70)) & 1 };
    else if (e.type === 'VERTEX' && poly) poly.pts.push(P(g1(10), g1(20), g1(30)));
    else if (e.type === 'SEQEND' && poly) { finishPoly(poly.pts, poly.closed); poly = null; }
  }
  return s;
}

// ---------- import ----------
export async function importFile(file) {
  const name = file.name.toLowerCase(); const ext = name.split('.').pop();
  if (ext === 'skj' || ext === 'json') { deserialize(JSON.parse(await file.text())); return 'project'; }
  let root = null;
  if (ext === 'obj') root = new OBJLoader().parse(await file.text());
  else if (ext === 'stl') { const g = new STLLoader().parse(await file.arrayBuffer()); root = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); }
  else if (ext === 'glb' || ext === 'gltf') { const gl = await new GLTFLoader().parseAsync(ext === 'glb' ? await file.arrayBuffer() : await file.text(), ''); root = gl.scene; }
  else if (ext === 'dxf') {
    const s = parseDXF(await file.text());
    const o = makeSolidObject(s, file.name); V.world.add(o); commit(); return o;
  } else throw new Error('فۆرماتی پشتگیری نەکراو: ' + ext);
  const grp = meshesToGroup(root, file.name.replace(/\.[^.]+$/, ''));
  // fit: if very large (mm units), scale down
  const b = new THREE.Box3().setFromObject(grp); const size = b.getSize(new THREE.Vector3()).length();
  if (size > 500) { grp.scale.setScalar(0.001); grp.updateMatrix(); }
  V.world.add(grp); commit();
  return grp;
}
function colorMat(mat) {
  if (!mat || !mat.color) return null;
  const hex = '#' + mat.color.getHexString();
  if (hex === '#ffffff') return null;
  const id = 'c' + hex.slice(1);
  if (!matById(id)) customMaterials.push({ id, name: mat.name || hex, color: hex, opacity: mat.opacity < 1 ? mat.opacity : undefined });
  return id;
}
export function meshesToGroup(root, name) {
  root.updateMatrixWorld(true);
  const g = new THREE.Group(); g.userData = { kind: 'group', name, tag: V.currentTag || 'بێ تاگ' };
  let count = 0;
  root.traverse(m => {
    if (!m.isMesh || count > 400) return; count++;
    const geom = m.geometry.clone(); geom.applyMatrix4(m.matrixWorld);
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    geom.userData.matIds = mats.map(colorMat);
    const tri = (geom.index ? geom.index.count : geom.attributes.position.count) / 3;
    const s = geometryToSolid(geom, geom.userData.matIds[0], true, tri < 4000);
    g.add(makeSolidObject(s, m.name || name));
  });
  return g;
}
