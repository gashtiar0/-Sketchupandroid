// App entry: UI wiring
import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';
import { initViewer, V, applyStyle, updateSun, setParallel, makeSolidObject, rebuild, refreshSelectionLook, allSolids } from './viewer.js';
import { initTools, setTool, T, UI, getTools } from './tools.js';
import { DOC, commit, undo, redo, serialize, deserialize, setOnChange, fmt, fmtArea, parseLen, UNIT_NAMES, applyTags, rebuildAnnotations, setSelection, deser, serObject, resetUndo, clearWorld, normDigits } from './doc.js';
import { MATERIALS, customMaterials, allMaterials, swatchStyle, matById, invalidateMaterial } from './materials.js';
import { LIBRARY } from './library.js';
import { exportAs, importFile, saveFile } from './io.js';
import { realisticRender } from './render.js';
import { buildSheets, sheetsToPDF } from './layout.js';
import { commands, listExtensions, setEnabled, installExtension, removeExtension, loadAll } from './extensions.js';
import { solidToGeometry, geometryToSolid, mirrorSolid, solidBounds, faceArea } from './model.js';
import { icon } from './icons.js';

const $ = s => document.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); }
  kids.flat().forEach(k => k != null && e.append(k.nodeType ? k : document.createTextNode(k)));
  return e;
};

// ---------- boot ----------
initViewer($('#view'));
initTools();
setOnChange(() => { refreshSelectionBar(); if (sheetOpen === 'info') renderSheet(); });
UI.hint = t => { $('#hint').textContent = t; };
UI.vcb = (label, val) => { $('#vcbLabel').textContent = label || 'پێوانە'; if (document.activeElement !== $('#vcbIn')) $('#vcbIn').value = val || ''; };
let toastT;
UI.toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 2600); };
UI.prompt = (q, def = '') => new Promise(res => {
  const m = $('#modal'); m.innerHTML = '';
  const inp = h('input', { value: def, dir: 'auto' });
  const done = v => { m.classList.remove('show'); res(v); };
  m.append(h('div', { class: 'box' }, h('div', { class: 'q' }, q), inp, h('div', { class: 'row' }, h('button', { class: 'pri', onclick: () => done(inp.value) }, 'باشە'), h('button', { onclick: () => done(null) }, 'پاشگەزبوونەوە'))));
  m.classList.add('show'); setTimeout(() => { inp.focus(); inp.select(); }, 50);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(inp.value); });
});
const confirmBox = q => new Promise(res => {
  const m = $('#modal'); m.innerHTML = '';
  const done = v => { m.classList.remove('show'); res(v); };
  m.append(h('div', { class: 'box' }, h('div', { class: 'q' }, q), h('div', { class: 'row' }, h('button', { class: 'pri', onclick: () => done(true) }, 'بەڵێ'), h('button', { onclick: () => done(false) }, 'نەخێر'))));
  m.classList.add('show');
});
UI.refresh = () => { refreshToolbar(); refreshOptions(); };

// ---------- toolbar ----------
const TOOLS = [
  ['select', 'هەڵبژاردن'], ['line', 'هێڵ'], ['rect', 'لاکێشە'], ['circle', 'بازنە'], ['polygon', 'فرەلا'], ['arc', 'کەوانە'],
  ['pushpull', 'ڕاکێشان'], ['offset', 'لێوار'], ['followme', 'Follow Me'], ['move', 'جوڵاندن'], ['rotate', 'سووڕاندن'], ['scale', 'گەورەکردن'],
  ['paint', 'ڕەنگکردن'], ['eraser', 'سڕینەوە'], ['tape', 'پێوانە'], ['protractor', 'گۆشە'], ['dim', 'دووری'], ['text', 'دەق'], ['section', 'بڕین'],
  ['orbit', 'سووڕانەوە'], ['pan', 'جوڵاندنی دیمەن'],
];
const tb = $('#tools');
TOOLS.forEach(([k, n]) => tb.append(h('button', { 'data-t': k, title: n, onclick: () => { setTool(k); if (k === 'paint' && !sheetOpen) openSheet('materials'); } }, h('span', { html: icon(k) }), h('small', {}, n))));
tb.append(h('button', { title: 'هەموو مۆدێل', onclick: zoomExtents }, h('span', { html: icon('zoomext') }), h('small', {}, 'هەمووی')));
function refreshToolbar() { tb.querySelectorAll('button[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === T.name)); }

// ---------- top bar ----------
$('#btnMenu').innerHTML = icon('menu'); $('#btnUndo').innerHTML = icon('undo'); $('#btnRedo').innerHTML = icon('redo'); $('#btnViews').innerHTML = icon('cube');
$('#btnLib').innerHTML = icon('library'); $('#btnMat').innerHTML = icon('materials');
$('#btnMenu').onclick = () => openSheet(sheetOpen ? null : lastSheet || 'file');
$('#btnUndo').onclick = () => { if (!undo()) UI.toast('هیچ نییە بۆ گەڕانەوە'); };
$('#btnRedo').onclick = () => redo();
$('#btnLib').onclick = () => openSheet('library');
$('#btnMat').onclick = () => { setTool('paint'); openSheet('materials'); };
$('#btnViews').onclick = () => $('#viewsMenu').classList.toggle('show');
const VIEWS = [['iso', 'ئایزۆمێتریک'], ['top', 'سەرەوە'], ['front', 'پێشەوە'], ['right', 'ڕاست'], ['left', 'چەپ'], ['back', 'دواوە'], ['bottom', 'خوارەوە']];
VIEWS.forEach(([k, n]) => $('#viewsMenu').append(h('button', { onclick: () => { setView(k); $('#viewsMenu').classList.remove('show'); } }, n)));
$('#viewsMenu').append(h('button', { onclick: () => { V.parallel = !V.parallel; setParallel(V.parallel); T.setCamera(V.camera); $('#viewsMenu').classList.remove('show'); UI.toast(V.parallel ? 'دیمەنی هاوتەریب' : 'دیمەنی پێرسپێکتیڤ'); } }, 'پێرسپێکتیڤ / هاوتەریب'));
$('#title').onclick = async () => { const n = await UI.prompt('ناوی پڕۆژە:', DOC.name); if (n) { DOC.name = n; $('#title').textContent = n; commit(); } };

// ---------- VCB ----------
$('#vcbIn').addEventListener('keydown', e => { if (e.key === 'Enter') { submitVCB(); } });
$('#vcbOk').innerHTML = icon('check', 18);
$('#vcbOk').onclick = () => { if ($('#vcbIn').value.trim()) submitVCB(); else T.current.done?.(); };
function submitVCB() { const v = $('#vcbIn').value; if (T.current.vcb) T.current.vcb(v); $('#vcbIn').value = ''; $('#vcbIn').blur(); }

// ---------- tool options row ----------
function refreshOptions() {
  const o = $('#options'); o.innerHTML = '';
  const tog = (label, key, cb) => h('button', { class: UI[key] ? 'chip on' : 'chip', onclick: () => { UI[key] = !UI[key]; cb?.(); refreshOptions(); } }, label);
  const n = T.name;
  if (n === 'select') o.append(tog('+ زیادکردن', 'multi'), h('button', { class: 'chip', onclick: () => setSelection(V.world.children.filter(c => c.userData?.kind && c.visible)) }, 'هەمووی'), h('button', { class: 'chip', onclick: () => setSelection([]) }, 'هیچ'));
  if (n === 'move') o.append(tog('کۆپی', 'copyMode'), h('span', { class: 'tip' }, 'دوای کۆپی: x5 یان /5 بنووسە'));
  if (n === 'paint') {
    const d = UI.paintMat === 'default' ? { name: 'بنەڕەت', color: '#f2f2f2' } : matById(UI.paintMat) || {};
    o.append(h('button', { class: 'chip', onclick: () => openSheet('materials') }, h('i', { class: 'sw', style: swatchStyle(d) }), d.name || ''), tog('هەموو تەنەکە', 'paintAll'), tog('وەرگرتنی ماتریاڵ', 'sample'));
  }
  if (n === 'line') o.append(h('button', { class: 'chip', onclick: () => T.current.done() }, '✓ کۆتایی'));
  if (n === 'section') o.append(h('button', { class: 'chip', onclick: () => { V.section = null; applyStyle(); } }, 'لابردنی بڕین'));
  if (['line', 'rect', 'circle', 'polygon', 'arc', 'move'].includes(n)) o.append(h('button', { class: DOC.settings.snap ? 'chip on' : 'chip', onclick: () => { DOC.settings.snap = !DOC.settings.snap; T.updateSnap(); refreshOptions(); } }, 'چەسپاندن بە تۆڕ'));
  if (n === 'circle') o.append(h('span', { class: 'tip' }, 'ژمارەی لا: 24s'));
  if (n === 'followme' || n === 'offset' || n === 'pushpull') o.append(h('span', { class: 'tip' }, 'ژمارە بنووسە بۆ وردی'));
}

// ---------- selection action bar ----------
function refreshSelectionBar() {
  const bar = $('#selbar'); bar.innerHTML = '';
  const sel = [...V.selection];
  if (!sel.length) { bar.classList.remove('show'); $('#selinfo').textContent = ''; return; }
  bar.classList.add('show');
  const box = new THREE.Box3(); sel.forEach(o => box.expandByObject(o)); const sz = box.getSize(new THREE.Vector3());
  const nm = sel.length === 1 ? (sel[0].userData.name || (sel[0].userData.kind === 'group' ? 'گروپ' : 'تەن')) : sel.length + ' شت';
  $('#selinfo').textContent = `${nm} — ${fmt(sz.x)} × ${fmt(sz.z)} × ${fmt(sz.y)}` + (V.lastFace && sel.length === 1 ? ` — ڕووبەری ڕووکار: ${fmtArea(V.lastFace.area)}` : '');
  const A = (label, fn) => bar.append(h('button', { onclick: fn }, label));
  A('گروپ', () => groupSel(false));
  A('کۆمپۆنێنت', () => groupSel(true));
  if (sel.some(o => o.userData.kind === 'group')) A('هەڵوەشاندنەوە', explodeSel);
  A('دووبارەکردنەوە', () => { const c = sel.map(o => { const d = deser(serObject(o)); d.position.x += sz.x + 0.5; d.updateMatrix(); V.world.add(d); return d; }); setSelection(c); commit(); });
  A('ئاوێنە ↔', () => mirrorSel('x')); A('ئاوێنە ↕', () => mirrorSel('z'));
  A('شاردنەوە', () => { sel.forEach(o => o.visible = false); setSelection([]); commit(); });
  if (sel.length === 2) { A('یەکگرتن ∪', () => boolOp(ADDITION)); A('لێدەرکردن −', () => boolOp(SUBTRACTION)); A('بەیەکداچوون ∩', () => boolOp(INTERSECTION)); }
  A('تاگ', async () => { const t = await chooseTag(); if (t) { sel.forEach(o => o.traverse(x => { if (x.userData?.kind) x.userData.tag = t; })); applyTags(); commit(); } });
  A('ناو', async () => { const n = await UI.prompt('ناو:', sel[0].userData.name || ''); if (n != null) { sel[0].userData.name = n; commit(); } });
  A('سڕینەوە', () => { sel.forEach(o => V.world.remove(o)); setSelection([]); commit(); });
}
async function chooseTag() {
  const names = DOC.tags.map(t => t.name);
  const r = await UI.prompt('ناوی تاگ (' + names.join('، ') + '):', V.currentTag);
  if (!r) return null; if (!names.includes(r)) DOC.tags.push({ name: r, visible: true }); return r;
}
function groupSel(comp) {
  const sel = [...V.selection]; if (!sel.length) return;
  const g = new THREE.Group(); g.userData = { kind: 'group', name: comp ? 'کۆمپۆنێنت' : 'گروپ', tag: V.currentTag, comp: comp ? 'c' + Date.now() : undefined };
  V.world.add(g); sel.forEach(o => g.attach(o)); setSelection([g]);
  if (comp) UI.prompt('ناوی کۆمپۆنێنت:', 'کۆمپۆنێنت').then(n => { g.userData.name = n || 'کۆمپۆنێنت'; g.userData.comp = g.userData.name; DOC.components[g.userData.name] = serObject(g); commit(); UI.toast('لە کتێبخانەی ناو مۆدێل پاشەکەوت کرا'); });
  else commit();
}
function explodeSel() {
  const out = [];
  [...V.selection].forEach(o => { if (o.userData.kind !== 'group') { out.push(o); return; } o.children.slice().filter(c => c.userData?.kind).forEach(c => { V.world.attach(c); out.push(c); }); V.world.remove(o); });
  setSelection(out); commit();
}
function mirrorSel(axis) {
  const sel = [...V.selection]; const box = new THREE.Box3(); sel.forEach(o => box.expandByObject(o)); const c = box.getCenter(new THREE.Vector3());
  sel.forEach(top => {
    top.updateMatrixWorld(true);
    const solids = []; top.traverse(o => { if (o.userData?.kind === 'solid') solids.push(o); });
    solids.forEach(o => { // bake world transform, mirror around center, set identity under world
      const s = o.userData.solid; const mw = o.matrixWorld.clone();
      const inv = (o.parent === V.world ? new THREE.Matrix4() : o.parent.matrixWorld.clone().invert());
      s.verts.forEach(v => { v.applyMatrix4(mw); v[axis] = 2 * c[axis] - v[axis]; v.applyMatrix4(inv); });
      s.faces.forEach(f => { f.o.reverse(); f.h.forEach(x => x.reverse()); });
      o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); o.updateMatrix(); rebuild(o);
    });
  });
  commit();
}
function objGeometry(top) {
  top.updateMatrixWorld(true);
  const parts = [];
  top.traverse(o => { if (o.userData?.kind === 'solid' && o.userData.solid.faces.length) { const g = solidToGeometry(o.userData.solid, true); g.applyMatrix4(o.matrixWorld); parts.push(g); } });
  // merge by material
  const byMat = new Map();
  parts.forEach(g => { const p = g.attributes.position, n = g.attributes.normal; g.groups.forEach(gr => { const m = g.userData.matIds[gr.materialIndex]; if (!byMat.has(m)) byMat.set(m, { p: [], n: [] }); const b = byMat.get(m); for (let i = gr.start; i < gr.start + gr.count; i++) { b.p.push(p.getX(i), p.getY(i), p.getZ(i)); b.n.push(n.getX(i), n.getY(i), n.getZ(i)); } }); });
  const geo = new THREE.BufferGeometry(); const P = [], N = [], ids = []; let st = 0, mi = 0;
  for (const [m, b] of byMat) { P.push(...b.p); N.push(...b.n); geo.addGroup(st, b.p.length / 3, mi++); st += b.p.length / 3; ids.push(m); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return { geo, ids };
}
function boolOp(op) {
  const [a, b] = [...V.selection];
  try {
    const A = objGeometry(a), B = objGeometry(b);
    const mk = ({ geo, ids }) => { const br = new Brush(geo, ids.map(id => { const m = new THREE.MeshBasicMaterial(); m.userData.matId = id; return m; })); br.updateMatrixWorld(); return br; };
    const ev = new Evaluator(); ev.attributes = ['position', 'normal']; ev.useGroups = true;
    const res = ev.evaluate(mk(A), mk(B), op);
    const g = res.geometry; g.userData.matIds = (Array.isArray(res.material) ? res.material : [res.material]).map(m => m.userData.matId ?? null);
    const s = geometryToSolid(g, g.userData.matIds[0], true, true);
    if (!s.faces.length) { UI.toast('ئەنجامەکە بەتاڵە'); return; }
    V.world.remove(a); V.world.remove(b);
    const o = makeSolidObject(s, 'تەنی یەکگرتوو'); V.world.add(o); setSelection([o]); commit();
  } catch (e) { console.error(e); UI.toast('ئەم کردارە سەرکەوتوو نەبوو — دڵنیابە تەنەکان داخراون'); }
}

// ---------- camera views ----------
function modelBox() { const b = new THREE.Box3(); V.world.traverse(o => { if (o.userData?.kind === 'solid' && o.visible) b.expandByObject(o); }); return b; }
function tweenCam(pos, target, ms = 450, up = new THREE.Vector3(0, 1, 0)) {
  const p0 = V.persp.position.clone(), t0 = V.controls.target.clone(); const st = performance.now();
  V.persp.up.copy(up);
  V.anim = () => {
    let k = Math.min(1, (performance.now() - st) / ms); k = k * k * (3 - 2 * k);
    V.persp.position.lerpVectors(p0, pos, k); V.controls.target.lerpVectors(t0, target, k); V.controls.update();
    if (k >= 1) V.anim = null; V.dirty = true;
  };
}
function zoomExtents() {
  const b = modelBox(); if (b.isEmpty()) { tweenCam(new THREE.Vector3(12, 9, 14), new THREE.Vector3(0, 1, 0)); return; }
  const c = b.getCenter(new THREE.Vector3()); const r = b.getSize(new THREE.Vector3()).length() / 2 || 1;
  const dir = V.persp.position.clone().sub(V.controls.target).normalize();
  const dist = r / Math.sin(THREE.MathUtils.degToRad(V.persp.fov / 2)) * (V.persp.aspect < 1 ? 1 / V.persp.aspect : 1);
  tweenCam(c.clone().addScaledVector(dir, dist * 1.05), c);
}
function setView(k) {
  const b = modelBox(); const c = b.isEmpty() ? new THREE.Vector3(0, 1, 0) : b.getCenter(new THREE.Vector3());
  const r = b.isEmpty() ? 10 : b.getSize(new THREE.Vector3()).length() / 2;
  const dist = r / Math.sin(THREE.MathUtils.degToRad(V.persp.fov / 2)) * (V.persp.aspect < 1 ? 1 / V.persp.aspect : 1) * 1.05;
  const D = { iso: [1, 0.8, 1.1], top: [0, 1, 0.0001], bottom: [0, -1, 0.0001], front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0] }[k];
  const dir = new THREE.Vector3(...D).normalize();
  tweenCam(c.clone().addScaledVector(dir, dist), c);
  if (k !== 'iso' && !V.parallel) { V.parallel = true; setParallel(true); T.setCamera(V.camera); }
  if (k === 'iso' && V.parallel) { V.parallel = false; setParallel(false); T.setCamera(V.camera); }
}

// ---------- sheet (panels) ----------
let sheetOpen = null, lastSheet = null;
const SHEETS = [
  ['file', 'فایل'], ['materials', 'ماتریاڵ'], ['library', 'کتێبخانە'], ['tags', 'تاگەکان'], ['scenes', 'دیمەنەکان'], ['shadows', 'سێبەر'],
  ['style', 'شێواز'], ['layout', 'LayOut'], ['render', 'ڕێندەر'], ['ext', 'پێوەکراوەکان'], ['info', 'زانیاری'], ['settings', 'ڕێکخستن'], ['about', 'دەربارە'],
];
function openSheet(k) {
  sheetOpen = k; if (k) lastSheet = k;
  $('#sheet').classList.toggle('show', !!k);
  if (k) renderSheet();
}
function renderSheet() {
  const s = $('#sheet'); s.innerHTML = '';
  const tabs = h('div', { class: 'tabs' }, SHEETS.map(([k, n]) => h('button', { class: k === sheetOpen ? 'on' : '', onclick: () => openSheet(k) }, n)), h('button', { class: 'x', html: icon('close', 18), onclick: () => openSheet(null) }));
  const body = h('div', { class: 'body' });
  s.append(h('div', { class: 'grip', onclick: () => openSheet(null) }), tabs, body);
  PANELS[sheetOpen]?.(body);
  setTimeout(() => tabs.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }), 0);
}
const sec = (title, ...kids) => h('div', { class: 'sec' }, title ? h('h4', {}, title) : null, ...kids);
const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, onclick: fn }, label);
const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);

const fileInput = h('input', { type: 'file', style: 'display:none' }); document.body.append(fileInput);
function pickFile(accept) { return new Promise(res => { fileInput.accept = accept; fileInput.value = ''; fileInput.onchange = () => res(fileInput.files[0] || null); fileInput.click(); }); }

const PANELS = {
  file(b) {
    b.append(sec('پڕۆژە',
      h('div', { class: 'grid2' },
        btn('پڕۆژەی نوێ', async () => { if (await confirmBox('پڕۆژەیەکی نوێ دەست پێ بکەیت؟ گۆڕانکارییە پاشەکەوت نەکراوەکان لەدەست دەچن.')) { clearWorld(); DOC.dims = []; DOC.texts = []; DOC.scenes = []; DOC.name = 'پڕۆژەی نوێ'; $('#title').textContent = DOC.name; rebuildAnnotations(); resetUndo(); commit(); openSheet(null); } }),
        btn('پاشەکەوتکردن لە ئەپ', saveNamed, 'pri'),
        btn('کردنەوەی فایل', async () => { const f = await pickFile('.skj,.json,.obj,.glb,.gltf,.stl,.dxf'); if (f) doImport(f); }),
        btn('هەناردنی پڕۆژە (.skj)', () => doExport('skj')),
      )));
    const saves = getSaves();
    b.append(sec('پڕۆژە پاشەکەوتکراوەکان', saves.length ? h('div', { class: 'list' }, saves.map(sv => h('div', { class: 'item' },
      h('span', { class: 'grow', onclick: () => openNamed(sv.key) }, sv.name), h('small', {}, new Date(sv.t).toLocaleDateString('en-GB')),
      h('button', { class: 'mini', onclick: async () => { if (await confirmBox('سڕینەوەی «' + sv.name + '»؟')) { localStorage.removeItem(sv.key); renderSheet(); } } }, '✕')))) : h('p', { class: 'muted' }, 'هێشتا هیچ پڕۆژەیەک پاشەکەوت نەکراوە')));
    b.append(sec('هاوردەکردن (Import)', h('p', { class: 'muted' }, 'OBJ ، GLB/GLTF ، STL ، DXF (AutoCAD) ، SKJ'), btn('هاوردەکردنی مۆدێل', async () => { const f = await pickFile('.obj,.glb,.gltf,.stl,.dxf,.skj,.json'); if (f) doImport(f); })));
    b.append(sec('هەناردەکردن (Export)', h('div', { class: 'grid3' },
      btn('OBJ', () => doExport('obj')), btn('STL', () => doExport('stl')), btn('GLB', () => doExport('glb')),
      btn('DXF (AutoCAD)', () => doExport('dxf')), btn('وێنە PNG', () => doExport('png')), btn('PDF نەخشە', () => openSheet('layout')))));
  },
  materials(b) {
    const grid = h('div', { class: 'swatches' });
    const all = [{ id: 'default', name: 'بنەڕەت', color: '#f2f2f2' }, ...allMaterials()];
    all.forEach(d => grid.append(h('button', { class: 'swatch' + (UI.paintMat === d.id ? ' on' : ''), onclick: () => { UI.paintMat = d.id; if (T.name !== 'paint') setTool('paint'); UI.refresh(); renderSheet(); } }, h('i', { style: swatchStyle(d) }), h('small', {}, d.name))));
    b.append(sec('ماتریاڵەکان — هەڵبژێرە پاشان دەست لە ڕووکار بدە', grid));
    const col = h('input', { type: 'color', value: '#3388cc' }); const op = h('input', { type: 'range', min: 10, max: 100, value: 100 }); const nm = h('input', { value: 'ڕەنگی من' });
    b.append(sec('ماتریاڵی نوێ', field('ناو', nm), field('ڕەنگ', col), field('ڕوونی', op), btn('زیادکردن', () => {
      const id = 'u' + Date.now(); customMaterials.push({ id, name: nm.value || 'ڕەنگ', color: col.value, opacity: op.value < 100 ? op.value / 100 : undefined });
      UI.paintMat = id; commit(); renderSheet(); UI.refresh();
    }, 'pri')));
  },
  library(b) {
    LIBRARY.forEach(cat => b.append(sec(cat.cat, h('div', { class: 'grid3' }, cat.items.map(it => btn(it.name, () => placeModel(it.make())))))));
    const comps = Object.keys(DOC.components);
    b.append(sec('کۆمپۆنێنتەکانی ناو مۆدێل', comps.length ? h('div', { class: 'grid3' }, comps.map(n => btn(n, () => placeModel(deser(DOC.components[n]))))) : h('p', { class: 'muted' }, 'شتێک هەڵبژێرە و «کۆمپۆنێنت» دابگرە بۆ پاشەکەوتکردنی لێرە')));
    b.append(sec('مۆدێلی دەرەکی', h('p', { class: 'muted' }, 'مۆدێلی OBJ یان GLB لە ئینتەرنێت دابەزێنە و لێرەوە هاوردەی بکە'), btn('هاوردەکردنی مۆدێل', async () => { const f = await pickFile('.obj,.glb,.gltf,.stl,.dxf'); if (f) doImport(f); })));
  },
  tags(b) {
    const list = h('div', { class: 'list' });
    DOC.tags.forEach((t, i) => list.append(h('div', { class: 'item' },
      h('input', { type: 'radio', name: 'curtag', checked: V.currentTag === t.name, onchange: () => { V.currentTag = t.name; } }),
      h('span', { class: 'grow' }, t.name),
      h('button', { class: 'mini' + (t.visible ? ' on' : ''), html: icon('eye', 16), onclick: () => { t.visible = !t.visible; applyTags(); commit(); renderSheet(); } }),
      i ? h('button', { class: 'mini', onclick: () => { V.world.traverse(o => { if (o.userData?.tag === t.name) o.userData.tag = 'بێ تاگ'; }); DOC.tags.splice(i, 1); applyTags(); commit(); renderSheet(); } }, '✕') : null)));
    b.append(sec('تاگەکان (Layers) — بازنە = تاگی ئێستا، چاو = پیشاندان', list,
      h('div', { class: 'grid2' }, btn('تاگی نوێ', async () => { const n = await UI.prompt('ناوی تاگ:', 'تاگ ' + DOC.tags.length); if (n && !DOC.tags.some(t => t.name === n)) { DOC.tags.push({ name: n, visible: true }); V.currentTag = n; commit(); renderSheet(); } }, 'pri'),
        btn('هەڵبژێردراو بخە ناو تاگی ئێستا', () => { [...V.selection].forEach(o => o.traverse(x => { if (x.userData?.kind) x.userData.tag = V.currentTag; })); applyTags(); commit(); UI.toast('گوازرایەوە'); }))));
  },
  scenes(b) {
    const list = h('div', { class: 'list' });
    DOC.scenes.forEach((sc, i) => list.append(h('div', { class: 'item' },
      h('span', { class: 'grow', onclick: () => goScene(sc) }, sc.name),
      h('button', { class: 'mini', title: 'نوێکردنەوە', onclick: () => { Object.assign(sc, captureScene(sc.name)); commit(); UI.toast('نوێ کرایەوە'); } }, '⟳'),
      h('button', { class: 'mini', onclick: () => { DOC.scenes.splice(i, 1); commit(); renderSheet(); } }, '✕'))));
    b.append(sec('دیمەنەکان (Scenes)', DOC.scenes.length ? list : h('p', { class: 'muted' }, 'کامێرا ڕێک بخە و دیمەنێک زیاد بکە'),
      h('div', { class: 'grid3' },
        btn('دیمەنی نوێ', async () => { const n = await UI.prompt('ناوی دیمەن:', 'دیمەن ' + (DOC.scenes.length + 1)); if (n) { DOC.scenes.push(captureScene(n)); commit(); renderSheet(); } }, 'pri'),
        btn('▶ ئەنیمەیشن', () => playScenes(false)),
        btn('تۆمارکردنی ڤیدیۆ', () => playScenes(true)))));
  },
  shadows(b) {
    const s = V.shadow;
    const info = h('p', { class: 'muted' });
    const upd = () => { updateSun(); info.textContent = `بەرزی خۆر: ${V.sunInfo.elevation.toFixed(1)}° — ئاراستە: ${V.sunInfo.azimuth.toFixed(0)}°`; };
    const rng = (label, key, min, max, step, show) => { const out = h('b', {}, show(s[key])); const r = h('input', { type: 'range', min, max, step, value: s[key], oninput: e => { s[key] = +e.target.value; out.textContent = show(s[key]); upd(); } }); return field(label, h('div', { class: 'rng' }, r, out)); };
    const MONTHS = ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم'];
    const on = h('input', { type: 'checkbox', checked: V.style.shadows, onchange: e => { V.style.shadows = e.target.checked; applyStyle(); upd(); } });
    const num = (label, key) => field(label, h('input', { type: 'number', step: 'any', value: s[key], onchange: e => { s[key] = +normDigits(e.target.value); upd(); } }));
    b.append(sec('سێبەری خۆر', field('پیشاندانی سێبەر', on),
      rng('مانگ', 'month', 1, 12, 1, v => MONTHS[v - 1]), rng('ڕۆژ', 'day', 1, 31, 1, v => v), rng('کاتژمێر', 'hour', 4, 21, 0.25, v => `${Math.floor(v)}:${String(Math.round(v % 1 * 60)).padStart(2, '0')}`), info));
    b.append(sec('شوێنی جوگرافی', num('هێڵی پانی (Latitude)', 'lat'), num('هێڵی درێژی (Longitude)', 'lon'), num('ناوچەی کات (UTC+)', 'tz'),
      h('div', { class: 'grid3' }, btn('هەولێر', () => { Object.assign(s, { lat: 36.19, lon: 44.01, tz: 3 }); renderSheet(); upd(); }), btn('سلێمانی', () => { Object.assign(s, { lat: 35.56, lon: 45.43, tz: 3 }); renderSheet(); upd(); }), btn('دهۆک', () => { Object.assign(s, { lat: 36.87, lon: 42.99, tz: 3 }); renderSheet(); upd(); }))));
    upd();
  },
  style(b) {
    const st = V.style;
    const mode = (k, n) => h('button', { class: 'btn' + (st.mode === k ? ' pri' : ''), onclick: () => { st.mode = k; applyStyle(); renderSheet(); } }, n);
    const chk = (label, key) => field(label, h('input', { type: 'checkbox', checked: st[key], onchange: e => { st[key] = e.target.checked; applyStyle(); } }));
    b.append(sec('شێوازی پیشاندان', h('div', { class: 'grid3' }, mode('shaded', 'ڕەنگاوڕەنگ'), mode('hidden', 'هێڵی شاراوە'), mode('wire', 'تەنها هێڵ')), chk('لێوارەکان', 'edges'), chk('X-Ray (ڕووناک)', 'xray')));
    const bg = h('input', { type: 'color', value: '#' + V.scene.background.getHexString(), oninput: e => { V.scene.background.set(e.target.value); V.dirty = true; } });
    b.append(sec('ژینگە', field('ڕەنگی پاشبنەما', bg),
      field('تۆڕی زەوی', h('input', { type: 'checkbox', checked: V.grid.visible, onchange: e => { V.grid.visible = e.target.checked; V.dirty = true; } })),
      field('تەوەرەکان', h('input', { type: 'checkbox', checked: V.axes.visible, onchange: e => { V.axes.visible = e.target.checked; V.dirty = true; } })),
      h('div', { class: 'grid2' }, btn('پیشاندانی هەموو شاراوەکان', () => { V.world.traverse(o => { if (o.userData?.kind && !o.userData.tagHidden) o.visible = true; }); commit(); }), btn('لابردنی بڕین', () => { V.section = null; applyStyle(); }))));
  },
  layout(b) {
    const o = { paper: 'A4', title: DOC.name, designer: localStorage.getItem('sk_designer') || '', notes: '', sheetNo: 'A-01', extraPersp: true, dims: true, scale: 0 };
    const sel = h('select', { onchange: e => o.paper = e.target.value }, ['A4', 'A3', 'A2'].map(p => h('option', { value: p }, p)));
    const scl = h('select', { onchange: e => o.scale = +e.target.value }, h('option', { value: 0 }, 'خۆکار'), [20, 50, 100, 200, 500].map(x => h('option', { value: x }, '1:' + x)));
    const inp = (k, ph) => h('input', { value: o[k], placeholder: ph, oninput: e => { o[k] = e.target.value; if (k === 'designer') localStorage.setItem('sk_designer', e.target.value); } });
    const prev = h('div', { class: 'preview' });
    const make = () => { try { const r = buildSheets({ ...o, scale: o.scale || undefined }); prev.innerHTML = ''; r.pages.forEach(c => { c.style.width = '100%'; prev.append(c); }); return r; } catch (e) { UI.toast(e.message); return null; } };
    b.append(sec('LayOut — نەخشەی دوو ڕەهەندی', h('p', { class: 'muted' }, 'نەخشەی سەرەوە، ڕووی پێشەوە و لای ڕاست لەگەڵ پێوانە و خانەی ناونیشان'),
      field('قەبارەی پەڕە', sel), field('پێوەر', scl), field('ناونیشان', inp('title', '')), field('دیزاینەر', inp('designer', 'ناوت')), field('ژمارەی پەڕە', inp('sheetNo', 'A-01')), field('تێبینی', inp('notes', '')),
      field('پەڕەی دیمەنی گەورە', h('input', { type: 'checkbox', checked: true, onchange: e => o.extraPersp = e.target.checked })),
      h('div', { class: 'grid2' }, btn('پیشاندان', make), btn('دروستکردنی PDF', async () => { const r = make(); if (!r) return; const n = await saveFile((DOC.name || 'drawing') + '.pdf', sheetsToPDF(r), 'application/pdf'); UI.toast('پاشەکەوت کرا: ' + n); }, 'pri')), prev));
  },
  render(b) {
    const o = { width: 1920, ao: true, exposure: 1 };
    const out = h('div', { class: 'preview' });
    b.append(sec('ڕێندەری واقیعی', h('p', { class: 'muted' }, 'ڕووناکی ئاسمان، سێبەری نەرم و سێبەری گۆشەکان (Ambient Occlusion). کاتی خۆر لە بەشی «سێبەر» ڕێک بخە.'),
      field('قەبارە', h('select', { onchange: e => o.width = +e.target.value }, [[1280, 'HD 1280'], [1920, 'Full HD 1920'], [2560, '2K 2560'], [3840, '4K 3840']].map(([v, n]) => h('option', { value: v, selected: v === 1920 }, n)))),
      field('Ambient Occlusion', h('input', { type: 'checkbox', checked: true, onchange: e => o.ao = e.target.checked })),
      field('ڕووناکی', h('input', { type: 'range', min: 0.4, max: 2, step: 0.05, value: 1, oninput: e => o.exposure = +e.target.value })),
      btn('ڕێندەرکردن', async () => {
        UI.toast('ڕێندەر دەکرێت...'); await new Promise(r => setTimeout(r, 60));
        try {
          const url = await realisticRender(o); out.innerHTML = '';
          const img = h('img', { src: url, style: 'width:100%;border-radius:10px' });
          out.append(img, btn('پاشەکەوتکردنی وێنە', async () => { const blob = await (await fetch(url)).blob(); const n = await saveFile((DOC.name || 'render') + '_render.png', blob, 'image/png'); UI.toast('پاشەکەوت کرا: ' + n); }, 'pri'));
        } catch (e) { console.error(e); UI.toast('هەڵە لە ڕێندەر: ' + e.message); }
      }, 'pri'), out));
  },
  ext(b) {
    b.append(sec('فەرمانەکان', commands.length ? h('div', { class: 'grid2' }, commands.map(c => btn(c.name, async () => { openSheet(null); try { await c.run(); } catch (e) { console.error(e); UI.toast('هەڵە: ' + e.message); } }))) : h('p', { class: 'muted' }, 'هیچ فەرمانێک نییە')));
    const list = h('div', { class: 'list' });
    listExtensions().forEach(e => list.append(h('div', { class: 'item' },
      h('input', { type: 'checkbox', checked: e.enabled, onchange: ev => { setEnabled(e.id, ev.target.checked); renderSheet(); } }),
      h('span', { class: 'grow' }, e.name), e.builtin ? h('small', {}, 'ناوخۆیی') : h('button', { class: 'mini', onclick: () => { removeExtension(e.id); renderSheet(); } }, '✕'))));
    const code = h('textarea', { dir: 'ltr', rows: 7, placeholder: "SK.addCommand('ناو', async () => {\n  const s = SK.model.boxSolid(1,1,1);\n  SK.addSolid(s,'سندوق'); SK.commit();\n});" });
    b.append(sec('پێوەکراوەکان (Extensions)', list,
      h('div', { class: 'grid2' }, btn('دامەزراندن لە فایلی .js', async () => { const f = await pickFile('.js,.txt'); if (!f) return; installExtension(f.name.replace(/\.[^.]+$/, ''), await f.text()); UI.toast('دامەزرا'); renderSheet(); }, 'pri')),
      h('p', { class: 'muted' }, 'یان کۆد لێرە بنووسە (JavaScript):'), code,
      btn('دامەزراندنی کۆد', async () => { if (!code.value.trim()) return; const n = await UI.prompt('ناوی پێوەکراو:', 'پێوەکراوی من'); if (!n) return; installExtension(n, code.value); renderSheet(); }),
      h('p', { class: 'muted small' }, 'API: SK.addCommand(ناو، فەنکشن) · SK.model (boxSolid, cylSolid, addPolygon, pushPull...) · SK.addSolid · SK.selection() · SK.ask · SK.askNumber · SK.commit · SK.THREE')));
  },
  info(b) {
    let faces = 0, objs = 0; allSolids().forEach(o => { objs++; faces += o.userData.solid.faces.length; });
    const sel = [...V.selection];
    b.append(sec('مۆدێل', h('p', {}, `ناو: ${DOC.name}`), h('p', {}, `ژمارەی تەن: ${objs} — ژمارەی ڕووکار: ${faces}`), h('p', {}, `پێوانەکان: ${DOC.dims.length} — تێبینی: ${DOC.texts.length}`)));
    if (sel.length) {
      const box = new THREE.Box3(); sel.forEach(o => box.expandByObject(o)); const sz = box.getSize(new THREE.Vector3());
      let area = 0; sel.forEach(t => t.traverse(o => { if (o.userData?.kind === 'solid') { const sc = o.getWorldScale(new THREE.Vector3()); o.userData.solid.faces.forEach(f => area += faceArea(o.userData.solid, f) * (sc.x * sc.y * sc.z) ** (2 / 3)); } }));
      b.append(sec('هەڵبژێردراو', h('p', {}, `پانی: ${fmt(sz.x)} — قووڵی: ${fmt(sz.z)} — بەرزی: ${fmt(sz.y)}`), h('p', {}, `کۆی ڕووبەری ڕووکارەکان: ${fmtArea(area)}`),
        V.lastFace ? h('p', {}, `ڕووبەری ڕووکاری دیاریکراو: ${fmtArea(V.lastFace.area)}`) : null,
        sel.length === 1 ? field('ناو', h('input', { value: sel[0].userData.name || '', onchange: e => { sel[0].userData.name = e.target.value; commit(); } })) : null,
        sel.length === 1 ? field('تاگ', h('select', { onchange: e => { sel[0].traverse(x => { if (x.userData?.kind) x.userData.tag = e.target.value; }); applyTags(); commit(); } }, DOC.tags.map(t => h('option', { value: t.name, selected: sel[0].userData.tag === t.name }, t.name)))) : null,
        sel.length === 1 ? field('شوێن (x , y , z)', h('input', { dir: 'ltr', value: [sel[0].position.x, sel[0].position.z, sel[0].position.y].map(v => +v.toFixed(3)).join(' , '), onchange: e => { const [x, z, y] = normDigits(e.target.value).split(/[,\s]+/).filter(Boolean).map(parseLen); if ([x, y, z].every(v => !isNaN(v))) { sel[0].position.set(x, y, z); sel[0].updateMatrix(); commit(); V.dirty = true; } } })) : null));
    } else b.append(h('p', { class: 'muted' }, 'شتێک هەڵبژێرە بۆ بینینی زانیارییەکانی'));
  },
  settings(b) {
    const st = DOC.settings;
    b.append(sec('یەکەکان و وردی',
      field('یەکەی پێوانە', h('select', { onchange: e => { st.unit = e.target.value; rebuildAnnotations(); commit(); } }, Object.entries(UNIT_NAMES).map(([k, n]) => h('option', { value: k, selected: st.unit === k }, n)))),
      field('ژمارەی پاش فاریزە', h('input', { type: 'number', min: 0, max: 4, value: st.precision, onchange: e => { st.precision = +e.target.value; rebuildAnnotations(); } })),
      field('هەنگاوی تۆڕ (م)', h('input', { type: 'number', step: 'any', value: st.grid, onchange: e => { st.grid = +normDigits(e.target.value) || 0.1; T.updateSnap(); } })),
      field('چەسپاندن بە تۆڕ', h('input', { type: 'checkbox', checked: st.snap, onchange: e => { st.snap = e.target.checked; T.updateSnap(); } })),
      field('هەنگاوی گۆشە (°)', h('input', { type: 'number', value: st.angleSnap, onchange: e => { st.angleSnap = +e.target.value || 15; T.updateSnap(); } })),
      field('ژمارەی لای بازنە', h('input', { type: 'number', min: 6, max: 96, value: st.segments, onchange: e => { st.segments = Math.max(6, +e.target.value); } }))));
  },
  about(b) {
    b.append(sec('Skechup', h('p', {}, 'بەرنامەی دیزاینی سێ ڕەهەندی بۆ ئەندرۆید، بە زمانی کوردی'), h('p', {}, 'دروستکراوە لەلایەن گەشتیار یوسف و تیمی پرۆفیسۆر'),
      btn('کەناڵی تێلێگرام', () => openUrl('https://t.me/professorkurdish'), 'pri'),
      h('p', { class: 'muted small' }, 'وەشان 1.0 — هەموو شتێک بە بێ ئینتەرنێت کار دەکات')));
    b.append(sec('ڕێنمایی خێرا', h('ul', {},
      h('li', {}, 'یەک پەنجە: کارکردن بە ئامراز — دوو پەنجە: زووم و جوڵاندنی دیمەن'),
      h('li', {}, 'ئامرازی «سووڕانەوە» بۆ سووڕاندنی دیمەن بە یەک پەنجە'),
      h('li', {}, 'لاکێشە بکێشە، پاشان بە «ڕاکێشان» بیکە بە تەنی سێ ڕەهەندی'),
      h('li', {}, 'لە کاتی کێشاندا ژمارە بنووسە بۆ قەبارەی ورد، وەک 3,4 یان 250cm'),
      h('li', {}, 'لاکێشەیەک لەسەر دیوار بکێشە و بە ڕاکێشان بەرەو ناوەوە دەرگا و پەنجەرە دروست بکە'))));
  },
};
function openUrl(u) { if (window.Android?.openUrl) window.Android.openUrl(u); else window.open(u, '_blank'); }

// ---------- saving / loading ----------
function getSaves() {
  const a = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('sk_proj_')) { try { const j = JSON.parse(localStorage.getItem(k + '_meta') || 'null') || {}; a.push({ key: k, name: j.name || k.slice(8), t: j.t || 0 }); } catch (e) { } } }
  return a.filter(x => !x.key.endsWith('_meta')).sort((x, y) => y.t - x.t);
}
async function saveNamed() {
  const n = await UI.prompt('ناوی پڕۆژە:', DOC.name); if (!n) return;
  DOC.name = n; $('#title').textContent = n;
  const key = 'sk_proj_' + n;
  try { localStorage.setItem(key, JSON.stringify(serialize())); localStorage.setItem(key + '_meta', JSON.stringify({ name: n, t: Date.now() })); UI.toast('پاشەکەوت کرا'); renderSheet(); }
  catch (e) { UI.toast('شوێن تەواو بوو — پڕۆژەکە وەک فایل هەناردە بکە'); }
}
function openNamed(key) { const j = JSON.parse(localStorage.getItem(key)); deserialize(j); $('#title').textContent = DOC.name; openSheet(null); setTimeout(zoomExtents, 50); }
async function doImport(f) {
  UI.toast('هاوردە دەکرێت...');
  try { const r = await importFile(f); if (r === 'project') $('#title').textContent = DOC.name; else if (r) setSelection([r]); openSheet(null); setTimeout(zoomExtents, 50); UI.toast('هاوردە کرا'); }
  catch (e) { console.error(e); UI.toast('هەڵە: ' + e.message); }
}
async function doExport(k) { try { const n = await exportAs(k); UI.toast('پاشەکەوت کرا: ' + n); } catch (e) { console.error(e); UI.toast('هەڵە: ' + e.message); } }

function placeModel(obj) {
  const t = V.controls.target.clone(); t.y = 0;
  const b = new THREE.Box3().setFromObject(obj); const c = b.getCenter(new THREE.Vector3());
  obj.position.add(new THREE.Vector3(t.x - c.x, -b.min.y, t.z - c.z)); obj.updateMatrix();
  obj.traverse(o => { if (o.userData?.kind) o.userData.tag = V.currentTag; });
  V.world.add(obj); setSelection([obj]); commit(); openSheet(null); setTool('move');
}

// ---------- scenes ----------
function captureScene(name) {
  return { name, pos: V.persp.position.toArray(), target: V.controls.target.toArray(), parallel: !!V.parallel, tags: DOC.tags.map(t => [t.name, t.visible]), style: { ...V.style } };
}
function goScene(sc, ms = 700) {
  if (!!sc.parallel !== !!V.parallel) { V.parallel = !!sc.parallel; setParallel(V.parallel); T.setCamera(V.camera); }
  if (sc.tags) { sc.tags.forEach(([n, v]) => { const t = DOC.tags.find(x => x.name === n); if (t) t.visible = v; }); applyTags(); }
  if (sc.style) { Object.assign(V.style, sc.style); applyStyle(); }
  tweenCam(new THREE.Vector3(...sc.pos), new THREE.Vector3(...sc.target), ms);
}
async function playScenes(record) {
  if (DOC.scenes.length < 2) { UI.toast('لانیکەم دوو دیمەن پێویستە'); return; }
  openSheet(null);
  let rec, chunks = [];
  if (record) {
    try {
      const stream = V.renderer.domElement.captureStream(30);
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(m => window.MediaRecorder?.isTypeSupported?.(m));
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : undefined);
      rec.ondataavailable = e => e.data.size && chunks.push(e.data); rec.start();
      V.forceRender = setInterval(() => V.dirty = true, 33);
    } catch (e) { UI.toast('تۆمارکردنی ڤیدیۆ پشتگیری ناکرێت'); rec = null; }
  }
  goScene(DOC.scenes[0], 10); await sleep(400);
  for (let i = 1; i < DOC.scenes.length; i++) { goScene(DOC.scenes[i], 2000); await sleep(2600); }
  if (rec) {
    await sleep(300); rec.stop(); clearInterval(V.forceRender);
    await new Promise(r => rec.onstop = r);
    const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
    const n = await saveFile((DOC.name || 'animation') + (blob.type.includes('mp4') ? '.mp4' : '.webm'), blob, blob.type);
    UI.toast('ڤیدیۆ پاشەکەوت کرا: ' + n);
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- annotations click ----------
V.labels.domElement.addEventListener('click', async e => {
  const el = e.target.closest('.lbl'); if (!el) return;
  let obj = null; V.scene.traverse(o => { if (o.element === el) obj = o; }); if (!obj) return;
  if (T.name === 'eraser') {
    if (obj.userData.dimIndex != null) DOC.dims.splice(obj.userData.dimIndex, 1);
    if (obj.userData.textIndex != null) DOC.texts.splice(obj.userData.textIndex, 1);
    rebuildAnnotations(); commit(); return;
  }
  if (obj.userData.textIndex != null) { const t = DOC.texts[obj.userData.textIndex]; const n = await UI.prompt('دەستکاریکردنی دەق:', t.text); if (n != null) { t.text = n; rebuildAnnotations(); commit(); } }
});

// ---------- keyboard (desktop) ----------
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { undo(); e.preventDefault(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === 'y') { redo(); e.preventDefault(); return; }
  const map = { ' ': 'select', l: 'line', r: 'rect', c: 'circle', a: 'arc', p: 'pushpull', f: 'offset', m: 'move', q: 'rotate', s: 'scale', b: 'paint', e: 'eraser', t: 'tape', o: 'orbit', h: 'pan', d: 'dim' };
  if (e.key === 'Escape') { T.current.cancel?.(); T.current.done?.(); setTool(T.name); return; }
  if (e.key === 'Delete') { [...V.selection].forEach(o => V.world.remove(o)); setSelection([]); commit(); return; }
  if (/^[\d.,\-]$/.test(e.key) && T.current.vcb) { $('#vcbIn').focus(); return; }
  if (map[e.key]) setTool(map[e.key]);
});
// Android back button
window.skBack = () => {
  if ($('#modal').classList.contains('show')) { $('#modal').classList.remove('show'); return true; }
  if (sheetOpen) { openSheet(null); return true; }
  if ($('#viewsMenu').classList.contains('show')) { $('#viewsMenu').classList.remove('show'); return true; }
  if (T.name !== 'select') { setTool('select'); return true; }
  return false;
};

// ---------- start ----------
loadAll();
try {
  const auto = localStorage.getItem('sk_autosave');
  if (auto) deserialize(JSON.parse(auto)); else { resetUndo(); }
} catch (e) { console.error(e); resetUndo(); }
$('#title').textContent = DOC.name;
applyStyle(); applyTags(); rebuildAnnotations(); refreshSelectionBar(); UI.refresh();
if (!localStorage.getItem('sk_seen')) { localStorage.setItem('sk_seen', '1'); setTimeout(() => openSheet('about'), 400); }
setTimeout(() => $('#splash')?.remove(), 300);
window.SKAPP = { V, DOC, setTool, getTools, commit, undo, openSheet, zoomExtents, setView };
