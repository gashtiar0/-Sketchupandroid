// App entry: UI wiring
import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';
import { initViewer, V, applyStyle, updateSun, setParallel, makeSolidObject, rebuild, refreshSelectionLook, allSolids, makeLabel } from './viewer.js';
import { initTools, setTool, T, UI, getTools, applyPenMode } from './tools.js';
import { DOC, commit, undo, redo, serialize, deserialize, setOnChange, fmt, fmtArea, parseLen, UNIT_NAMES, applyTags, rebuildAnnotations, setSelection, deser, serObject, resetUndo, clearWorld, normDigits } from './doc.js';
import { MATERIALS, customMaterials, allMaterials, swatchStyle, matById, invalidateMaterial } from './materials.js';
import { LIBRARY } from './library.js';
import { exportAs, importFile, saveFile } from './io.js';
import { realisticRender, PRESETS, renderScenes, turntable } from './render.js';
import { furnitureCatalog, architectBoard, partsCSV, pagesToPDF } from './packages.js';
import { buildSheets, sheetsToPDF } from './layout.js';
import { commands, listExtensions, setEnabled, installExtension, removeExtension, loadAll } from './extensions.js';
import { solidToGeometry, geometryToSolid, mirrorSolid, solidBounds, faceArea } from './model.js';
import { icon } from './icons.js';
import { planToHouse } from './plan2d.js';
import { LIC, PLAN_NAMES, PLAN_ICONS, deviceId, loadConfig, readLicence, status, daysLeft, activate, recheck, restore, now as licNow } from './license.js';
import { ONLINE, searchModels, categories, byCategory, downloadModel, thumbUrl, listStored, makeModelObject, deleteModel } from './online.js';
import { TEMPLATES, TEMPLATE_CATS } from './templates.js';
import { MODULES, DOOR_STYLES, HANDLES, COLORS, TOPS, makeCabinet, generateKitchen, packRuns, restyleAll, appendModule, cutList, cutListCSV, kitchenSheets, clearKitchen, isCab, allCabs } from './kitchen.js';
import { SC, sculptTool, startShape, solidToSculpt, subdivideObject, setSculptColor } from './sculpt.js';
import { DYN, isDyn, regen, interact } from './dynamic.js';
import { showEasyHome, initEasy, easyBack } from './easyui.js';
import { setJoint, removeJoint, toggleJoint, hasJoint, allJoints } from './joints.js';
import { getPrices, savePrices, SHEET_SIZES, PRICE_LABELS, estimate, cutDiagramPages, quotePages, quoteCSV, money } from './workshop.js';
import { BOX_PRESETS, BOX_CATS, DRAWER_TYPES, INSERTS, BRANDS, BOX_HANDLES, newInsert, makeBox, stackPos, isBox, hasMov, zoneAt, allBoxes, zones, toggleMov, boxesCutList, boxesCSV, highlightZone, clearZoneHL, totalH } from './boxes.js';
import { inspectSolid, repairSolid, solidVolume, buildReport, terrainGrid, terrainFromContours, smooveTool, SB, geoTerrain, setMatchPhoto, imagePlane, imageToShape } from './features.js';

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
getTools().sculpt = sculptTool; sculptTool.onCommit = () => commit(); getTools().smoove = smooveTool;
setOnChange(() => { refreshSelectionBar(); if (sheetOpen === 'info') renderSheet(); });
UI.openSpace = () => { UI.spaceDraft = null; openSheet('space'); };
UI.hint = t => { const e = $('#hint'); e.textContent = t; e.classList.toggle('show', !!t); clearTimeout(UI._ht); if (t) UI._ht = setTimeout(() => e.classList.remove('show'), 6000); };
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

// ---------- tool palette (categories) ----------
const TOOLNAMES = { select: 'هەڵبژاردن', eraser: 'سڕینەوە', paint: 'ڕەنگکردن', line: 'هێڵ', rect: 'لاکێشە', circle: 'بازنە', polygon: 'فرەلا', arc: 'کەوانە',
  pushpull: 'ڕاکێشان', offset: 'لێوار', followme: 'Follow Me', move: 'جوڵاندن', rotate: 'سووڕاندن', scale: 'گەورەکردن',
  tape: 'پێوانە', protractor: 'گۆشەپێو', dim: 'هێڵی پێوانە', text: 'دەق', section: 'بڕین',
  orbit: 'سووڕانەوە', pan: 'جوڵاندنی دیمەن', zoomext: 'هەموو مۆدێل', position: 'شوێنی کامێرا', walk: 'ڕۆیشتن', look: 'سەیرکردن',
  interact: 'کارلێک', space: 'بۆشایی', smoove: 'زەوی', sculpt: 'پەیکەرتاشی', freehand: 'دەستی ئازاد', photo: 'وێنە' };
const CATS = [
  { id: 'main', name: 'سەرەکی', icon: 'select', tools: ['select', 'eraser', 'paint', 'move', 'orbit', 'zoomext'] },
  { id: 'draw', name: 'کێشان', icon: 'rect', tools: ['line', 'freehand', 'rect', 'circle', 'polygon', 'arc', 'photo'] },
  { id: 'edit', name: 'دەستکاری', icon: 'pushpull', tools: ['pushpull', 'offset', 'followme', 'move', 'rotate', 'scale'] },
  { id: 'measure', name: 'پێوانە', icon: 'tape', tools: ['tape', 'protractor', 'dim', 'text', 'section'] },
  { id: 'camera', name: 'کامێرا', icon: 'orbit', tools: ['orbit', 'pan', 'zoomext', 'position', 'walk', 'look'] },
  { id: 'extra', name: 'تایبەت', icon: 'sculpt', tools: ['space', 'interact', 'smoove', 'sculpt'] },
];
let curCat = 'main';
function pickTool(k) {
  if (k === 'zoomext') { zoomExtents(); return; }
  if (k === 'photo') { openSheet('images'); return; }
  if (k === 'sculpt') { enterSculpt(); return; }
  setTool(k);
  if (k === 'paint') openSheet('materials');
}
function renderPalette() {
  const p = $('#palette'); p.innerHTML = '';
  const cats = h('div', { class: 'cats' }, CATS.map(c => h('button', { class: c.id === curCat ? 'on' : '', onclick: () => { curCat = c.id; renderPalette(); } }, h('span', { html: icon(c.icon, 20) }), h('small', {}, c.name))));
  const cat = CATS.find(c => c.id === curCat);
  const tl = h('div', { class: 'tl' }, h('div', { class: 'cattitle' }, cat.name), cat.tools.map(k => h('button', { 'data-t': k, class: k === T.name ? 'on' : '', onclick: () => pickTool(k) }, h('span', { html: icon(k, 24) }), h('small', {}, TOOLNAMES[k]))));
  p.append(cats, tl);
}
function enterSculpt(target) {
  if (target) V.sculptTarget = target;
  if (!V.sculptTarget || !V.sculptTarget.parent) {
    const ex = V.world.children.find(o => o.userData?.kind === 'sculpt' && o.visible);
    if (ex) V.sculptTarget = ex; else { const o = startShape('sphere'); placeModel(o, true); V.sculptTarget = o; }
  }
  setSelection([]); curCat = 'extra'; setTool('sculpt');
  focusOn(V.sculptTarget);
}
function focusOn(o) {
  if (!o) return; const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()); const r = Math.max(0.3, b.getSize(new THREE.Vector3()).length() / 2);
  const dir = V.persp.position.clone().sub(V.controls.target).normalize();
  const dist = r / Math.sin(THREE.MathUtils.degToRad(V.persp.fov / 2)) * (V.persp.aspect < 1 ? 1 / V.persp.aspect : 1) * 1.15;
  tweenCam(c.clone().addScaledVector(dir, dist), c);
}
function refreshToolbar() {
  const c = CATS.find(c => c.tools.includes(T.name)); if (c && !CATS.find(x => x.id === curCat).tools.includes(T.name)) curCat = c.id;
  renderPalette();
  const ti = $('#toolinfo'); if (ti) ti.innerHTML = `<span>${icon(T.name, 16)}</span>${TOOLNAMES[T.name] || ''}`;
}

// ---------- top bar ----------
$('#btnMenu').innerHTML = icon('menu'); $('#btnUndo').innerHTML = icon('undo'); $('#btnRedo').innerHTML = icon('redo');
$('#btnLib').innerHTML = icon('library'); $('#btnMat').innerHTML = icon('materials'); $('#btnHome').innerHTML = icon('home');
$('#btnMenu').onclick = () => toggleDrawer();
$('#btnUndo').onclick = () => { if (!undo()) UI.toast('هیچ نییە بۆ گەڕانەوە'); };
$('#btnRedo').onclick = () => redo();
$('#btnLib').onclick = () => openSheet(sheetOpen === 'library' ? null : 'library');
$('#btnMat').onclick = () => { setTool('paint'); openSheet('materials'); };
$('#btnHome').onclick = () => showHome(true);
$('#btnViews').onclick = () => $('#viewsMenu').classList.toggle('show');
[['zoomext', 'هەموو مۆدێل', () => zoomExtents()], ['cube', 'ئایزۆمێتریک', () => setView('iso')], ['vtop', 'سەرەوە', () => setView('top')], ['vfront', 'پێشەوە', () => setView('front')]].forEach(([ic, t, fn]) => $('#viewctl').append(h('button', { title: t, html: icon(ic, 20), onclick: fn })));
$('#btnViews').innerHTML = icon('persp', 20);
const VIEWS = [['iso', 'ئایزۆمێتریک', 'cube'], ['top', 'سەرەوە', 'vtop'], ['front', 'پێشەوە', 'vfront'], ['right', 'لای ڕاست', 'vright'], ['left', 'لای چەپ', 'vleft'], ['back', 'دواوە', 'vfront'], ['bottom', 'خوارەوە', 'vtop']];
VIEWS.forEach(([k, n, ic]) => $('#viewsMenu').append(h('button', { onclick: () => { setView(k); $('#viewsMenu').classList.remove('show'); } }, h('span', { html: icon(ic, 18) }), n)));
$('#viewsMenu').append(h('button', { onclick: () => { V.parallel = !V.parallel; setParallel(V.parallel); T.setCamera(V.camera); $('#viewsMenu').classList.remove('show'); UI.toast(V.parallel ? 'دیمەنی هاوتەریب' : 'دیمەنی پێرسپێکتیڤ'); } }, h('span', { html: icon('persp', 18) }), 'پێرسپێکتیڤ / هاوتەریب'));
$('#title').onclick = async () => { const n = await UI.prompt('ناوی پڕۆژە:', DOC.name); if (n) { DOC.name = n; $('#title').textContent = n; commit(); } };
document.addEventListener('pointerdown', e => { if (!e.target.closest('#viewsMenu,#btnViews')) $('#viewsMenu').classList.remove('show'); });

// ---------- drawer (main menu) ----------
const MENU = [
  ['پڕۆژە', [['home', 'سەرەکی و نموونەکان', 'home'], ['file', 'فایل — پاشەکەوت و کردنەوە', 'file'], ['export', 'هاوردە و هەناردە', 'export']]],
  ['مۆدێل', [['library', 'کتێبخانەی مۆدێل', 'library'], ['materials', 'ماتریاڵەکان', 'materials'], ['tags', 'تاگەکان (Layers)', 'layers'], ['scenes', 'دیمەنەکان و ڤیدیۆ', 'scenes'], ['info', 'زانیاری مۆدێل', 'info']]],
  ['پیشاندان', [['style', 'شێوازی پیشاندان', 'style'], ['shadows', 'سێبەری خۆر', 'sun'], ['photo', 'Match Photo', 'photo']]],
  ['ئامرازی تایبەت', [['cabbuild', 'کابینەساز (چەکمەجە و دەرگا)', 'drawer'], ['workshop', 'وەرشە: نەخشەی بڕین و نرخ', 'report'], ['kitchen', 'دیزاینەری چێشتخانە', 'wardrobe'], ['decor', 'دیکۆری وێنە', 'photo'], ['online', 'گەڕان لە ئینتەرنێت', 'search'], ['images', 'وێنە بۆ مۆدێل', 'photo'], ['sandbox', 'زەوی و نەخشە', 'smoove'], ['sculpt', 'پەیکەرتاشی', 'sculpt'], ['print', 'پرێنتی 3D', 'print'], ['ext', 'پێوەکراوەکان', 'ext']]],
  ['دەرچوون', [['packages', 'پاکێجی مۆبیلیات و ئەندازیاران', 'report'], ['layout', 'LayOut — نەخشەی PDF', 'layout'], ['render', 'ڕێندەری واقیعی', 'render'], ['report', 'ڕاپۆرتی کەرەستە', 'report']]],
  ['', [['license', 'پلانی من (PRO)', 'star'], ['settings', 'ڕێکخستن', 'settings'], ['about', 'دەربارە', 'infoc']]],
];
function buildDrawer() {
  const d = $('#drawer'); d.innerHTML = '';
  const box = h('div', { class: 'dbox' }, h('div', { class: 'dhead' }, h('div', { class: 'logo' }, h('span', { html: icon('cube', 28) }), h('div', {}, h('b', {}, 'Skechup'), h('small', {}, 'گەشتیار یوسف و تیمی پرۆفیسۆر')))));
  MENU.forEach(([title, items]) => {
    if (title) box.append(h('div', { class: 'dsec' }, title));
    items.forEach(([k, n, ic]) => box.append(h('button', { class: 'ditem', onclick: () => { toggleDrawer(false); if (k === 'home') showHome(true); else if (k === 'export') openSheet('file'); else if (k === 'report') doReport(); else openSheet(k); } }, h('span', { html: icon(ic, 22) }), n)));
  });
  d.append(h('div', { class: 'dback', onclick: () => toggleDrawer(false) }), box);
}
function toggleDrawer(v) { $('#drawer').classList.toggle('show', v); }
async function doReport() { const r = buildReport(); const n = await saveFile((DOC.name || 'report') + '_report.csv', r.csv, 'text/csv'); UI.toast('ڕاپۆرت پاشەکەوت کرا: ' + n); }

// ---------- home (start screen + templates) ----------
function showHome(v) {
  const H = $('#home'); H.classList.remove('show');
  if (!v) { document.getElementById('ez')?.classList.remove('show'); return; }
  showEasyHome('home'); return;
  // (the old professional home screen is replaced by the easy home)
  H.innerHTML = '';
  const saves = getSaves().slice(0, 8);
  H.append(h('div', { class: 'hwrap' },
    h('div', { class: 'hhead' }, h('div', { class: 'logo' }, h('span', { html: icon('cube', 40) }), h('div', {}, h('b', {}, 'Skechup'), h('small', {}, 'دیزاینی سێ ڕەهەندی بە کوردی'))),
      V.world.children.some(c => c.userData?.kind) ? h('button', { class: 'btn pri', onclick: () => showHome(false) }, 'بەردەوامبوون لە پڕۆژە ←') : null),
    LIC.state === 'active' ? h('button', { class: 'hpro', onclick: () => { showHome(false); openSheet('license'); } }, h('span', {}, PLAN_ICONS[LIC.data.plan]), h('div', {}, h('b', {}, 'PRO — ' + PLAN_NAMES[LIC.data.plan]), h('small', {}, daysLeft(LIC.data) === Infinity ? 'هەمیشەیی ♾' : daysLeft(LIC.data) + ' ڕۆژ ماوە · ' + new Date(LIC.data.exp).toLocaleDateString('en-GB')))) : null,
    h('button', { class: 'newcard', onclick: () => loadTemplate('empty') }, h('span', { html: icon('plus', 30) }), h('div', {}, h('b', {}, 'پڕۆژەی بەتاڵ'), h('small', {}, 'دەست پێبکە لە سفرەوە'))),
    h('button', { class: 'newcard kcard', onclick: () => { showHome(false); if (!V.world.children.some(c => c.userData?.kind)) { DOC.name = 'چێشتخانەی نوێ'; $('#title').textContent = DOC.name; } openSheet('kitchen'); } }, h('span', { html: icon('wardrobe', 30) }), h('div', {}, h('b', {}, 'دیزاینەری چێشتخانە'), h('small', {}, 'چێشتخانەی تەواو + نەخشەی پێوانە بۆ وەرشە + لیستی بڕین'))),
    h('button', { class: 'newcard kcard ezcardpro', onclick: () => showEasyHome('home') }, h('span', { html: icon('home', 30) }), h('div', {}, h('b', {}, 'دیزاینەری ئاسان'), h('small', {}, 'چێشتخانە، کەنتۆر، ژووری نووستن و منداڵان، دەروازە، دیواری تیڤی — بە چەند دەستلێدانێک'))),
    h('button', { class: 'newcard kcard bcard', onclick: () => { showHome(false); if (!V.world.children.some(c => c.userData?.kind)) { DOC.name = 'کابینەی نوێ'; $('#title').textContent = DOC.name; } openSheet('cabbuild'); } }, h('span', { html: icon('drawer', 30) }), h('div', {}, h('b', {}, 'کابینەساز'), h('small', {}, 'باکس دابنێ ← بۆشایی هەڵبژێرە ← چەکمەجە و دەرگا ← لیستی بڕین و هاردوێر'))),
    h('h3', {}, 'نموونە ئامادەکراوەکان'),
    h('div', { class: 'ctabs dark' }, TEMPLATE_CATS.map(([k, n, ic]) => h('button', { class: k === (UI.tplCat || 'kitchen') ? 'on' : '', onclick: () => { UI.tplCat = k; showHome(true); } }, h('span', { html: icon(ic, 18) }), n))),
    h('div', { class: 'tgrid' }, TEMPLATES.filter(t => t.cat === (UI.tplCat || 'kitchen')).map(t => h('button', { class: 'tcard', onclick: () => loadTemplate(t.id) },
      h('div', { class: 'thumb', style: `background-image:url(thumbs/${t.id}.jpg)` }), h('b', {}, t.name), h('small', {}, t.desc)))),
    h('h3', {}, 'پڕۆژەکانم'),
    saves.length ? h('div', { class: 'list' }, saves.map(sv => h('button', { class: 'item', onclick: () => { openNamed(sv.key); showHome(false); } }, h('span', { html: icon('file', 20) }), h('span', { class: 'grow' }, sv.name), h('small', {}, new Date(sv.t).toLocaleDateString('en-GB'))))) : h('p', { class: 'muted' }, 'هێشتا هیچ پڕۆژەیەکت پاشەکەوت نەکردووە — لە لیستی ☰ «فایل» پاشەکەوتی بکە'),
    h('div', { class: 'grid2', style: 'margin-top:12px' }, btn('کردنەوەی فایل', async () => { const f = await pickFile('.skj,.json,.obj,.glb,.gltf,.stl,.dxf'); if (f) { showHome(false); doImport(f); } }), btn('ڕێنمایی بەکارهێنان', () => { showHome(false); openSheet('about'); }))));
}
async function loadTemplate(id) {
  const t = TEMPLATES.find(x => x.id === id);
  if (V.world.children.some(c => c.userData?.kind) && !(await confirmBox('پڕۆژەی ئێستا دادەخرێت. ئەگەر پاشەکەوتت نەکردووە، گۆڕانکارییەکان لەدەست دەچن. بەردەوام بیت؟'))) return;
  clearWorld(); DOC.dims = []; DOC.texts = []; DOC.scenes = []; DOC.name = t.id === 'empty' ? 'پڕۆژەی نوێ' : t.name; $('#title').textContent = DOC.name;
  V.afterTemplateTool = null; t.build(); rebuildAnnotations(); resetUndo(); commit();
  showHome(false);
  if (V.afterTemplateTool) { const tt = V.afterTemplateTool; V.afterTemplateTool = null; if (tt === 'sculpt') enterSculpt(V.sculptTarget); }
  else setTool(t.id === 'empty' ? 'rect' : 'select');
  if (t.id === 'empty') { tweenCam(new THREE.Vector3(12, 9, 14), new THREE.Vector3(0, 1, 0)); curCat = 'draw'; renderPalette(); } else setTimeout(() => setView(t.view || 'iso'), 30);
}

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
  if (n === 'sculpt') {
    const B = [['draw', 'کێشان'], ['inflate', 'ئەستوورکردن'], ['smooth', 'نەرمکردن'], ['grab', 'ڕاکێشان'], ['flatten', 'تەختکردن'], ['pinch', 'گوشین'], ['crease', 'چین']];
    B.forEach(([k, l]) => o.append(h('button', { class: SC.brush === k ? 'chip on' : 'chip', onclick: () => { SC.brush = k; refreshOptions(); } }, l)));
    const rng = (label, key, min, max, step) => h('label', { class: 'chip' }, label, h('input', { type: 'range', min, max, step, value: SC[key], style: 'width:90px', oninput: e => SC[key] = +e.target.value }));
    o.append(rng('قەبارە', 'radius', 0.02, 0.6, 0.01), rng('هێز', 'strength', 0.05, 1, 0.05));
    o.append(h('button', { class: SC.sym ? 'chip on' : 'chip', onclick: () => { SC.sym = !SC.sym; refreshOptions(); } }, 'هاوشێوەیی X'));
    o.append(h('button', { class: SC.invert ? 'chip on' : 'chip', onclick: () => { SC.invert = !SC.invert; refreshOptions(); } }, 'پێچەوانە −'));
    o.append(h('button', { class: 'chip', onclick: () => { UI.returnTo = 'sculpt'; setTool('orbit'); } }, 'سووڕاندنی دیمەن'));
    o.append(h('button', { class: 'chip', onclick: () => { if (V.sculptTarget && subdivideObject(V.sculptTarget)) { commit(); UI.toast('وردی زیاد کرا'); } else UI.toast('مۆدێلەکە زۆر وردە'); } }, 'زیادکردنی وردی'));
    o.append(h('button', { class: 'chip', onclick: () => openSheet('sculpt') }, 'شێوەی نوێ / ڕەنگ'));
    o.append(h('button', { class: 'chip', onclick: () => setTool('select') }, 'دەرچوون'));
  }
  if (n === 'orbit' && UI.returnTo) o.append(h('button', { class: 'chip on', onclick: () => { const r = UI.returnTo; UI.returnTo = null; setTool(r); } }, 'گەڕانەوە بۆ پەیکەرتاشی'));
  if (n === 'smoove') {
    [['up', 'بەرزکردنەوە'], ['down', 'نزمکردنەوە'], ['flat', 'تەختکردن']].forEach(([k, l]) => o.append(h('button', { class: SB.mode === k ? 'chip on' : 'chip', onclick: () => { SB.mode = k; refreshOptions(); } }, l)));
    o.append(h('label', { class: 'chip' }, 'نیوەتیرە', h('input', { type: 'range', min: 0.5, max: 30, step: 0.5, value: SB.radius, style: 'width:90px', oninput: e => SB.radius = +e.target.value })));
    o.append(h('button', { class: 'chip', onclick: () => openSheet('sandbox') }, 'دروستکردنی زەوی'));
  }
  if (n === 'walk' || n === 'position') o.append(h('span', { class: 'tip' }, 'بەرزی چاو: ' + fmt(DOC.settings.eye || 1.7)), h('button', { class: 'chip', onclick: () => setTool('look') }, 'سەیرکردن'), h('button', { class: 'chip', onclick: () => setTool('walk') }, 'ڕۆیشتن'));
  if (n === 'followme' || n === 'offset' || n === 'pushpull') o.append(h('span', { class: 'tip' }, 'ژمارە بنووسە بۆ وردی'));
}

// ---------- selection action bar ----------
function refreshSelectionBar() {
  const bar = $('#selbar'); bar.innerHTML = '';
  const sel = [...V.selection];
  if (sheetOpen === 'props' && UI._propsFor !== sel[0]) { UI._propsFor = sel[0]; setTimeout(renderSheet, 0); }
  if (!sel.length) { bar.classList.remove('show'); $('#selinfo').textContent = ''; return; }
  bar.classList.add('show');
  const box = new THREE.Box3(); sel.forEach(o => box.expandByObject(o)); const sz = box.getSize(new THREE.Vector3());
  const nm = sel.length === 1 ? (sel[0].userData.name || (sel[0].userData.kind === 'group' ? 'گروپ' : 'تەن')) : sel.length + ' شت';
  $('#selinfo').textContent = `${nm} — ${fmt(sz.x)} × ${fmt(sz.z)} × ${fmt(sz.y)}` + (V.lastFace && sel.length === 1 ? ` — ڕووبەری ڕووکار: ${fmtArea(V.lastFace.area)}` : '');
  const SI = { 'گروپ': 'group', 'کۆمپۆنێنت': 'component', 'هەڵوەشاندنەوە': 'explode', 'دووبارەکردنەوە': 'copy', 'ئاوێنە ↔': 'mirror', 'ئاوێنە ↕': 'mirror', 'شاردنەوە': 'hide', 'یەکگرتن ∪': 'union', 'لێدەرکردن −': 'subtract', 'بەیەکداچوون ∩': 'intersect', 'تاگ': 'layers', 'ناو': 'text', 'سڕینەوە': 'eraser', '⚙ ڕێکخستنی زیرەک': 'settings', '📏 پێوانەکان': 'tape', 'جومگەی کردنەوە': 'door', 'کردنەوە / داخستن': 'interact', 'پەیکەرتاشی': 'sculpt', 'گۆڕین بۆ پەیکەر': 'sculpt', 'پشکنینی پرێنت': 'print' };
  const A = (label, fn) => bar.append(h('button', { onclick: fn, class: label === 'سڕینەوە' ? 'danger' : '' }, h('span', { html: icon(SI[label] || 'cube', 18) }), label.replace('⚙ ', '').replace('📏 ', '')));
  const one = sel.length === 1 ? sel[0] : null;
  if (one && isDyn(one)) {
    const d = DYN[one.userData.dyn.type];
    A('📏 پێوانەکان', () => openSheet('props'));
    if ('open' in one.userData.dyn.p) A('کردنەوە / داخستن', () => interact(one, () => commit()));
    else if (hasMov(one)) A('کردنەوە / داخستن', () => toggleMov(one, null, () => commit()));
    if (d.info) $('#selinfo').textContent += ' — ' + d.info(one.userData.dyn.p);
  }
  if (one && !isDyn(one)) { A('جومگەی کردنەوە', () => openSheet('joint')); if (hasJoint(one)) A('کردنەوە / داخستن', () => toggleJoint(one, () => commit())); }
  if (one && one.userData.kind === 'sculpt') { A('پەیکەرتاشی', () => enterSculpt(one)); }
  else if (sel.some(o => o.userData.kind !== 'sculpt')) A('گۆڕین بۆ پەیکەر', () => { const r = sel.map(o => solidToSculpt(o)).filter(Boolean); if (!r.length) return; sel.forEach(o => V.world.remove(o)); r.forEach(o => V.world.add(o)); commit(); enterSculpt(r[0]); });
  A('پشکنینی پرێنت', () => openSheet('print'));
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
async function editDyn(g) {
  const d = DYN[g.userData.dyn.type]; const p = g.userData.dyn.p;
  for (const k of Object.keys(d.labels)) { const r = await UI.prompt(d.labels[k] + ':', String(+p[k].toFixed(3))); if (r == null) return; const v = parseLen(r); if (!isNaN(v) && v > 0) p[k] = v; }
  regen(g); if (isCab(g)) packRuns(); commit(); refreshSelectionBar();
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
function modelBox() { const b = new THREE.Box3(); V.world.traverse(o => { if ((o.userData?.kind === 'solid' || o.userData?.kind === 'sculpt') && o.visible) b.expandByObject(o); }); return b; }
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
  const D = { high: [0.75, 1.9, 1.25], iso: [1, 0.8, 1.1], top: [0, 1, 0.0001], bottom: [0, -1, 0.0001], front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0] }[k];
  const dir = new THREE.Vector3(...D).normalize();
  tweenCam(c.clone().addScaledVector(dir, dist), c);
  if (k !== 'iso' && k !== 'high' && !V.parallel) { V.parallel = true; setParallel(true); T.setCamera(V.camera); }
  if ((k === 'iso' || k === 'high') && V.parallel) { V.parallel = false; setParallel(false); T.setCamera(V.camera); }
}

// ---------- tray (panels): right side in landscape, bottom sheet in portrait ----------
let sheetOpen = null, lastSheet = null;
const SHEETS = {
  file: ['فایل', 'file'], materials: ['ماتریاڵەکان', 'materials'], library: ['کتێبخانەی مۆدێل', 'library'], tags: ['تاگەکان', 'layers'], scenes: ['دیمەنەکان', 'scenes'], shadows: ['سێبەری خۆر', 'sun'],
  style: ['شێوازی پیشاندان', 'style'], sandbox: ['زەوی و نەخشە', 'smoove'], print: ['پرێنتی 3D', 'print'], sculpt: ['پەیکەرتاشی', 'sculpt'], photo: ['Match Photo', 'photo'], layout: ['LayOut', 'layout'],
  license: ['پلانی من', 'star'], packages: ['پاکێجی پیشەیی', 'report'], decor: ['دیکۆری وێنە', 'photo'], online: ['گەڕان لە ئینتەرنێت', 'search'], kitchen: ['دیزاینەری چێشتخانە', 'wardrobe'], cabbuild: ['کابینەساز', 'drawer'], props: ['پێوانە و ڕێکخستن', 'settings'], joint: ['جومگەی کردنەوە', 'door'], workshop: ['وەرشە: بڕین و نرخ', 'report'], space: ['ناوەڕۆکی بۆشایی', 'space'], images: ['وێنە بۆ مۆدێل', 'photo'], render: ['ڕێندەری واقیعی', 'render'], ext: ['پێوەکراوەکان', 'ext'], info: ['زانیاری', 'info'], settings: ['ڕێکخستن', 'settings'], about: ['دەربارە', 'infoc'],
};
function openSheet(k) {
  if (k !== 'space') clearZoneHL();
  sheetOpen = k; if (k) lastSheet = k;
  $('#app').classList.toggle('tray-open', !!k);
  $('#sheet').classList.toggle('show', !!k);
  if (k) renderSheet();
  setTimeout(() => window.dispatchEvent(new Event('resize')), 0);
  setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
}
function renderSheet() {
  const s = $('#sheet'); const sc = s.querySelector('.body')?.scrollTop || 0; const same = s.dataset.k === sheetOpen; s.innerHTML = ''; s.dataset.k = sheetOpen;
  const [title, ic] = SHEETS[sheetOpen] || ['', 'menu'];
  const head = h('div', { class: 'shead' }, h('span', { class: 'sic', html: icon(ic, 22) }), h('b', {}, title),
    h('button', { class: 'ib2', title: 'لیست', html: icon('menu', 20), onclick: () => toggleDrawer(true) }),
    h('button', { class: 'ib2', title: 'داخستن', html: icon('close', 20), onclick: () => openSheet(null) }));
  const body = h('div', { class: 'body' });
  s.append(h('div', { class: 'grip', onclick: () => openSheet(null) }), head, body);
  PANELS[sheetOpen]?.(body);
  if (same) body.scrollTop = sc;
}
const sec = (title, ...kids) => h('div', { class: 'sec' }, title ? h('h4', {}, h('i'), title) : null, ...kids);
const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, onclick: fn }, label);
const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
// easy size list: one row per measurement, typed in mm, with − / + buttons
function sizeList(rows, onSet) {
  return h('div', { class: 'slist' }, rows.map(([label, val, step = 10, ph]) => {
    const inp = h('input', { type: 'text', inputmode: 'decimal', dir: 'ltr', value: val == null ? '' : String(val), placeholder: ph || '', onchange: e => { const t = normDigits(e.target.value).trim(); onSet(label, t === '' ? null : +t); } });
    const bump = d => { const v = (+normDigits(inp.value) || 0) + d; inp.value = String(Math.max(0, v)); onSet(label, Math.max(0, v)); };
    return h('div', { class: 'srow' }, h('span', { class: 'sl' }, label), h('button', { class: 'sb', onclick: () => bump(-step) }, '−'), inp, h('button', { class: 'sb', onclick: () => bump(step) }, '+'), h('small', {}, 'mm'));
  }));
}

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
    b.append(sec('ڕاپۆرتی کەرەستە (Generate Report)', h('p', { class: 'muted' }, 'ژمارەی پارچەکان، قەبارە، ڕووبەر و قەبارەی هەر شتێک + کۆی ڕووبەری هەر ماتریاڵێک — بۆ Excel'),
      btn('دروستکردنی ڕاپۆرت (CSV)', async () => { const r = buildReport(); const n = await saveFile((DOC.name || 'report') + '_report.csv', r.csv, 'text/csv'); UI.toast('پاشەکەوت کرا: ' + n); }, 'pri')));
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
    const LI = { sofaL: 'sofa', armchair: 'sofa', coffeetable: 'table', sidetable: 'table', tvunit: 'tv', bookcase: 'shelf', rug: 'rect', curtain: 'window', floorlamp: 'lamp', plant: 'tree', bedsingle: 'bed', kidsbed: 'bed', nightstand: 'wardrobe', dresser: 'wardrobe', vanity: 'table', counter: 'wardrobe', wallcab: 'wardrobe', cornercounter: 'wardrobe', sinkcounter: 'wardrobe', stove: 'wardrobe', fridge: 'wardrobe', microwave: 'tv', island: 'table', diningset: 'table', barstool: 'chair', toilet: 'chair', basin: 'pool', bathtub: 'pool', shower: 'pool', towel: 'rect', desk: 'table', officechair: 'chair', filing: 'wardrobe', shopcounter: 'table', cashdesk: 'table', displayshelf: 'shelf', cube: 'cube', cyl: 'cyl', cone: 'cone', sphere: 'circle', pyramid: 'cone', chair: 'chair', table: 'table', roundtable: 'table', sofa: 'sofa', bed: 'bed', wardrobe: 'wardrobe', kitchen: 'wardrobe', tv: 'tv', lamp: 'lamp', shelf: 'shelf', door: 'door', window: 'window', window2: 'window', stairs: 'stairs', column: 'cyl', wall: 'rect', fence: 'fence', roof: 'home', pool: 'pool', tree: 'tree', pine: 'pine', palm: 'tree', smalltree: 'tree', bush: 'tree', rock: 'rock', bigrock: 'rock', stones: 'rock', path: 'rock', pot: 'tree', bench: 'sofa', car: 'car', person: 'position', streetlight: 'lamp', s_head: 'sculpt', s_sphere: 'circle', s_box: 'cube', s_cyl: 'cyl', s_plane: 'rect' };
    const cats = [...LIBRARY.map(c => [c.cat, c.icon]), ['ناو مۆدێل', 'component']];
    if (!cats.some(c => c[0] === UI.libCat)) UI.libCat = cats[0][0];
    b.append(h('div', { class: 'ctabs' }, cats.map(([n, ic]) => h('button', { class: n === UI.libCat ? 'on' : '', onclick: () => { UI.libCat = n; renderSheet(); } }, h('span', { html: icon(ic, 18) }), n))));
    const cat = LIBRARY.find(c => c.cat === UI.libCat);
    if (cat) {
      if (cat.sculpt) b.append(h('p', { class: 'muted' }, 'شێوەیەک هەڵبژێرە و دەست بکە بە پەیکەرتاشی'));
      else if (cat.items.some(it => it.name.includes('زیرەک'))) b.append(h('p', { class: 'muted' }, 'ئەوانەی بە پرتەقاڵی دیارن زیرەکن: قەبارەیان دەگۆڕدرێت و دەکرێنەوە'));
      b.append(h('div', { class: 'libgrid' }, cat.items.map(it => h('button', {
        class: 'libitem' + (it.name.includes('زیرەک') || it.sculpt ? ' dyn' : ''),
        onclick: () => { if (it.sculpt) { const o = startShape(it.sculpt); placeModel(o, true); enterSculpt(o); openSheet(null); } else placeModel(it.make()); },
      }, h('span', { class: 'li' }, h('img', { src: 'thumbs/lib/' + it.id + '.jpg', loading: 'lazy', onerror: e => { e.target.parentNode.innerHTML = icon(LI[it.id] || 'cube', 30); } })), it.name.replace(/ی? زیرەک/, '')))));
    } else {
      const comps = Object.keys(DOC.components);
      b.append(sec('کۆمپۆنێنتەکانی ناو مۆدێل', comps.length ? h('div', { class: 'libgrid' }, comps.map(n => h('button', { class: 'libitem', onclick: () => placeModel(deser(DOC.components[n])) }, h('span', { class: 'li', html: icon('component', 30) }), n))) : h('p', { class: 'muted' }, 'شتێک هەڵبژێرە و «کۆمپۆنێنت» دابگرە بۆ پاشەکەوتکردنی لێرە')));
      b.append(sec('مۆدێلی دەرەکی', h('p', { class: 'muted' }, 'مۆدێلی OBJ یان GLB لە ئینتەرنێت دابەزێنە و لێرەوە هاوردەی بکە'), btn('هاوردەکردنی مۆدێل', async () => { const f = await pickFile('.obj,.glb,.gltf,.stl,.dxf'); if (f) doImport(f); })));
    }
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
    const sk = (k, n) => h('button', { class: 'btn' + ((st.sketch || '') === k ? ' pri' : ''), onclick: () => { st.sketch = k || false; V.scene.background = new THREE.Color(k ? '#f7f3ea' : '#e9eef3'); applyStyle(); renderSheet(); } }, n);
    b.append(sec('شێوازی دەستی', h('div', { class: 'grid3' }, sk('', 'ئاسایی'), sk('pencil', 'قەڵەم ڕەساس'), sk('marker', 'قەڵەمی مارکەر'))));
    const bg = h('input', { type: 'color', value: '#' + V.scene.background.getHexString(), oninput: e => { V.scene.background.set(e.target.value); V.dirty = true; } });
    b.append(sec('ژینگە', field('ڕەنگی پاشبنەما', bg),
      field('تۆڕی زەوی', h('input', { type: 'checkbox', checked: V.grid.visible, onchange: e => { V.grid.visible = e.target.checked; V.dirty = true; } })),
      field('تەوەرەکان', h('input', { type: 'checkbox', checked: V.axes.visible, onchange: e => { V.axes.visible = e.target.checked; V.dirty = true; } })),
      h('div', { class: 'grid2' }, btn('پیشاندانی هەموو شاراوەکان', () => { V.world.traverse(o => { if (o.userData?.kind && !o.userData.tagHidden) o.visible = true; }); commit(); }), btn('لابردنی بڕین', () => { V.section = null; applyStyle(); }))));
  },
  sandbox(b) {
    const g = { lat: V.shadow.lat, lon: V.shadow.lon, zoom: 16, tiles: 3, img: true };
    const num = (label, key, step = 'any') => field(label, h('input', { type: 'number', step, value: g[key], dir: 'ltr', onchange: e => g[key] = +normDigits(e.target.value) }));
    const prog = h('p', { class: 'muted' });
    b.append(sec('زەوی ڕاستەقینە لە نەخشە (Geo-location)', h('p', { class: 'muted' }, 'بەرزی و نزمی ڕاستەقینەی زەوی + وێنەی ئاسمانی. ئینتەرنێتی پێویستە.'),
      num('هێڵی پانی (Latitude)', 'lat'), num('هێڵی درێژی (Longitude)', 'lon'),
      field('ناوچە', h('select', { onchange: e => g.zoom = +e.target.value }, [[14, 'گەورە (~7 کم)'], [15, 'مامناوەند (~3.5 کم)'], [16, 'بچووک (~1.7 کم)'], [17, 'زۆر بچووک (~850 م)']].map(([v, n]) => h('option', { value: v, selected: v === 16 }, n)))),
      field('وێنەی ئاسمانی', h('input', { type: 'checkbox', checked: true, onchange: e => g.img = e.target.checked })),
      h('div', { class: 'grid3' }, btn('هەولێر', () => { g.lat = 36.1911; g.lon = 44.0094; renderSheet(); }), btn('سلێمانی', () => { g.lat = 35.5613; g.lon = 45.4306; renderSheet(); }), btn('دهۆک', () => { g.lat = 36.8669; g.lon = 42.9503; renderSheet(); })),
      btn('هێنانی زەوی', async () => {
        prog.textContent = 'دابەزاندن...';
        try {
          const r = await geoTerrain({ lat: g.lat, lon: g.lon, zoom: g.zoom, tiles: g.tiles, imagery: g.img, onProgress: k => prog.textContent = 'دابەزاندن ' + Math.round(k * 100) + '%' });
          const o = makeSolidObject(r.solid, 'زەوی ' + g.lat.toFixed(4) + ', ' + g.lon.toFixed(4)); V.world.add(o);
          Object.assign(V.shadow, { lat: g.lat, lon: g.lon }); commit();
          prog.textContent = `تەواو — ${fmt(r.size)} × ${fmt(r.size)} ، جیاوازی بەرزی ${fmt(r.relief)} ، بەرزی لە ئاستی دەریا ${Math.round(r.base)} م`;
          openSheet(null); setTimeout(zoomExtents, 50);
        } catch (e) { console.error(e); prog.textContent = e.message; }
      }, 'pri'), prog));
    b.append(sec('Sandbox — دروستکردنی زەوی',
      h('div', { class: 'grid2' },
        btn('زەوی تۆڕ (لە سفرەوە)', async () => { const sz = parseLen(await UI.prompt('قەبارەی زەوی (م):', '30') || ''); if (!(sz > 0)) return; const c = parseLen(await UI.prompt('قەبارەی خانە (م):', '1') || ''); if (!(c > 0)) return; V.world.add(makeSolidObject(terrainGrid(sz, c), 'زەوی')); commit(); openSheet(null); setTool('smoove'); zoomExtents(); }, 'pri'),
        btn('لە هێڵەکانی بەرزییەوە', () => { const sel = [...V.selection]; if (!sel.length) { UI.toast('یەکەم هێڵەکانی بەرزی (Contours) هەڵبژێرە'); return; } const s = terrainFromContours(sel); if (!s) { UI.toast('خاڵی پێویست نییە'); return; } V.world.add(makeSolidObject(s, 'زەوی')); sel.forEach(o => o.visible = false); setSelection([]); commit(); openSheet(null); })),
      h('p', { class: 'muted' }, 'بۆ هێڵەکانی بەرزی: چەند هێڵ یان ڕووکار لە بەرزی جیاواز بکێشە (بە جوڵاندن بەرزیان بکەرەوە)، هەڵیانبژێرە، پاشان «لە هێڵەکانی بەرزییەوە». بە ئامرازی «زەوی» گرد و دۆڵ دروست بکە.')));
  },
  print(b) {
    const targets = [...V.selection].length ? [...V.selection] : V.world.children.filter(o => o.userData?.kind && o.visible);
    const list = h('div', { class: 'list' });
    let solids = []; targets.forEach(t => t.traverse(o => { if (o.userData?.kind === 'solid' && o.userData.solid.faces.length) solids.push(o); }));
    solids.slice(0, 60).forEach(o => {
      const r = inspectSolid(o.userData.solid);
      const sc = o.getWorldScale(new THREE.Vector3()); const vol = r.ok ? Math.abs(solidVolume(o.userData.solid) * sc.x * sc.y * sc.z) : 0;
      const msg = r.ok ? '✓ داخراوە (Solid) — قەبارە ' + (vol * 1e6).toFixed(1) + ' سم³' : [r.border && `${r.border} لێواری کراوە`, r.nonManifold && `${r.nonManifold} لێواری زیادە`, r.lines && `${r.lines} هێڵی تاک`, r.degenerate && `${r.degenerate} ڕووکاری سفر`, r.flipped && `${r.flipped} ڕووکاری پێچەوانە`].filter(Boolean).join('، ') || 'تەواو نییە';
      list.append(h('div', { class: 'item' }, h('span', { class: 'grow', style: r.ok ? 'color:#1b7f3a' : 'color:#b3261e' }, (o.userData.name || visTop(o).userData.name || 'تەن') + ' — ' + msg)));
    });
    const sculpts = []; targets.forEach(t => t.traverse(o => { if (o.userData?.kind === 'sculpt') sculpts.push(o); }));
    sculpts.forEach(o => list.append(h('div', { class: 'item' }, h('span', { class: 'grow', style: 'color:#1b7f3a' }, (o.userData.name || 'پەیکەر') + ' — پەیکەر (داخراو)'))));
    b.append(sec('Solid Inspector — پشکنین بۆ پرێنتی 3D', h('p', { class: 'muted' }, [...V.selection].length ? 'شتە هەڵبژێردراوەکان' : 'هەموو مۆدێل'), solids.length + sculpts.length ? list : h('p', { class: 'muted' }, 'هیچ تەنێک نییە'),
      h('div', { class: 'grid2' },
        btn('چاککردنی خۆکار', () => { let n = 0; solids.forEach(o => { n += repairSolid(o.userData.solid); rebuild(o); }); commit(); UI.toast('چاک کرا — ' + n + ' کون پڕکرایەوە'); renderSheet(); }, 'pri'),
        btn('هەناردن بە STL', () => doExport('stl'))),
      h('p', { class: 'muted small' }, 'چاککردن: یەکخستنی خاڵەکان، سڕینەوەی هێڵی تاک و ڕووکاری سفر، ڕێکخستنی ئاراستەی ڕووکارەکان و پڕکردنەوەی کونەکان. بۆ تێکەڵکردنی چەند تەن: هەردووکیان هەڵبژێرە و «یەکگرتن ∪».')));
  },
  sculpt(b) {
    b.append(sec('پەیکەرتاشی — شێوەی دەستپێک', h('div', { class: 'grid3' },
      [['sphere', 'گۆ'], ['head', 'سەر'], ['box', 'سندوق'], ['cyl', 'لوولە'], ['plane', 'ڕووتەخت']].map(([k, n]) => btn(n, () => { const o = startShape(k); placeModel(o, true); enterSculpt(o); openSheet(null); })))));
    const cols = ['#cdb7a3', '#e0c8a8', '#9e9e9e', '#c0392b', '#2e86c1', '#27ae60', '#f1c40f', '#8e44ad', '#ffffff', '#333333'];
    b.append(sec('ڕەنگی پەیکەر', h('div', { class: 'swatches' }, cols.map(c => h('button', { class: 'swatch', onclick: () => { if (V.sculptTarget) { setSculptColor(V.sculptTarget, c); commit(); } } }, h('i', { style: 'background:' + c }))))));
    b.append(sec('ڕێنمایی', h('ul', {}, h('li', {}, 'کێشان: زیادکردنی گڵ — «پێچەوانە» بۆ کەمکردنەوە'), h('li', {}, 'نەرمکردن: لابردنی ناڕێکی'), h('li', {}, 'ڕاکێشان: ڕاکێشانی بەشێک بۆ دروستکردنی دەست و قاچ'), h('li', {}, 'هاوشێوەیی X: هەر کارێک لە لایەک، لە لای تریش دەکرێت'), h('li', {}, 'دوو پەنجە: زووم و جوڵاندن'), h('li', {}, 'تەواو بوو؟ لە «پرێنتی 3D» وەک STL هەناردەی بکە'))));
  },
  cabbuild(b) {
    const st = UI.bstyle ||= { carcass: 'oak', front: 'white', handle: 'bar', door: 'flat' };
    const selBox = [...V.selection].find(isBox);
    const chip = (on, label, fn) => h('button', { class: 'kchip' + (on ? ' on' : ''), onclick: () => { fn(); renderSheet(); } }, label);
    const mode = selBox ? (UI.boxMode || 'top') : 'new';
    b.append(h('div', { class: 'bhint' }, h('span', { html: icon('drawer', 22) }), h('div', {}, h('b', {}, 'شتێک هەڵبژێرە و دایبنێ'), h('small', {}, 'دوای دانان لیستی پێوانە (پانی، بەرزی، عومق...) خۆی دەکرێتەوە'))));
    if (selBox) b.append(h('div', { class: 'kgrid3 bmode' }, chip(mode === 'top', '⬆ لەسەری', () => UI.boxMode = 'top'), chip(mode === 'side', '⬅ لە تەنیشتی', () => UI.boxMode = 'side'), chip(mode === 'new', 'جیا', () => UI.boxMode = 'new')));
    const cat = UI.boxCat || 'base';
    b.append(h('div', { class: 'ctabs bcats' }, BOX_CATS.map(([k, n]) => h('button', { class: k === cat ? 'on' : '', onclick: () => { UI.boxCat = k; renderSheet(); } }, n))));
    b.append(h('div', { class: 'bgrid' }, BOX_PRESETS.filter(x => x.cat === cat).map(pr => h('button', { class: 'bitem', onclick: () => {
      const ov = pr.dyn ? {} : { carcass: st.carcass, front: st.front, handle: st.handle, door: st.door };
      const nb = makeBox(pr, ov);
      if (!pr.dyn && selBox && mode !== 'new') { stackPos(selBox, nb, mode); nb.traverse(o => { if (o.userData?.kind) o.userData.tag = V.currentTag; }); V.world.add(nb); commit(); setSelection([nb]); openSheet('props'); }
      else placeModel(nb);
      UI.toast('دانرا: ' + pr.name);
    } }, h('img', { src: 'thumbs/box/' + pr.id + '.jpg', loading: 'lazy', onerror: e => { e.target.replaceWith(h('span', { class: 'bph', html: icon('drawer', 34) })); } }), h('span', {}, pr.name), pr.p.w ? h('small', { dir: 'ltr' }, Math.round((pr.p.w || 0.6) * 100) + ' × ' + Math.round((pr.p.h || pr.p.l || 0.72) * 100) + ' cm') : null))));
    b.append(h('details', { class: 'bmore' }, h('summary', {}, 'ڕەنگی سەرەکی بۆ شتە نوێکان'),
      h('div', { class: 'klabel' }, 'لاشە'), h('div', { class: 'kswatch' }, ['oak', 'walnut', 'white', 'gray', 'beige', 'black'].map(c => { const d = matById(c); return h('button', { class: st.carcass === c ? 'on' : '', onclick: () => { st.carcass = c; renderSheet(); } }, h('i', { style: swatchStyle(d) }), h('small', {}, d?.name)); })),
      h('div', { class: 'klabel' }, 'ڕوو'), h('div', { class: 'kswatch' }, ['white', 'cream', 'gray', 'navy', 'olive', 'oak', 'walnut', 'black'].map(c => { const d = matById(c); return h('button', { class: st.front === c ? 'on' : '', onclick: () => { st.front = c; renderSheet(); } }, h('i', { style: swatchStyle(d) }), h('small', {}, d?.name)); })),
      btn('جێبەجێکردن بۆ هەموو کابینەکان', () => { const all = allBoxes(); all.forEach(g => { Object.assign(g.userData.dyn.p, st); regen(g); }); commit(); UI.toast(all.length + ' کابینە گۆڕدران'); })));
    b.append(h('div', { class: 'grid2 bacts' },
      btn('📦 بۆشایی (چەکمەجە/دەرگا)', () => { setTool('space'); openSheet(null); UI.toast('دەست لە ناو کابینەیەک بدە'); }),
      btn('🚪 کردنەوە / داخستن', () => { const t = selBox ? [selBox] : V.world.children.filter(hasMov); let any = false; t.forEach(g => { any = toggleMov(g, null, () => commit()) || any; }); if (!any) UI.toast('هیچ دەرگا و چەکمەجەیەک نییە'); }),
      btn('✂ بڕین و 💵 نرخ', () => openSheet('workshop')),
      btn('🔗 جومگەی کردنەوە', () => openSheet('joint')),
      btn('📸 ڕێندەر', () => openSheet('render'))));
  },
  props(b) {
    const g = [...V.selection].find(isDyn); UI._propsFor = [...V.selection][0];
    if (!g) { b.append(sec('', h('p', { class: 'muted' }, 'شتێک هەڵبژێرە (دەستی لێبدە) تا پێوانەکانی لێرە دەربکەون.'), btn('کابینەساز', () => openSheet('cabbuild'), 'pri'))); return; }
    const type = g.userData.dyn.type, d = DYN[type], p = g.userData.dyn.p; const box = type === 'box';
    const chip = (on, label, fn) => h('button', { class: 'kchip' + (on ? ' on' : ''), onclick: () => { fn(); regen(g); commit(); renderSheet(); } }, label);
    const later = () => { clearTimeout(UI._bt); UI._bt = setTimeout(() => { if (sheetOpen === 'props') renderSheet(); refreshSelectionBar(); }, 700); };
    // the size list
    const rows = box ? [['w', 'پانی'], ['h', 'بەرزی'], ['d', 'عومق (قووڵی)'], ['t', 'ئەستووری تەختە'], ['baseH', 'بەرزی پێ']]
      : Object.entries(d.labels).filter(([k]) => typeof p[k] === 'number').map(([k, l]) => [k, l]);
    const step = k => (k === 't' ? 1 : k === 'baseH' ? 5 : 10);
    b.append(h('div', { class: 'phead' }, h('b', {}, g.userData.name || d.name), h('small', {}, d.info ? d.info(p) : '')));
    b.append(sec('📏 پێوانەکان', sizeList(rows.map(([k, l]) => [l, Math.round((p[k] ?? 0.1) * 1000), step(k)]), (l, v) => {
      const r = rows.find(x => x[1] === l); if (!r || v == null) return; const k = r[0]; if (v < (k === 't' ? 3 : 10)) return;
      p[k] = v / 1000; regen(g); if (isCab(g)) packRuns(); commit(); later();
    })));
    if (box) {
      const zs = zones(p);
      b.append(sec('📦 ناوەوە', h('div', { class: 'zlist' }, zs.map((z, i) => { const ins = p.zones[i] || { kind: 'empty' }; const nm = (INSERTS.find(x => x[0] === ins.kind) || [, 'بەتاڵ'])[1];
        return h('button', { class: 'zrow', onclick: () => { UI.space = { g, zi: i }; UI.spaceDraft = null; openSheet('space'); setTimeout(() => focusOn(g), 300); } }, h('b', {}, String(i + 1)), h('div', {}, h('span', {}, nm + (ins.kind === 'drawers' ? ' (' + ins.ratio + ')' : '')), h('small', {}, Math.round((z.x1 - z.x0) * 1000) + ' × ' + Math.round((z.y1 - z.y0) * 1000) + ' mm')), h('i', { html: icon('settings', 18) })); })),
        h('div', { class: 'klabel' }, 'دابەشکردن'),
        h('div', { class: 'qchips' }, [['1', 'یەک بەش'], ['1:1', 'دوو'], ['1:1:1', 'سێ'], ['1:2', '1:2'], ['2:1', '2:1']].map(([v, n]) => chip((p.split || '1') === v, n, () => { const k = v.split(':').length; p.split = v; const zz = p.zones || []; while (zz.length < k) zz.push({ kind: 'empty' }); zz.length = k; p.zones = zz; p.os = {}; })),
          chip(p.dir !== 'h', '☰ سەر بە سەر', () => p.dir = 'v'), chip(p.dir === 'h', '‖ تەنیشت', () => p.dir = 'h'))));
      b.append(sec('🪵 جۆری تەختە', h('div', { class: 'qchips' }, ['MDF', 'HPL', 'Plywood', 'Melamine', 'MDF Lacquer', 'Solid wood'].map(m => chip((p.mt || 'MDF') === m, m, () => p.mt = m)))));
      const runIn = h('input', { type: 'text', inputmode: 'decimal', dir: 'ltr', placeholder: 'نموونە 3200' });
      b.append(h('details', { class: 'bmore' }, h('summary', {}, '↔ ڕیزکردن تا درێژییەک (پڕکردنەوەی دیوار)'), h('p', { class: 'muted' }, 'درێژی دیوارەکە بنووسە: ئەم کابینەیە دووبارە دەکرێتەوە و پانییەکەیان ڕێک دەکرێت تا ڕێک پڕی بکەنەوە.'),
        h('div', { class: 'srow' }, h('span', { class: 'sl' }, 'درێژی'), runIn, h('small', {}, 'mm')),
        btn('ڕیزکردن', () => { const L = +normDigits(runIn.value) / 1000; if (!(L > 0.2)) { UI.toast('درێژییەک بنووسە'); return; } const n = Math.max(1, Math.round(L / p.w)); p.w = L / n; regen(g); const u = new THREE.Vector3(Math.cos(g.rotation.y), 0, -Math.sin(g.rotation.y)); for (let i = 1; i < n; i++) { const c = deser(serObject(g)); c.position.copy(g.position).addScaledVector(u, p.w * i); c.updateMatrix(); V.world.add(c); regen(c); } commit(); UI.toast(n + ' کابینە، هەر یەکە ' + Math.round(p.w * 1000) + ' mm'); renderSheet(); }, 'pri')));
      const sw = (list, key) => h('div', { class: 'kswatch' }, list.map(c => { const dd = matById(c); return h('button', { class: p[key] === c ? 'on' : '', onclick: () => { p[key] = c; regen(g); commit(); renderSheet(); } }, h('i', { style: swatchStyle(dd) }), h('small', {}, dd?.name)); }));
      b.append(sec('🎨 ڕەنگ و شێواز', h('div', { class: 'klabel' }, 'ڕوو'), sw(['white', 'cream', 'gray', 'navy', 'olive', 'oak', 'walnut', 'black'], 'front'), h('div', { class: 'klabel' }, 'لاشە'), sw(['oak', 'walnut', 'white', 'gray', 'beige', 'black'], 'carcass'),
        h('div', { class: 'qchips' }, DOOR_STYLES.map(([k, n]) => chip((p.door || 'flat') === k, n, () => p.door = k))),
        h('div', { class: 'qchips' }, BOX_HANDLES.map(([k, n]) => chip(p.handle === k, n, () => p.handle = k)))));
      b.append(h('details', { class: 'bmore' }, h('summary', {}, 'زیاتر (بنکە، سەرەوە، پشت، دەرگای گشتی)'),
        h('div', { class: 'klabel' }, 'بنکە'), h('div', { class: 'qchips' }, [['legs', 'پێ'], ['plinth', 'پاشنە'], ['none', 'هیچ']].map(([k, n]) => chip(p.base === k, n, () => p.base = k))),
        h('div', { class: 'klabel' }, 'سەرەوە'), h('div', { class: 'qchips' }, [['full', 'تەواو'], ['rails', 'دوو کەمەر'], ['none', 'کراوە']].map(([k, n]) => chip((p.top || 'full') === k, n, () => p.top = k)), chip(!!p.worktop, 'مەڕمەڕ', () => p.worktop = p.worktop ? null : 'marble')),
        h('div', { class: 'klabel' }, 'پشت'), h('div', { class: 'qchips' }, [['hdf', 'HDF'], ['board', 'تەختە'], ['none', 'بێ پشت']].map(([k, n]) => chip(p.back === k, n, () => p.back = k))),
        h('div', { class: 'klabel' }, 'دەرگای سەرتاسەری (وەک کەنتۆر)'), h('div', { class: 'qchips' }, [0, 1, 2, 3, 4].map(n => chip((p.fullDoors || 0) === n, n ? String(n) : 'نا', () => { p.fullDoors = n; p.os = {}; })), chip(!!p.glassDoors, 'شووشە', () => p.glassDoors = !p.glassDoors))));
    } else if (type === 'bed') {
      b.append(sec('🎨 ڕەنگ', h('div', { class: 'kswatch' }, ['oak', 'walnut', 'white', 'gray', 'black', 'navy'].map(c => { const dd = matById(c); return h('button', { class: p.frame === c ? 'on' : '', onclick: () => { p.frame = c; regen(g); commit(); renderSheet(); } }, h('i', { style: swatchStyle(dd) }), h('small', {}, dd?.name)); })),
        h('div', { class: 'qchips' }, chip(!!p.drawers, 'چەکمەجەی ژێرەوە', () => { p.drawers = p.drawers ? 0 : 1; p.os = {}; }))));
    }
    b.append(h('div', { class: 'grid2 bacts' },
      hasMov(g) || 'open' in p ? btn('🚪 کردنەوە / داخستن', () => { if (!(hasMov(g) ? toggleMov(g, null, () => commit()) : interact(g, () => commit()))) UI.toast('هیچ دەرگایەک نییە'); }) : null,
      box ? btn('⬆ کابینەیەکی تر لەسەری', () => { UI.boxMode = 'top'; openSheet('cabbuild'); }) : null,
      btn('↔ جوڵاندن', () => { setTool('move'); openSheet(null); }),
      btn('⧉ دووبارەکردنەوە', () => { const c = deser(serObject(g)); const sz = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); const u = new THREE.Vector3(Math.cos(g.rotation.y), 0, -Math.sin(g.rotation.y)); c.position.addScaledVector(u, box ? p.w : sz.x + 0.05); c.updateMatrix(); V.world.add(c); regen(c); setSelection([c]); commit(); renderSheet(); }),
      btn('⟲ سووڕاندن ٩٠°', () => { g.rotation.y += Math.PI / 2; g.updateMatrix(); commit(); }),
      btn('🗑 سڕینەوە', () => { V.world.remove(g); setSelection([]); commit(); openSheet(null); })));
  },
  space(b) {
    const S = UI.space; if (!S || !S.g?.parent) { b.append(sec('', h('p', {}, 'ئامرازی بۆشایی هەڵبژێرە و دەست لە بۆشایی ناو باکسێک بدە.'), btn('ئامرازی بۆشایی', () => { setTool('space'); openSheet(null); }, 'pri'))); return; }
    const g = S.g, p = g.userData.dyn.p; const z = zones(p)[S.zi]; if (!z) { UI.space = null; renderSheet(); return; }
    highlightZone(g, S.zi, makeLabel);
    const cur = p.zones[S.zi] || { kind: 'empty' };
    const D = UI.spaceDraft ||= JSON.parse(JSON.stringify(cur.kind === 'empty' && S.zi >= 0 ? newInsert('drawers') : cur));
    const chip = (on, label, fn, extra) => h('button', { class: 'kchip' + (on ? ' on' : ''), onclick: () => { fn(); renderSheet(); } }, extra || null, label);
    const mm = v => Math.round(v * 1000);
    const mmF = (label, key, def) => field(label, h('input', { type: 'number', step: '0.5', dir: 'ltr', value: +((D[key] ?? def) * 1000).toFixed(1), onchange: e => { D[key] = (+normDigits(e.target.value) || 0) / 1000; } }));
    b.append(h('div', { class: 'spacehead' }, h('b', {}, 'بۆشایی ' + (S.zi + 1) + ' لە ' + zones(p).length), h('span', { dir: 'ltr' }, mm(z.x1 - z.x0) + ' × ' + mm(z.y1 - z.y0) + ' × ' + mm(z.z1 - z.z0) + ' mm'),
      zones(p).length > 1 ? h('div', { class: 'znav' }, h('button', { onclick: () => { S.zi = (S.zi + zones(p).length - 1) % zones(p).length; UI.spaceDraft = null; renderSheet(); } }, '‹'), h('button', { onclick: () => { S.zi = (S.zi + 1) % zones(p).length; UI.spaceDraft = null; renderSheet(); } }, '›')) : null));
    b.append(sec('جۆری ناوەڕۆک', h('div', { class: 'kgrid3' }, INSERTS.map(([k, n]) => chip(D.kind === k, n, () => { UI.spaceDraft = newInsert(k); })))));
    if (D.kind === 'drawers') {
      b.append(sec('جۆری چەکمەجە', h('div', { class: 'dtypes' }, DRAWER_TYPES.map(([k, n, d]) => h('button', { class: 'dtype' + (D.type === k ? ' on' : ''), onclick: () => { D.type = k; renderSheet(); } }, h('b', {}, k), h('div', {}, h('span', {}, n), h('small', {}, d)))))));
      b.append(sec('ژمارە و ڕێکخستن',
        h('div', { class: 'kgrid3' }, chip(D.layout !== 'h', 'سەر بە سەر', () => D.layout = 'v'), chip(D.layout === 'h', 'تەنیشت بە تەنیشت', () => D.layout = 'h')),
        h('div', { class: 'klabel' }, 'ژمارە یان ڕێژەی بەرزی (1:2:2 = یەکەم بچووک)'),
        h('div', { class: 'qchips' }, ['1', '2', '3', '4', '1:2', '1:2:2', '1:1:2', '1:1:1:1'].map(q => chip(D.ratio === q, q, () => D.ratio = q))),
        field('ڕێژەی تایبەت', h('input', { dir: 'ltr', value: D.ratio, onchange: e => { D.ratio = normDigits(e.target.value).trim() || '1'; renderSheet(); } })),
        h('div', { class: 'kgrid3' }, chip(D.face !== 'inset', 'ڕووی سەرپۆش (Overlay)', () => D.face = 'overlay'), chip(D.face === 'inset', 'ڕووی ناوەوە (Inset)', () => D.face = 'inset'))));
      const DK = [['عومقی چەکمەجە', 'depth', 0.45, 10], ['ئەستووری ڕوو', 'ft', 0.018, 1], ['بۆشایی نێوان ڕووەکان', 'gap', 0.0015, 0.5], ['ئەستووری بنکە', 'bt', 0.005, 1], ['هاتنە دەرەوەی ڕوو', 'outset', 0, 1]];
      b.append(sec('پێوانەکانی چەکمەجە', sizeList(DK.map(([l, k, d, st]) => [l, +(((D[k] ?? d)) * 1000).toFixed(1), st]), (l, v) => { const r = DK.find(x => x[0] === l); if (r && v != null) D[r[1]] = v / 1000; })));
    } else if (D.kind === 'doors') {
      b.append(sec('دەرگا', h('div', { class: 'kgrid3' }, chip(!D.n, 'خۆکار', () => D.n = 0), chip(D.n === 1, 'یەک', () => D.n = 1), chip(D.n === 2, 'دوو', () => D.n = 2)),
        D.n === 1 ? h('div', { class: 'kgrid3' }, chip(D.hinge !== 'right', 'مەفصەڵ لای چەپ', () => D.hinge = 'left'), chip(D.hinge === 'right', 'مەفصەڵ لای ڕاست', () => D.hinge = 'right')) : null,
        h('div', { class: 'kgrid3' }, chip(D.face !== 'inset', 'Overlay', () => D.face = 'overlay'), chip(D.face === 'inset', 'Inset', () => D.face = 'inset'), chip(!!D.glass, 'شووشەدار', () => D.glass = !D.glass))));
    } else if (D.kind === 'shelves') {
      b.append(sec('ڕەف', h('div', { class: 'qchips' }, [1, 2, 3, 4, 5, 6].map(n => chip(D.n === n, String(n), () => D.n = n)))));
    } else if (D.kind === 'flap') {
      b.append(sec('دەرگای سەرەوە', h('p', { class: 'muted' }, 'دەرگاکە بەرەو سەرەوە دەکرێتەوە (وەک Aventos).'), h('div', { class: 'kgrid3' }, chip(D.face !== 'inset', 'Overlay', () => D.face = 'overlay'), chip(D.face === 'inset', 'Inset', () => D.face = 'inset'))));
    }
    if (['drawers', 'doors', 'flap'].includes(D.kind)) b.append(sec('مارکەی هاردوێر', h('div', { class: 'qchips' }, BRANDS.map(x => chip(D.brand === x, x, () => D.brand = x)))));
    b.append(h('div', { class: 'sticky-act' },
      btn('✓ دروستکردن', () => { p.zones[S.zi] = JSON.parse(JSON.stringify(D)); Object.keys(p.os || {}).forEach(k => { if (k.startsWith('z' + S.zi)) delete p.os[k]; }); regen(g); commit(); setSelection([g]); UI.spaceDraft = null; renderSheet(); UI.toast('دروست کرا'); }, 'pri'),
      h('button', { class: 'ib3', title: 'کردنەوە / داخستن', html: icon('door', 22), onclick: () => { if (!toggleMov(g, null, () => commit())) UI.toast('هیچ دەرگا یان چەکمەجەیەک نییە'); } })));
    b.append(h('div', { class: 'grid2' },
      btn('بەتاڵکردنەوەی ئەم بۆشاییە', () => { p.zones[S.zi] = { kind: 'empty' }; regen(g); commit(); UI.spaceDraft = null; renderSheet(); }),
      btn('گەڕانەوە بۆ کابینەساز', () => { setSelection([g]); openSheet('cabbuild'); })));
  },
  joint(b) {
    const o = [...V.selection][0];
    if (!o) { b.append(sec('', h('p', { class: 'muted' }, 'دەرگایەک، چەکمەجەیەک یان هەر پارچەیەک هەڵبژێرە (گروپ یان تەن)، پاشان لێرە جۆری جووڵەکەی دیاری بکە.'))); return; }
    const J = UI.jdraft && UI.jdraft.o === o ? UI.jdraft : (UI.jdraft = { o, ...(o.userData.joint ? { type: o.userData.joint.type, axis: o.userData.joint.axis, amt: o.userData.joint.amt, edge: o.userData.joint.edge, dir: o.userData.joint.dir, time: o.userData.joint.time } : { type: 'hinge', axis: 'y', amt: 100, edge: 'min', dir: 1, time: 1 }) });
    const chip = (on, label, fn) => h('button', { class: 'kchip' + (on ? ' on' : ''), onclick: () => { fn(); renderSheet(); } }, label);
    b.append(h('div', { class: 'phead' }, h('b', {}, o.userData.name || 'پارچە'), h('small', {}, o.userData.joint ? 'جومگەی هەیە ✓' : 'هێشتا جومگەی نییە')));
    b.append(sec('جۆری جووڵە', h('div', { class: 'kgrid3' },
      chip(J.type === 'hinge', '🚪 مەفصەڵ (دەرگا)', () => { J.type = 'hinge'; if (J.amt < 30) J.amt = 100; }),
      chip(J.type === 'slide', '🗄 خلیسکان (چەکمەجە)', () => { J.type = 'slide'; J.axis = J.axis === 'y' && J.type === 'slide' ? 'z' : J.axis; if (J.amt > 5) J.amt = 0.4; }))));
    b.append(sec('تەوەر', h('div', { class: 'kgrid3' }, chip(J.axis === 'y', J.type === 'hinge' ? 'ستوونی (دەرگای ئاسایی)' : 'سەرەوە/خوارەوە', () => J.axis = 'y'), chip(J.axis === 'x', J.type === 'hinge' ? 'ئاسۆیی (فلاپ)' : 'چەپ/ڕاست', () => J.axis = 'x'), chip(J.axis === 'z', 'پێشەوە/دواوە', () => J.axis = 'z'))));
    if (J.type === 'hinge') {
      b.append(sec('گۆشە و لای مەفصەڵ', h('div', { class: 'qchips' }, [90, 100, 110, 135, 180].map(a => chip(J.amt === a, a + '°', () => J.amt = a))),
        h('div', { class: 'kgrid3' }, chip(J.edge === 'min', J.axis === 'x' ? 'لای خوارەوە' : 'لای چەپ', () => J.edge = 'min'), chip(J.edge === 'max', J.axis === 'x' ? 'لای سەرەوە' : 'لای ڕاست', () => J.edge = 'max'), chip(J.edge === 'center', 'ناوەڕاست', () => J.edge = 'center'))));
    } else b.append(sec('دووری کردنەوە', sizeList([['دووری', Math.round(J.amt * 1000), 10]], (l, v) => { if (v) J.amt = v / 1000; })));
    b.append(sec('ئاڕاستە و کات', h('div', { class: 'kgrid3' }, chip(J.dir === 1, 'ئاڕاستەی ١', () => J.dir = 1), chip(J.dir === -1, 'پێچەوانە', () => J.dir = -1)),
      h('div', { class: 'qchips' }, [0.5, 1, 1.5, 2, 3].map(t => chip(J.time === t, t + ' چرکە', () => J.time = t)))));
    b.append(h('div', { class: 'sticky-act' }, btn('✓ پاشەکەوت و تاقیکردنەوە', () => { setJoint(o, J); commit(); toggleJoint(o, () => { setTimeout(() => toggleJoint(o, () => commit()), 400); }); renderSheet(); UI.toast('جومگە دانرا — بە ئامرازی کارلێک دەستی لێبدە'); }, 'pri')));
    b.append(h('div', { class: 'grid2' }, btn('کردنەوە / داخستن', () => { if (!toggleJoint(o, () => commit())) UI.toast('یەکەم پاشەکەوتی بکە'); }), btn('لابردنی جومگە', () => { removeJoint(o); commit(); renderSheet(); }),
      btn('کردنەوەی هەموو جومگەکان', () => { const all = allJoints(); const open = all.some(x => (x.userData.joint.v || 0) < 0.5); all.forEach(x => toggleJoint(x, () => commit(), open ? 1 : 0)); }), btn('ئامرازی کارلێک', () => { setTool('interact'); openSheet(null); })));
  },
  workshop(b) {
    const P = UI.prices ||= getPrices(); const save = () => savePrices(P);
    const chip = (on, label, fn) => h('button', { class: 'kchip' + (on ? ' on' : ''), onclick: () => { fn(); save(); renderSheet(); } }, label);
    if (!allBoxes().length) b.append(h('div', { class: 'bhint' }, h('div', {}, h('b', {}, 'هێشتا هیچ کابینەیەک نییە'), h('small', {}, 'لە کابینەساز کابینە دابنێ، پاشان لێرە نەخشەی بڕین و نرخ وەردەگریت'))));
    b.append(sec('👤 کڕیار', field('ناوی کڕیار', h('input', { value: P.customer || '', onchange: e => { P.customer = e.target.value; save(); } })), field('تێبینی', h('input', { value: P.notes || '', onchange: e => { P.notes = e.target.value; save(); } }))));
    b.append(sec('🪵 تەختە', h('div', { class: 'qchips' }, SHEET_SIZES.map(([w, hh]) => chip(P.sw === w && P.sh === hh, `${w}×${hh}`, () => { P.sw = w; P.sh = hh; }))),
      sizeList([['پانی پەڕە', P.sw, 10], ['بەرزی پەڕە', P.sh, 10], ['ئەستووری مشار (kerf)', P.kerf, 1]], (l, v) => { if (v == null) return; if (l === 'پانی پەڕە') P.sw = v; else if (l === 'بەرزی پەڕە') P.sh = v; else P.kerf = v; save(); }),
      h('div', { class: 'qchips' }, chip(P.rotate, 'ڕێگە بە سووڕاندنی پارچە', () => P.rotate = !P.rotate))));
    const rows = PRICE_LABELS.map(([k, l]) => { const inp = h('input', { type: 'text', inputmode: 'decimal', dir: 'ltr', value: String(P[k]), onchange: e => { P[k] = +normDigits(e.target.value) || 0; save(); } }); return h('div', { class: 'srow' }, h('span', { class: 'sl' }, l), inp, h('small', {}, P.cur === 'USD' ? '$' : 'د.ع')); });
    b.append(h('details', { class: 'bmore' }, h('summary', {}, '💰 نرخەکان (دەستکاریان بکە)'), h('div', { class: 'qchips' }, chip(P.cur === 'IQD', 'دینار', () => P.cur = 'IQD'), chip(P.cur === 'USD', 'دۆلار', () => P.cur = 'USD')), h('div', { class: 'slist' }, ...rows),
      sizeList([['دەستکرد و قازانج ٪', P.labor, 5]], (l, v) => { if (v != null) { P.labor = v; save(); } })));
    const prev = h('div', { class: 'preview wprev' });
    const need = () => { if (!allBoxes().length) { UI.toast('هێشتا هیچ کابینەیەک نییە'); return false; } return true; };
    b.append(h('div', { class: 'grid2 bacts' },
      btn('💵 نرخاندن', () => { if (!need()) return; const E = estimate(P); prev.innerHTML = '';
        prev.append(h('div', { class: 'qtotal' }, h('small', {}, 'کۆی گشتی'), h('b', {}, money(E.total, P.cur)), h('span', {}, `کەرەستە ${money(E.materials, P.cur)} + دەستکرد ${money(E.labor, P.cur)}`)),
          h('table', { class: 'ctable' }, h('tr', {}, ['کەلوپەل', 'ژ.', 'نرخ', 'کۆ'].map(x => h('th', {}, x))), E.lines.map(l => h('tr', {}, [l.name, l.qty, money(l.unit, P.cur), money(l.qty * l.unit, P.cur)].map(x => h('td', {}, String(x)))))),
          h('p', { class: 'muted' }, E.groups.map(g => `${g.mat} ${g.th}mm: ${g.sheets.length} پەڕە (${Math.round(g.eff * 100)}٪ بەکارهاتوو)`).join(' — '))); }, 'pri'),
      btn('✂ نەخشەی بڕین', () => { if (!need()) return; const r = cutDiagramPages(P, DOC.name); prev.innerHTML = ''; r.pages.forEach(c => { c.style.width = '100%'; c.style.marginBottom = '8px'; prev.append(c); }); }),
      btn('📄 PDF ی نرخنامە', async () => { if (!need()) return; const r = quotePages(P, DOC.name); const n = await saveFile((DOC.name || 'quote') + '_quote.pdf', sheetsToPDF(r), 'application/pdf'); UI.toast('پاشەکەوت کرا: ' + n); }),
      btn('📄 PDF ی نەخشەی بڕین', async () => { if (!need()) return; UI.toast('دروست دەکرێت...'); await new Promise(r => setTimeout(r, 30)); const r = cutDiagramPages(P, DOC.name); const n = await saveFile((DOC.name || 'cutting') + '_cutting.pdf', sheetsToPDF(r), 'application/pdf'); UI.toast('پاشەکەوت کرا: ' + n); }),
      btn('📋 لیستی پارچەکان (Excel)', async () => { if (!need()) return; const n = await saveFile((DOC.name || 'cabinets') + '_parts.csv', boxesCSV(), 'text/csv'); UI.toast('پاشەکەوت کرا: ' + n); }),
      btn('💵 نرخنامە (Excel)', async () => { if (!need()) return; const n = await saveFile((DOC.name || 'quote') + '_quote.csv', quoteCSV(P), 'text/csv'); UI.toast('پاشەکەوت کرا: ' + n); })), prev);
  },
  kitchen(b) {
    const o = UI.kopt ||= { layout: 'L', A: 3.6, B: 2.6, C: 2.4, gap: 1.2, wallCabs: true, upper: false, tall: true, room: true, door: 'shaker', color: 'white', handle: 'bar', top: 'marble', splash: null, wall: 'A' };
    const chip = (on, label, fn, extra) => h('button', { class: 'kchip' + (on ? ' on' : ''), onclick: () => { fn(); renderSheet(); } }, extra || null, label);
    const LAY = [['I', 'ڕاست', 'M3 6h18v4H3z'], ['L', 'L', 'M3 6h18v4H7v10H3z'], ['U', 'U', 'M3 6h18v14h-4V10H7v10H3z'], ['G', 'دوو ڕیز', 'M3 5h18v4H3zM3 15h18v4H3z']];
    const num = (label, key) => field(label, h('input', { type: 'number', step: '0.05', dir: 'ltr', value: o[key], onchange: e => { o[key] = +normDigits(e.target.value) || o[key]; } }));
    const tog = (label, key) => field(label, h('input', { type: 'checkbox', checked: o[key], onchange: e => o[key] = e.target.checked }));
    b.append(h('div', { class: 'khero' }, h('b', {}, 'دیزاینی چێشتخانە لە چەند چرکەیەکدا'), h('small', {}, 'شێوە و پێوانەکان هەڵبژێرە ← دروستکردن ← نەخشەی پێوانە بۆ وەرشە و ڕێندەر بۆ کڕیار')));
    b.append(sec('١. شێوەی چێشتخانە', h('div', { class: 'kgrid4' }, LAY.map(([k, n, d]) => chip(o.layout === k, n, () => o.layout = k, h('span', { html: `<svg viewBox="0 0 24 24" width="34" height="34"><path d="${d}" fill="currentColor"/></svg>` })))),
      num('درێژی دیواری A (م)', 'A'), (o.layout === 'L' || o.layout === 'U') ? num('درێژی دیواری B (م)', 'B') : null, o.layout === 'U' ? num('درێژی دیواری C (م)', 'C') : null, o.layout === 'G' ? num('بۆشایی نێوان دوو ڕیز (م)', 'gap') : null,
      tog('کابینەی دیوار', 'wallCabs'), tog('کابینەی سەرەوە تا سەقف', 'upper'), tog('کابینەی بەرز (سەلاجە، فڕن)', 'tall'), tog('دیوار و زەوی ژوور', 'room')));
    b.append(sec('٢. شێوازی دەرگا و ڕەنگ',
      h('div', { class: 'kgrid4' }, DOOR_STYLES.map(([k, n]) => chip(o.door === k, n, () => o.door = k, h('img', { src: 'thumbs/door/' + k + '.jpg', onerror: e => e.target.remove() })))),
      h('div', { class: 'klabel' }, 'ڕەنگی کابینە'), h('div', { class: 'kswatch' }, COLORS.map(c => { const d = matById(c); return h('button', { class: o.color === c ? 'on' : '', title: d?.name, onclick: () => { o.color = c; renderSheet(); } }, h('i', { style: swatchStyle(d) }), h('small', {}, d?.name)); })),
      h('div', { class: 'klabel' }, 'دەسک'), h('div', { class: 'kgrid3' }, HANDLES.map(([k, n]) => chip(o.handle === k, n, () => o.handle = k))),
      h('div', { class: 'klabel' }, 'سەرەوەی کاونتەر'), h('div', { class: 'kswatch' }, TOPS.map(c => { const d = matById(c); return h('button', { class: o.top === c ? 'on' : '', onclick: () => { o.top = c; renderSheet(); } }, h('i', { style: swatchStyle(d) }), h('small', {}, d?.name)); })),
      h('div', { class: 'klabel' }, 'دیواری نێوان کابینەکان (باکسپلاش)'), h('div', { class: 'kswatch' }, [null, 'walnut', 'oak', 'tile', 'marble', 'white'].map(c => { const d = c ? matById(c) : { name: 'هیچ', color: '#fff' }; return h('button', { class: o.splash === c ? 'on' : '', onclick: () => { o.splash = c; renderSheet(); } }, h('i', { style: swatchStyle(d) }), h('small', {}, d.name)); }))));
    b.append(h('div', { class: 'grid2' },
      btn('دروستکردنی چێشتخانە', async () => {
        if (allCabs().length && !(await confirmBox('چێشتخانەی ئێستا دەسڕدرێتەوە و نوێیەک دروست دەکرێت. بەردەوام بیت؟'))) return;
        clearKitchen(); generateKitchen(o); commit(); openSheet(null); setTool('select'); setTimeout(() => setView('high'), 30); UI.toast('چێشتخانە دروست کرا — ' + allCabs().length + ' کابینە');
      }, 'pri'),
      btn('گۆڕینی شێواز بۆ هەموو کابینەکان', () => { if (!allCabs().length) { UI.toast('هێشتا هیچ کابینەیەک نییە'); return; } restyleAll({ door: o.door, color: o.color, handle: o.handle, top: o.top, splash: o.splash }); commit(); UI.toast('شێوازەکە گۆڕدرا'); })));
    const walls = DOC.kitchen?.walls || [];
    b.append(sec('٣. زیادکردنی کابینە', walls.length ? h('div', { class: 'kgrid4' }, walls.map(w => chip(o.wall === w.id, w.name, () => o.wall = w.id))) : h('p', { class: 'muted' }, 'کابینەکە لە ناوەڕاستی دیمەندا دادەنرێت'),
      h('p', { class: 'muted' }, 'دەست لە کابینەیەک بدە بۆ زیادکردنی بۆ کۆتایی دیوارەکە. بۆ گۆڕینی پانی: هەڵیبژێرە ← ⚙ ڕێکخستنی زیرەک.'),
      ...[['base', 'کابینەی خوارەوە'], ['wall', 'کابینەی دیوار'], ['upper', 'کابینەی سەرەوە'], ['tall', 'کابینەی بەرز']].map(([cls, title]) => h('div', {}, h('div', { class: 'klabel' }, title), h('div', { class: 'libgrid' }, MODULES.filter(m => m.cls === cls).map(m => h('button', { class: 'libitem', onclick: () => { const c = appendModule(m.kind, o.wall); commit(); setSelection([c]); UI.toast('زیاد کرا: ' + m.name); } }, h('span', { class: 'li' }, h('img', { src: 'thumbs/cab/' + m.kind + '.jpg', loading: 'lazy', onerror: e => { e.target.parentNode.innerHTML = icon('wardrobe', 30); } })), m.name)))))));
    b.append(sec('٤. بۆ وەرشە و کڕیار', h('div', { class: 'grid2' },
      btn('نەخشەی پێوانە (PDF)', async () => { try { UI.toast('دروست دەکرێت...'); await new Promise(r => setTimeout(r, 50)); const r = kitchenSheets({ title: DOC.name }); const n = await saveFile((DOC.name || 'kitchen') + '_measurements.pdf', sheetsToPDF(r), 'application/pdf'); UI.toast('پاشەکەوت کرا: ' + n); } catch (e) { console.error(e); UI.toast(e.message); } }, 'pri'),
      btn('لیستی بڕین (Excel)', async () => { const rows = cutList(); if (!rows.length) { UI.toast('هیچ کابینەیەک نییە'); return; } const n = await saveFile((DOC.name || 'kitchen') + '_cutlist.csv', cutListCSV(rows), 'text/csv'); UI.toast('پاشەکەوت کرا: ' + n); }),
      btn('پیشاندانی نەخشەکان', () => { try { const r = kitchenSheets({ title: DOC.name }); const pv = b.querySelector('.kprev'); pv.innerHTML = ''; r.pages.forEach(c => { c.style.width = '100%'; pv.append(c); }); } catch (e) { UI.toast(e.message); } }),
      btn('ڕێندەری واقیعی', () => openSheet('render')),
      btn('ڕێکخستنەوەی ڕیزەکان', () => { packRuns(); commit(); UI.toast('کابینەکان ڕێکخرانەوە'); }),
      btn('دیمەنی ناوەوە', () => setView('high'))), h('div', { class: 'preview kprev' })));
  },
  images(b) {
    const o = { w: 1, d: 0.1, thr: 60, side: 'white' };
    let url = null; const prev = h('div', { class: 'imgprev' }, h('span', { html: icon('photo', 34) }), h('small', {}, 'هێشتا وێنە هەڵنەبژێردراوە'));
    const pick = btn('هەڵبژاردنی وێنە', async () => { const f = await pickFile('image/*'); if (!f) return; const r = new FileReader(); r.onload = () => { url = r.result; prev.innerHTML = ''; prev.append(h('img', { src: url })); }; r.readAsDataURL(f); }, 'pri');
    const num = (label, key) => field(label, h('input', { type: 'number', step: 'any', dir: 'ltr', value: o[key], onchange: e => o[key] = +normDigits(e.target.value) }));
    const need = () => { if (!url) { UI.toast('یەکەم وێنەیەک هەڵبژێرە'); return false; } return true; };
    const add = (s, name) => { const obj = makeSolidObject(s, name); placeModel(obj, true); setSelection([obj]); openSheet(null); setTool('select'); focusOn(obj); };
    b.append(sec('وێنەکەت', prev, pick, h('p', { class: 'muted' }, 'وێنەی کەلوپەل، لۆگۆ، نەخشەی خانوو یان هەر شتێک. وێنەی پاشبنەمای سادە (سپی) یان PNG ی بێ پاشبنەما باشترین ئەنجام دەدات.')));
    b.append(sec('١. وێنە بۆ شێوەی سێ ڕەهەندی', h('p', { class: 'muted' }, 'دەوری شتەکەی ناو وێنەکە دەبڕدرێت و دەکرێتە تەنێکی سێ ڕەهەندی، وێنەکەش دەکەوێتە سەری. بۆ لۆگۆ، کلیلبەند، تابلۆ و پرێنتی 3D زۆر باشە.'),
      num('پانی (م)', 'w'), num('ئەستووری (م)', 'd'),
      field('هەستیاری', h('input', { type: 'range', min: 15, max: 140, value: 60, oninput: e => o.thr = +e.target.value })),
      btn('دروستکردنی شێوە', async () => { if (!need()) return; try { const s = await imageToShape(url, o.w, o.d, { threshold: o.thr }); add(s, 'شێوە لە وێنە'); commit(); UI.toast('دروست کرا'); } catch (e) { UI.toast(e.message); } }, 'pri')));
    b.append(sec('٢. وێنە وەک نەخشە بۆ کێشان بەسەریدا', h('p', { class: 'muted' }, 'وێنەی نەخشەی خانوو دابنێ لەسەر زەوی، پاشان بە هێڵ و لاکێشە بەسەریدا بکێشە و ڕاکێشان بەکاربهێنە.'),
      num('پانی ڕاستەقینە (م)', 'w'),
      h('div', { class: 'grid2' },
        btn('لەسەر زەوی', async () => { if (!need()) return; add(await imagePlane(url, o.w, 'ground'), 'نەخشەی وێنە'); commit(); setView('top'); }),
        btn('ستوونی (ڕووی بینا)', async () => { if (!need()) return; add(await imagePlane(url, o.w, 'wall'), 'وێنەی ڕوو'); commit(); setView('front'); }))));
    const pl = UI.plopt ||= { w: 12, h: 3, roof: false, floor: true };
    b.append(sec('★ نەخشەی خانوو بۆ سێ ڕەهەندی (خۆکار)', h('p', { class: 'muted' }, 'وێنەی نەخشەیەکی خانوو هەڵبژێرە: دیوارەکان، دەرگا، پەنجەرە و ژوورەکان خۆیان دەدۆزرێنەوە و خانوویەکی تەواو دروست دەبێت، لەگەڵ ڕووبەری هەر ژوورێک.'),
      field('پانی ڕاستەقینەی خانوو (م)', h('input', { type: 'number', step: 'any', dir: 'ltr', value: pl.w, onchange: e => pl.w = +normDigits(e.target.value) || 12 })),
      field('بەرزی دیوار (م)', h('input', { type: 'number', step: 'any', dir: 'ltr', value: pl.h, onchange: e => pl.h = +normDigits(e.target.value) || 3 })),
      field('زەوی ژوورەکان', h('input', { type: 'checkbox', checked: pl.floor, onchange: e => pl.floor = e.target.checked })),
      field('سەربانی تەخت', h('input', { type: 'checkbox', checked: pl.roof, onchange: e => pl.roof = e.target.checked })),
      btn('دروستکردنی خانوو لە نەخشە', async () => {
        if (!need()) return; UI.toast('نەخشەکە دەخوێندرێتەوە...'); await new Promise(r => setTimeout(r, 50));
        try { const r = await planToHouse(url, { widthM: pl.w, height: pl.h, roof: pl.roof, floor: pl.floor }); V.world.add(r.group); rebuildAnnotations(); commit(); openSheet(null); setSelection([]); setTimeout(() => setView('high'), 30); UI.toast(`تەواو: ${r.rooms.length} ژوور، ${r.doors} دەرگا، ${r.windows} پەنجەرە — ئەستووری دیوار ${Math.round(r.wallM * 100)} سم`); }
        catch (e) { console.error(e); UI.toast(e.message); }
      }, 'pri')));
    b.append(sec('٣. مۆدێلی ورد لە وێنە (بە یارمەتی Claude)', h('p', { class: 'muted' }, 'بۆ کەلوپەلی ئاڵۆز وەک قەنەفە یان مۆبیلیات: وێنەکە لە گفتوگۆدا بۆ Claude بنێرە. مۆدێلەکە دروست دەکرێت و دەخرێتە ناو کتێبخانەی ئەپەکە لە وەشانی داهاتوو.')));
  },
  photo(b) {
    b.append(sec('Match Photo — گونجاندن لەگەڵ وێنەی ڕاستەقینە', h('p', { class: 'muted' }, 'وێنەیەکی شوێن یان باڵەخانە دابنێ لە پشتەوە، پاشان کامێرا بجوڵێنە تا مۆدێلەکەت لەگەڵ وێنەکە ڕێک دەکەوێت. بۆ وردی زیاتر X-Ray یان شێوازی قەڵەم چالاک بکە.'),
      h('div', { class: 'grid2' }, btn('هەڵبژاردنی وێنە', async () => { const f = await pickFile('image/*'); if (!f) return; const r = new FileReader(); r.onload = () => { setMatchPhoto(r.result); UI.toast('وێنە دانرا'); }; r.readAsDataURL(f); }, 'pri'), btn('لابردنی وێنە', () => setMatchPhoto(null))),
      field('گۆشەی بینین (FOV)', h('input', { type: 'range', min: 20, max: 90, value: V.persp.fov, oninput: e => { V.persp.fov = +e.target.value; V.persp.updateProjectionMatrix(); V.dirty = true; } })),
      field('X-Ray', h('input', { type: 'checkbox', checked: V.style.xray, onchange: e => { V.style.xray = e.target.checked; applyStyle(); } })),
      btn('دیمەنەکە وەک Scene پاشەکەوت بکە', () => { DOC.scenes.push(captureScene('وێنە ' + (DOC.scenes.length + 1))); commit(); UI.toast('پاشەکەوت کرا'); })));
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
    const o = UI.ropt ||= { width: 1920, ao: true, exposure: 1, preset: 'day' };
    const out = h('div', { class: 'preview' });
    const showImg = (url, name) => { const img = h('img', { src: url, style: 'width:100%;border-radius:12px' }); out.append(img, btn('پاشەکەوتکردنی PNG' + (name ? ' — ' + name : ''), async () => { const blob = await (await fetch(url)).blob(); const n = await saveFile((DOC.name || 'render') + (name ? '_' + name : '') + '_' + o.preset + '.png', blob, 'image/png'); UI.toast('پاشەکەوت کرا: ' + n); }, 'pri')); };
    b.append(sec('شێوازی ڕێندەر', h('div', { class: 'kgrid4' }, PRESETS.map(pr => h('button', { class: 'kchip' + (o.preset === pr.id ? ' on' : ''), title: pr.desc, onclick: () => { o.preset = pr.id; renderSheet(); } }, h('span', { html: icon(pr.icon, 24) }), pr.name))),
      h('p', { class: 'muted' }, (PRESETS.find(x => x.id === o.preset) || {}).desc || ''),
      o.preset === 'photo' ? h('p', { class: 'muted' }, V.photo ? '✓ وێنەی پاشبنەما دانراوە' : 'یەکەم لە بەشی «دیکۆری وێنە» وێنەیەک دابنێ') : null,
      field('قەبارە', h('select', { onchange: e => o.width = +e.target.value }, [[1280, 'HD 1280'], [1920, 'Full HD 1920'], [2560, '2K 2560'], [3840, '4K 3840']].map(([v, n]) => h('option', { value: v, selected: v === o.width }, n)))),
      field('Ambient Occlusion', h('input', { type: 'checkbox', checked: o.ao, onchange: e => o.ao = e.target.checked })),
      field('ڕووناکی', h('input', { type: 'range', min: 0.4, max: 2, step: 0.05, value: o.exposure, oninput: e => o.exposure = +e.target.value })),
      btn('ڕێندەرکردن', async () => {
        UI.toast('ڕێندەر دەکرێت...'); await new Promise(r => setTimeout(r, 60));
        try { const url = await realisticRender(o); out.innerHTML = ''; showImg(url); } catch (e) { console.error(e); UI.toast('هەڵە لە ڕێندەر: ' + e.message); }
      }, 'pri'),
      h('div', { class: 'grid2' },
        btn('ڕێندەری هەموو دیمەنەکان', async () => { if (!DOC.scenes.length) { UI.toast('یەکەم لە «دیمەنەکان» دیمەن زیاد بکە'); return; } out.innerHTML = ''; const r = await renderScenes(DOC.scenes, o, (i, n) => UI.toast(`ڕێندەر ${i}/${n}`)); r.forEach(x => showImg(x.url, x.name)); }),
        btn('ڤیدیۆی 360° (سووڕانەوە)', async () => { try { UI.toast('تۆمار دەکرێت... 8 چرکە'); openSheet(null); const sel = [...V.selection]; const blob = await turntable({ seconds: 8, objs: sel.length ? sel : null }); const n = await saveFile((DOC.name || 'model') + '_360' + (blob.type.includes('mp4') ? '.mp4' : '.webm'), blob, blob.type); UI.toast('پاشەکەوت کرا: ' + n); } catch (e) { UI.toast(e.message); } })),
      out));
  },
  license(b) {
    const d = LIC.data; const st = LIC.state;
    if (st === 'off') { b.append(sec('پلان', h('p', {}, 'سیستەمی پلان هێشتا چالاک نەکراوە — هەموو تایبەتمەندییەکان کراوەن.'))); return; }
    if (d && st === 'active') {
      const left = daysLeft(d);
      b.append(h('div', { class: 'licbig' }, h('div', {}, PLAN_ICONS[d.plan] + ' پلانی PRO — ' + PLAN_NAMES[d.plan]), h('div', { class: 'd' }, left === Infinity ? '∞' : String(left)), h('div', {}, left === Infinity ? 'هەمیشەیی' : 'ڕۆژ ماوە')));
      b.append(sec('زانیاری', h('p', {}, 'دەستپێکردن: ', h('bdi', {}, new Date(d.start).toLocaleDateString('en-GB'))), h('p', {}, 'بەسەرچوون: ', h('bdi', {}, d.exp ? new Date(d.exp).toLocaleString('en-GB') : 'هەرگیز')), h('p', {}, 'کۆد: ', h('bdi', {}, d.code)), h('p', {}, 'ئامێر: ', h('bdi', {}, deviceId()))));
    }
    b.append(sec('نوێکردنەوە یان گۆڕینی پلان', h('p', { class: 'muted' }, 'کۆدێکی نوێ بنووسە — پلانە نوێیەکە جێگەی ئەمەی ئێستا دەگرێتەوە.'), btn('نووسینی کۆدی نوێ', () => showLock(true), 'pri'), btn('داواکردنی کۆد لە تێلێگرام', requestCode)));
  },
  packages(b) {
    const f = UI.fpk ||= { company: localStorage.getItem('sk_company') || '', phone: localStorage.getItem('sk_phone') || '', address: '', currency: 'دینار', price: '', notes: '', code: 'P', logo: null };
    const a = UI.apk ||= { project: DOC.name, client: '', engineer: localStorage.getItem('sk_designer') || '', office: localStorage.getItem('sk_company') || '', location: 'هەولێر', landArea: '' };
    const inp = (obj, key, label, ph, store) => field(label, h('input', { value: obj[key] || '', placeholder: ph || '', oninput: e => { obj[key] = e.target.value; if (store) localStorage.setItem(store, e.target.value); } }));
    const prog = h('p', { class: 'muted' });
    b.append(h('div', { class: 'khero' }, h('b', {}, 'پاکێجی پیشەیی'), h('small', {}, 'یەک دوگمە: ڕێندەر، نەخشە، پێوانە، پارچەکان و نرخ — ئامادە بۆ ناردن بۆ کڕیار')));
    b.append(sec('پاکێجی مۆبیلیات (کاتالۆگ)', h('p', { class: 'muted' }, 'بۆ هەر پارچە مۆبیلیاتێکی هەڵبژێردراو (یان هەموو): وێنەی ستۆدیۆ، سێ ڕوو بە پێوانەوە، ماتریاڵ، نرخ و لیستی هەموو پارچەکانی بۆ دروستکردن.'),
      inp(f, 'company', 'ناوی وەرشە/کۆمپانیا', 'وەرشەی ...', 'sk_company'), inp(f, 'phone', 'ژمارەی مۆبایل', '0750...', 'sk_phone'), inp(f, 'address', 'ناونیشان', 'هەولێر'), inp(f, 'price', 'نرخ', '250,000'), inp(f, 'currency', 'دراو', 'دینار'), inp(f, 'notes', 'تێبینی', 'گەیاندن بەخۆڕایی'),
      h('div', { class: 'grid2' }, btn('لۆگۆ هەڵبژێرە', async () => { const fl = await pickFile('image/*'); if (!fl) return; const r = new FileReader(); r.onload = () => { f.logo = r.result; UI.toast('لۆگۆ دانرا'); }; r.readAsDataURL(fl); }),
        btn('دروستکردنی کاتالۆگ (PDF)', async () => {
          const prods = [...V.selection].length ? [...V.selection] : V.world.children.filter(o => o.userData?.kind && o.visible && !o.userData.kroom);
          if (!prods.length) { UI.toast('هیچ مۆبیلیاتێک نییە'); return; }
          try { const r = await furnitureCatalog(prods.slice(0, 30), f, (i, n) => prog.textContent = `ئامادەکردنی بەرهەمی ${i} لە ${n}...`); prog.textContent = ''; const n = await saveFile((f.company || DOC.name || 'catalog') + '_catalog.pdf', pagesToPDF(r), 'application/pdf'); UI.toast('پاشەکەوت کرا: ' + n); } catch (e) { console.error(e); prog.textContent = e.message; }
        }, 'pri')),
      btn('لیستی هەموو پارچەکان (Excel)', async () => { const prods = [...V.selection].length ? [...V.selection] : V.world.children.filter(o => o.userData?.kind && o.visible && !o.userData.kroom); const n = await saveFile((DOC.name || 'parts') + '_parts.csv', partsCSV(prods), 'text/csv'); UI.toast('پاشەکەوت کرا: ' + n); }), prog));
    const prog2 = h('p', { class: 'muted' });
    b.append(sec('پاکێجی ئەندازیاران (بۆردی پێشکەشکردن)', h('p', { class: 'muted' }, 'A3: ڕێندەری ڕۆژ و ئێوارە، پلان لەگەڵ ڕووبەری ژوورەکان، چوار ڕووی بینا بە پێوانەوە، و وێنەی دیمەنەکان.'),
      inp(a, 'project', 'ناوی پڕۆژە', DOC.name), inp(a, 'client', 'خاوەن کار', ''), inp(a, 'engineer', 'ئەندازیار', '', 'sk_designer'), inp(a, 'office', 'نووسینگە', ''), inp(a, 'location', 'شوێن', ''), inp(a, 'landArea', 'ڕووبەری زەوی (م²)', ''),
      btn('دروستکردنی بۆردی پێشکەشکردن (PDF)', async () => { try { const r = await architectBoard(a, (i, n) => prog2.textContent = `بەشی ${i} لە ${n}...`); prog2.textContent = ''; const n = await saveFile((a.project || DOC.name || 'project') + '_presentation.pdf', pagesToPDF(r), 'application/pdf'); UI.toast('پاشەکەوت کرا: ' + n); } catch (e) { console.error(e); prog2.textContent = e.message; } }, 'pri'),
      h('div', { class: 'grid2' }, btn('نەخشە لە وێنەوە', () => openSheet('images')), btn('LayOut', () => openSheet('layout'))), prog2));
  },
  online(b) {
    const st = UI.onl ||= { q: '', results: null, cat: null };
    const grid = h('div', { class: 'libgrid' }); const info = h('p', { class: 'muted' });
    const show = list => { grid.innerHTML = ''; list.forEach(a => grid.append(h('button', { class: 'libitem', onclick: async () => {
      UI.toast('دابەزاندن: ' + a.name + '...');
      try { const o = await downloadModel(a.id, a.name, '1k', t => UI.toast(a.name + ' — ' + t)); await o.ready; placeModel(o, true); setSelection([o]); openSheet(null); focusOn(o); UI.toast('دابەزی: ' + a.name); }
      catch (e) { console.error(e); UI.toast('هەڵە: ' + e.message); } } }, h('span', { class: 'li' }, h('img', { src: thumbUrl(a.id), loading: 'lazy' })), a.name))); info.textContent = list.length ? list.length + ' ئەنجام — دەست لە مۆدێلێک بدە بۆ دابەزاندن' : 'هیچ ئەنجامێک نەدۆزرایەوە — وشەیەکی تر تاقی بکەرەوە'; };
    const inp = h('input', { value: st.q, placeholder: 'بۆ نموونە: کورسی، چرا، گوڵدان، chair...', dir: 'auto', onkeydown: e => { if (e.key === 'Enter') go(); } });
    const go = async () => { st.q = inp.value; info.textContent = 'گەڕان...'; try { const r = await searchModels(st.q); show(r.results); } catch (e) { info.textContent = e.message; } };
    b.append(h('div', { class: 'khero' }, h('b', {}, 'گەڕان لە ئینتەرنێت'), h('small', {}, 'ئەگەر شتێک لە کتێبخانەدا نەبوو، لێرە بەدوایدا بگەڕێ. مۆدێلەکان خۆڕایی و بە ڕەنگ و ڕووکاری ڕاستەقینەن، و دوای دابەزاندن بێ ئینتەرنێتیش کار دەکەن.')));
    b.append(sec('گەڕان', h('div', { class: 'searchrow' }, inp, h('button', { class: 'btn pri', html: icon('search', 20), onclick: go })), info, grid));
    const cats = h('div', { class: 'ctabs' });
    categories().then(cs => { const KC = { furniture: 'مۆبیلیات', decorative: 'دیکۆر', props: 'کەلوپەل', nature: 'سروشت', plants: 'ڕووەک', seating: 'دانیشتن', table: 'مێز', tables: 'مێز', lighting: 'ڕووناکی', food: 'خواردن', industrial: 'پیشەسازی', electronics: 'ئەلیکترۆنی', containers: 'دەفر', tools: 'ئامێر', shelves: 'ڕەف', 'rocks & stones': 'بەرد', vehicles: 'ئۆتۆمبێل', building: 'بینا', household: 'ماڵ', kitchen: 'چێشتخانە' }; cs.slice(0, 18).forEach(c => cats.append(h('button', { class: st.cat === c ? 'on' : '', onclick: async () => { st.cat = c; [...cats.children].forEach(x => x.classList.toggle('on', x.textContent === (KC[c] || c))); show(await byCategory(c)); } }, KC[c] || c))); }).catch(e => { info.textContent = e.message + ' — ئینتەرنێت بپشکنە'; });
    b.append(sec('بەشەکان', cats));
    const mine = h('div', { class: 'libgrid' });
    listStored().then(list => { if (!list.length) mine.append(h('p', { class: 'muted' }, 'هێشتا هیچت دانەبەزاندووە')); list.forEach(m => mine.append(h('button', { class: 'libitem', onclick: async () => { const o = makeModelObject(m.ref, m.name); await o.ready; placeModel(o, true); setSelection([o]); openSheet(null); focusOn(o); } }, h('span', { class: 'li' }, m.thumb ? h('img', { src: m.thumb }) : h('span', { html: icon('download', 30) })), m.name))); }).catch(() => { });
    b.append(sec('دابەزێنراوەکانم (بێ ئینتەرنێت)', mine));
    const q = encodeURIComponent(inp.value || '');
    b.append(h('p', { class: 'muted small' }, 'Powered by Poly Haven — polyhaven.com (CC0)'));
    b.append(sec('ماڵپەڕی تر', h('p', { class: 'muted' }, 'لەم ماڵپەڕانە فایلی GLB یان OBJ دابەزێنە، پاشان لە «فایل ← هاوردەکردن» بیهێنە ناو بەرنامەکە.'),
      h('div', { class: 'grid2' }, btn('Sketchfab', () => openUrl('https://sketchfab.com/search?features=downloadable&type=models&q=' + q)), btn('Poly Pizza', () => openUrl('https://poly.pizza/search/' + q)), btn('Free3D', () => openUrl('https://free3d.com/3d-models/' + q)), btn('هاوردەکردنی فایل', async () => { const f = await pickFile('.glb,.gltf,.obj,.stl,.dxf'); if (f) doImport(f); }))));
    if (st.results) show(st.results);
  },
  decor(b) {
    const o = UI.dopt ||= { eye: 1.5, fov: 55, tilt: 0 };
    const apply = () => { const dir = V.controls.target.clone().sub(V.persp.position); dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1); dir.normalize(); const pos = V.persp.position.clone(); pos.y = o.eye; V.persp.position.copy(pos); V.controls.target.copy(pos).addScaledVector(dir, 4).setY(o.eye + Math.tan(THREE.MathUtils.degToRad(o.tilt)) * 4); V.persp.fov = o.fov; V.persp.updateProjectionMatrix(); V.controls.update(); V.dirty = true; };
    const rng = (label, key, min, max, step) => field(label, h('input', { type: 'range', min, max, step, value: o[key], oninput: e => { o[key] = +e.target.value; apply(); } }));
    b.append(h('div', { class: 'khero' }, h('b', {}, 'دیکۆری وێنە'), h('small', {}, 'وێنەی ژوور یان شوێنێک دابنێ، مۆبیلیات بخە سەری، پاشان ڕێندەر بکە بۆ وێنەیەکی واقیعی')));
    b.append(sec('١. وێنەی ژوور', h('div', { class: 'grid2' }, btn('هەڵبژاردنی وێنە', async () => { const fl = await pickFile('image/*'); if (!fl) return; const r = new FileReader(); r.onload = () => { setMatchPhoto(r.result); V.style.shadows = true; applyStyle(); V.persp.position.set(0, o.eye, 5); V.controls.target.set(0, o.eye, 0); apply(); UI.toast('وێنە دانرا'); }; r.readAsDataURL(fl); }, 'pri'), btn('لابردنی وێنە', () => setMatchPhoto(null)))));
    b.append(sec('٢. ڕێکخستنی کامێرا لەگەڵ وێنەکە', h('p', { class: 'muted' }, 'بەرزی چاو و گۆشە ڕێک بخە تا هێڵی زەوی (تۆڕ) لەگەڵ زەوی وێنەکە یەک بگرێتەوە.'), rng('بەرزی کامێرا (م)', 'eye', 0.3, 3, 0.05), rng('لاربوونەوە (°)', 'tilt', -30, 20, 1), rng('گۆشەی بینین (FOV)', 'fov', 25, 90, 1),
      field('تۆڕی زەوی', h('input', { type: 'checkbox', checked: V.grid.visible, onchange: e => { V.grid.visible = e.target.checked; V.dirty = true; } }))));
    b.append(sec('٣. مۆبیلیات و دیکۆر', h('div', { class: 'grid2' }, btn('کتێبخانەی مۆبیلیات', () => openSheet('library')), btn('گەڕان لە ئینتەرنێت', () => openSheet('online')))));
    b.append(sec('٤. وێنەی کۆتایی', h('div', { class: 'grid2' }, btn('ڕێندەر لەسەر وێنە (PNG)', () => { (UI.ropt ||= { width: 1920, ao: true, exposure: 1 }).preset = 'photo'; openSheet('render'); }, 'pri'), btn('ڕێندەری ناوەوە', () => { (UI.ropt ||= { width: 1920, ao: true, exposure: 1 }).preset = 'interior'; openSheet('render'); }))));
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
      field('دۆخی قەڵەم (قەڵەم کێشان، پەنجە کامێرا)', h('input', { type: 'checkbox', checked: !!UI.penMode, onchange: e => { UI.penMode = e.target.checked; UI.penAsked = true; localStorage.setItem('sk_pen', UI.penMode ? '1' : '0'); applyPenMode(); } })),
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
function visTop(o) { while (o.parent && o.parent !== V.world) o = o.parent; return o; }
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

function placeModel(obj, keepTool) {
  const t = V.controls.target.clone(); t.y = 0;
  if (isDyn(obj)) { // furniture stands on the floor, in a free spot
    const b = new THREE.Box3().setFromObject(obj); const sz = b.getSize(new THREE.Vector3()); const c0 = b.getCenter(new THREE.Vector3());
    const others = V.world.children.filter(o => o.userData?.kind && o.visible).map(o => new THREE.Box3().setFromObject(o)).filter(x => !x.isEmpty());
    const at = x => new THREE.Box3(new THREE.Vector3(x - sz.x / 2 + 0.01, 0.01, t.z - sz.z / 2 + 0.01), new THREE.Vector3(x + sz.x / 2 - 0.01, sz.y, t.z + sz.z / 2 - 0.01));
    let x = t.x; for (let i = 0; i < 40 && others.some(o => o.intersectsBox(at(x))); i++) x += 0.25;
    obj.position.add(new THREE.Vector3(x - c0.x, -b.min.y, t.z - c0.z)); obj.updateMatrix();
    obj.traverse(o => { if (o.userData?.kind) o.userData.tag = V.currentTag; });
    V.world.add(obj); commit(); setSelection([obj]); if (!keepTool) setTool('move'); openSheet('props'); setTimeout(() => focusOn(obj), 350); return;
  }
  { const rc = new THREE.Raycaster(new THREE.Vector3(t.x, 1e4, t.z), new THREE.Vector3(0, -1, 0)); const ms = []; V.world.traverse(o => { if (o.userData?.isFaces && o.visible) ms.push(o); }); const hh = rc.intersectObjects(ms, false)[0]; if (hh) t.y = hh.point.y; }
  const b = new THREE.Box3().setFromObject(obj); const c = b.getCenter(new THREE.Vector3());
  obj.position.add(new THREE.Vector3(t.x - c.x, t.y - b.min.y, t.z - c.z)); obj.updateMatrix();
  obj.traverse(o => { if (o.userData?.kind) o.userData.tag = V.currentTag; });
  V.world.add(obj); commit();
  if (isDyn(obj)) { setSelection([obj]); if (!keepTool) setTool('move'); openSheet('props'); return; }
  openSheet(null);
  if (!keepTool) { setSelection([obj]); setTool('move'); }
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
  if ($('#lock').classList.contains('show')) return false;
  { const r = easyBack(); if (r != null) return r; }
  if ($('#modal').classList.contains('show')) { $('#modal').classList.remove('show'); return true; }
  if (sheetOpen) { openSheet(null); return true; }
  if ($('#viewsMenu').classList.contains('show')) { $('#viewsMenu').classList.remove('show'); return true; }
  if (T.name !== 'select') { setTool('select'); return true; }
  return false;
};


// ---------- radial (round) quick menu around a tapped piece of furniture ----------
const RI = {
  drawer: 'M4 4h16v16H4zM4 9.5h16M4 15h16M10 6.7h4M10 12.2h4M10 17.6h4', door: 'M5 3h14v18H5zM16 11v2', doorL: 'M6 3h12v18H6zM8 10v4', doorR: 'M6 3h12v18H6zM16 10v4', door2: 'M4 3h16v18H4zM12 3v18M10 10v4M14 10v4',
  shelf: 'M4 3v18M20 3v18M4 9h16M4 15h16', rail: 'M4 3v18M20 3v18M4 7h16M12 7v3M8 14l4-4 4 4', flap: 'M4 11h16v9H4zM4 11l4-7h8l4 7', panel: 'M5 3h14v18H5zM8 6h8v12H8z',
  splitH: 'M4 4h16v16H4zM12 4v16', splitV: 'M4 4h16v16H4zM4 12h16', top: 'M5 13h14v8H5zM7 3h10v7H7zM12 10v3', side: 'M2 8h9v12H2zM13 8h9v12h-9z', empty: 'M4 4h16v16H4z',
  open: 'M4 3h10v18H4zM14 6l6-2v16l-6-2', ruler: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3', copy: 'M8 8h12v12H8zM4 16V4h12', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', more: 'M5 12h.01M12 12h.01M19 12h.01',
  rot: 'M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5', joint: 'M5 19L19 5M14 5h5v5', paint: 'M3 12l7-7 7 7-7 7zM10 5V2',
};
let RAD = null;
function closeRadial() { if (RAD) { RAD.remove(); RAD = null; clearZoneHL(); } }
UI.radialClose = closeRadial;
UI.radial = (obj, x, y, hit) => {
  closeRadial();
  if (!(isDyn(obj) || hasJoint(obj))) return;
  const box = isBox(obj); const p = obj.userData.dyn?.p; const zi = box && hit ? zoneAt(obj, hit.point) : 0;
  const done = (msg) => { commit(); if (msg) UI.toast(msg); if (box && RAD) highlightZone(obj, Math.min(zi, zones(p).length - 1), makeLabel); refreshSelectionBar(); };
  const ins = (kind, extra = {}) => () => { p.zones[zi] = { ...newInsert(kind), ...extra }; Object.keys(p.os || {}).forEach(k => { if (k.startsWith('z' + zi)) delete p.os[k]; }); regen(obj); done((INSERTS.find(x => x[0] === kind) || [, ''])[1] + ' زیاد کرا'); };
  const split = dir => () => {
    const n = zones(p).length;
    if (n > 1 && (p.dir || 'v') !== dir) { UI.toast('ئەم کابینەیە پێشتر بە ئاڕاستەیەکی تر دابەش کراوە'); return; }
    p.dir = dir; const r = (p.split || '1').split(':').filter(Boolean); if (n === 1) { p.split = '1:1'; } else p.split = r.concat('1').join(':');
    p.zones.splice(zi + 1, 0, { kind: 'empty' }); p.os = {}; regen(obj); done('دابەش کرا');
  };
  const place = mode => () => { const nb = makeBox('b_empty', { carcass: p.carcass, front: p.front, handle: p.handle, door: p.door }); stackPos(obj, nb, mode); nb.traverse(o => { if (o.userData?.kind) o.userData.tag = V.currentTag; }); V.world.add(nb); commit(); setSelection([nb]); closeRadial(); UI.toast('کابینەی نوێ — دەستی لێبدە بۆ ناوەڕۆک'); };
  const common = [
    ['پێوانە', RI.ruler, () => { closeRadial(); openSheet('props'); }],
    (hasMov(obj) || (p && 'open' in p) || hasJoint(obj)) ? ['کردنەوە', RI.open, () => { if (hasJoint(obj)) toggleJoint(obj, () => commit()); else if (hasMov(obj)) toggleMov(obj, null, () => commit()); else interact(obj, () => commit()); }] : null,
    ['دووبارە', RI.copy, () => { const c = deser(serObject(obj)); const sz = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()); const u = new THREE.Vector3(Math.cos(obj.rotation.y), 0, -Math.sin(obj.rotation.y)); c.position.addScaledVector(u, box ? p.w : sz.x + 0.05); c.updateMatrix(); V.world.add(c); if (isDyn(c)) regen(c); setSelection([c]); commit(); closeRadial(); }],
    ['سووڕاندن', RI.rot, () => { obj.rotation.y += Math.PI / 2; obj.updateMatrix(); commit(); }],
    ['سڕینەوە', RI.trash, () => { V.world.remove(obj); setSelection([]); commit(); closeRadial(); }],
  ].filter(Boolean);
  let inner = [], outer = common;
  if (box) {
    inner = [['چەکمەجە', RI.drawer, ins('drawers', { ratio: '1:1:1' })], ['دەرگا', RI.door2, ins('doors', { n: 0 })], ['چەپ', RI.doorL, ins('doors', { n: 1, hinge: 'left' })], ['ڕاست', RI.doorR, ins('doors', { n: 1, hinge: 'right' })],
      ['ڕەف', RI.shelf, ins('shelves', { n: 2 })], ['جل', RI.rail, ins('rail')], ['فلاپ', RI.flap, ins('flap')], ['پانێڵ', RI.panel, ins('panel')], ['بەتاڵ', RI.empty, ins('empty')]];
    outer = [['دابەش ‖', RI.splitH, split('h')], ['دابەش ☰', RI.splitV, split('v')], ['لەسەری', RI.top, place('top')], ['تەنیشتی', RI.side, place('side')],
      ['زیاتر', RI.more, () => { UI.space = { g: obj, zi }; UI.spaceDraft = null; closeRadial(); openSheet('space'); }], ...common];
  } else if (hasJoint(obj) && !isDyn(obj)) outer = [...common, ['جومگە', RI.joint, () => { closeRadial(); openSheet('joint'); }]];
  const R1 = inner.length ? 84 : 0, R2 = inner.length ? 150 : 100; const bs = 54;
  const vw = innerWidth, vh = innerHeight; const sc = Math.min(1, (Math.min(vw, vh) - 70) / (2 * R2 + bs)); const ext = (R2 + bs / 2) * sc;
  const cx = Math.min(Math.max(x, ext + 4), vw - ext - 4), cy = Math.min(Math.max(y, ext + 56), vh - ext - 4);
  RAD = h('div', { id: 'radial', style: `left:${cx}px;top:${cy}px;transform:scale(${sc.toFixed(3)})` });
  RAD.append(h('div', { class: 'rring', style: `width:${2 * R2 + bs + 8}px;height:${2 * R2 + bs + 8}px` }));
  const mk = (list, R, cls) => list.forEach(([label, path, fn], i) => {
    const a = -Math.PI / 2 + (i / list.length) * Math.PI * 2;
    const b = h('button', { class: 'rbtn ' + cls, style: `left:${Math.cos(a) * R}px;top:${Math.sin(a) * R}px;animation-delay:${i * 18}ms`, onclick: e => { e.stopPropagation(); fn(); } },
      h('span', { html: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>` }), h('small', {}, label));
    RAD.append(b);
  });
  mk(inner, R1, 'ri'); mk(outer, R2, 'ro');
  RAD.append(h('button', { class: 'rbtn rc', onclick: closeRadial }, h('span', { html: icon('close', 22) })));
  document.body.append(RAD);
  if (box) highlightZone(obj, zi, makeLabel);
};

// ---------- PRO licence ----------
function requestCode() {
  const bot = LIC.cfg.bot; const dev = deviceId();
  if (bot) openUrl('https://t.me/' + bot.replace('@', '') + '?start=dev_' + dev); else openUrl('https://t.me/professorkurdish');
}
function updatePro() {
  const b = $('#btnPro'); const st = LIC.state;
  if ($('#home').classList.contains('show') && !!$('#home .hpro') !== (st === 'active')) showHome(true);
  if (st === 'off') { b.style.display = 'none'; return; }
  b.style.display = 'flex';
  if (st === 'active') { const l = daysLeft(LIC.data); b.className = 'probadge' + (l <= 3 ? ' warn' : ''); b.textContent = l === Infinity ? 'PRO ♾' : 'PRO · ' + l + 'ڕ'; }
  else { b.className = 'probadge warn'; b.textContent = 'PRO ✕'; }
  b.onclick = () => openSheet('license');
}
function showLock(voluntary = false) {
  const L = $('#lock'); L.innerHTML = ''; L.classList.add('show');
  const dev = deviceId(); const d = LIC.data; const expired = LIC.state === 'expired' || LIC.state === 'revoked';
  const inp = h('input', { class: 'lcode', placeholder: 'SK-XXXX-XXXX-XXXX', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const err = h('div', { class: 'lerr' });
  const go = async () => {
    err.textContent = ''; b1.disabled = true; b1.textContent = 'چالاک دەکرێت...';
    try { const r = await activate(inp.value); L.classList.remove('show'); updatePro(); UI.toast('🎉 PRO چالاک کرا — ' + PLAN_NAMES[r.plan] + (r.exp ? ' — ' + daysLeft(r) + ' ڕۆژ' : ' — هەمیشەیی')); if (sheetOpen === 'license') renderSheet(); }
    catch (e) { err.textContent = e.message; }
    b1.disabled = false; b1.textContent = 'چالاککردن';
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  inp.addEventListener('input', () => { const v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); let out = v; if (v.startsWith('SK')) { const r = v.slice(2, 14); out = 'SK' + (r ? '-' + r.match(/.{1,4}/g).join('-') : ''); } if (out !== inp.value) inp.value = out; });
  const b1 = h('button', { class: 'lbtn pri', onclick: go }, 'چالاککردن');
  const copyDev = () => { try { if (window.Android?.copy) window.Android.copy(dev); else navigator.clipboard?.writeText(dev); } catch (e) { } UI.toast('ناسنامەی ئامێر کۆپی کرا'); };
  L.append(h('div', { class: 'lbox' },
    h('div', { class: 'llogo' }, h('div', { class: 'lic', html: icon('star', 40) }), h('b', {}, 'Skechup PRO'), h('small', {}, 'گەشتیار یوسف و تیمی پرۆفیسۆر')),
    expired ? h('div', { class: 'lexp' }, LIC.state === 'revoked' ? '⛔ پلانەکەت هەڵوەشێنرایەوە' : '⏰ پلانەکەت بەسەرچووە، تکایە نوێی بکەرەوە', d ? h('div', { style: 'font-weight:400;font-size:13px' }, 'پلانی پێشوو: ' + PLAN_NAMES[d.plan] + (d.exp ? ' — بەسەرچوو لە ' + new Date(d.exp).toLocaleDateString('en-GB') : '')) : null) : null,
    h('div', { class: 'lcard' }, h('h4', {}, 'کۆدی چالاککردن بنووسە'), inp, b1, err),
    h('div', { class: 'lcard' }, h('h4', {}, 'کۆدت نییە؟'), h('p', { style: 'margin:0 0 8px;color:#b8c6d6;font-size:13px' }, 'لە تێلێگرامەوە داوای بکە — ناسنامەی ئامێرەکەت خۆکار دەنێردرێت.'),
      h('div', { class: 'lplans' }, ...Object.keys(PLAN_NAMES).map(k => h('div', {}, h('span', {}, PLAN_ICONS[k]), PLAN_NAMES[k]))),
      h('button', { class: 'lbtn tg', onclick: requestCode }, '✈️ داواکردنی کۆد لە تێلێگرام')),
    h('div', { class: 'lcard' }, h('h4', {}, 'ناسنامەی ئامێرەکەت'), h('div', { class: 'ldev' }, h('span', {}, dev), h('button', { onclick: copyDev }, 'کۆپی'))),
    voluntary && LIC.state === 'active' ? h('button', { class: 'lbtn ghost', onclick: () => L.classList.remove('show') }, 'گەڕانەوە') : null));
}
let restoring = false;
async function licenseGate() {
  // decide with the cached config first so the app never flashes open, then refresh in the background
  try { const c = localStorage.getItem('sk_lcfg'); if (c) { const j = JSON.parse(c); if (j.server) LIC.cfg.server = j.server; if (j.bot) LIC.cfg.bot = j.bot; } } catch (e) { }
  const evaluate = async () => {
    if (!LIC.cfg.server) { LIC.state = 'off'; updatePro(); $('#lock').classList.remove('show'); return; }
    LIC.data = await readLicence(); LIC.state = status(LIC.data);
    if (LIC.state !== 'active' && !restoring) {
      restoring = true; updatePro(); showLock();
      const r = await restore(); restoring = false;
      if (r && LIC.state === 'active') { $('#lock').classList.remove('show'); UI.toast('✅ پلانی PRO گەڕایەوە — ' + PLAN_NAMES[r.plan]); }
    }
    updatePro();
    if (LIC.state !== 'active') showLock(); else { $('#lock').classList.remove('show'); const l = daysLeft(LIC.data); if (l <= 3 && l !== Infinity) setTimeout(() => UI.toast('⚠️ پلانەکەت ' + l + ' ڕۆژی ماوە — تکایە نوێی بکەرەوە'), 2500); }
  };
  await evaluate();
  await loadConfig(); await evaluate();
  if (LIC.state === 'active') { await recheck(); if (LIC.state !== 'active') showLock(); updatePro(); }
  setInterval(() => { if (!LIC.cfg.server || !LIC.data) return; const s0 = LIC.state; LIC.state = status(LIC.data); updatePro(); if (s0 === 'active' && LIC.state !== 'active') showLock(); }, 60000);
}
window.SKLIC = { LIC, showLock, licenseGate };

// ---------- start ----------
loadAll();
try {
  const auto = localStorage.getItem('sk_autosave');
  if (auto) deserialize(JSON.parse(auto)); else { resetUndo(); }
} catch (e) { console.error(e); resetUndo(); }
$('#title').textContent = DOC.name;
applyStyle(); applyTags(); rebuildAnnotations(); refreshSelectionBar(); UI.refresh();
buildDrawer(); renderPalette(); showHome(true);
initEasy({ hideHome: () => { showHome(false); openSheet(null); closeRadial(); }, h, icon, setTool, commit: () => commit(), setSelection, openUrl, UI, toast: t => UI.toast(t),
  goPro: sheet => { document.getElementById('ez')?.classList.remove('show'); if (sheet) openSheet(sheet); },
  openTool: k => { document.getElementById('ez')?.classList.remove('show'); if (!V.world.children.some(c => c.userData?.kind)) { DOC.name = 'پڕۆژەی نوێ'; $('#title').textContent = DOC.name; } setTool('select'); openSheet(k); },
  newFree: () => loadTemplate('empty'), loadTemplate, TEMPLATES, TEMPLATE_CATS,
  hasWork: () => V.world.children.some(c => c.userData?.kind), workName: () => DOC.name,
  saves: () => getSaves(), openSave: key => { document.getElementById('ez')?.classList.remove('show'); openNamed(key); },
  importFile: async () => { const f = await pickFile('.skj,.json,.obj,.glb,.gltf,.stl,.dxf'); if (f) { document.getElementById('ez')?.classList.remove('show'); doImport(f); } },
  lic: () => ({ state: LIC.state, plan: LIC.data ? PLAN_NAMES[LIC.data.plan] : '', days: LIC.data ? daysLeft(LIC.data) : 0 }),
});
showEasyHome('home');
V.renderer.domElement.addEventListener('pointerdown', () => closeRadial());
licenseGate();
if (localStorage.getItem('sk_pen') != null) { UI.penAsked = true; UI.penMode = localStorage.getItem('sk_pen') === '1'; applyPenMode(); }
setTimeout(() => $('#splash')?.remove(), 300);
window.SKAPP = { JOINTS: { setJoint, toggleJoint, allJoints }, WORKSHOP: { estimate, cutDiagramPages, quotePages }, BOXES: { regen, makeBox, BOX_PRESETS, allBoxes, toggleMov, boxesCSV, boxesCutList, stackPos, zones }, ONLINE, planToHouse, kitchen: { makeCabinet, generateKitchen, kitchenSheets, cutList, MODULES, clearKitchen, allCabs }, LIBRARY, placeModel, V, DOC, setTool, getTools, commit, undo, openSheet, zoomExtents, setView, setSelection, loadTemplate, showHome, clearWorld };
import('./features.js').then(m => { window.SKAPP.GEO = m.GEO; });
