// Extension (plugin) system: JavaScript extensions with a small API
import * as THREE from 'three';
import * as M from './model.js';
import { V, makeSolidObject, rebuild } from './viewer.js';
import { DOC, commit, parseLen, fmt, deser, serObject } from './doc.js';
import { UI } from './tools.js';

export const commands = []; // {ext, name, run}
let current = null;
export const SK = {
  THREE, model: M, V, DOC, fmt, parseLen,
  addCommand(name, run) { commands.push({ ext: current, name, run }); },
  addSolid(solid, name = '') { const o = makeSolidObject(solid, name); V.world.add(o); return o; },
  group(objs, name = 'گروپ') { const g = new THREE.Group(); g.userData = { kind: 'group', name, tag: V.currentTag }; objs.forEach(o => g.add(o)); V.world.add(g); return g; },
  rebuild, commit,
  duplicate(o) { const c = deser(serObject(o)); V.world.add(c); return c; },
  selection: () => [...V.selection],
  toast: t => UI.toast(t),
  ask: (q, d) => UI.prompt(q, d),
  askNumber: async (q, d) => { const r = await UI.prompt(q, String(d)); if (r == null) return null; const v = parseLen(r); return isNaN(v) ? parseFloat(r) : v; },
  target: () => V.controls.target.clone().setY(0),
};
window.SK = SK;

const BUILTIN = [
  { id: 'stairs', name: 'دروستکەری پلیکانە', builtin: true, code: `
SK.addCommand('پلیکانە دروست بکە', async () => {
  const H = await SK.askNumber('بەرزی گشتی (م):', 3); if (!H) return;
  const W = await SK.askNumber('پانی (م):', 1.2); if (!W) return;
  const n = Math.max(2, Math.round(H / 0.17)); const rise = H / n, run = 0.28;
  const s = new SK.model.Solid(); const pts = [[0,0]];
  for (let i=0;i<n;i++){ pts.push([i*run,(i+1)*rise]); pts.push([(i+1)*run,(i+1)*rise]); }
  pts.push([n*run,0]);
  const ids = SK.model.addPolygon(s, pts.map(([x,y])=>new SK.THREE.Vector3(x,y,0)), new SK.THREE.Vector3(0,0,1));
  SK.model.pushPull(s, ids[0], W); s.faces.forEach(f=>f.m='concrete');
  const o = SK.addSolid(s, 'پلیکانە'); o.position.copy(SK.target()); o.updateMatrix(); SK.commit(); SK.toast(n + ' پلە دروست کرا');
});` },
  { id: 'walls', name: 'دیوار لە هێڵەکانەوە', builtin: true, code: `
SK.addCommand('دیوار لە هێڵی هەڵبژێردراو', async () => {
  const sel = SK.selection().filter(o => o.userData.solid && o.userData.solid.lines.length);
  if (!sel.length) { SK.toast('یەکەم هێڵێک بکێشە و هەڵیبژێرە'); return; }
  const H = await SK.askNumber('بەرزی دیوار (م):', 3); if (!H) return;
  const T = await SK.askNumber('ئەستووری دیوار (م):', 0.2); if (!T) return;
  for (const o of sel) {
    const s = o.userData.solid;
    for (const [a,b] of s.lines) {
      const p = s.verts[a].clone().applyMatrix4(o.matrixWorld), q = s.verts[b].clone().applyMatrix4(o.matrixWorld);
      const d = q.clone().sub(p); d.y = 0; const L = d.length(); if (L < 1e-6) continue; d.normalize();
      const nrm = new SK.THREE.Vector3(-d.z, 0, d.x).multiplyScalar(T/2);
      const pts = [p.clone().add(nrm), q.clone().add(nrm), q.clone().sub(nrm), p.clone().sub(nrm)].map(v => v.setY(p.y));
      const w = new SK.model.Solid(); const ids = SK.model.addPolygon(w, pts, new SK.THREE.Vector3(0,1,0));
      SK.model.pushPull(w, ids[0], H); w.faces.forEach(f=>f.m='plaster'); SK.addSolid(w, 'دیوار');
    }
    SK.V.world.remove(o);
  }
  SK.commit(); SK.toast('دیوارەکان دروست کران');
});` },
  { id: 'roof', name: 'سەربان بۆ هەڵبژێردراو', builtin: true, code: `
SK.addCommand('سەربانی دوو لا لەسەر هەڵبژێردراو', async () => {
  const sel = SK.selection(); if (!sel.length) { SK.toast('شتێک هەڵبژێرە'); return; }
  const box = new SK.THREE.Box3(); sel.forEach(o => box.expandByObject(o));
  const h = await SK.askNumber('بەرزی سەربان (م):', 1.5); if (!h) return;
  const ov = 0.3; const x0 = box.min.x-ov, x1 = box.max.x+ov, z0 = box.min.z-ov, z1 = box.max.z+ov, y = box.max.y;
  const s = new SK.model.Solid(); const V3 = SK.THREE.Vector3;
  const ids = SK.model.addPolygon(s, [new V3(x0,y,z1), new V3(x1,y,z1), new V3((x0+x1)/2,y+h,z1)], new V3(0,0,1));
  SK.model.pushPull(s, ids[0], -(z1-z0)); s.faces.forEach(f=>f.m='roof'); SK.addSolid(s, 'سەربان'); SK.commit();
});` },
  { id: 'grid', name: 'کۆپی خانەیی (Array)', builtin: true, code: `
SK.addCommand('کۆپی بە شێوەی خانە', async () => {
  const sel = SK.selection(); if (!sel.length) { SK.toast('شتێک هەڵبژێرە'); return; }
  const r = await SK.ask('ڕیز × ستوون (نموونە 3x4):', '3x3'); if (!r) return;
  const [nx, nz] = r.split(/[x×*, ]+/).map(Number);
  const box = new SK.THREE.Box3(); sel.forEach(o => box.expandByObject(o)); const sz = box.getSize(new SK.THREE.Vector3());
  const gap = await SK.askNumber('بۆشایی نێوانیان (م):', 0.5); if (gap == null) return;
  for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) { if (!i && !j) continue;
    sel.forEach(o => { const c = SK.duplicate(o); c.position.x += i*(sz.x+gap); c.position.z += j*(sz.z+gap); c.updateMatrix(); }); }
  SK.commit();
});` },
  { id: 'scatter', name: 'بڵاوکردنەوەی درەخت', builtin: true, code: `
SK.addCommand('درەخت بە هەڕەمەکی بڵاو بکەرەوە', async () => {
  const n = await SK.askNumber('ژمارەی درەخت:', 10); if (!n) return;
  const R = await SK.askNumber('نیوەتیرەی ناوچە (م):', 15); if (!R) return;
  const t = SK.target(); const M = SK.model;
  for (let i=0;i<n;i++) { const a = Math.random()*Math.PI*2, r = Math.sqrt(Math.random())*R, sc = 0.7+Math.random()*0.6;
    const x = t.x+Math.cos(a)*r, z = t.z+Math.sin(a)*r;
    const tr = M.cylSolid(0.15*sc, 2.2*sc, 8, x, 0, z); tr.faces.forEach(f=>f.m='darkwood');
    const cr = M.sphereSolid(1.3*sc, 10, x, 3.2*sc, z); cr.faces.forEach(f=>f.m='leaf');
    SK.group([require_obj(tr), require_obj(cr)], 'درەخت'); }
  function require_obj(s){ const o = SK.addSolid(s); SK.V.world.remove(o); return o; }
  SK.commit();
});` },
];

function loadStore() { try { return JSON.parse(localStorage.getItem('sk_ext') || '[]'); } catch (e) { return []; } }
function saveStore(list) { try { localStorage.setItem('sk_ext', JSON.stringify(list)); } catch (e) { } }
export function listExtensions() {
  const store = loadStore();
  const state = JSON.parse(localStorage.getItem('sk_ext_state') || '{}');
  return [...BUILTIN, ...store].map(e => ({ ...e, enabled: state[e.id] !== false }));
}
export function setEnabled(id, on) { const st = JSON.parse(localStorage.getItem('sk_ext_state') || '{}'); st[id] = on; localStorage.setItem('sk_ext_state', JSON.stringify(st)); loadAll(); }
export function installExtension(name, code) {
  const list = loadStore(); const id = 'u' + Date.now(); list.push({ id, name, code }); saveStore(list); loadAll(); return id;
}
export function removeExtension(id) { saveStore(loadStore().filter(e => e.id !== id)); loadAll(); }
export function loadAll() {
  commands.length = 0;
  for (const e of listExtensions()) {
    if (!e.enabled) continue;
    current = e.name;
    try { new Function('SK', e.code)(SK); } catch (err) { console.error(err); UI.toast('هەڵە لە پێوەکراوی ' + e.name); }
  }
  current = null;
}
