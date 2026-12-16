// Realistic render (environment light, sky, soft shadows, ambient occlusion)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { V, updateSun } from './viewer.js';

export async function realisticRender(opts = {}) {
  const { renderer, scene } = V; const camera = V.camera;
  const width = opts.width || 1600;
  const asp = V.container.clientWidth / V.container.clientHeight;
  const w = Math.round(width), h = Math.round(width / asp);
  const saved = {
    pr: renderer.getPixelRatio(), size: renderer.getSize(new THREE.Vector2()), tm: renderer.toneMapping, exp: renderer.toneMappingExposure,
    bg: scene.background, env: scene.environment, cast: V.sun.castShadow, map: V.sun.shadow.mapSize.x,
    vis: [V.grid.visible, V.axes.visible, V.overlay.visible, V.ground.visible], lab: V.labels.domElement.style.display, hemi: V.hemi.intensity,
  };
  const temp = [];
  updateSun();
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = opts.exposure ?? 1.0;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env; scene.environmentIntensity = 0.45;
  V.hemi.intensity = 0.5;
  const sky = new Sky(); sky.scale.setScalar(4000);
  const u = sky.material.uniforms; u.turbidity.value = 6; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  const si = V.sunInfo || { x: 0.4, y: 0.6, z: 0.3 };
  u.sunPosition.value.set(si.x, Math.max(0.02, si.y), si.z);
  scene.add(sky); temp.push(sky); scene.background = null;
  const box = new THREE.Box3().setFromObject(V.world);
  const gy = box.isEmpty() ? 0 : Math.min(0, box.min.y);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1500, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: opts.groundColor || 0xb9b6a8, roughness: 1 }));
  ground.position.y = gy - 0.003; ground.receiveShadow = true; scene.add(ground); temp.push(ground);
  V.sun.castShadow = true; V.sun.shadow.mapSize.set(4096, 4096); V.sun.shadow.map?.dispose(); V.sun.shadow.map = null;
  V.grid.visible = V.axes.visible = V.overlay.visible = V.ground.visible = false;
  const gizmos = V.gizmo ? [[V.gizmo, V.gizmo.visible]] : []; if (V.gizmo) V.gizmo.visible = false;
  V.labels.domElement.style.display = 'none';
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1); composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  if (opts.ao !== false) { const ao = new GTAOPass(scene, camera, w, h); ao.blendIntensity = 0.9; composer.addPass(ao); }
  composer.addPass(new OutputPass());
  composer.render();
  const url = renderer.domElement.toDataURL('image/png');
  // restore
  composer.dispose(); pm.dispose(); env.dispose();
  temp.forEach(t => { scene.remove(t); t.geometry?.dispose(); t.material?.dispose(); });
  gizmos.forEach(([c, v]) => c.visible = v);
  renderer.setPixelRatio(saved.pr); renderer.setSize(saved.size.x, saved.size.y);
  renderer.toneMapping = saved.tm; renderer.toneMappingExposure = saved.exp;
  scene.background = saved.bg; scene.environment = saved.env; V.hemi.intensity = saved.hemi;
  V.sun.castShadow = saved.cast; V.sun.shadow.mapSize.set(saved.map, saved.map); V.sun.shadow.map?.dispose(); V.sun.shadow.map = null;
  [V.grid.visible, V.axes.visible, V.overlay.visible, V.ground.visible] = saved.vis;
  V.labels.domElement.style.display = saved.lab;
  V.dirty = true;
  return url;
}
