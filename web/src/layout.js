// LayOut: 2D drawing sheets (plan / elevations / perspective) with title block -> PDF
import * as THREE from 'three';
import { jsPDF } from 'jspdf';
import { V, applyStyle } from './viewer.js';
import { DOC, fmt } from './doc.js';

const PAPER = { A4: [297, 210], A3: [420, 297], A2: [594, 420] };
const SCALES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 200, 250, 500, 1000, 2000];

export function withCleanScene(fn) {
  const { renderer, scene } = V;
  const saved = { bg: scene.background, style: { ...V.style }, vis: [V.grid.visible, V.axes.visible, V.overlay.visible, V.ground.visible], gz: V.gizmo?.visible, cast: V.sun.castShadow, pr: renderer.getPixelRatio(), size: renderer.getSize(new THREE.Vector2()), cam: V.camera };
  scene.background = new THREE.Color(0xffffff);
  V.grid.visible = V.axes.visible = V.overlay.visible = V.ground.visible = false; if (V.gizmo) V.gizmo.visible = false; V.sun.castShadow = false;
  try { return fn(); } finally {
    scene.background = saved.bg; Object.assign(V.style, saved.style); applyStyle(); V.sun.castShadow = saved.cast;
    [V.grid.visible, V.axes.visible, V.overlay.visible, V.ground.visible] = saved.vis; if (V.gizmo) V.gizmo.visible = saved.gz;
    renderer.setPixelRatio(saved.pr); renderer.setSize(saved.size.x, saved.size.y); V.camera = saved.cam; V.dirty = true;
  }
}
// render a view into an image of given pixel size
export function renderView(kind, wpx, hpx, box, scaleDen, pxPerMm, styleMode) {
  const { renderer, scene } = V;
  V.style.mode = styleMode; V.style.edges = true; V.style.xray = false; V.style.shadows = false; applyStyle();
  renderer.setPixelRatio(1); renderer.setSize(wpx, hpx, false);
  const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
  let cam;
  if (kind === 'persp') {
    cam = V.persp.clone(); cam.aspect = wpx / hpx; cam.updateProjectionMatrix();
    // fit model
    const r = sz.length() / 2; const dir = V.persp.position.clone().sub(V.controls.target).normalize();
    const dist = r / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * (cam.aspect < 1 ? 1 / cam.aspect : 1) * 1.05;
    cam.position.copy(c).addScaledVector(dir, dist); cam.lookAt(c);
  } else {
    const halfW = wpx / 2 / pxPerMm * scaleDen / 1000, halfH = hpx / 2 / pxPerMm * scaleDen / 1000; // meters
    cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, -1000, 1000);
    const D = sz.length() + 10;
    if (kind === 'top') { cam.position.set(c.x, box.max.y + D, c.z); cam.up.set(0, 0, -1); }
    if (kind === 'front') { cam.position.set(c.x, c.y, box.max.z + D); }
    if (kind === 'right') { cam.position.set(box.max.x + D, c.y, c.z); }
    if (kind === 'left') { cam.position.set(box.min.x - D, c.y, c.z); }
    if (kind === 'back') { cam.position.set(c.x, c.y, box.min.z - D); }
    cam.near = 0.01; cam.far = D * 2 + sz.length() * 2; cam.lookAt(c); cam.updateProjectionMatrix();
  }
  V.camera = cam;
  renderer.render(scene, cam);
  const cv = document.createElement('canvas'); cv.width = wpx; cv.height = hpx;
  cv.getContext('2d').drawImage(renderer.domElement, 0, 0, wpx, hpx);
  return { canvas: cv, cam };
}
export function pickScale(box, kinds, vw, vh, pxPerMm) {
  const sz = box.getSize(new THREE.Vector3());
  const need = { top: [sz.x, sz.z], front: [sz.x, sz.y], right: [sz.z, sz.y], left: [sz.z, sz.y], back: [sz.x, sz.y] };
  let s = SCALES[SCALES.length - 1];
  for (const den of SCALES) {
    const ok = kinds.every(k => !need[k] || (need[k][0] * 1000 / den * pxPerMm <= vw * 0.78 && need[k][1] * 1000 / den * pxPerMm <= vh * 0.72));
    if (ok) { s = den; break; }
  }
  return s;
}
export function proj(p, cam, w, h) { const v = p.clone().project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; }
export function dimLine(g, a, b, off, text, sc) {
  const [ax, ay] = a, [bx, by] = b; const dx = bx - ax, dy = by - ay; const L = Math.hypot(dx, dy); if (L < 4) return;
  const nx = -dy / L * off, ny = dx / L * off;
  g.save(); g.strokeStyle = '#0d47a1'; g.fillStyle = '#0d47a1'; g.lineWidth = 1.2 * sc;
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + nx * 1.15, ay + ny * 1.15); g.moveTo(bx, by); g.lineTo(bx + nx * 1.15, by + ny * 1.15);
  g.moveTo(ax + nx, ay + ny); g.lineTo(bx + nx, by + ny); g.stroke();
  [[ax + nx, ay + ny], [bx + nx, by + ny]].forEach(([x, y]) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4 + Math.atan2(dy, dx)); g.fillRect(-4 * sc, -0.8 * sc, 8 * sc, 1.6 * sc); g.restore(); });
  g.translate(ax + nx + dx / 2, ay + ny + dy / 2); let ang = Math.atan2(dy, dx); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI; g.rotate(ang);
  g.font = `${11 * sc}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.direction = 'ltr';
  g.fillStyle = '#fff'; const tw = g.measureText(text).width; g.fillRect(-tw / 2 - 2, -13 * sc, tw + 4, 12 * sc);
  g.fillStyle = '#0d47a1'; g.fillText(text, 0, -2 * sc); g.restore();
}

export function buildSheets(opt) {
  const [pw, ph] = PAPER[opt.paper || 'A4'];
  const dpi = opt.dpi || 150; const pxPerMm = dpi / 25.4;
  const W = Math.round(pw * pxPerMm), H = Math.round(ph * pxPerMm);
  const box = new THREE.Box3();
  V.world.traverse(o => { if ((o.userData?.kind === 'solid' || o.userData?.kind === 'sculpt') && o.visible) box.expandByObject(o); });
  if (box.isEmpty()) throw new Error('مۆدێلەکە بەتاڵە');
  const pages = [];
  const sc = dpi / 150;
  return withCleanScene(() => {
    const page = document.createElement('canvas'); page.width = W; page.height = H;
    const g = page.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const m = 10 * pxPerMm; const tbH = 22 * pxPerMm;
    g.strokeStyle = '#000'; g.lineWidth = 2 * sc; g.strokeRect(m, m, W - 2 * m, H - 2 * m);
    const areaW = W - 2 * m, areaH = H - 2 * m - tbH;
    const cellW = areaW / 2, cellH = areaH / 2;
    const views = opt.views || ['top', 'front', 'right', 'persp'];
    const titles = { top: 'نەخشەی سەرەوە (پلان)', front: 'ڕووی پێشەوە', right: 'ڕووی لای ڕاست', left: 'ڕووی لای چەپ', back: 'ڕووی دواوە', persp: 'دیمەنی سێ ڕەهەندی' };
    const den = opt.scale || pickScale(box, views.filter(v => v !== 'persp'), cellW, cellH - 30 * sc, pxPerMm);
    views.slice(0, 4).forEach((k, i) => {
      const cx = m + (i % 2 ? 0 : cellW), cy = m + Math.floor(i / 2) * cellH; // RTL: first view on the right
      const vw = Math.round(cellW - 8 * sc), vh = Math.round(cellH - 34 * sc);
      const { canvas, cam } = renderView(k, vw, vh, box, den, pxPerMm, k === 'persp' ? (opt.perspStyle || 'shaded') : 'hidden');
      g.drawImage(canvas, cx + 4 * sc, cy + 4 * sc);
      g.strokeStyle = '#bbb'; g.lineWidth = 1 * sc; g.strokeRect(cx, cy, cellW, cellH);
      g.fillStyle = '#111'; g.font = `bold ${14 * sc}px sans-serif`; g.textAlign = 'center'; g.direction = 'rtl';
      g.fillText(titles[k] + (k === 'persp' ? '' : `   1:${den}`), cx + cellW / 2, cy + cellH - 10 * sc);
      if (k !== 'persp' && opt.dims !== false) {
        g.save(); g.translate(cx + 4 * sc, cy + 4 * sc);
        const sz = box.getSize(new THREE.Vector3());
        const P = p => proj(p, cam, vw, vh);
        const b0 = box.min, b1 = box.max;
        if (k === 'top') {
          dimLine(g, P(new THREE.Vector3(b0.x, b1.y, b1.z)), P(new THREE.Vector3(b1.x, b1.y, b1.z)), 18 * sc, fmt(sz.x), sc);
          dimLine(g, P(new THREE.Vector3(b1.x, b1.y, b1.z)), P(new THREE.Vector3(b1.x, b1.y, b0.z)), 18 * sc, fmt(sz.z), sc);
        } else if (k === 'front' || k === 'back') {
          dimLine(g, P(new THREE.Vector3(b0.x, b0.y, b1.z)), P(new THREE.Vector3(b1.x, b0.y, b1.z)), 18 * sc, fmt(sz.x), sc);
          dimLine(g, P(new THREE.Vector3(b1.x, b0.y, b1.z)), P(new THREE.Vector3(b1.x, b1.y, b1.z)), 18 * sc, fmt(sz.y), sc);
        } else {
          dimLine(g, P(new THREE.Vector3(b1.x, b0.y, b1.z)), P(new THREE.Vector3(b1.x, b0.y, b0.z)), 18 * sc, fmt(sz.z), sc);
          dimLine(g, P(new THREE.Vector3(b1.x, b0.y, b0.z)), P(new THREE.Vector3(b1.x, b1.y, b0.z)), 18 * sc, fmt(sz.y), sc);
        }
        // user dimensions
        DOC.dims.forEach(d => {
          const a = new THREE.Vector3(...d.a), b = new THREE.Vector3(...d.b);
          const pa = P(a), pb = P(b); if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) > 10) dimLine(g, pa, pb, 12 * sc, fmt(a.distanceTo(b)), sc * 0.9);
        });
        g.restore();
      }
    });
    // title block (RTL)
    const ty = H - m - tbH; g.strokeStyle = '#000'; g.lineWidth = 2 * sc; g.strokeRect(m, ty, W - 2 * m, tbH);
    const cols = [0.36, 0.22, 0.14, 0.14, 0.14]; let x = W - m;
    const fields = [
      ['ناوی پڕۆژە', opt.title || DOC.name], ['دیزاینەر', opt.designer || ''], ['ڕێکەوت', new Date().toLocaleDateString('en-GB')],
      ['پێوەر', `1:${den}`], ['پەڕە', opt.sheetNo || 'A-01'],
    ];
    fields.forEach(([k, v], i) => {
      const w = (W - 2 * m) * cols[i]; x -= w;
      if (i) { g.beginPath(); g.moveTo(x + w, ty); g.lineTo(x + w, ty + tbH); g.stroke(); }
      g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = '#555'; g.font = `${11 * sc}px sans-serif`;
      g.fillText(k, x + w - 8 * sc, ty + 18 * sc);
      g.fillStyle = '#000'; g.font = `bold ${17 * sc}px sans-serif`; g.fillText(String(v), x + w - 8 * sc, ty + tbH - 14 * sc);
    });
    if (opt.notes) { g.font = `${11 * sc}px sans-serif`; g.fillStyle = '#333'; g.textAlign = 'right'; g.fillText(opt.notes, W - m - 8 * sc, ty - 6 * sc); }
    g.font = `${9 * sc}px sans-serif`; g.fillStyle = '#888'; g.textAlign = 'left'; g.direction = 'ltr'; g.fillText('Skechup — Professor', m + 6 * sc, H - m / 2);
    pages.push(page);
    if (opt.extraPersp) {
      const p2 = document.createElement('canvas'); p2.width = W; p2.height = H; const g2 = p2.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, W, H);
      const { canvas } = renderView('persp', W - 2 * Math.round(m), H - 2 * Math.round(m) - Math.round(tbH / 2), box, 1, pxPerMm, opt.perspStyle || 'shaded');
      g2.drawImage(canvas, m, m); g2.strokeRect(m, m, W - 2 * m, H - 2 * m);
      g2.font = `bold ${17 * sc}px sans-serif`; g2.direction = 'rtl'; g2.textAlign = 'right'; g2.fillStyle = '#000'; g2.fillText(opt.title || DOC.name, W - m - 8 * sc, H - m - 10 * sc);
      pages.push(p2);
    }
    return { pages, pw, ph, scale: den };
  });
}
export function sheetsToPDF(res) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [res.pw, res.ph] });
  res.pages.forEach((c, i) => { if (i) doc.addPage([res.pw, res.ph], 'landscape'); doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, res.pw, res.ph); });
  return doc.output('blob');
}
