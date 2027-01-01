// Material library with procedural (offline) textures
import * as THREE from 'three';

export const MATERIALS = [
  { id: 'white', name: 'سپی', color: '#f4f4f4' },
  { id: 'brick', name: 'خشت', color: '#b5553a', tex: 'brick', size: 0.6 },
  { id: 'stone', name: 'بەرد', color: '#9a948a', tex: 'stone', size: 1.2 },
  { id: 'wood', name: 'تەختە', color: '#a0703f', tex: 'wood', size: 1.0 },
  { id: 'darkwood', name: 'تەختەی تاریک', color: '#5c3b22', tex: 'wood', size: 1.0 },
  { id: 'parquet', name: 'پارکێت', color: '#b88a56', tex: 'parquet', size: 0.8 },
  { id: 'tile', name: 'کاشی', color: '#d9d4cc', tex: 'tile', size: 0.6 },
  { id: 'marble', name: 'مەڕمەڕ', color: '#ece9e3', tex: 'marble', size: 1.5 },
  { id: 'concrete', name: 'کۆنکرێت', color: '#a7a7a2', tex: 'noise', size: 1.5 },
  { id: 'plaster', name: 'گەچ', color: '#e8e1d3', tex: 'noise', size: 2.0 },
  { id: 'grass', name: 'چیمەن', color: '#5d8f3a', tex: 'grass', size: 1.0 },
  { id: 'water', name: 'ئاو', color: '#3d8fc4', opacity: 0.75, metal: 0.1, rough: 0.05 },
  { id: 'glass', name: 'شووشە', color: '#9fd3e6', opacity: 0.35, rough: 0.02, glass: true },
  { id: 'metal', name: 'کانزا', color: '#c9ccd1', metal: 0.35, rough: 0.35 },
  { id: 'gold', name: 'زێڕ', color: '#d9ad45', metal: 0.45, rough: 0.3 },
  { id: 'black', name: 'ڕەش', color: '#222222' },
  { id: 'gwhite', name: 'سپی بریقەدار', color: '#f7f7f5', rough: 0.12, metal: 0.05 },
  { id: 'gcream', name: 'کرێمی بریقەدار', color: '#efe4cc', rough: 0.12, metal: 0.05 },
  { id: 'gbeige', name: 'بێژی بریقەدار', color: '#d9c6a8', rough: 0.12, metal: 0.05 },
  { id: 'ggray', name: 'خۆڵەمێشی بریقەدار', color: '#9096a0', rough: 0.12, metal: 0.05 },
  { id: 'gblack', name: 'ڕەشی بریقەدار', color: '#1d1d1f', rough: 0.1, metal: 0.1 },
  { id: 'mirror', name: 'ئاوێنە', color: '#cfdde6', rough: 0.12, metal: 0.45 },
  { id: 'led', name: 'ڕووناکی LED', color: '#fff3d6', emit: 1.6 },
  { id: 'taupe', name: 'قاوەیی کاڵ', color: '#b9ab98' },
  { id: 'sage', name: 'سەوزی کاڵ', color: '#a7b59e' },
  { id: 'red', name: 'سوور', color: '#c0392b' },
  { id: 'orange', name: 'پرتەقاڵی', color: '#e67e22' },
  { id: 'yellow', name: 'زەرد', color: '#f1c40f' },
  { id: 'green', name: 'سەوز', color: '#27ae60' },
  { id: 'blue', name: 'شین', color: '#2e86c1' },
  { id: 'purple', name: 'مۆر', color: '#8e44ad' },
  { id: 'pink', name: 'پەمەیی', color: '#e991b6' },
  { id: 'beige', name: 'بێژ', color: '#d8c3a5' },
  { id: 'cream', name: 'کرێمی', color: '#efe6d2' },
  { id: 'gray', name: 'خۆڵەمێشی', color: '#8d939b' },
  { id: 'navy', name: 'شینی تاریک', color: '#27344d' },
  { id: 'olive', name: 'زەیتوونی', color: '#6f7656' },
  { id: 'walnut', name: 'گوێز', color: '#6b4528', tex: 'wood', size: 0.8 },
  { id: 'oak', name: 'بەڕوو', color: '#c49a64', tex: 'wood', size: 0.8 },
  { id: 'granite', name: 'گرانیت', color: '#3d3d40', tex: 'stone', size: 0.6 },
  { id: 'roof', name: 'سەربان', color: '#8b3a2b', tex: 'roof', size: 0.8 },
  { id: 'asphalt', name: 'قیر', color: '#3c3c3c', tex: 'noise', size: 2 },
  { id: 'sand', name: 'لم', color: '#d9c189', tex: 'noise', size: 1 },
  { id: 'fabric', name: 'قوماش', color: '#6d7f99', tex: 'fabric', size: 0.3 },
  { id: 'leaf', name: 'گەڵا', color: '#3f7d34', tex: 'grass', size: 0.6 },
];
export const customMaterials = []; // user-created {id,name,color,opacity}
export const allMaterials = () => [...MATERIALS, ...customMaterials];
export const matById = id => allMaterials().find(m => m.id === id);

function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function makeCanvas(kind, color) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); const R = rnd(42);
  const base = new THREE.Color(color);
  const shade = k => { const cc = base.clone().multiplyScalar(k); return '#' + cc.getHexString(); };
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  if (kind === 'brick') {
    g.fillStyle = '#d8d2c6'; g.fillRect(0, 0, 256, 256);
    const h = 32, w = 64;
    for (let y = 0; y < 256; y += h) for (let x = -w; x < 256; x += w) {
      const ox = (y / h) % 2 ? w / 2 : 0;
      g.fillStyle = shade(0.85 + R() * 0.3); g.fillRect(x + ox + 2, y + 2, w - 4, h - 4);
    }
  } else if (kind === 'wood' || kind === 'parquet') {
    if (kind === 'parquet') {
      for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 128) {
        const ox = (y / 32) % 2 ? 64 : 0;
        g.fillStyle = shade(0.8 + R() * 0.35); g.fillRect((x + ox) % 256, y, 126, 30);
        g.fillRect((x + ox) % 256 - 256, y, 126, 30);
      }
    }
    g.globalAlpha = 0.25;
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = shade(0.6 + R() * 0.3); g.lineWidth = 1 + R() * 2;
      const y = R() * 256; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x / 40 + i) * 4);
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (kind === 'tile') {
    g.fillStyle = '#9b958c'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) { g.fillStyle = shade(0.95 + R() * 0.08); g.fillRect(x + 2, y + 2, 60, 60); }
  } else if (kind === 'roof') {
    for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) {
      const ox = (y / 32) % 2 ? 16 : 0; g.fillStyle = shade(0.75 + R() * 0.4);
      g.beginPath(); g.arc((x + ox) % 256 + 16, y + 16, 17, 0, Math.PI); g.fill();
    }
  } else if (kind === 'stone') {
    g.fillStyle = shade(0.6); g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = shade(0.8 + R() * 0.4); g.beginPath();
      const cx = R() * 256, cy = R() * 256, r = 20 + R() * 25;
      for (let a = 0; a < 7; a++) { const ang = a / 7 * Math.PI * 2; const rr = r * (0.7 + R() * 0.4); g.lineTo(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr); }
      g.fill();
    }
  } else if (kind === 'marble') {
    g.globalAlpha = 0.2; g.strokeStyle = '#8c8c8c';
    for (let i = 0; i < 18; i++) { g.lineWidth = R() * 2; g.beginPath(); let x = R() * 256, y = 0; g.moveTo(x, y); while (y < 256) { x += (R() - 0.5) * 30; y += 10; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1;
  } else if (kind === 'grass') {
    for (let i = 0; i < 3000; i++) { g.fillStyle = shade(0.7 + R() * 0.6); g.fillRect(R() * 256, R() * 256, 1.5, 4); }
  } else if (kind === 'fabric') {
    for (let i = 0; i < 256; i += 4) { g.fillStyle = shade(0.9); g.fillRect(i, 0, 2, 256); g.fillStyle = shade(1.08); g.fillRect(0, i, 256, 2); }
  } else if (kind === 'noise') {
    const img = g.getImageData(0, 0, 256, 256);
    for (let i = 0; i < img.data.length; i += 4) { const k = 0.88 + R() * 0.24; img.data[i] *= k; img.data[i + 1] *= k; img.data[i + 2] *= k; }
    g.putImageData(img, 0, 0);
  }
  return c;
}

const cache = new Map();
let defaultMat = null;
export function getDefaultMaterial() {
  if (defaultMat) return defaultMat;
  defaultMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, side: THREE.DoubleSide, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  defaultMat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if(!gl_FrontFacing) diffuseColor.rgb = vec3(0.62,0.68,0.78);');
  };
  return defaultMat;
}
export function getMaterial(id) {
  if (!id) return getDefaultMaterial();
  if (cache.has(id)) return cache.get(id);
  const d = matById(id);
  if (!d) return getDefaultMaterial();
  const m = new THREE.MeshStandardMaterial({
    color: d.tex ? 0xffffff : d.color, side: THREE.DoubleSide,
    roughness: d.rough ?? 0.85, metalness: d.metal ?? 0,
    transparent: (d.opacity ?? 1) < 1, opacity: d.opacity ?? 1,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  if (d.opacity < 1) m.depthWrite = false;
  if (d.emit) { m.emissive.set(d.color); m.emissiveIntensity = d.emit; }
  if (d.img) {
    const t = new THREE.TextureLoader().load(d.img, () => { m.needsUpdate = true; window.SKAPP && (window.SKAPP.V.dirty = true); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m.map = t; m.color.set(0xffffff);
  } else if (d.tex) {
    const t = new THREE.CanvasTexture(makeCanvas(d.tex, d.color));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.repeat.set(1 / (d.size || 1), 1 / (d.size || 1));
    m.map = t;
  }
  m.userData.matId = id;
  cache.set(id, m);
  return m;
}
export function invalidateMaterial(id) { const m = cache.get(id); if (m) { m.dispose(); cache.delete(id); } }
export function swatchStyle(d) {
  if (d.img) return `background-image:url(${d.img});background-size:cover`;
  if (d.tex) { try { return `background-image:url(${makeCanvas(d.tex, d.color).toDataURL()});background-size:cover`; } catch (e) { } }
  return `background:${d.color};opacity:${Math.max(0.4, d.opacity ?? 1)}`;
}
