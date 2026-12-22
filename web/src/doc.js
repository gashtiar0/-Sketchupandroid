// Document state: serialization, undo, tags, units, dimensions, texts
import * as THREE from 'three';
import { V, makeSolidObject, makeLabel, applyStyle, refreshSelectionLook } from './viewer.js';
import { Solid } from './model.js';
import { customMaterials } from './materials.js';
import { serSculpt, deserSculpt } from './sculpt.js';
import { makeModelObject } from './online.js';

export const DOC = {
  name: 'پڕۆژەی نوێ',
  tags: [{ name: 'بێ تاگ', visible: true }],
  scenes: [],
  settings: { unit: 'm', precision: 2, grid: 0.1, snap: true, segments: 24, angleSnap: 15 },
  components: {}, // name -> serialized group
  dims: [], texts: [],
};
V.currentTag = 'بێ تاگ';

// ---------- units ----------
const UNITS = { m: [1, 'm'], cm: [100, 'cm'], mm: [1000, 'mm'], in: [39.3701, '"'], ft: [3.28084, "'"] };
export const UNIT_NAMES = { m: 'مەتر', cm: 'سانتیمەتر', mm: 'میلیمەتر', in: 'ئینج', ft: 'پێ' };
export function fmt(m) {
  const [k, s] = UNITS[DOC.settings.unit];
  const p = DOC.settings.unit === 'mm' ? 0 : DOC.settings.unit === 'cm' ? 1 : DOC.settings.precision;
  return (m * k).toFixed(p) + ' ' + s;
}
export function fmtArea(a) {
  const u = DOC.settings.unit; const [k, s] = UNITS[u];
  return (a * k * k).toFixed(2) + ' ' + (s === '"' ? 'in' : s === "'" ? 'ft' : s) + '²';
}
export function normDigits(str) {
  return String(str).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/،/g, ',').replace(/٫/g, '.');
}
// parse a length in current units (or with explicit unit suffix) -> meters
export function parseLen(str) {
  str = normDigits(str).trim().toLowerCase();
  const m = str.match(/^(-?[\d.]+)\s*(mm|cm|m|in|"|ft|')?$/);
  if (!m) return NaN;
  let v = parseFloat(m[1]); let u = m[2] || DOC.settings.unit;
  if (u === '"') u = 'in'; if (u === "'") u = 'ft';
  return v / UNITS[u][0];
}

// ---------- serialization ----------
function ser(o) {
  o.updateMatrix();
  const u = o.userData;
  const j = { k: u.kind, n: u.name || '', t: u.tag, mx: o.matrix.toArray().map(x => Math.round(x * 1e6) / 1e6) };
  const vis = u._wasVisible !== undefined ? u._wasVisible : o.visible;
  if (!vis) j.hid = 1;
  if (u.kroom) j.kr = 1;
  if (u.joint) j.jt = u.joint;
  if (u.kind === 'solid') j.s = u.solid.toJSON();
  else if (u.kind === 'sculpt') j.sc = serSculpt(o);
  else if (u.kind === 'model') j.ref = u.ref;
  else { j.c = o.children.filter(c => c.userData?.kind).map(ser); if (u.comp) j.comp = u.comp; if (u.dyn) j.dyn = u.dyn; if (u.pivot) j.pv = 1; }
  return j;
}
export function deser(j) {
  let o;
  if (j.k === 'solid') o = makeSolidObject(Solid.fromJSON(j.s), j.n);
  else if (j.k === 'sculpt') o = deserSculpt(j.sc, j.n);
  else if (j.k === 'model') o = makeModelObject(j.ref, j.n);
  else { o = new THREE.Group(); o.userData = { kind: 'group', name: j.n, comp: j.comp }; if (j.dyn) o.userData.dyn = JSON.parse(JSON.stringify(j.dyn)); if (j.pv) o.userData.pivot = true; (j.c || []).forEach(c => o.add(deser(c))); }
  o.userData.tag = j.t || 'بێ تاگ';
  o.matrix.fromArray(j.mx); o.matrix.decompose(o.position, o.quaternion, o.scale);
  if (j.hid) o.visible = false;
  if (j.jt) o.userData.joint = JSON.parse(JSON.stringify(j.jt));
  if (j.kr) o.userData.kroom = true;
  return o;
}
export const serObject = ser;
export function serialize() {
  return {
    app: 'Skechup', version: 1, name: DOC.name,
    objects: V.world.children.filter(c => c.userData?.kind).map(ser),
    tags: DOC.tags, scenes: DOC.scenes, settings: DOC.settings, components: DOC.components,
    dims: DOC.dims, texts: DOC.texts, materials: customMaterials, kitchen: DOC.kitchen || null,
    style: V.style, shadow: V.shadow,
  };
}
export function deserialize(j, keepUndo = false) {
  clearWorld();
  DOC.name = j.name || DOC.name;
  DOC.tags = j.tags?.length ? j.tags : [{ name: 'بێ تاگ', visible: true }];
  DOC.scenes = j.scenes || [];
  Object.assign(DOC.settings, j.settings || {});
  DOC.components = j.components || {};
  DOC.dims = j.dims || []; DOC.texts = j.texts || []; DOC.kitchen = j.kitchen || null;
  if (j.materials) { customMaterials.length = 0; customMaterials.push(...j.materials); }
  if (j.style) Object.assign(V.style, j.style);
  if (j.shadow) Object.assign(V.shadow, j.shadow);
  (j.objects || []).forEach(o => V.world.add(deser(o)));
  applyTags(); rebuildAnnotations(); applyStyle();
  if (!keepUndo) { undoStack.length = 0; redoStack.length = 0; undoStack.push(JSON.stringify(serialize())); }
  V.dirty = true;
}
export function clearWorld() {
  V.selection.clear();
  V.world.children.slice().forEach(c => { V.world.remove(c); c.traverse(x => x.geometry?.dispose()); });
}

// ---------- undo ----------
const undoStack = [], redoStack = [];
export let onChange = () => { };
export function setOnChange(f) { onChange = f; }
export function commit() {
  undoStack.push(JSON.stringify(serialize()));
  if (undoStack.length > 40) undoStack.shift();
  redoStack.length = 0;
  autosave();
  onChange();
}
export function undo() {
  if (undoStack.length < 2) return false;
  redoStack.push(undoStack.pop());
  deserialize(JSON.parse(undoStack[undoStack.length - 1]), true);
  autosave(); onChange(); return true;
}
export function redo() {
  if (!redoStack.length) return false;
  const s = redoStack.pop(); undoStack.push(s);
  deserialize(JSON.parse(s), true); autosave(); onChange(); return true;
}
export function resetUndo() { undoStack.length = 0; redoStack.length = 0; undoStack.push(JSON.stringify(serialize())); }

let saveT = null;
export function autosave() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem('sk_autosave', JSON.stringify(serialize())); } catch (e) { } }, 400);
}

// ---------- tags ----------
export function applyTags() {
  const vis = Object.fromEntries(DOC.tags.map(t => [t.name, t.visible]));
  V.world.traverse(o => { if (o.userData?.kind) o.userData.tagHidden = vis[o.userData.tag] === false; });
  V.world.traverse(o => {
    if (!o.userData?.kind) return;
    if (o.userData.tagHidden) { o.userData._wasVisible ??= o.visible; o.visible = false; }
    else if (o.userData._wasVisible !== undefined) { o.visible = o.userData._wasVisible; delete o.userData._wasVisible; }
  });
  V.dirty = true;
}

// ---------- annotations (dimensions + text) ----------
let annGroup = null;
export function rebuildAnnotations() {
  if (annGroup) { annGroup.traverse(o => { if (o.element) o.element.remove(); o.geometry?.dispose(); }); V.scene.remove(annGroup); }
  annGroup = new THREE.Group(); V.scene.add(annGroup);
  const lm = new THREE.LineBasicMaterial({ color: 0x0d47a1 });
  DOC.dims.forEach((d, i) => {
    const a = new THREE.Vector3(...d.a), b = new THREE.Vector3(...d.b), off = new THREE.Vector3(...d.off);
    const a2 = a.clone().add(off), b2 = b.clone().add(off);
    const g = new THREE.BufferGeometry().setFromPoints([a, a2, b, b2, a2, b2]);
    const l = new THREE.LineSegments(g, lm); annGroup.add(l);
    // ticks
    const lab = makeLabel(fmt(a.distanceTo(b)), 'lbl dim'); lab.position.copy(a2).add(b2).multiplyScalar(0.5);
    lab.userData.dimIndex = i; annGroup.add(lab);
  });
  DOC.texts.forEach((t, i) => {
    const lab = makeLabel(t.text, 'lbl note'); lab.position.set(...t.p); lab.userData.textIndex = i; annGroup.add(lab);
  });
  V.dirty = true;
}
export function selectedArray() { return [...V.selection]; }
export function setSelection(objs) { V.selection.clear(); objs.forEach(o => V.selection.add(o)); refreshSelectionLook(); onChange(); }
