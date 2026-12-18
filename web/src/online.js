// Online model search & download (Poly Haven — free CC0 models with textures), stored offline in IndexedDB
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { V } from './viewer.js';

export const ONLINE = { api: 'https://api.polyhaven.com', thumbs: 'https://cdn.polyhaven.com/asset_img/thumbs/' };
export const thumbUrl = id => `${ONLINE.thumbs}${id}.png?width=256&height=256`;
const KU = {
  'کورسی': 'chair', 'کورسییەک': 'chair', 'مێز': 'table', 'قەنەفە': 'sofa couch', 'جێگا': 'bed', 'جێگای': 'bed', 'چرا': 'lamp light', 'گڵۆپ': 'lamp light', 'ڕووەک': 'plant', 'گوڵ': 'flower plant', 'گوڵدان': 'pot plant vase',
  'درەخت': 'tree', 'دار': 'wood log tree', 'بەرد': 'rock stone', 'دۆڵاب': 'cabinet wardrobe drawer', 'کەنتۆر': 'wardrobe cabinet', 'ڕەف': 'shelf', 'ڕەفە': 'shelf', 'کتێب': 'book', 'تەلەفزیۆن': 'tv television', 'کاتژمێر': 'clock', 'سەعات': 'clock',
  'ئاوێنە': 'mirror', 'فەرش': 'rug carpet', 'پەردە': 'curtain', 'قاپ': 'plate dish', 'کوپ': 'cup mug', 'پەرداخ': 'glass cup', 'بوتڵ': 'bottle', 'شووشە': 'bottle glass', 'گۆزە': 'vase jar', 'ئۆتۆمبێل': 'car vehicle', 'پاسکیل': 'bicycle',
  'سندوق': 'box crate chest', 'بەرمیل': 'barrel', 'دەرگا': 'door', 'پەنجەرە': 'window', 'چێشتخانە': 'kitchen', 'کەوچک': 'spoon', 'چەقۆ': 'knife', 'مەنجەڵ': 'pot pan', 'کاسە': 'bowl', 'تابلۆ': 'painting frame', 'وێنە': 'painting frame',
  'سەبەتە': 'basket', 'باڵیف': 'pillow cushion', 'بالیف': 'pillow cushion', 'پەیکەر': 'statue sculpture', 'یاری': 'toy game', 'کەلوپەل': 'prop', 'ئامێر': 'tool', 'چەکوش': 'hammer', 'تەختە': 'wood plank board', 'تەلەفۆن': 'phone', 'کۆمپیوتەر': 'computer', 'لابتۆپ': 'laptop',
  'گۆشت': 'food', 'میوە': 'fruit', 'سێو': 'apple', 'پرتەقاڵ': 'orange', 'نان': 'bread', 'خواردن': 'food', 'قوتوو': 'can box', 'شەمعە': 'candle', 'فانووس': 'lantern', 'پەنکە': 'fan', 'کورسی بار': 'stool', 'تەنەکە': 'can bucket', 'سەتڵ': 'bucket',
};
let catalog = null;
export async function loadCatalog() {
  if (catalog) return catalog;
  const r = await fetch(ONLINE.api + '/assets?t=models'); if (!r.ok) throw new Error('پەیوەندی بە ئینتەرنێتەوە نییە');
  const j = await r.json();
  catalog = Object.entries(j).map(([id, a]) => ({ id, name: a.name || id, tags: (a.tags || []).map(t => t.toLowerCase()), cats: (a.categories || []).map(t => t.toLowerCase()) }));
  return catalog;
}
export function translate(q) {
  let s = q.trim(); const out = [];
  for (const [k, v] of Object.entries(KU).sort((a, b) => b[0].length - a[0].length)) if (s.includes(k)) { out.push(v); s = s.replace(k, ' '); }
  s.split(/\s+/).filter(w => /^[a-z0-9-]+$/i.test(w)).forEach(w => out.push(w.toLowerCase()));
  return out.join(' ').split(/\s+/).filter(Boolean);
}
export async function searchModels(q) {
  const cat = await loadCatalog(); const terms = translate(q);
  if (!terms.length) return { terms, results: cat.slice(0, 60) };
  const scored = cat.map(a => { let sc = 0; for (const t of terms) { if (a.name.toLowerCase().includes(t)) sc += 5; if (a.id.includes(t)) sc += 3; if (a.tags.some(x => x.includes(t))) sc += 2; if (a.cats.some(x => x.includes(t))) sc += 2; } return { a, sc }; }).filter(x => x.sc > 0).sort((x, y) => y.sc - x.sc);
  return { terms, results: scored.slice(0, 80).map(x => x.a) };
}
export const categories = async () => { const cat = await loadCatalog(); const m = new Map(); cat.forEach(a => a.cats.forEach(c => m.set(c, (m.get(c) || 0) + 1))); return [...m.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
export async function byCategory(c) { const cat = await loadCatalog(); return cat.filter(a => a.cats.includes(c)); }

// ---------- offline store (IndexedDB) ----------
function db() { return new Promise((res, rej) => { const r = indexedDB.open('skechup', 1); r.onupgradeneeded = () => r.result.createObjectStore('models'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idb(mode, fn) { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('models', mode); const st = tx.objectStore('models'); const rq = fn(st); tx.oncomplete = () => res(rq?.result); tx.onerror = () => rej(tx.error); }); }
export const storeModel = (ref, rec) => idb('readwrite', st => st.put(rec, ref));
export const getModel = ref => idb('readonly', st => st.get(ref));
export const deleteModel = ref => idb('readwrite', st => st.delete(ref));
export async function listStored() { const d = await db(); return new Promise(res => { const out = []; const tx = d.transaction('models', 'readonly'); const rq = tx.objectStore('models').openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { out.push({ ref: c.key, name: c.value.name, thumb: c.value.thumb }); c.continue(); } else res(out); }; }); }

// ---------- model objects ----------
function prepScene(root) { root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.isModel = true; } }); }
export function makeModelObject(ref, name) {
  const g = new THREE.Group(); g.userData = { kind: 'model', ref, name, tag: V.currentTag || 'بێ تاگ' };
  g.ready = getModel(ref).then(async rec => { if (!rec) { g.userData.missing = true; return; } const gl = await new GLTFLoader().parseAsync(rec.glb, ''); prepScene(gl.scene); g.add(gl.scene); V.dirty = true; }).catch(e => console.warn(e));
  return g;
}
export async function downloadModel(id, name, res = '1k', onProgress) {
  const ref = 'ph:' + id;
  if (!(await getModel(ref))) {
    onProgress?.('زانیاری...');
    const files = await (await fetch(ONLINE.api + '/files/' + id)).json();
    const g = files.gltf?.[res]?.gltf || files.gltf?.['1k']?.gltf || Object.values(files.gltf || {})[0]?.gltf;
    if (!g) throw new Error('ئەم مۆدێلە فایلی glTF ی نییە');
    onProgress?.('دابەزاندن...');
    const gl = await new GLTFLoader().loadAsync(g.url);
    onProgress?.('پاشەکەوتکردن...');
    const glb = await new GLTFExporter().parseAsync(gl.scene, { binary: true, maxTextureSize: 1024 });
    let thumb = null; try { const bl = await (await fetch(thumbUrl(id))).blob(); thumb = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(bl); }); } catch (e) { }
    await storeModel(ref, { name, glb, thumb, source: 'Poly Haven (CC0)', id });
  }
  return makeModelObject(ref, name);
}
// keep a user-imported GLB/GLTF with its textures
export async function storeImported(file) {
  const ref = 'u:' + Date.now(); const buf = await file.arrayBuffer();
  const gl = await new GLTFLoader().parseAsync(file.name.endsWith('.glb') ? buf : new TextDecoder().decode(buf), '');
  const glb = await new GLTFExporter().parseAsync(gl.scene, { binary: true, maxTextureSize: 1024 });
  await storeModel(ref, { name: file.name.replace(/\.[^.]+$/, ''), glb, thumb: null, source: 'هاوردە' });
  return makeModelObject(ref, file.name.replace(/\.[^.]+$/, ''));
}
