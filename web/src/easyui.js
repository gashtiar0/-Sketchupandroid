// Easy designer UI (DECORA-style): category home, my designs, contact, and a simple step-by-step configurator
import * as THREE from 'three';
import { V } from './viewer.js';
import { CATS, DEFAULTS, READY, SECTION_TYPES, INNER, DOORSTYLES, EZ, buildEasy, clearEasy, showInside, easyBounds } from './easy.js';
import { allCabs, modByKind } from './kitchen.js';
import { regen } from './dynamic.js';
import { toggleMov, hasMov } from './boxes.js';
import { estimate, getPrices, money, quotePages, cutDiagramPages, quoteCSV } from './workshop.js';
import { sheetsToPDF } from './layout.js';
import { saveFile } from './io.js';
import { realisticRender, turntable } from './render.js';
import { matById, swatchStyle } from './materials.js';
import { DOC } from './doc.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
let ENV = null, SAVEDENV = null;
function niceLight(on) {
  if (on) { if (SAVEDENV) return; ENV ||= new THREE.PMREMGenerator(V.renderer).fromScene(new RoomEnvironment(), 0.04).texture; SAVEDENV = { env: V.scene.environment, ei: V.scene.environmentIntensity, tm: V.renderer.toneMapping, ex: V.renderer.toneMappingExposure, grid: V.grid.visible, axes: V.axes.visible }; V.scene.environment = ENV; V.scene.environmentIntensity = 0.55; V.renderer.toneMapping = THREE.ACESFilmicToneMapping; V.renderer.toneMappingExposure = 1.05; V.grid.visible = false; V.axes.visible = false; }
  else if (SAVEDENV) { V.scene.environment = SAVEDENV.env; V.scene.environmentIntensity = SAVEDENV.ei; V.renderer.toneMapping = SAVEDENV.tm; V.renderer.toneMappingExposure = SAVEDENV.ex; V.grid.visible = SAVEDENV.grid; V.axes.visible = SAVEDENV.axes; SAVEDENV = null; }
  V.dirty = true;
}

let X = null; // helpers from main: { h, icon, setTool, toast, commit, goPro, undoWorld }
const $ = s => document.querySelector(s);
const SV = (d, s = 22, sw = 1.8) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const TAB = {
  ready: ['ئامادە', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'], size: ['پێوانە', 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4'],
  doors: ['دەرگاکان', 'M5 3h14v18H5zM12 3v18M10 11v2M14 11v2'], inner: ['ناوەوە', 'M4 3h16v18H4zM4 9h16M12 9v12M4 15h8'], colors: ['ڕەنگەکان', 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5S13 18 13 17s.8-1.5 2-1.5h2a4 4 0 0 0 4-4C21 6.8 17 3 12 3zM7.5 11h.01M10 7h.01M15 7h.01'],
  uppers: ['سەرەوە', 'M3 4h18v6H3zM3 14h18v6H3zM8 7h8'], appl: ['ئامێرەکان', 'M6 3h12v18H6zM6 9h12M9 6h.01M9 13v4'], bed: ['جێگا', 'M3 18v-6h18v6M3 12V7h8v5M3 18v2M21 18v2'],
  furn: ['کەلوپەل', 'M4 10h16v8H4zM6 18v2M18 18v2M7 10V6h10v4'],
};
const CAT_ICON = { kitchen: 'M3 10h18v10H3zM3 14h18M7 6h10M12 10v10', wardrobe: 'M5 3h14v18H5zM12 3v18M10 11v2M14 11v2', bedroom: TAB.bed[1], kids: 'M3 18v-6h18v6M3 12V8h6v4M15 5l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2L12 7.3l2-.3z', entrance: 'M6 21V3h12v18M3 21h18M15 12h.01', tv: 'M3 5h18v11H3zM8 20h8M12 16v4', office: 'M3 10h18M5 10v10M19 10v10M8 6h8v4H8z', library: 'M4 3h4v18H4zM10 3h4v18h-4zM16 5l4 1-3 15-4-1z' };
const COLORS = ['white', 'cream', 'beige', 'taupe', 'sage', 'gray', 'navy', 'olive', 'oak', 'walnut', 'black', 'gwhite', 'gcream', 'ggray', 'gblack', 'pink', 'blue'];
const BODY = ['white', 'cream', 'gray', 'oak', 'walnut', 'black'];
const TOPS = ['marble', 'granite', 'white', 'concrete', 'oak'];
const TOOLS = [
  ['free', 'دیزاینی ئازاد', 'M12 2l9 5v10l-9 5-9-5V7zM12 22V12M3 7l9 5 9-5', () => { document.getElementById('ez').classList.remove('show'); X.newFree(); }],
  ['cabbuild', 'کابینەساز', 'M4 4h16v16H4zM4 10h16M4 15h16M10 7h4M10 12.5h4M10 17.5h4'],
  ['kitchen', 'چێشتخانەی ورد', 'M3 10h18v10H3zM3 14h18M7 6h10'],
  ['images', 'وێنە ← مۆدێل و نەخشە', 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 16l-5-5-9 8'],
  ['decor', 'دیکۆر لەسەر وێنە', 'M4 4h16v12H4zM8 20h8M7 12l3-3 3 3 2-2 3 3'],
  ['library', 'کتێبخانەی مۆدێل', 'M4 3h4v18H4zM10 3h4v18h-4zM16 5l4 1-3 15-4-1z'],
  ['online', 'گەڕان لە ئینتەرنێت', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5'],
  ['workshop', 'وەرشە: بڕین و نرخ', 'M6 3l12 18M18 3L6 21M4 8h4M16 16h4'],
  ['render', 'ڕێندەری واقیعی', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  ['packages', 'پاکێجی کڕیار', 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10'],
  ['print', 'چاپی 3D', 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z'],
  ['sculpt', 'پەیکەرتاشی', 'M12 3c4 0 6 3 6 6 0 4-3 5-3 8H9c0-3-3-4-3-8 0-3 2-6 6-6zM9 21h6'],
  ['file', 'کردنەوەی فایل', 'M4 4h6l2 2h8v14H4z', () => X.importFile()],
];
const ST = { screen: 'home', filter: 'all', tab: 'ready', hist: [], inside: false, walk: null, night: null, pill: null, price: null, id: null };

// ---------- small widgets ----------
const h = (...a) => X.h(...a);
function cards(list, cur, pick, cls = '') { return h('div', { class: 'ezcards ' + cls }, list.map(([id, label, svg, sub]) => h('button', { class: 'ezcard' + (cur === id ? ' on' : ''), onclick: () => pick(id) }, svg ? h('span', { class: 'ezart', html: svg }) : null, h('b', {}, label), sub ? h('small', {}, sub) : null))); }
function stepper(label, val, step, min, max, set, unit = 'م') {
  const fmt = v => (unit === 'م' ? v.toFixed(2) : String(v));
  const inp = h('input', { type: 'text', inputmode: 'decimal', dir: 'ltr', value: fmt(val), onchange: e => { const v = parseFloat(String(e.target.value).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(',', '.')); if (!isNaN(v)) set(Math.min(max, Math.max(min, v))); } });
  const bump = d => set(Math.min(max, Math.max(min, +(val + d).toFixed(3))));
  return h('div', { class: 'ezstep' }, h('span', { class: 'l' }, label), h('div', { class: 'ctl' }, h('button', { onclick: () => bump(-step) }, '−'), inp, h('small', {}, unit), h('button', { onclick: () => bump(step) }, '+')));
}
function chips(list, cur, pick) { return h('div', { class: 'ezchips' }, list.map(([id, label]) => h('button', { class: cur === id ? 'on' : '', onclick: () => pick(id) }, label))); }
function toggle(label, on, set, sub) { return h('button', { class: 'eztog' + (on ? ' on' : ''), onclick: () => set(!on) }, h('div', {}, h('b', {}, label), sub ? h('small', {}, sub) : null), h('i', {})); }
function swatches(list, cur, pick) { return h('div', { class: 'ezsw' }, list.map(c => { const d = matById(c); return h('button', { class: cur === c ? 'on' : '', onclick: () => pick(c) }, h('i', { style: swatchStyle(d) }), h('small', {}, d?.name || c)); })); }
const label = t => h('div', { class: 'ezlabel' }, t);
const art = {
  line: SV('M3 9h18v5H3z', 40, 1.4), L: SV('M3 5h18v5H8v10H3z', 40, 1.4), angled: SV('M3 5h18v5H10l-2 2v8H3z', 40, 1.4), U: SV('M3 5h18v15h-5V10H8v10H3z', 40, 1.4), I: SV('M3 9h18v5H3z', 40, 1.4),
  stagger: SV('M3 4h5v6H3zM9.5 6h5v6h-5zM16 4h5v6h-5zM3 15h18v5H3z', 40, 1.3), ceiling: SV('M3 2h18M3 3h5v8H3zM9.5 3h5v8h-5zM16 3h5v8h-5zM3 15h18v5H3z', 40, 1.3), short: SV('M3 5h5v5H3zM9.5 5h5v5h-5zM16 5h5v5h-5zM3 15h18v5H3z', 40, 1.3), none: SV('M3 15h18v5H3z', 40, 1.3),
  plain: SV('M4 3h16v18H4zM12 3v18', 40, 1.3), mirrorMid: SV('M3 3h18v18H3zM9 3v18M15 3v18M10.5 6l3 3M10.5 10l3 3', 40, 1.3), glassMid: SV('M3 3h18v18H3zM9 3v18M15 3v18M10 5h4v14h-4z', 40, 1.3), glassSide: SV('M3 3h18v18H3zM9 3v18M15 3v18M4 5h4v14H4z', 40, 1.3),
  single: SV('M8 4h8v16H8zM8 8h8', 40, 1.3), double: SV('M5 4h14v16H5zM5 8h14M8 6h3M13 6h3', 40, 1.3), king: SV('M3 4h18v16H3zM3 8h18M6 6h4M14 6h4', 40, 1.3), two: SV('M3 4h7v16H3zM14 4h7v16h-7zM3 8h7M14 8h7', 40, 1.3),
  balanced: SV('M3 3h18v18H3zM9 3v18M15 3v18M3 7h6M15 9h6M15 13h6M15 17h6M11 6v5', 40, 1.2), hang: SV('M3 3h18v18H3zM12 3v18M5 6h5M14 6h5M6 7v8M8 7v9M16 7v8M18 7v10', 40, 1.2), shelves: SV('M3 3h18v18H3zM12 3v18M3 8h18M3 13h18M3 17h18', 40, 1.2), drawers: SV('M3 3h18v18H3zM12 3v18M3 12h18M3 15h18M3 18h18', 40, 1.2), two2: SV('M3 3h18v18H3zM12 3v18M5 6h5M14 6h5M3 15h18M3 18h18', 40, 1.2),
};

// ---------- designs storage ----------
const loadDesigns = () => { try { return JSON.parse(localStorage.getItem('sk_ez') || '[]'); } catch (e) { return []; } };
const saveDesigns = l => { try { localStorage.setItem('sk_ez', JSON.stringify(l)); } catch (e) { X.toast('شوێن نەما بۆ پاشەکەوتکردن'); } };
function thumb() { try { V.renderer.render(V.scene, V.camera); const c = V.renderer.domElement; const t = document.createElement('canvas'); const s = 240 / Math.max(c.width, c.height); t.width = c.width * s; t.height = c.height * s; t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.6); } catch (e) { return ''; } }
function saveCurrent(silent) {
  if (!EZ.cat) return; const list = loadDesigns(); const cat = CATS.find(c => c.id === EZ.cat);
  const w = EZ.cfg.W || EZ.cfg.A || 0; const rec = { id: ST.id || ('d' + Date.now()), cat: EZ.cat, name: cat.name, cfg: EZ.cfg, date: Date.now(), w, price: ST.price || 0, thumb: thumb() };
  const i = list.findIndex(x => x.id === rec.id); if (i >= 0) list[i] = { ...list[i], ...rec, name: list[i].name }; else list.unshift(rec); ST.id = rec.id; saveDesigns(list);
  if (!silent) X.toast('پاشەکەوت کرا لە «دیزاینەکانم»');
}

// ---------- screens ----------
function root() { let r = $('#ez'); if (!r) { r = h('div', { id: 'ez' }); document.body.append(r); } return r; }
export function showEasyHome(screen = 'home') {
  if (!X) return;
  leaveDesigner(true); ST.screen = screen; const r = root(); r.innerHTML = ''; r.classList.add('show');
  const L = X.lic ? X.lic() : { state: 'off' };
  const head = h('div', { class: 'ezhead' }, h('div', { class: 'ezlogo' }, h('b', {}, 'Skechup'), h('small', {}, 'دیزاین بە کوردی')),
    L.state !== 'off' ? h('button', { class: 'ezpro gold', onclick: () => X.openTool('license') }, L.state === 'active' ? 'PRO · ' + L.plan + (L.days === Infinity ? ' ♾' : ' · ' + L.days + 'ڕ') : 'PRO ✕') : null);
  const body = h('div', { class: 'ezbody' });
  if (screen === 'home') {
    body.append(h('h2', {}, 'چی دیزاین دەکەیت؟'), h('p', { class: 'ezsub' }, 'بەشێک هەڵبژێرە، پێوانەکان بنووسە، و ڕەنگ و شێواز دیاری بکە. هەموو پارچەکان و تێچووەکەشی بۆت دەردەکەوێت.'),
      h('div', { class: 'ezgrid' }, CATS.map(c => h('button', { class: 'ezcat', onclick: () => openDesigner(c.id) }, h('img', { src: 'thumbs/ez/' + c.id + '.jpg', onerror: e => e.target.replaceWith(h('span', { class: 'ezph', html: SV(CAT_ICON[c.id], 48, 1.2) })) }), h('div', { class: 'ezcn' }, h('b', {}, c.name), h('span', { class: 'ezgo', html: SV('M17 7L7 17M7 9v8h8', 18, 2) }))))));
    if (X.hasWork() && !EZ.cat) body.append(h('button', { class: 'ezcont', onclick: () => X.goPro() }, h('span', { html: SV('M5 12h14M13 6l6 6-6 6', 20, 2.2) }), h('div', {}, h('b', {}, 'بەردەوامبوون لە پڕۆژەکەت'), h('small', {}, X.workName()))));
    body.append(h('h3', {}, 'ئامرازەکان'), h('div', { class: 'eztools' }, TOOLS.map(([k, n, ic, fn]) => h('button', { onclick: fn || (() => X.openTool(k)) }, h('span', { html: SV(ic, 24, 1.7) }), h('b', {}, n)))));
    const tc = ST.tplCat || X.TEMPLATE_CATS[0][0];
    body.append(h('h3', {}, 'نموونە ئامادەکان'), chips(X.TEMPLATE_CATS.map(([k, n]) => [k, n]), tc, id => { ST.tplCat = id; showEasyHome('home'); setTimeout(() => document.querySelector('.ezready.tpl')?.scrollIntoView({ block: 'nearest' }), 30); }),
      h('div', { class: 'ezready tpl' }, X.TEMPLATES.filter(t => t.cat === tc).map(t => h('button', { class: 'ezrcard', onclick: () => { r.classList.remove('show'); X.loadTemplate(t.id); } }, h('img', { src: 'thumbs/' + t.id + '.jpg', onerror: e => e.target.replaceWith(h('span', { class: 'ezph', html: SV(TAB.ready[1], 30, 1.2) })) }), h('b', {}, t.name)))));
    const recent = loadDesigns().slice(0, 3);
    if (recent.length) body.append(h('h3', {}, 'دوایین دیزاینەکانت'), designList(recent));
  } else if (screen === 'designs') {
    body.append(h('h2', {}, 'دیزاینەکانم'));
    const F = [['all', 'هەموو'], ['kitchen', 'چێشتخانە'], ['wardrobe', 'کەنتۆر'], ['rooms', 'ژوور و کەلوپەل'], ['free', 'ئازاد']];
    body.append(chips(F, ST.filter, id => { ST.filter = id; showEasyHome('designs'); }));
    const l = ST.filter === 'free' ? [] : loadDesigns().filter(d => ST.filter === 'all' || d.cat === ST.filter || (ST.filter === 'rooms' && !['kitchen', 'wardrobe'].includes(d.cat)));
    const sv = ST.filter === 'all' || ST.filter === 'free' ? X.saves() : [];
    if (sv.length) { if (l.length) body.append(designList(l)); body.append(h('h3', {}, 'پڕۆژە ئازادەکان'), h('div', { class: 'ezlist' }, sv.map(x => h('div', { class: 'ezrow' }, h('button', { class: 'ezrowmain', onclick: () => X.openSave(x.key) }, h('span', { class: 'ezph', html: SV('M12 2l9 5v10l-9 5-9-5V7zM12 22V12M3 7l9 5 9-5', 28, 1.3) }), h('div', {}, h('b', {}, x.name), h('small', {}, new Date(x.t).toLocaleDateString('en-GB')))))))); }
    else body.append(l.length ? designList(l) : h('div', { class: 'ezempty' }, h('span', { html: SV(TAB.ready[1], 44, 1.2) }), h('b', {}, 'هێشتا هیچ دیزاینێکت نییە'), h('button', { class: 'ezbtn', onclick: () => showEasyHome('home') }, 'دیزاینێکی نوێ دەست پێبکە')));
  } else {
    body.append(h('h2', {}, 'پەیوەندی'), h('div', { class: 'ezcontact' },
      h('a', { href: '#', onclick: e => { e.preventDefault(); X.openUrl('https://t.me/professorkurdish'); } }, h('span', { html: SV('M21 4L3 11l6 2 2 6 3-4 5 4z') }), h('div', {}, h('b', {}, 'کەناڵی تێلێگرام'), h('small', { dir: 'ltr' }, '@professorkurdish'))),
      h('div', {}, h('span', { html: SV('M12 21s-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z') }), h('div', {}, h('b', {}, 'شوێن'), h('small', {}, 'هەولێر، هەرێمی کوردستان'))),
      h('div', {}, h('span', { html: SV('M12 3l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z') }), h('div', {}, h('b', {}, 'Skechup'), h('small', {}, 'گەشتیار یوسف و تیمی پرۆفیسۆر')))),
      h('h3', {}, 'ڕێکخستن و یارمەتی'), h('div', { class: 'ezlist' }, [['license', 'پلانی من (PRO)', 'M12 3l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z'], ['settings', 'ڕێکخستن', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.5-1.5L17 4l-3-1-1 2h-2l-1-2-3 1 .5 2.8L6 8.3 4 8l-1 3 2 1v0l-2 1 1 3 2-.3 1.5 1.5L7 20l3 1 1-2h2l1 2 3-1-.5-2.8 1.5-1.5 2 .3 1-3z'], ['about', 'ڕێنمایی بەکارهێنان', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8h.01M11 12h1v5h1']].map(([k, n, ic]) => h('div', { class: 'ezrow' }, h('button', { class: 'ezrowmain', onclick: () => X.openTool(k) }, h('span', { class: 'ezph sm', html: SV(ic, 22, 1.6) }), h('div', {}, h('b', {}, n)))))));
  }
  const nav = h('nav', { class: 'eznav' }, [['home', 'سەرەکی', 'M3 11l9-8 9 8M5 10v10h14V10'], ['designs', 'دیزاینەکانم', 'M6 3h12v18l-6-4-6 4z'], ['contact', 'پەیوەندی', 'M4 4h16v12H8l-4 4z']].map(([id, n, p]) => h('button', { class: screen === id ? 'on' : '', onclick: () => showEasyHome(id) }, h('span', { html: SV(p, 20) }), n)));
  r.append(head, body, nav);
}
function designList(l) {
  return h('div', { class: 'ezlist' }, l.map(d => h('div', { class: 'ezrow' },
    h('button', { class: 'ezrowmain', onclick: () => openDesigner(d.cat, d.cfg, d.id) }, d.thumb ? h('img', { src: d.thumb }) : h('span', { class: 'ezph', html: SV(CAT_ICON[d.cat] || TAB.ready[1], 30, 1.3) }),
      h('div', {}, h('b', {}, d.name), h('small', {}, (d.w ? d.w.toFixed(2) + ' م · ' : '') + new Date(d.date).toLocaleDateString('en-GB')), d.price ? h('span', {}, money(d.price, getPrices().cur)) : null)),
    h('button', { class: 'ezmore', onclick: () => { const n = prompt('ناوی دیزاین (بۆ سڕینەوە «سڕینەوە» بنووسە):', d.name); if (n == null) return; const all = loadDesigns(); const i = all.findIndex(x => x.id === d.id); if (n.trim() === 'سڕینەوە') all.splice(i, 1); else if (n.trim()) all[i].name = n.trim(); saveDesigns(all); showEasyHome(ST.screen); } }, '⋮'))));
}

// ---------- designer ----------
export function openDesigner(cat, cfg, id) {
  root().classList.remove('show'); ST.id = id || null; ST.tab = 'ready'; ST.hist = []; ST.inside = false; ST.pill = null;
  X.hideHome(); niceLight(true); document.body.classList.add('ezmode'); ensureDesignerUI(); X.setTool('select');
  DOC.name = CATS.find(c => c.id === cat).name;
  const c = JSON.parse(JSON.stringify(cfg || DEFAULTS[cat])); c.sections ||= {};
  rebuild(cat, c, true);
  setTimeout(() => { window.dispatchEvent(new Event('resize')); frame(); }, 60);
}
function leaveDesigner(keep) {
  if (!document.body.classList.contains('ezmode')) return;
  exitWalk(); setNight(false); niceLight(false); document.body.classList.remove('ezmode'); ST.pill = null;
  setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
  if (!keep) clearEasy();
}
function ensureDesignerUI() {
  if ($('#ezTop')) return;
  const top = h('div', { id: 'ezTop' },
    h('button', { class: 'ezib', onclick: () => { saveCurrent(true); showEasyHome('designs'); }, html: SV('M9 6l6 6-6 6', 22, 2.2) }),
    h('b', { id: 'ezTitle' }, ''),
    h('button', { class: 'ezib', onclick: shareMenu, html: SV('M12 3v12M7 8l5-5 5 5M5 14v6h14v-6', 20, 2) }));
  const over = h('div', { id: 'ezOver' },
    h('div', { class: 'ezotl' }, h('button', { class: 'ezchip', onclick: undo, html: SV('M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', 16, 2) + '<span>گەڕانەوە</span>' }), h('button', { class: 'ezchip sq', title: 'سەرەتا', onclick: () => { if (confirm('گەڕانەوە بۆ سەرەتا؟')) { push(); rebuild(EZ.cat, JSON.parse(JSON.stringify(DEFAULTS[EZ.cat]))); frame(); } }, html: SV('M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5', 16, 2) })),
    h('div', { class: 'ezotr' }, h('button', { id: 'ezInside', class: 'ezchip', onclick: () => { ST.inside = !ST.inside; showInside(ST.inside); upd(); } }, 'بینینی ناوەوە')),
    h('div', { id: 'ezPill' }),
    h('div', { id: 'ezJoy' }, h('div', { class: 'knob' })),
    h('div', { class: 'ezobl' }, h('button', { class: 'ezchip sq', title: 'شاشەی تەواو', onclick: () => document.body.classList.toggle('ezfull'), html: SV('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', 16, 2) })),
    h('div', { class: 'ezmodes' },
      h('button', { onclick: doRender, html: SV('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 15, 2) + '<span>واقیعی</span>' }),
      h('button', { id: 'ezWalkBtn', onclick: () => (ST.walk ? exitWalk() : enterWalk()), html: SV('M13 4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM10 22l2-7 3 3v6M7 12l3-4 4 1 3 3M10 8l-1 6', 15, 2) + '<span>ڕۆیشتن لە ناویدا</span>' }),
      h('button', { onclick: doVideo, html: SV('M3 6h12v12H3zM15 10l6-3v10l-6-3', 15, 2) + '<span>ڤیدیۆ</span>' }),
      h('button', { id: 'ezNightBtn', onclick: () => setNight(!ST.night), html: SV('M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z', 15, 2) + '<span>شەو</span>' })));
  $('#viewWrap').append(over);
  const panel = h('div', { id: 'ezPanel' }, h('div', { id: 'ezTabs' }), h('div', { id: 'ezBody' }));
  const foot = h('div', { id: 'ezFoot' }, h('button', { class: 'ezcost', onclick: costSheet }, h('span', { html: SV('M17 7L7 17M7 9v8h8', 16, 2.2) }), 'پارچەکان و تێچوو'), h('div', { class: 'ezprice' }, h('b', { id: 'ezPrice' }, '—'), h('small', {}, 'نرخی نزیکەیی')));
  document.body.append(top, panel, foot);
  joystick();
}
function push() { ST.hist.push(JSON.stringify(EZ.cfg)); if (ST.hist.length > 40) ST.hist.shift(); }
function undo() { const s = ST.hist.pop(); if (!s) { X.toast('هیچ گۆڕانکارییەک نییە'); return; } rebuild(EZ.cat, JSON.parse(s)); }
function set(patch, reframe) { push(); rebuild(EZ.cat, { ...EZ.cfg, ...patch }); if (reframe) frame(); }
let priceT = 0;
function rebuild(cat, cfg, first) {
  buildEasy(cat, cfg);
  if (cat === 'kitchen' && cfg.kOver) { const cabs = allCabs(); Object.entries(cfg.kOver).forEach(([i, k]) => { const c = cabs[+i]; if (c) { c.userData.dyn.p.kind = k; regen(c); } }); }
  if (ST.inside) showInside(true);
  X.commit(true);
  $('#ezTitle').textContent = CATS.find(c => c.id === cat).name;
  upd();
  clearTimeout(priceT); priceT = setTimeout(updPrice, first ? 400 : 150);
}
function updPrice() { try { const E = estimate(getPrices()); ST.price = E.total; $('#ezPrice').textContent = E.total ? money(E.total, E.P.cur) : '—'; } catch (e) { console.warn(e); } }
function frame() {
  const b = new THREE.Box3(); V.world.children.forEach(o => { if (o.userData?.kind && !o.userData.kroom) b.expandByObject(o); }); if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()); const sz = b.getSize(new THREE.Vector3()); const r = Math.max(sz.x, sz.y, sz.z);
  const asp = V.persp.aspect || 1; const dist = r * (asp < 1 ? 1.25 / Math.sqrt(asp) : 1.45);
  V.persp.position.set(c.x + dist * 0.45, c.y + dist * 0.42, c.z + dist * 0.95); V.controls.target.copy(c); V.controls.update(); V.dirty = true;
}

// ---------- tabs ----------
function upd() {
  const cat = CATS.find(c => c.id === EZ.cat); const c = EZ.cfg;
  $('#ezInside').textContent = ST.inside ? 'گەڕاندنەوەی دەرگاکان' : 'بینینی ناوەوە';
  $('#ezTabs').innerHTML = ''; cat.tabs.forEach(t => $('#ezTabs').append(h('button', { class: ST.tab === t ? 'on' : '', onclick: () => { ST.tab = t; upd(); } }, h('span', { html: SV(TAB[t][1], 19) }), TAB[t][0])));
  const b = $('#ezBody'); const top = b.scrollTop; b.innerHTML = '';
  const k = EZ.cat, tab = ST.tab;
  if (tab === 'ready') {
    b.append(h('div', { class: 'ezready' }, (READY[k] || []).map((r, i) => h('button', { class: 'ezrcard', onclick: () => { push(); rebuild(k, { ...JSON.parse(JSON.stringify(DEFAULTS[k])), ...JSON.parse(JSON.stringify(r.c)), sections: {} }); frame(); } }, h('img', { src: `thumbs/ez/${k}_${i}.jpg`, onerror: e => e.target.replaceWith(h('span', { class: 'ezph', html: SV(CAT_ICON[k], 34, 1.2) })) }), h('b', {}, r.name)))));
    if (k === 'kitchen' || k === 'wardrobe') b.append(h('div', { class: 'ezhint' }, h('span', { html: SV('M12 3a6 6 0 0 0-4 10.5V17h8v-3.5A6 6 0 0 0 12 3zM9 21h6') }), h('div', {}, h('b', {}, 'پێوانەی خۆت هەیە؟'), h('small', {}, 'لە «پێوانە» درێژی دیوارەکان بنووسە، دیزاینەکە خۆی ڕێک دەخرێت.'))));
  }
  if (k === 'wardrobe') {
    if (tab === 'size') b.append(cards([['line', 'یەک دیوار', art.line], ['L', 'گۆشە', art.L], ['angled', 'گۆشەی دەرگا لار', art.angled]], c.shape, v => set({ shape: v, sections: {} }, true)),
      h('button', { class: 'ezwide' + (c.mirror ? ' on' : ''), onclick: () => set({ mirror: !c.mirror }, true) }, '⇄ پێچەوانەکردنەوە — چەپ و ڕاست'),
      stepper('پانی', c.W, 0.05, 0.5, 6, v => set({ W: v, sections: {} })), c.shape !== 'line' ? stepper('پانی لای دووەم', c.W2, 0.05, 0.5, 4, v => set({ W2: v })) : null,
      stepper('بەرزی (تا سەقف)', c.H, 0.05, 1.8, 3.2, v => set({ H: v })), stepper('قووڵی', c.D, 0.05, 0.4, 0.75, v => set({ D: v })));
    if (tab === 'doors') b.append(cards(DOORSTYLES.map(([id, n]) => [id, n, art[id]]), c.doors, v => set({ doors: v })),
      label('شێوازی ڕوو'), chips([['flat', 'ساف'], ['shaker', 'چوارچێوەدار'], ['classic', 'کلاسیک']], c.door, v => set({ door: v })),
      label('دەسک'), chips([['bar', 'دەسکی درێژ'], ['knob', 'دوگمە'], ['gola', 'گۆلا'], ['push', 'پاڵنان']], c.handle, v => set({ handle: v })));
    if (tab === 'inner') b.append(cards(INNER.map(([id, n, tag]) => [id, n, art[id === 'two' ? 'two2' : id], tag]), c.inner, v => set({ inner: v, sections: {} })),
      h('div', { class: 'ezhint' }, h('span', { html: SV('M9 11V5a2 2 0 1 1 4 0v6M13 10a2 2 0 1 1 4 0v3c0 4-3 8-7 8-3 0-5-2-6-4l-2-4a1.5 1.5 0 0 1 2.6-1.5L6 13') }), h('div', {}, h('b', {}, 'دەست لە هەر بەشێک بدە'), h('small', {}, 'لە وێنەکەدا دەست لە بەشێکی کەنتۆرەکە بدە تا جۆرەکەی بگۆڕیت (ڕاگری جل، ڕەف، چەکمەجە، شووشە...).'))),
      toggle('ڕووناکی LED لە ناوەوە', c.lit, v => set({ lit: v })));
    if (tab === 'colors') b.append(label('ڕەنگی ڕوو (دەرگاکان)'), swatches(COLORS, c.front, v => set({ front: v })), label('ڕەنگی لاشە و ناوەوە'), swatches(BODY, c.body, v => set({ body: v })));
  }
  if (k === 'kitchen') {
    if (tab === 'size') b.append(cards([['I', 'هێڵێک', art.I], ['L', 'شێوەی L', art.L], ['U', 'شێوەی U', art.U]], c.shape, v => set({ shape: v, kOver: {} }, true)),
      stepper(c.shape === 'I' ? 'درێژی' : 'دیواری ناوەڕاست', c.A, 0.05, 1.8, 7, v => set({ A: v, kOver: {} })), c.shape !== 'I' ? stepper('دیواری چەپ', c.B, 0.05, 1.2, 6, v => set({ B: v, kOver: {} })) : null, c.shape === 'U' ? stepper('دیواری ڕاست', c.C, 0.05, 1.2, 6, v => set({ C: v, kOver: {} })) : null,
      stepper('بەرزی سەقف', c.H, 0.05, 2.4, 3.4, v => set({ H: v })), label('پەنجەرە'), chips([['none', 'نییە'], ['sink', 'سەر مەغسەڵە']], c.window, v => set({ window: v })));
    if (tab === 'uppers') b.append(cards([['stagger', 'بەرز و نزم', art.stagger], ['ceiling', 'تا سەقف', art.ceiling], ['short', 'کورت', art.short], ['none', 'بێ', art.none]], c.uppers, v => set({ uppers: v })),
      chips([['one', 'یەک پارچە'], ['two', 'دوو ڕیز لەسەر یەک']], c.rows, v => set({ rows: v })), label('ڕووی دەرگاکان'), chips([['mdf', 'MDF'], ['gloss', 'بریقەدار (های گلۆس)']], c.fronts, v => set({ fronts: v })),
      h('p', { class: 'ezsmall' }, 'دەتوانیت لە وێنەکەدا دەست لە هەر کابینەیەک بدەیت تا جۆرەکەی بگۆڕیت.'));
    if (tab === 'appl') b.append(toggle('سەلاجە و فڕنی بەرز', c.tall, v => set({ tall: v, kOver: {} })), toggle('قاپشۆر', c.dw, v => set({ dw: v })), toggle('ساحیبە (هود)', c.hood, v => set({ hood: v })), toggle('کاشی پشت کاونتەر', c.splash, v => set({ splash: v })));
    if (tab === 'colors') b.append(label('ڕەنگی دەرگاکان'), swatches(COLORS.filter(x => !x.startsWith('g') || c.fronts === 'gloss'), c.color, v => set({ color: v })), label('ڕەنگی کابینەکانی سەرەوە'), swatches(['', ...COLORS.slice(0, 11)], c.upperColor || '', v => set({ upperColor: v || null })),
      label('سەر کاونتەر'), swatches(TOPS, c.top, v => set({ top: v })), label('شێواز و دەسک'), chips([['flat', 'ساف'], ['shaker', 'چوارچێوەدار'], ['classic', 'کلاسیک']], c.door, v => set({ door: v })), chips([['bar', 'دەسکی درێژ'], ['knob', 'دوگمە'], ['none', 'بێ دەسک']], c.handle, v => set({ handle: v })));
  }
  if (['bedroom', 'kids', 'entrance', 'tv', 'office', 'library'].includes(k)) {
    if (tab === 'size') b.append(stepper('پانی ژوور', c.W, 0.05, 1.5, 8, v => set({ W: v }, true)), stepper('درێژی ژوور', c.L, 0.05, 1.5, 8, v => set({ L: v }, true)), stepper('بەرزی سەقف', c.H, 0.05, 2.4, 3.4, v => set({ H: v })));
    if (tab === 'bed') b.append(cards([['single', 'یەک کەسی', art.single], ['double', 'دوو کەسی', art.double], ['king', 'گەورە', art.king], ['two', 'دوو جێگا', art.two]], c.bed, v => set({ bed: v })),
      label('پشتی جێگا'), chips([['panel', 'پانێڵ + LED'], ['stars', 'ئەستێرە'], ['none', 'هیچ']], c.head, v => set({ head: v })), label('ڕەنگی جێگا'), swatches(['oak', 'walnut', 'white', 'gray', 'black', 'navy', 'pink'], c.frame, v => set({ frame: v })));
    if (tab === 'furn') {
      if (k === 'bedroom' || k === 'kids') b.append(toggle('مێزی تەنیشت جێگا', c.night, v => set({ night: v })), toggle('کەنتۆر', c.wardrobe, v => set({ wardrobe: v })), toggle('دۆڵابی چەکمەجە', c.dresser, v => set({ dresser: v })), toggle('مێزی نووسین + ڕەف', c.desk, v => set({ desk: v })), toggle('مێزی تیڤی', c.tv, v => set({ tv: v })));
      if (k === 'entrance') b.append(toggle('دۆڵابی قەمسەڵە', c.coat, v => set({ coat: v })), toggle('دۆڵابی پێڵاو', c.shoes, v => set({ shoes: v })), toggle('ئاوێنە', c.mirror, v => set({ mirror: v })), toggle('کورسی + چەکمەجە', c.bench, v => set({ bench: v })), toggle('کۆنسۆڵ', c.console, v => set({ console: v })));
      if (k === 'tv') b.append(label('پانێڵی پشت تیڤی'), chips([['wood', 'تەختە'], ['marble', 'مەڕمەڕ'], ['stone', 'بەرد']], c.panel, v => set({ panel: v })), label('لای تەنیشت'), chips([['shelves', 'ڕەفی ڕووناک'], ['closed', 'دەرگادار'], ['none', 'هیچ']], c.side, v => set({ side: v })), toggle('دۆڵابی سەرەوە', c.uppers, v => set({ uppers: v })), label('قەبارەی تیڤی'), chips([[43, '43"'], [55, '55"'], [65, '65"'], [75, '75"'], [85, '85"']], c.tvSize, v => set({ tvSize: v })));
      if (k === 'office') b.append(toggle('مێزی نووسین', c.desk, v => set({ desk: v })), toggle('ڕەفی کتێب', c.bookcase, v => set({ bookcase: v })), toggle('دۆڵابی فایل', c.files, v => set({ files: v })));
      if (k === 'library') b.append(stepper('ژمارەی ڕەفەکان', c.cases, 1, 1, 6, v => set({ cases: v }), 'دانە'), label('دەرگای خوارەوە'), chips([['low', 'هەیە'], ['none', 'نییە']], c.doors, v => set({ doors: v })), toggle('ڕووناکی LED', c.lit, v => set({ lit: v })));
    }
    if (tab === 'colors') b.append(label('ڕەنگی ڕوو'), swatches(COLORS, c.front, v => set({ front: v })), label('ڕەنگی لاشە'), swatches(BODY, c.body, v => set({ body: v })), label('دەسک'), chips([['bar', 'دەسکی درێژ'], ['knob', 'دوگمە'], ['push', 'پاڵنان']], c.handle, v => set({ handle: v })));
  }
  b.scrollTop = top;
}

// ---------- tap on the model: pick a section / cabinet and cycle its type ----------
function pillFor(obj) {
  let o = obj; while (o && o.parent !== V.world) o = o.parent;
  if (!o) return false;
  if (EZ.cat === 'wardrobe' && o.userData.ezIdx != null) {
    const idx = o.userData.ezIdx; ST.inside || (ST.inside = true, showInside(true), upd());
    const cur = () => { const g = V.world.children.find(x => x.userData.ezIdx === idx); return g; };
    const types = SECTION_TYPES.map(x => x[0]);
    const curType = () => EZ.cfg.sections[idx] || (o.userData.dyn ? guess(o) : 'hang');
    showPill(() => SECTION_TYPES.find(x => x[0] === curType())?.[1] || '', d => { const i = types.indexOf(curType()); const t = types[(i + d + types.length) % types.length]; push(); const s = { ...EZ.cfg.sections, [idx]: t }; rebuild('wardrobe', { ...EZ.cfg, sections: s }); select(cur()); });
    select(o); return true;
  }
  if (EZ.cat === 'kitchen' && o.userData.dyn?.type === 'cab') {
    const cabs = allCabs(); const i = cabs.indexOf(o); const cls = modByKind(o.userData.dyn.p.kind)?.cls;
    const opts = cls === 'base' ? ['drawers3', 'base2', 'base1', 'drawers4', 'sink', 'stove', 'dw', 'opencorner'] : cls === 'wall' ? ['wall2', 'wall1', 'wallglass', 'wallopen', 'hood'] : cls === 'tall' ? ['fridge', 'oven', 'pantry'] : cls === 'upper' ? ['upper'] : [];
    if (opts.length < 2) return false;
    const kind = () => (EZ.cfg.kOver || {})[i] || allCabs()[i]?.userData.dyn.p.kind;
    showPill(() => modByKind(kind())?.name || '', d => { const j = opts.indexOf(kind()); const nk = opts[(j + d + opts.length) % opts.length]; push(); rebuild('kitchen', { ...EZ.cfg, kOver: { ...(EZ.cfg.kOver || {}), [i]: nk } }); select(allCabs()[i]); });
    select(o); return true;
  }
  if (hasMov(o)) { toggleMov(o, null, () => X.commit(true)); return true; }
  return false;
}
function guess(o) { const z = o.userData.dyn.p.zones || []; if (z.some(x => x.kind === 'rail2')) return 'hang2'; if (z.some(x => x.kind === 'drawers')) return 'drawers'; if (z.some(x => x.glass)) return 'glass'; if (z.some(x => x.kind === 'shelves' && x.lit && x.n > 2)) return 'lit'; if (z.some(x => x.kind === 'shelves' && x.n > 2)) return 'shelves'; if (z.some(x => x.kind === 'rail')) return 'hang'; return 'open'; }
function select(o) { if (o) X.setSelection([o]); }
function showPill(text, step) {
  const p = $('#ezPill'); p.innerHTML = ''; p.classList.add('show');
  const t = h('b', {}, text());
  p.append(h('button', { class: 'arr', onclick: () => { step(1); t.textContent = text(); }, html: SV('M9 6l6 6-6 6', 18, 2.4) }), t, h('button', { class: 'arr', onclick: () => { step(-1); t.textContent = text(); }, html: SV('M15 6l-6 6 6 6', 18, 2.4) }), h('button', { class: 'done', onclick: hidePill }, 'تەواو'));
}
function hidePill() { $('#ezPill')?.classList.remove('show'); X.setSelection([]); }

// ---------- modes ----------
async function doRender() {
  X.toast('ڕێندەری واقیعی دروست دەکرێت...'); await new Promise(r => setTimeout(r, 50));
  try {
    const url = await realisticRender({ preset: ST.night ? 'night' : 'interior', width: 1600, ao: true, bloom: true });
    const ov = h('div', { class: 'ezimg' }, h('img', { src: url }), h('div', { class: 'row' }, h('button', { onclick: () => ov.remove() }, 'گەڕانەوە بۆ دیزاین'), h('button', { class: 'pri', onclick: async () => { const b = await (await fetch(url)).blob(); const n = await saveFile((DOC.name || 'design') + '_render.png', b, 'image/png'); X.toast('پاشەکەوت کرا: ' + n); } }, 'پاشەکەوتکردنی وێنە')));
    document.body.append(ov);
  } catch (e) { X.toast('هەڵە: ' + e.message); }
}
async function doVideo() {
  X.toast('ڤیدیۆ تۆمار دەکرێت (٨ چرکە)...');
  try { const blob = await turntable({ seconds: 8, objs: V.world.children.filter(o => o.userData?.kind && !o.userData.kroom) }); const n = await saveFile((DOC.name || 'design') + '.' + (blob.type.includes('mp4') ? 'mp4' : 'webm'), blob, blob.type); X.toast('ڤیدیۆ پاشەکەوت کرا: ' + n); } catch (e) { X.toast('هەڵە: ' + e.message); }
}
function setNight(on) {
  if (!!ST.night === !!on) return;
  if (on) { ST.night = { hemi: V.hemi.intensity, sun: V.sun.intensity, bg: V.scene.background, ei: V.scene.environmentIntensity, lights: [] }; V.scene.environmentIntensity = 0.06; V.hemi.intensity = 0.12; V.sun.intensity = 0.05; V.scene.background = new THREE.Color(0x0c1220);
    const b = easyBounds(); if (!b.isEmpty()) { const c = b.getCenter(new THREE.Vector3()); const s = b.getSize(new THREE.Vector3()); [[-0.3, 0.3], [0.3, 0.3], [0, 0.8]].forEach(([fx, fz]) => { const l = new THREE.PointLight(0xffd9a6, 1.2, 0, 1.6); l.position.set(c.x + fx * s.x, (EZ.cfg?.H || 2.8) - 0.15, c.z + fz * Math.max(1.5, s.z)); V.scene.add(l); ST.night.lights.push(l); }); }
  } else { V.scene.environmentIntensity = ST.night.ei; V.hemi.intensity = ST.night.hemi; V.sun.intensity = ST.night.sun; V.scene.background = ST.night.bg; ST.night.lights.forEach(l => V.scene.remove(l)); ST.night = null; }
  $('#ezNightBtn')?.classList.toggle('on', !!on); V.dirty = true;
}
function enterWalk() {
  const c = EZ.cfg; const W = c.W || c.A || 3, L = c.L || (c.shape === 'I' ? 3.2 : c.B || 3) || 3;
  ST.walk = { p: V.persp.position.clone(), t: V.controls.target.clone() };
  const pos = new THREE.Vector3(W / 2, 1.6, Math.max(1.6, L - 0.3)); const dir = new THREE.Vector3(0, -0.15, -1).normalize();
  V.persp.position.copy(pos); V.controls.target.copy(pos).addScaledVector(dir, 0.6); V.controls.update(); V.dirty = true;
  X.setTool('interact'); $('#ezJoy').classList.add('show'); $('#ezWalkBtn').classList.add('on');
  X.toast('بازنەکە بجووڵێنە بۆ ڕۆیشتن، و دەست لە هەر دەرگا یان چەکمەجەیەک بدە تا بکرێتەوە');
}
function exitWalk() { if (!ST.walk) return; V.persp.position.copy(ST.walk.p); V.controls.target.copy(ST.walk.t); V.controls.update(); ST.walk = null; $('#ezJoy')?.classList.remove('show'); $('#ezWalkBtn')?.classList.remove('on'); X.setTool('select'); V.dirty = true; }
function joystick() {
  const j = $('#ezJoy'), k = j.querySelector('.knob'); let act = null, v = { x: 0, y: 0 };
  const move = e => { const r = j.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = e.clientX - cx, dy = e.clientY - cy; const m = Math.hypot(dx, dy), R = r.width / 2 - 18; if (m > R) { dx *= R / m; dy *= R / m; } v = { x: dx / R, y: dy / R }; k.style.transform = `translate(${dx}px,${dy}px)`; };
  j.addEventListener('pointerdown', e => { e.stopPropagation(); j.setPointerCapture(e.pointerId); act = true; move(e); loop(); });
  j.addEventListener('pointermove', e => { if (act) move(e); });
  const end = () => { act = null; v = { x: 0, y: 0 }; k.style.transform = ''; };
  j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
  function loop() {
    if (!act || !ST.walk) return;
    const dir = V.controls.target.clone().sub(V.persp.position); const dy = dir.y; dir.y = 0; const len = dir.length() || 1; dir.normalize();
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), -v.x * 0.035);
    const step = -v.y * 0.045; const pos = V.persp.position.clone().addScaledVector(dir, step); pos.y = 1.6;
    V.persp.position.copy(pos); V.controls.target.copy(pos).addScaledVector(dir, len).setY(pos.y + dy); V.controls.update(); V.dirty = true;
    requestAnimationFrame(loop);
  }
}

// ---------- sheets ----------
function sheet(title, ...kids) {
  const bg = h('div', { class: 'ezsheetbg', onclick: e => { if (e.target === bg) bg.remove(); } }, h('div', { class: 'ezsheet' }, h('div', { class: 'grab' }), h('div', { class: 'sh' }, h('b', {}, title), h('button', { onclick: () => bg.remove() }, '✕')), h('div', { class: 'sb' }, ...kids)));
  document.body.append(bg); return bg;
}
function costSheet() {
  const P = getPrices(); let E; try { E = estimate(P); } catch (e) { X.toast('هەڵە: ' + e.message); return; }
  const btn = (t, fn, pri) => h('button', { class: 'ezbtn' + (pri ? '' : ' alt'), onclick: fn }, t);
  sheet('پارچەکان و تێچوو',
    h('div', { class: 'qtotal' }, h('small', {}, 'کۆی گشتی نزیکەیی'), h('b', {}, money(E.total, P.cur)), h('span', {}, `کەرەستە ${money(E.materials, P.cur)} + دەستکرد ${money(E.labor, P.cur)}`)),
    h('p', { class: 'ezsmall' }, E.groups.map(g => `${g.mat} ${g.th}mm: ${g.sheets.length} پەڕە`).join(' — ') + (E.groups.length ? '' : 'هیچ پارچەیەک نییە')),
    h('table', { class: 'ctable' }, h('tr', {}, ['کەلوپەل', 'ژ.', 'کۆ'].map(x => h('th', {}, x))), E.lines.map(l => h('tr', {}, [l.name, l.qty, money(l.qty * l.unit, P.cur)].map(x => h('td', {}, String(x)))))),
    h('div', { class: 'ezbtns' },
      btn('📄 نرخنامە PDF', async () => { const n = await saveFile((DOC.name || 'quote') + '_quote.pdf', sheetsToPDF(quotePages(P, DOC.name)), 'application/pdf'); X.toast('پاشەکەوت کرا: ' + n); }, true),
      btn('✂ نەخشەی بڕین PDF', async () => { X.toast('دروست دەکرێت...'); await new Promise(r => setTimeout(r, 30)); const n = await saveFile((DOC.name || 'cutting') + '_cutting.pdf', sheetsToPDF(cutDiagramPages(P, DOC.name)), 'application/pdf'); X.toast('پاشەکەوت کرا: ' + n); }),
      btn('📋 Excel', async () => { const n = await saveFile((DOC.name || 'quote') + '_quote.csv', quoteCSV(P), 'text/csv'); X.toast('پاشەکەوت کرا: ' + n); }),
      btn('💰 گۆڕینی نرخەکان', () => { document.querySelector('.ezsheetbg')?.remove(); leaveDesigner(true); X.goPro('workshop'); })));
}
function shareMenu() {
  const it = (t, s, fn) => h('button', { class: 'ezmenu', onclick: () => { document.querySelector('.ezsheetbg')?.remove(); fn(); } }, h('span', { html: SV(s) }), t);
  sheet('هاوبەشکردن و پاشەکەوت',
    it('پاشەکەوت لە دیزاینەکانم', 'M6 3h12v18l-6-4-6 4z', () => saveCurrent()),
    it('وێنەی ئێستا (PNG)', 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 16l-5-5-9 8', async () => { V.renderer.render(V.scene, V.camera); const b = await new Promise(r => V.renderer.domElement.toBlob(r, 'image/png')); const n = await saveFile((DOC.name || 'design') + '.png', b, 'image/png'); X.toast('پاشەکەوت کرا: ' + n); }),
    it('ڕێندەری واقیعی', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', doRender),
    it('ڤیدیۆی سووڕانەوە', 'M3 6h12v12H3zM15 10l6-3v10l-6-3', doVideo),
    it('دەستکاری ورد بە ئامرازەکان', 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', () => { saveCurrent(true); leaveDesigner(true); X.goPro(); }));
}

export function initEasy(ctx) {
  X = ctx;
  window.SKEZ = { openDesigner, frame, rebuild: (cat, cfg) => { rebuild(cat, cfg); frame(); }, DEFAULTS, READY, CATS };
  const orig = ctx.UI.radial;
  ctx.UI.radial = (obj, x, y, hit) => { if (document.body.classList.contains('ezmode')) { if (!pillFor(obj)) hidePill(); return; } orig(obj, x, y, hit); };
  const origClose = ctx.UI.radialClose; ctx.UI.radialClose = () => { origClose(); };
}
export const easyActive = () => document.body.classList.contains('ezmode');

// Android back button: sheet → designer → designs/home → exit
export function easyBack() {
  const sh = document.querySelector('.ezsheetbg, .ezimg'); if (sh) { sh.remove(); return true; }
  if (document.body.classList.contains('ezmode')) { if (ST.walk) { exitWalk(); return true; } saveCurrent(true); showEasyHome('designs'); return true; }
  const r = document.getElementById('ez'); if (r?.classList.contains('show')) { if (ST.screen !== 'home') { showEasyHome('home'); return true; } return false; }
  return null;
}
