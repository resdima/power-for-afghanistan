/* Shared lattice-tower geometry for the 3D line model and the winter valley. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/* ---------------- geometry helpers ---------------- */
export const UP = new THREE.Vector3(0, 1, 0);
export function member(list, a, b, t) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length(); if (len < 1e-4) return;
  const g = new THREE.BoxGeometry(t, len, t);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  list.push(g);
}
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// lattice tower, line runs along x; arms reach out along z
export const TH = 26, LV = [0, 3.6, 7, 10.2, 13.2, 15.8, 18.5, 20.8, 23, 25];
export const halfW = (y) => THREE.MathUtils.lerp(3.3, 0.85, Math.pow(Math.min(y, 25) / 25, 0.72));
export const ARMS = [{ y: 18.5, L: 5.4 }, { y: 23, L: 4.4 }];
export function towerGeometry() {
  const L = [];
  for (let i = 0; i < LV.length - 1; i++) {
    const y0 = LV[i], y1 = LV[i + 1], w0 = halfW(y0), w1 = halfW(y1);
    const c0 = [V(-w0, y0, -w0), V(w0, y0, -w0), V(w0, y0, w0), V(-w0, y0, w0)];
    const c1 = [V(-w1, y1, -w1), V(w1, y1, -w1), V(w1, y1, w1), V(-w1, y1, w1)];
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      member(L, c0[k], c1[k], 0.24);                 // legs
      member(L, c1[k], c1[n], 0.09);                 // horizontals
      member(L, c0[k], c1[n], 0.065);                // X bracing
      member(L, c0[n], c1[k], 0.065);
    }
    if (i % 2 === 0) { member(L, c1[0], c1[2], 0.05); member(L, c1[1], c1[3], 0.05); }
  }
  // peak with earth-wire point
  const wt = halfW(25), pk = V(0, 28.2, 0);
  [V(-wt, 25, -wt), V(wt, 25, -wt), V(wt, 25, wt), V(-wt, 25, wt)].forEach((p) => member(L, p, pk, 0.12));
  // cross arms: triangular trusses on both sides
  ARMS.forEach((a) => {
    [-1, 1].forEach((s) => {
      const w = halfW(a.y), tip = V(0, a.y, s * (w + a.L));
      const rb0 = V(-w, a.y, s * w), rb1 = V(w, a.y, s * w), rt = V(0, a.y + 1.7, s * w);
      member(L, rb0, tip, 0.14); member(L, rb1, tip, 0.14); member(L, rt, tip, 0.12);
      for (let j = 1; j < 4; j++) {
        const f = j / 4, bz = s * (w + a.L * f), top = V(0, a.y + 1.7 * (1 - f), bz);
        member(L, V(-w * (1 - f), a.y, bz), top, 0.05); member(L, V(w * (1 - f), a.y, bz), top, 0.05);
        member(L, V(-w * (1 - f), a.y, bz), V(w * (1 - f), a.y, bz), 0.05);
      }
    });
  });
  const g = mergeGeometries(L); L.forEach((x) => x.dispose());
  return g;
}
export function attach(x, s) { // conductor points at a tower
  const pts = [];
  ARMS.forEach((a) => [-1, 1].forEach((sd) => pts.push(V(x, (a.y - 2.3) * s, sd * (halfW(a.y) + a.L) * s))));
  pts.push(V(x, 28.2 * s, 0));
  return pts;
}

