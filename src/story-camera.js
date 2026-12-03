import { DynamicDrawUsage, MathUtils, Vector3 } from 'three';

const offset = new Vector3(-4.85, 0.9, 3.95),
  back = offset.clone().normalize();
const right = new Vector3(0, 1, 0).cross(back).normalize(),
  up = back.clone().cross(right);
const cornersByGeometry = new WeakMap(),
  projected = [],
  point = new Vector3();

function meshCorners(geometry, refreshBounds) {
  let corners = cornersByGeometry.get(geometry);
  // Hands deform on the CPU. Refresh their local bounds at the shutter; ordinary
  // frames only transform eight cached corners, never scan the model's vertices.
  if (
    !corners ||
    (refreshBounds && geometry.getAttribute('position')?.usage === DynamicDrawUsage)
  ) {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box || box.isEmpty()) return [];
    corners = [];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) corners.push(new Vector3(x, y, z));
    cornersByGeometry.set(geometry, corners);
  }
  return corners;
}

export function arrivalCameraPose(
  roadX,
  height,
  station,
  aspect,
  { fov = 48, subjects = [], refreshBounds = false } = {},
) {
  const target = new Vector3(roadX + 1.05, height + 1.15, -station - 0.15);
  const safeAspect = Math.max(0.1, Number.isFinite(aspect) ? aspect : 1),
    safeFov = MathUtils.clamp(Number.isFinite(fov) ? fov : 48, 10, 110);
  projected.length = 0;
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  function visit(object) {
    if (object.isMesh && object.geometry) {
      for (const corner of meshCorners(object.geometry, refreshBounds)) {
        point.copy(corner).applyMatrix4(object.matrixWorld).sub(target);
        const x = point.dot(right),
          y = point.dot(up),
          z = point.dot(back);
        if (!Number.isFinite(x + y + z)) continue;
        projected.push(x, y, z);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
    }
    for (const child of object.children) if (child.visible) visit(child);
  }
  for (const subject of subjects) {
    if (!subject) continue;
    subject.updateWorldMatrix(true, true);
    // The two roots briefly hide while eating inside. Their framing must remain
    // stable through that scene; intentionally hidden child props stay excluded.
    visit(subject);
  }
  if (!projected.length)
    return {
      position: offset
        .clone()
        .multiplyScalar(Math.max(1, 0.64 / safeAspect))
        .add(target),
      target,
    };
  const cx = (minX + maxX) / 2,
    cy = (minY + maxY) / 2,
    cz = (minZ + maxZ) / 2;
  target.addScaledVector(right, cx).addScaledVector(up, cy).addScaledVector(back, cz);
  // Fit in the actual camera plane, including depth, with 5% clear space on each
  // edge. Keep the familiar angle and landscape distance, only pulling back as
  // much as the real bikes and the current lens require.
  const tanY = Math.tan(MathUtils.degToRad(safeFov / 2)) * 0.9,
    tanX = tanY * safeAspect;
  let distance = offset.length();
  for (let i = 0; i < projected.length; i += 3) {
    const z = projected[i + 2] - cz;
    distance = Math.max(
      distance,
      z + Math.abs(projected[i] - cx) / tanX,
      z + Math.abs(projected[i + 1] - cy) / tanY,
    );
  }
  return { position: back.clone().multiplyScalar(distance).add(target), target };
}
