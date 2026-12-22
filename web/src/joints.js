// Joints (like "Move Rotate Open Close"): make any object slide or swing open with a tap
import * as THREE from 'three';
import { V } from './viewer.js';

export const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
export const hasJoint = o => !!o?.userData?.joint;
export function findJoint(o) { while (o && o !== V.world) { if (hasJoint(o)) return o; o = o.parent; } return null; }

// cfg: { type: 'slide'|'hinge', axis: 'x'|'y'|'z', amt: metres or degrees, edge: 'min'|'max'|'center', dir: 1|-1, time: seconds }
export function setJoint(o, cfg) {
  const old = o.userData.joint; if (old) applyJoint(o, 0); // back to closed before re-measuring
  o.updateMatrix(); o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o); const parent = o.parent || V.world;
  const lo = parent.worldToLocal(b.min.clone()), hi = parent.worldToLocal(b.max.clone());
  const mn = lo.clone().min(hi), mx = lo.clone().max(hi);
  // hinge line: along the axis, on the chosen edge of the object's box
  const pv = mn.clone().add(mx).multiplyScalar(0.5);
  const other = cfg.axis === 'y' ? 'x' : cfg.axis === 'x' ? 'y' : 'x';
  if (cfg.type === 'hinge') { if (cfg.edge === 'min') pv[other] = mn[other]; else if (cfg.edge === 'max') pv[other] = mx[other]; if (cfg.axis === 'x') pv.z = mx.z; if (cfg.axis === 'y') pv.z = mx.z; }
  o.userData.joint = { type: cfg.type, axis: cfg.axis, amt: cfg.amt, edge: cfg.edge || 'min', dir: cfg.dir || 1, time: cfg.time || 1, pv: pv.toArray(), bp: o.position.toArray(), bq: o.quaternion.toArray(), v: 0 };
}
export function removeJoint(o) { if (!hasJoint(o)) return; applyJoint(o, 0); delete o.userData.joint; }
export function applyJoint(o, v) {
  const j = o.userData.joint; if (!j) return; j.v = v;
  const bp = new THREE.Vector3().fromArray(j.bp), bq = new THREE.Quaternion().fromArray(j.bq);
  if (j.type === 'slide') { o.position.copy(bp).addScaledVector(AXES[j.axis], j.amt * j.dir * v); o.quaternion.copy(bq); }
  else {
    const pv = new THREE.Vector3().fromArray(j.pv);
    const qa = new THREE.Quaternion().setFromAxisAngle(AXES[j.axis], THREE.MathUtils.degToRad(j.amt) * j.dir * v);
    o.position.copy(bp).sub(pv).applyQuaternion(qa).add(pv); o.quaternion.copy(qa).multiply(bq);
  }
  o.updateMatrix(); V.dirty = true;
}
export function toggleJoint(o, done, force) {
  const j = o.userData.joint; if (!j) return false;
  const from = j.v || 0, to = force != null ? force : (from > 0.5 ? 0 : 1); const t0 = performance.now(); const ms = Math.max(150, (j.time || 1) * 1000);
  const prev = V.anim;
  V.anim = () => { const k = Math.min(1, (performance.now() - t0) / ms); const e = k * k * (3 - 2 * k); applyJoint(o, from + (to - from) * e); if (k >= 1) { V.anim = prev; done?.(); } };
  return true;
}
export const allJoints = () => { const r = []; V.world.traverse(o => { if (hasJoint(o)) r.push(o); }); return r; };
