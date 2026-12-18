// Scene, cameras, rendering and object building
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { Solid, triangulateFace, faceNormal, planeBasis, visibleEdges } from './model.js';
import { getMaterial, matById } from './materials.js';
import { sunPosition } from './sun.js';

export const V = {}; // viewer state singleton

export function initViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'labels';
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9eef3);
  const persp = new THREE.PerspectiveCamera(45, 1, 0.05, 5000);
  persp.position.set(12, 9, 14);
  const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -2000, 5000);
  const controls = new OrbitControls(persp, renderer.domElement);
  controls.target.set(0, 1, 0);
  controls.enableDamping = false;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;

  const hemi = new THREE.HemisphereLight(0xffffff, 0xa8b0b8, 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.castShadow = false;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const world = new THREE.Group(); world.name = 'world'; scene.add(world);
  const helpers = new THREE.Group(); scene.add(helpers);
  const overlay = new THREE.Group(); scene.add(overlay); // previews

  // ground + axes
  const groundMat = new THREE.ShadowMaterial({ opacity: 0.28 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), groundMat);
  ground.receiveShadow = true; ground.position.y = -0.001; ground.name = 'ground';
  helpers.add(ground);
  const grid = new THREE.GridHelper(100, 100, 0xc5ccd4, 0xd9dee4);
  grid.material.transparent = true; grid.material.opacity = 0.6; grid.position.y = -0.002;
  helpers.add(grid);
  const axes = new THREE.Group();
  const axl = (dir, col, dashed) => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), dir.clone().multiplyScalar(500)]);
    const m = dashed ? new THREE.LineDashedMaterial({ color: col, dashSize: 0.3, gapSize: 0.2 }) : new THREE.LineBasicMaterial({ color: col });
    const l = new THREE.Line(g, m); if (dashed) l.computeLineDistances(); axes.add(l);
  };
  axl(new THREE.Vector3(1, 0, 0), 0xd62828); axl(new THREE.Vector3(-1, 0, 0), 0xd62828, true);
  axl(new THREE.Vector3(0, 0, -1), 0x2a9d3a); axl(new THREE.Vector3(0, 0, 1), 0x2a9d3a, true);
  axl(new THREE.Vector3(0, 1, 0), 0x1f4fd6); axl(new THREE.Vector3(0, -1, 0), 0x1f4fd6, true);
  helpers.add(axes);

  Object.assign(V, {
    renderer, labels, scene, persp, ortho, camera: persp, controls, world, helpers, overlay, sun, hemi, ground, grid, axes, container,
    style: { mode: 'shaded', edges: true, xray: false, shadows: false, profile: false },
    shadow: { month: 6, day: 21, hour: 14, lat: 36.19, lon: 44.01, tz: 3 },
    section: null, dirty: true, selection: new Set(), dims: [], texts: [],
  });
  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); labels.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix();
    updateOrtho(); V.dirty = true;
  };
  window.addEventListener('resize', resize); resize();
  const clip = () => { const d = persp.position.distanceTo(controls.target); const nn = Math.min(0.05, Math.max(0.01, d / 4000)); const ff = Math.max(5000, d * 30); if (Math.abs(persp.far - ff) > 1 || persp.near !== nn) { persp.near = d > 200 ? d / 2000 : nn; persp.far = ff; persp.updateProjectionMatrix(); ortho.far = ff; ortho.near = -ff; ortho.updateProjectionMatrix(); } };
  controls.addEventListener('change', () => { V.dirty = true; clip(); if (V.camera === ortho) syncOrtho(); });
  const loop = () => {
    requestAnimationFrame(loop);
    if (V.anim) V.anim();
    if (!V.dirty) return;
    V.dirty = false;
    renderer.render(scene, V.camera);
    labels.render(scene, V.camera);
    V.onRender && V.onRender();
  };
  loop();
  updateSun();
  return V;
}

// ---- orthographic (parallel projection) ----
function updateOrtho() {
  const { ortho, persp, controls, container } = V;
  const dist = persp.position.distanceTo(controls.target);
  const h = dist * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
  const asp = container.clientWidth / container.clientHeight;
  ortho.left = -h * asp; ortho.right = h * asp; ortho.top = h; ortho.bottom = -h;
  ortho.updateProjectionMatrix();
}
function syncOrtho() {
  V.ortho.position.copy(V.persp.position); V.ortho.quaternion.copy(V.persp.quaternion);
  V.ortho.zoom = 1; updateOrtho();
}
export function setParallel(on) {
  if (on) { syncOrtho(); V.camera = V.ortho; } else V.camera = V.persp;
  V.dirty = true;
}

// ---- solid object building ----
export function makeSolidObject(solid, name = '') {
  const obj = new THREE.Group();
  obj.userData = { kind: 'solid', solid, name, tag: V.currentTag || 'بێ تاگ', id: Math.random().toString(36).slice(2) };
  rebuild(obj);
  return obj;
}
export function rebuild(obj) {
  const s = obj.userData.solid;
  obj.children.slice().forEach(c => { c.geometry?.dispose(); obj.remove(c); });
  // faces grouped by material
  const byMat = new Map(); const triFace = [];
  s.faces.forEach((f, fi) => {
    const tris = triangulateFace(s, f);
    const n = faceNormal(s, f); const B = planeBasis(n);
    if (!byMat.has(f.m)) byMat.set(f.m, []);
    byMat.get(f.m).push({ tris, n, B, fi });
  });
  const pos = [], nor = [], uv = [], mats = [];
  const geom = new THREE.BufferGeometry();
  let start = 0, mi = 0;
  for (const [m, list] of byMat) {
    let cnt = 0; const md = m ? matById(m) : null; const tp = md?.topProj; const pj = md?.proj;
    for (const { tris, n, B, fi } of list) for (const t of tris) {
      for (const i of t) { const v = s.verts[i]; pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); if (tp) uv.push((v.x - tp.x0) / tp.w, 1 - (v.z - tp.z0) / tp.h); else if (pj) uv.push(((v.x - pj.o[0]) * pj.u[0] + (v.y - pj.o[1]) * pj.u[1] + (v.z - pj.o[2]) * pj.u[2]) / pj.w, ((v.x - pj.o[0]) * pj.v[0] + (v.y - pj.o[1]) * pj.v[1] + (v.z - pj.o[2]) * pj.v[2]) / pj.h); else uv.push(v.dot(B.u), v.dot(B.v)); }
      triFace.push(fi); cnt++;
    }
    geom.addGroup(start, cnt * 3, mi++); start += cnt * 3;
    mats.push(getMaterial(m));
  }
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.computeBoundingSphere(); geom.computeBoundingBox();
  const mesh = new THREE.Mesh(geom, mats.length ? mats : [getMaterial(null)]);
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.userData.triFace = triFace; mesh.userData.isFaces = true;
  obj.add(mesh);
  const ep = [];
  for (const [a, b] of visibleEdges(s)) { const p = s.verts[a], q = s.verts[b]; if (!p || !q) continue; ep.push(p.x, p.y, p.z, q.x, q.y, q.z); }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
  const lines = new THREE.LineSegments(eg, edgeMaterial(obj));
  lines.userData.isEdges = true;
  obj.add(lines);
  if (V.style.sketch && ep.length < 60000) obj.add(sketchLines(ep, V.style.sketch));
  applyStyleTo(obj);
  V.dirty = true;
}
const edgeMat = new THREE.LineBasicMaterial({ color: 0x1b1b1b });
const sketchMats = { pencil: new THREE.LineBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.8 }), marker: new THREE.LineBasicMaterial({ color: 0x1a237e, transparent: true, opacity: 0.6 }) };
function sketchLines(ep, kind) {
  // hand-drawn look: several jittered strokes that overshoot the corners
  const out = []; let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const passes = kind === 'marker' ? 3 : 2;
  for (let i = 0; i < ep.length; i += 6) {
    const a = new THREE.Vector3(ep[i], ep[i + 1], ep[i + 2]), b = new THREE.Vector3(ep[i + 3], ep[i + 4], ep[i + 5]);
    const L = a.distanceTo(b); if (L < 1e-6) continue; const d = b.clone().sub(a).normalize(); const j = Math.min(0.03, L * 0.02);
    for (let k = 0; k < passes; k++) {
      const ext = L * 0.04 + 0.02;
      const a2 = a.clone().addScaledVector(d, -ext * (0.3 + Math.abs(R()))).add(new THREE.Vector3(R() * j, R() * j, R() * j));
      const b2 = b.clone().addScaledVector(d, ext * (0.3 + Math.abs(R()))).add(new THREE.Vector3(R() * j, R() * j, R() * j));
      out.push(a2.x, a2.y, a2.z, b2.x, b2.y, b2.z);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  const l = new THREE.LineSegments(g, sketchMats[kind] || sketchMats.pencil); l.userData.isSketch = true; return l;
}
const selMat = new THREE.LineBasicMaterial({ color: 0x1e88ff });
function edgeMaterial(obj) { return isSelected(obj) ? selMat : edgeMat; }
function isSelected(obj) { let o = obj; while (o && o !== V.world) { if (V.selection.has(o)) return true; o = o.parent; } return false; }
export function refreshSelectionLook() {
  V.world.traverse(o => { if (o.userData?.isEdges) o.material = edgeMaterial(o.parent); });
  V.dirty = true;
}

// ---- styles ----
const xrayCache = new WeakMap();
const monoMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
export function applyStyleTo(obj) {
  const st = V.style;
  obj.children.forEach(c => {
    if (c.userData.isEdges) c.visible = (st.edges || st.mode === 'wire') && !st.sketch;
    if (c.userData.isSketch) c.visible = !!st.sketch;
    if (c.userData.isFaces) {
      c.visible = st.mode !== 'wire';
      if (!c.userData.origMat) c.userData.origMat = c.material;
      let m = st.mode === 'hidden' || st.sketch ? monoMat : c.userData.origMat;
      if (st.xray) {
        const arr = Array.isArray(m) ? m : [m];
        m = arr.map(mm => { if (!xrayCache.has(mm)) { const x = mm.clone(); x.transparent = true; x.opacity = 0.45; x.depthWrite = false; xrayCache.set(mm, x); } return xrayCache.get(mm); });
      }
      c.material = m;
      const clip = V.section ? [V.section] : [];
      (Array.isArray(c.material) ? c.material : [c.material]).forEach(mm => { mm.clippingPlanes = clip; mm.clipShadows = true; mm.needsUpdate = true; });
    }
  });
  edgeMat.clippingPlanes = selMat.clippingPlanes = V.section ? [V.section] : [];
}
export function applyStyle() {
  const need = [];
  V.world.traverse(o => { if (o.userData?.kind === 'solid') { if (V.style.sketch && !o.children.some(c => c.userData.isSketch)) need.push(o); else applyStyleTo(o); } });
  need.forEach(o => rebuild(o));
  V.sun.castShadow = V.style.shadows;
  V.ground.visible = V.style.shadows;
  V.dirty = true;
}
export function updateSun() {
  const s = V.shadow;
  const d = new Date(2026, s.month - 1, s.day, Math.floor(s.hour), Math.round((s.hour % 1) * 60));
  const p = sunPosition(d, s.lat, s.lon, s.tz);
  const box = new THREE.Box3().setFromObject(V.world);
  const c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  const r = box.isEmpty() ? 20 : Math.max(10, box.getSize(new THREE.Vector3()).length());
  V.sun.position.set(c.x + p.x * r * 2, c.y + Math.max(0.05, p.y) * r * 2, c.z + p.z * r * 2);
  V.sun.target.position.copy(c);
  const cam = V.sun.shadow.camera; cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 0.1; cam.far = r * 6; cam.updateProjectionMatrix();
  V.sun.intensity = p.y > 0 ? 0.6 + 1.4 * Math.min(1, p.y * 2) : 0.05;
  V.sunInfo = p;
  V.dirty = true;
}

// ---- labels ----
export function makeLabel(text, cls = 'lbl') {
  const d = document.createElement('div'); d.className = cls; d.textContent = text;
  return new CSS2DObject(d);
}

// ---- pick helpers ----
const ray = new THREE.Raycaster();
export function screenRay(x, y) {
  const r = V.renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, V.camera);
  ray.params.Line.threshold = 0.05;
  return ray;
}
export function toScreen(p) {
  const r = V.renderer.domElement.getBoundingClientRect();
  const v = p.clone().project(V.camera);
  return { x: (v.x + 1) / 2 * r.width + r.left, y: (1 - v.y) / 2 * r.height + r.top, behind: v.z > 1 };
}
export function visibleTop(o) { // top-level selectable ancestor under world
  while (o && o.parent && o.parent !== V.world) o = o.parent;
  return o && o.parent === V.world ? o : null;
}
export function isVisibleObj(o) { while (o && o !== V.world) { if (!o.visible) return false; o = o.parent; } return true; }
export function hitFaces(x, y, opt = {}) {
  const r = screenRay(x, y);
  const meshes = [];
  V.world.traverse(o => { if ((o.userData?.isFaces || (opt.sculpt && (o.userData?.isSculpt || o.userData?.isModel))) && isVisibleObj(o)) meshes.push(o); });
  const hits = r.intersectObjects(meshes, false);
  for (const h of hits) {
    if (V.section && V.section.distanceToPoint(h.point) < 0) continue;
    if (h.object.userData.isModel) { let t = h.object; while (t.parent && t.parent !== V.world) t = t.parent; return { obj: t, sculpt: true, model: true, point: h.point.clone(), normal: (h.face?.normal || new THREE.Vector3(0, 1, 0)).clone().transformDirection(h.object.matrixWorld), dist: h.distance }; }
    if (h.object.userData.isSculpt) return { obj: h.object.parent, sculpt: true, point: h.point.clone(), normal: h.face.normal.clone().transformDirection(h.object.matrixWorld), dist: h.distance };
    const obj = h.object.parent;
    const fi = h.object.userData.triFace[h.faceIndex];
    const s = obj.userData.solid;
    const nl = faceNormal(s, s.faces[fi]);
    const nw = nl.clone().transformDirection(obj.matrixWorld);
    return { obj, fi, point: h.point.clone(), normal: nw, normalLocal: nl, dist: h.distance };
  }
  return null;
}
export function allSolids() { const a = []; V.world.traverse(o => { if (o.userData?.kind === 'solid') a.push(o); }); return a; }
export { Solid };
