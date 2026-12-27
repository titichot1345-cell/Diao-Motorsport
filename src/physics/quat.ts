/** Quaternion helpers for the 6DOF chassis. Hamilton convention, Y-up. */

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function quatIdentity(): Quat {
  return { x: 0, y: 0, z: 0, w: 1 };
}

export function quatNormalize(q: Quat): Quat {
  const n = Math.hypot(q.x, q.y, q.z, q.w);
  if (n < 1e-12) return quatIdentity();
  return { x: q.x / n, y: q.y / n, z: q.z / n, w: q.w / n };
}

export function quatFromYaw(headingRad: number): Quat {
  const half = headingRad * 0.5;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}

export function quatFromEulerYxz(yaw: number, pitch: number, roll: number): Quat {
  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);
  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  const cr = Math.cos(roll * 0.5);
  const sr = Math.sin(roll * 0.5);
  return quatNormalize({
    w: cr * cp * cy + sr * sp * sy,
    x: sr * cp * cy - cr * sp * sy,
    y: cr * sp * cy + sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
  });
}

export function quatMul(a: Quat, b: Quat): Quat {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

export function quatRotate(q: Quat, v: Vec3): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

export function quatConjugate(q: Quat): Quat {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}

export function quatInverseRotate(q: Quat, v: Vec3): Vec3 {
  return quatRotate(quatConjugate(q), v);
}

export function yawFromQuat(q: Quat): number {
  const forward = quatRotate(q, { x: 1, y: 0, z: 0 });
  return Math.atan2(-forward.z, forward.x);
}

export function pitchFromQuat(q: Quat): number {
  const forward = quatRotate(q, { x: 1, y: 0, z: 0 });
  return Math.asin(Math.max(-1, Math.min(1, forward.y)));
}

export function rollFromQuat(q: Quat): number {
  const up = quatRotate(q, { x: 0, y: 1, z: 0 });
  const left = quatRotate(q, { x: 0, y: 0, z: 1 });
  return Math.atan2(left.y, up.y);
}

export function integrateQuat(q: Quat, omegaBody: Vec3, dtS: number): Quat {
  const omegaQuat: Quat = { x: omegaBody.x, y: omegaBody.y, z: omegaBody.z, w: 0 };
  const dq = quatMul(q, omegaQuat);
  return quatNormalize({
    x: q.x + 0.5 * dq.x * dtS,
    y: q.y + 0.5 * dq.y * dtS,
    z: q.z + 0.5 * dq.z * dtS,
    w: q.w + 0.5 * dq.w * dtS,
  });
}

export function slerpQuat(a: Quat, b: Quat, t: number): Quat {
  let bx = b.x;
  let by = b.y;
  let bz = b.z;
  let bw = b.w;
  let cos = a.x * bx + a.y * by + a.z * bz + a.w * bw;
  if (cos < 0) {
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
    cos = -cos;
  }
  if (cos > 0.9995) {
    return quatNormalize({
      x: a.x + (bx - a.x) * t,
      y: a.y + (by - a.y) * t,
      z: a.z + (bz - a.z) * t,
      w: a.w + (bw - a.w) * t,
    });
  }
  const theta = Math.acos(Math.max(-1, Math.min(1, cos)));
  const s = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / s;
  const wb = Math.sin(t * theta) / s;
  return {
    x: a.x * wa + bx * wb,
    y: a.y * wa + by * wb,
    z: a.z * wa + bz * wb,
    w: a.w * wa + bw * wb,
  };
}
