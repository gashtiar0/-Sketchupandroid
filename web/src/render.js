// Realistic render with presets: day, sunset, night, interior, studio (furniture), clay, photo (staging on a picture)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { V, updateSun } from './viewer.js';
import { sunPosition } from './sun.js';

export const PRESETS = [
  { id: 'day', name: 'ڕۆژ', icon: 'sun', desc: 'ئاسمانی شین و سێبەری خۆر' },
  { id: 'sunset', name: 'ئێوارە', icon: 'sun', desc: 'ڕووناکی گەرمی خۆرئاوابوون' },
  { id: 'night', name: 'شەو', icon: 'lamp', desc: 'چرا داگیرساوەکان و ئاسمانی تاریک' },
  { id: 'interior', name: 'ناوەوە', icon: 'home', desc: 'ڕووناکی ژوور بۆ دیکۆر' },
  { id: 'studio', name: 'ستۆدیۆ', icon: 'sofa', desc: 'پاشبنەمای سپی بۆ مۆبیلیات' },
  { id: 'clay', name: 'گڵی سپی', icon: 'cube', desc: 'مۆدێلی سپی وەک ماکێت' },
  { id: 'photo', name: 'سەر وێنە', icon: 'photo', desc: 'مۆدێل لەسەر وێنەی ڕاستەقینە' },
];

function coverTexture(tex, aspect) {
  const img = tex.image; if (!img) return;
  const ia = img.width / img.height; tex.matrixAutoUpdate = true;
  if (ia > aspect) { tex.repeat.set(aspect / ia, 1); tex.offset.set((1 - aspect / ia) / 2, 0); } else { tex.repeat.set(1, ia / aspect); tex.offset.set(0, (1 - ia / aspect) / 2); }
}
const lampLike = o => /چرا|گڵۆپ|lamp/i.test(o.userData?.name || '');

export async function realisticRender(opts = {}) {
  const { renderer, scene } = V; const camera = V.camera;
  const preset = opts.preset || 'day';
  const width = opts.width || 1600;
  const asp = opts.aspect || V.container.clientWidth / V.container.clientHeight;
  const w = Math.round(width), h = Math.round(width / asp);
  const saved = {
    pr: renderer.getPixelRatio(), size: renderer.getSize(new THREE.Vector2()), tm: renderer.toneMapping, exp: renderer.toneMappingExposure,
    bg: scene.background, env: scene.environment, envI: scene.environmentIntensity, cast: V.sun.castShadow, map: V.sun.shadow.mapSize.x, sunI: V.sun.intensity, sunC: V.sun.color.clone(), sunP: V.sun.position.clone(),
    vis: [V.grid.visible, V.axes.visible, V.overlay.visible, V.ground.visible], lab: V.labels.domElement.style.display, hemi: V.hemi.intensity, hemiC: V.hemi.color.clone(), hemiG: V.hemi.groundColor.clone(),
    asp: camera.aspect,
  };
  const temp = []; const matSwaps = [];
  updateSun();
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  if (camera.isPerspectiveCamera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = opts.exposure ?? 1.0;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env; scene.environmentIntensity = 0.45; V.hemi.intensity = 0.5;
  const box = new THREE.Box3(); V.world.traverse(o => { if ((o.userData?.kind === 'solid' || o.userData?.kind === 'sculpt') && o.visible) box.expandByObject(o); });
  const gy = box.isEmpty() ? 0 : Math.min(0, box.min.y); const size = box.isEmpty() ? 10 : box.getSize(new THREE.Vector3()).length();
  const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  const addGround = (color, mat) => { const g = new THREE.Mesh(new THREE.CircleGeometry(Math.max(60, size * 20), 64).rotateX(-Math.PI / 2), mat || new THREE.MeshStandardMaterial({ color, roughness: 1 })); g.position.y = gy - 0.003; g.receiveShadow = true; scene.add(g); temp.push(g); return g; };
  const addSky = sp => { const sky = new Sky(); sky.scale.setScalar(4000); const u = sky.material.uniforms; u.turbidity.value = sp.turb ?? 6; u.rayleigh.value = sp.ray ?? 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8; u.sunPosition.value.set(sp.x, sp.y, sp.z); scene.add(sky); temp.push(sky); scene.background = null; };
  const sunDir = new THREE.Vector3(); const si = V.sunInfo || { x: 0.4, y: 0.6, z: 0.3 };
  V.sun.castShadow = true; V.sun.shadow.mapSize.set(4096, 4096); V.sun.shadow.map?.dispose(); V.sun.shadow.map = null; V.sun.shadow.radius = 4;
  let bloom = null;
  const ceilingLights = (intensity, color = 0xffd9a6, withLamps = true) => {
    // warm point lights: one per lamp, plus a grid under the ceiling of the model
    if (withLamps) V.world.traverse(o => { if (lampLike(o) && o.parent === V.world) { const b = new THREE.Box3().setFromObject(o); const p = new THREE.PointLight(color, intensity * 1.5, 8, 2); p.position.set((b.min.x + b.max.x) / 2, b.max.y - 0.1, (b.min.z + b.max.z) / 2); scene.add(p); temp.push(p); } });
    if (box.isEmpty()) return; const sz = box.getSize(new THREE.Vector3()); if (sz.y < 1.8) return;
    const step = 2.6; const nx = Math.max(1, Math.round(sz.x / step)), nz = Math.max(1, Math.round(sz.z / step)); if (nx * nz > 30) return;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const p = new THREE.PointLight(color, intensity, 7, 2); p.position.set(box.min.x + (i + 0.5) * sz.x / nx, Math.min(box.max.y - 0.25, 2.6), box.min.z + (j + 0.5) * sz.z / nz); scene.add(p); temp.push(p); }
  };
  if (preset === 'day') { addSky({ x: si.x, y: Math.max(0.02, si.y), z: si.z }); addGround(opts.groundColor || 0xb9b6a8); }
  else if (preset === 'sunset') {
    const s = V.shadow; const p = sunPosition(new Date(2026, s.month - 1, s.day, 18, 30), s.lat, s.lon, s.tz); sunDir.set(p.x, Math.max(0.06, Math.min(0.12, p.y)), p.z).normalize();
    V.sun.position.copy(center).addScaledVector(sunDir, size * 2 + 20); V.sun.target.position.copy(center); V.sun.color.set(0xffa860); V.sun.intensity = 2.2;
    V.hemi.color.set(0xffc49a); V.hemi.groundColor.set(0x5b4a5e); V.hemi.intensity = 0.55; scene.environmentIntensity = 0.3;
    addSky({ x: sunDir.x, y: sunDir.y, z: sunDir.z, turb: 10, ray: 3 }); addGround(0x9c8f7d); renderer.toneMappingExposure = (opts.exposure ?? 1) * 0.95;
  } else if (preset === 'night') {
    scene.background = new THREE.Color(0x0a1530); V.sun.intensity = 0.15; V.sun.color.set(0x9db4ff); V.sun.castShadow = false;
    V.hemi.color.set(0x34456e); V.hemi.groundColor.set(0x0b0d14); V.hemi.intensity = 0.25; scene.environmentIntensity = 0.06;
    addGround(0x2a2d33); ceilingLights(3.2);
    // glowing windows and lamp shades
    V.world.traverse(o => { if (!o.userData?.isFaces) return; const arr = Array.isArray(o.material) ? o.material : [o.material]; const nm = arr.map(m => { const id = m.userData?.matId; if (id === 'glass' || (id === 'beige' && lampLike(o.parent?.parent || {}))) { const c = m.clone(); c.emissive = new THREE.Color(0xffc47a); c.emissiveIntensity = id === 'glass' ? 0.6 : 1.4; return c; } return m; }); if (nm.some((m, i) => m !== arr[i])) { matSwaps.push([o, o.material]); o.material = Array.isArray(o.material) ? nm : nm[0]; } });
    bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.5, 0.88); renderer.toneMappingExposure = (opts.exposure ?? 1) * 1.1;
  } else if (preset === 'interior') {
    addSky({ x: si.x, y: Math.max(0.05, si.y), z: si.z }); addGround(0xb9b6a8); scene.environmentIntensity = 0.7; V.hemi.intensity = 0.8; ceilingLights(1.6, 0xfff1dc, true);
    renderer.toneMappingExposure = (opts.exposure ?? 1) * 1.25;
  } else if (preset === 'studio' || preset === 'clay') {
    scene.background = new THREE.Color(preset === 'studio' ? 0xf3f3f1 : 0xe9ecef); scene.environmentIntensity = preset === 'studio' ? 0.9 : 0.75; V.hemi.intensity = 0.6;
    const g = addGround(preset === 'studio' ? 0xf3f3f1 : 0xe9ecef); g.material.roughness = 0.95;
    // key light from the camera's upper left
    const cd = new THREE.Vector3(); camera.getWorldDirection(cd); const right = new THREE.Vector3().crossVectors(cd, new THREE.Vector3(0, 1, 0)).normalize();
    sunDir.copy(cd).negate().addScaledVector(right, -0.8).add(new THREE.Vector3(0, 1.4, 0)).normalize();
    V.sun.position.copy(center).addScaledVector(sunDir, size * 2 + 5); V.sun.target.position.copy(center); V.sun.color.set(0xffffff); V.sun.intensity = 1.6;
    const cam = V.sun.shadow.camera; const r = Math.max(2, size); cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 0.1; cam.far = size * 6 + 20; cam.updateProjectionMatrix(); V.sun.shadow.radius = 8;
    if (preset === 'clay') { const clay = new THREE.MeshStandardMaterial({ color: 0xf2f0ec, roughness: 0.9 }); const glassC = new THREE.MeshStandardMaterial({ color: 0xcfe3ea, roughness: 0.1, transparent: true, opacity: 0.35 }); temp.push({ material: clay }, { material: glassC }); V.world.traverse(o => { if (o.userData?.isFaces || o.userData?.isSculpt) { matSwaps.push([o, o.material]); const arr = Array.isArray(o.material) ? o.material : [o.material]; const nm = arr.map(m => m.userData?.matId === 'glass' ? glassC : clay); o.material = Array.isArray(o.material) ? nm : nm[0]; } }); }
  } else if (preset === 'photo') {
    if (V.photo) { const t = V.photo.clone(); t.needsUpdate = true; coverTexture(t, w / h); scene.background = t; temp.push({ material: t }); } else scene.background = new THREE.Color(0xe9eef3);
    addGround(0, new THREE.ShadowMaterial({ opacity: 0.35 })); scene.environmentIntensity = 0.7;
  }
  V.grid.visible = V.axes.visible = V.overlay.visible = V.ground.visible = false;
  const gizmos = V.gizmo ? [[V.gizmo, V.gizmo.visible]] : []; if (V.gizmo) V.gizmo.visible = false;
  V.labels.domElement.style.display = 'none';
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1); composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  if (opts.ao !== false) { const ao = new GTAOPass(scene, camera, w, h); ao.blendIntensity = preset === 'clay' ? 1 : 0.9; composer.addPass(ao); }
  if (bloom) composer.addPass(bloom);
  composer.addPass(new OutputPass());
  try { composer.addPass(new SMAAPass(w, h)); } catch (e) { }
  composer.render();
  const url = renderer.domElement.toDataURL(opts.jpeg ? 'image/jpeg' : 'image/png', 0.92);
  // restore
  composer.dispose(); pm.dispose(); env.dispose();
  matSwaps.forEach(([o, m]) => o.material = m);
  temp.forEach(t => { if (t.isObject3D) scene.remove(t); t.geometry?.dispose(); t.material?.dispose?.(); t.dispose?.(); });
  gizmos.forEach(([c, v]) => c.visible = v);
  if (camera.isPerspectiveCamera) { camera.aspect = saved.asp; camera.updateProjectionMatrix(); }
  renderer.setPixelRatio(saved.pr); renderer.setSize(saved.size.x, saved.size.y);
  renderer.toneMapping = saved.tm; renderer.toneMappingExposure = saved.exp;
  scene.background = saved.bg; scene.environment = saved.env; scene.environmentIntensity = saved.envI ?? 1;
  V.hemi.intensity = saved.hemi; V.hemi.color.copy(saved.hemiC); V.hemi.groundColor.copy(saved.hemiG);
  V.sun.castShadow = saved.cast; V.sun.shadow.mapSize.set(saved.map, saved.map); V.sun.shadow.map?.dispose(); V.sun.shadow.map = null; V.sun.intensity = saved.sunI; V.sun.color.copy(saved.sunC); V.sun.position.copy(saved.sunP);
  [V.grid.visible, V.axes.visible, V.overlay.visible, V.ground.visible] = saved.vis;
  V.labels.domElement.style.display = saved.lab;
  updateSun(); V.dirty = true;
  return url;
}

// render every saved scene with the chosen preset
export async function renderScenes(scenes, opts, onEach) {
  const out = []; const p0 = V.persp.position.clone(), t0 = V.controls.target.clone();
  for (const sc of scenes) {
    V.persp.position.fromArray(sc.pos); V.controls.target.fromArray(sc.target); V.controls.update();
    await new Promise(r => setTimeout(r, 30));
    const url = await realisticRender(opts); out.push({ name: sc.name, url }); onEach?.(out.length, scenes.length);
  }
  V.persp.position.copy(p0); V.controls.target.copy(t0); V.controls.update(); V.dirty = true;
  return out;
}

// 360° turntable video around the selection (or whole model)
export async function turntable({ seconds = 8, objs = null } = {}) {
  const canvas = V.renderer.domElement;
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => window.MediaRecorder?.isTypeSupported?.(m));
  if (!window.MediaRecorder) throw new Error('تۆمارکردنی ڤیدیۆ لەم ئامێرەدا پشتگیری ناکرێت');
  const box = new THREE.Box3(); (objs?.length ? objs : V.world.children.filter(o => o.userData?.kind && o.visible)).forEach(o => box.expandByObject(o));
  if (box.isEmpty()) throw new Error('هیچ شتێک نییە');
  const c = box.getCenter(new THREE.Vector3()); const r = box.getSize(new THREE.Vector3()).length() / 2;
  const dist = r / Math.sin(THREE.MathUtils.degToRad(V.persp.fov / 2)) * (V.persp.aspect < 1 ? 1 / V.persp.aspect : 1) * 1.05;
  const p0 = V.persp.position.clone(), t0 = V.controls.target.clone();
  const saved = { env: V.scene.environment, envI: V.scene.environmentIntensity, tm: V.renderer.toneMapping, grid: V.grid.visible, axes: V.axes.visible, gz: V.gizmo?.visible, lab: V.labels.domElement.style.display };
  const pm = new THREE.PMREMGenerator(V.renderer); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  V.scene.environment = env; V.scene.environmentIntensity = 0.6; V.renderer.toneMapping = THREE.ACESFilmicToneMapping; V.grid.visible = V.axes.visible = false; if (V.gizmo) V.gizmo.visible = false; V.labels.domElement.style.display = 'none';
  const stream = canvas.captureStream(30); const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : undefined); const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data); rec.start();
  const elev = 0.35; const t1 = performance.now(); const prevAnim = V.anim;
  await new Promise(res => { V.anim = () => { const k = Math.min(1, (performance.now() - t1) / (seconds * 1000)); const a = k * Math.PI * 2 + Math.PI / 4; V.persp.position.set(c.x + Math.cos(a) * dist * Math.cos(elev), c.y + Math.sin(elev) * dist, c.z + Math.sin(a) * dist * Math.cos(elev)); V.controls.target.copy(c); V.controls.update(); V.dirty = true; if (k >= 1) { V.anim = prevAnim; res(); } }; });
  await new Promise(r => setTimeout(r, 200)); rec.stop(); await new Promise(r => rec.onstop = r);
  V.scene.environment = saved.env; V.scene.environmentIntensity = saved.envI; V.renderer.toneMapping = saved.tm; V.grid.visible = saved.grid; V.axes.visible = saved.axes; if (V.gizmo) V.gizmo.visible = saved.gz; V.labels.domElement.style.display = saved.lab; env.dispose(); pm.dispose();
  V.persp.position.copy(p0); V.controls.target.copy(t0); V.controls.update(); V.dirty = true;
  return new Blob(chunks, { type: rec.mimeType || 'video/webm' });
}
