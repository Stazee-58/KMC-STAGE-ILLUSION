import * as THREE from 'three';
import type { MotionStep, PropPart } from '../types/illusion';
import { applyEasing, type EvaluatedTransform, getPivotOffsetCm } from './animation';

const DEG_TO_RAD = Math.PI / 180;
const EPS = 1e-6;
const FLOOR_TOLERANCE_CM = -0.05;
const DEFAULT_SKIN_CM = 0.02;
const BINARY_SEARCH_STEPS = 12;

export interface PartWorldFrame {
  pivotWorldCm: THREE.Vector3;
  centerWorldCm: THREE.Vector3;
  rotationEuler: THREE.Euler;
  axes: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
}

export interface OBB {
  center: THREE.Vector3; // cm
  halfExtents: THREE.Vector3; // cm
  axes: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; // unit vectors
}

interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface CollisionPair {
  partAId: string;
  partBId: string;
  partAName: string;
  partBName: string;
  depthCm: number;
}

export interface FloorViolation {
  partId: string;
  partName: string;
  depthCm: number;
}

export interface BlockedMotion {
  stepId: string;
  stepName: string;
  movingPartId: string;
  movingPartName: string;
  obstacleId: string;
  obstacleName: string;
}

export interface SceneEvaluationResult {
  transforms: Record<string, EvaluatedTransform>;
  collisions: CollisionPair[];
  floorViolations: FloorViolation[];
  blockedMotions: BlockedMotion[];
  collidingPartIds: Set<string>;
}

/**
 * Exact hinge-locked world frame for a part.
 * Pivot world position stays locked at `pos + unrotated(pivotOffset)`.
 * Rotating the part swings its mesh center around that fixed pivot point.
 */
export function computePartWorldFrame(
  part: PropPart,
  transform: Pick<EvaluatedTransform, 'position' | 'rotation'>
): PartWorldFrame {
  const pivotOffsetCm = getPivotOffsetCm(part.dimensions, part.pivot);
  const pivotWorldCm = new THREE.Vector3(
    transform.position[0] + pivotOffsetCm[0],
    transform.position[1] + pivotOffsetCm[1],
    transform.position[2] + pivotOffsetCm[2]
  );
  const rotationEuler = new THREE.Euler(
    transform.rotation[0] * DEG_TO_RAD,
    transform.rotation[1] * DEG_TO_RAD,
    transform.rotation[2] * DEG_TO_RAD,
    'XYZ'
  );
  const negPivot = new THREE.Vector3(
    -pivotOffsetCm[0],
    -pivotOffsetCm[1],
    -pivotOffsetCm[2]
  ).applyEuler(rotationEuler);
  const centerWorldCm = pivotWorldCm.clone().add(negPivot);

  const ax = new THREE.Vector3(1, 0, 0).applyEuler(rotationEuler).normalize();
  const ay = new THREE.Vector3(0, 1, 0).applyEuler(rotationEuler).normalize();
  const az = new THREE.Vector3(0, 0, 1).applyEuler(rotationEuler).normalize();

  return {
    pivotWorldCm,
    centerWorldCm,
    rotationEuler,
    axes: [ax, ay, az],
  };
}

function makeSubObb(
  frame: PartWorldFrame,
  localOffsetCm: [number, number, number],
  fullSizeCm: [number, number, number],
  skinCm: number
): OBB {
  const [lx, ly, lz] = localOffsetCm;
  const center = frame.centerWorldCm
    .clone()
    .addScaledVector(frame.axes[0], lx)
    .addScaledVector(frame.axes[1], ly)
    .addScaledVector(frame.axes[2], lz);
  const halfExtents = new THREE.Vector3(
    Math.max(0.05, fullSizeCm[0] / 2 - skinCm),
    Math.max(0.05, fullSizeCm[1] / 2 - skinCm),
    Math.max(0.05, fullSizeCm[2] / 2 - skinCm)
  );
  return {
    center,
    halfExtents,
    axes: frame.axes,
  };
}

/**
 * Generates exact OBB collider(s) for a part in centimeters.
 * Hollow frames decompose into 4 separate perimeter bar OBBs.
 * Right-triangle wedges decompose into 3 conservative stepped slices.
 */
export function getPartColliders(
  part: PropPart,
  transform: Pick<EvaluatedTransform, 'position' | 'rotation'>,
  skinCm = DEFAULT_SKIN_CM
): OBB[] {
  const frame = computePartWorldFrame(part, transform);
  const w = Math.max(0.5, part.dimensions[0]);
  const h = Math.max(0.5, part.dimensions[1]);
  const d = Math.max(0.5, part.dimensions[2]);

  switch (part.shape) {
    case 'frame': {
      const t = Math.min(Math.max(1, part.frameThickness ?? 5), Math.min(w, h) * 0.45);
      const innerH = Math.max(0.5, h - 2 * t);
      return [
        // Top bar
        makeSubObb(frame, [0, h / 2 - t / 2, 0], [w, t, d], skinCm),
        // Bottom bar
        makeSubObb(frame, [0, -h / 2 + t / 2, 0], [w, t, d], skinCm),
        // Left bar
        makeSubObb(frame, [-w / 2 + t / 2, 0, 0], [t, innerH, d], skinCm),
        // Right bar
        makeSubObb(frame, [w / 2 - t / 2, 0, 0], [t, innerH, d], skinCm),
      ];
    }
    case 'wedge': {
      const slices = 3;
      const sliceW = w / slices;
      const result: OBB[] = [];
      for (let i = 0; i < slices; i++) {
        // Conservative height matching left edge of slice (x goes from -w/2 to +w/2)
        const sliceH = Math.max(0.5, h * (1 - i / slices));
        const localX = -w / 2 + (i + 0.5) * sliceW;
        const localY = -h / 2 + sliceH / 2;
        result.push(makeSubObb(frame, [localX, localY, 0], [sliceW, sliceH, d], skinCm));
      }
      return result;
    }
    case 'curtain': {
      const curtainThickness = Math.min(d, 6.4);
      return [makeSubObb(frame, [0, 0, 0], [w, h, curtainThickness], skinCm)];
    }
    case 'box':
    case 'cylinder':
    case 'mirror_panel':
    default:
      return [makeSubObb(frame, [0, 0, 0], [w, h, d], skinCm)];
  }
}

export function getObbMinY(obb: OBB): number {
  const extentY =
    Math.abs(obb.axes[0].y) * obb.halfExtents.x +
    Math.abs(obb.axes[1].y) * obb.halfExtents.y +
    Math.abs(obb.axes[2].y) * obb.halfExtents.z;
  return obb.center.y - extentY;
}

function getObbAabb(obb: OBB): AABB {
  const ex =
    Math.abs(obb.axes[0].x) * obb.halfExtents.x +
    Math.abs(obb.axes[1].x) * obb.halfExtents.y +
    Math.abs(obb.axes[2].x) * obb.halfExtents.z;
  const ey =
    Math.abs(obb.axes[0].y) * obb.halfExtents.x +
    Math.abs(obb.axes[1].y) * obb.halfExtents.y +
    Math.abs(obb.axes[2].y) * obb.halfExtents.z;
  const ez =
    Math.abs(obb.axes[0].z) * obb.halfExtents.x +
    Math.abs(obb.axes[1].z) * obb.halfExtents.y +
    Math.abs(obb.axes[2].z) * obb.halfExtents.z;
  return {
    minX: obb.center.x - ex,
    maxX: obb.center.x + ex,
    minY: obb.center.y - ey,
    maxY: obb.center.y + ey,
    minZ: obb.center.z - ez,
    maxZ: obb.center.z + ez,
  };
}

function aabbOverlaps(a: AABB, b: AABB): boolean {
  return (
    a.minX <= b.maxX &&
    a.maxX >= b.minX &&
    a.minY <= b.maxY &&
    a.maxY >= b.minY &&
    a.minZ <= b.maxZ &&
    a.maxZ >= b.minZ
  );
}

function mergeAabbs(aabbs: AABB[]): AABB {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const box of aabbs) {
    if (box.minX < minX) minX = box.minX;
    if (box.maxX > maxX) maxX = box.maxX;
    if (box.minY < minY) minY = box.minY;
    if (box.maxY > maxY) maxY = box.maxY;
    if (box.minZ < minZ) minZ = box.minZ;
    if (box.maxZ > maxZ) maxZ = box.maxZ;
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function projectObbRadius(obb: OBB, axis: THREE.Vector3): number {
  return (
    Math.abs(obb.axes[0].dot(axis)) * obb.halfExtents.x +
    Math.abs(obb.axes[1].dot(axis)) * obb.halfExtents.y +
    Math.abs(obb.axes[2].dot(axis)) * obb.halfExtents.z
  );
}

/**
 * Full 15-axis Separating Axis Theorem test between two 3D OBBs.
 * Returns overlap depth in cm and MTV pointing from B toward A (to push A out of B).
 */
export function testObbOverlap(
  a: OBB,
  b: OBB
): { overlapping: boolean; depthCm: number; mtv: THREE.Vector3 } {
  const tVec = a.center.clone().sub(b.center);
  let minOverlap = Infinity;
  const bestAxis = new THREE.Vector3(0, 1, 0);

  const testAxis = (rawAxis: THREE.Vector3): boolean => {
    const lenSq = rawAxis.lengthSq();
    if (lenSq < EPS) return true; // parallel / degenerate cross product — skip
    const axis = rawAxis.clone().divideScalar(Math.sqrt(lenSq));
    const ra = projectObbRadius(a, axis);
    const rb = projectObbRadius(b, axis);
    const dist = Math.abs(tVec.dot(axis));
    const overlap = ra + rb - dist;
    if (overlap <= 0) return false; // separating axis found
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis.copy(axis);
      if (tVec.dot(axis) < 0) bestAxis.negate();
    }
    return true;
  };

  for (let i = 0; i < 3; i++) {
    if (!testAxis(a.axes[i])) {
      return { overlapping: false, depthCm: 0, mtv: new THREE.Vector3() };
    }
  }
  for (let j = 0; j < 3; j++) {
    if (!testAxis(b.axes[j])) {
      return { overlapping: false, depthCm: 0, mtv: new THREE.Vector3() };
    }
  }
  const cross = new THREE.Vector3();
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      cross.crossVectors(a.axes[i], b.axes[j]);
      if (!testAxis(cross)) {
        return { overlapping: false, depthCm: 0, mtv: new THREE.Vector3() };
      }
    }
  }

  return {
    overlapping: true,
    depthCm: minOverlap,
    mtv: bestAxis.multiplyScalar(minOverlap),
  };
}

function testCollidersOverlap(
  aList: OBB[],
  bList: OBB[]
): { overlapping: boolean; depthCm: number; mtv: THREE.Vector3 } {
  let maxDepth = 0;
  let bestMtv = new THREE.Vector3();
  let hit = false;

  for (const oa of aList) {
    for (const ob of bList) {
      const res = testObbOverlap(oa, ob);
      if (res.overlapping && res.depthCm > maxDepth) {
        hit = true;
        maxDepth = res.depthCm;
        bestMtv = res.mtv;
      }
    }
  }
  return { overlapping: hit, depthCm: maxDepth, mtv: bestMtv };
}

function isPartActiveCollider(part: PropPart, transform: EvaluatedTransform): boolean {
  return part.visible && transform.opacityMultiplier > 0.08;
}

export function detectSceneCollisions(
  parts: PropPart[],
  transforms: Record<string, EvaluatedTransform>
): {
  collisions: CollisionPair[];
  floorViolations: FloorViolation[];
  collidingPartIds: Set<string>;
} {
  const collisions: CollisionPair[] = [];
  const floorViolations: FloorViolation[] = [];
  const collidingPartIds = new Set<string>();

  const activeItems: Array<{ part: PropPart; obbs: OBB[]; aabb: AABB }> = [];

  for (const part of parts) {
    const tr = transforms[part.id] ?? {
      position: part.position,
      rotation: part.rotation,
      opacityMultiplier: 1,
    };
    if (!isPartActiveCollider(part, tr)) continue;
    const obbs = getPartColliders(part, tr);
    const aabbs = obbs.map(getObbAabb);
    const merged = mergeAabbs(aabbs);

    // Check stage floor Y >= 0
    if (merged.minY < FLOOR_TOLERANCE_CM) {
      floorViolations.push({
        partId: part.id,
        partName: part.name,
        depthCm: Math.round(-merged.minY * 10) / 10,
      });
      collidingPartIds.add(part.id);
    }

    activeItems.push({ part, obbs, aabb: merged });
  }

  for (let i = 0; i < activeItems.length; i++) {
    const itemA = activeItems[i];
    for (let j = i + 1; j < activeItems.length; j++) {
      const itemB = activeItems[j];
      if (!aabbOverlaps(itemA.aabb, itemB.aabb)) continue;
      const res = testCollidersOverlap(itemA.obbs, itemB.obbs);
      if (res.overlapping) {
        collisions.push({
          partAId: itemA.part.id,
          partBId: itemB.part.id,
          partAName: itemA.part.name,
          partBName: itemB.part.name,
          depthCm: Math.round(res.depthCm * 10) / 10,
        });
        collidingPartIds.add(itemA.part.id);
        collidingPartIds.add(itemB.part.id);
      }
    }
  }

  return { collisions, floorViolations, collidingPartIds };
}

function findFirstHit(
  candidatePart: PropPart,
  candidateTransform: Pick<EvaluatedTransform, 'position' | 'rotation'>,
  obstacles: Array<{ part: PropPart; obbs: OBB[]; aabb: AABB }>
): { hit: boolean; obstacleName: string | null } {
  const obbs = getPartColliders(candidatePart, candidateTransform);
  const aabb = mergeAabbs(obbs.map(getObbAabb));
  if (aabb.minY < FLOOR_TOLERANCE_CM) {
    return { hit: true, obstacleName: 'Mặt sàn sân khấu' };
  }
  for (const obs of obstacles) {
    if (!aabbOverlaps(aabb, obs.aabb)) continue;
    const res = testCollidersOverlap(obbs, obs.obbs);
    if (res.overlapping) {
      return { hit: true, obstacleName: obs.part.name };
    }
  }
  return { hit: false, obstacleName: null };
}

function lerpTuple(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function roundTuple(v: [number, number, number]): [number, number, number] {
  return [
    Math.round(v[0] * 10) / 10,
    Math.round(v[1] * 10) / 10,
    Math.round(v[2] * 10) / 10,
  ];
}

/**
 * Clamps a Design Mode edit (position, rotation, dimensions) so the part never
 * penetrates the stage floor or any other visible part.
 */
export function clampPartPatchAgainstObstacles(
  parts: PropPart[],
  targetId: string,
  patch: Partial<PropPart>
): { safePatch: Partial<PropPart>; blockedBy: string | null } {
  const original = parts.find((p) => p.id === targetId);
  if (!original) return { safePatch: patch, blockedBy: null };

  const affectsGeometry =
    patch.position !== undefined ||
    patch.rotation !== undefined ||
    patch.dimensions !== undefined ||
    patch.pivot !== undefined ||
    patch.shape !== undefined ||
    patch.frameThickness !== undefined;

  if (!affectsGeometry) return { safePatch: patch, blockedBy: null };

  const candidate: PropPart = {
    ...original,
    ...patch,
    dimensions: patch.dimensions
      ? ([...patch.dimensions] as [number, number, number])
      : ([...original.dimensions] as [number, number, number]),
    position: patch.position
      ? ([...patch.position] as [number, number, number])
      : ([...original.position] as [number, number, number]),
    rotation: patch.rotation
      ? ([...patch.rotation] as [number, number, number])
      : ([...original.rotation] as [number, number, number]),
  };

  let blockedBy: string | null = null;
  const safePatch: Partial<PropPart> = { ...patch };

  // 1. Always lift above stage floor (Y >= 0)
  const floorTestObbs = getPartColliders(candidate, candidate, 0);
  const minY = Math.min(...floorTestObbs.map(getObbMinY));
  if (minY < -0.02) {
    candidate.position[1] = Math.round((candidate.position[1] - minY) * 10) / 10;
    safePatch.position = [...candidate.position] as [number, number, number];
    blockedBy = 'Mặt sàn sân khấu';
  }

  // If hidden, no obstacle checks needed
  if (!candidate.visible) {
    return { safePatch, blockedBy };
  }

  const obstacles = parts
    .filter((p) => p.id !== targetId && p.visible)
    .map((p) => {
      const obbs = getPartColliders(p, p);
      return { part: p, obbs, aabb: mergeAabbs(obbs.map(getObbAabb)) };
    });

  // Check if original state already overlaps something — if so, allow moves that do not worsen overlap
  const sweepSamples = [0.25, 0.5, 0.75, 1.0];
  let firstHitT = -1;
  let lastClearT = 0;
  let hitObstacle: string | null = null;

  for (const t of sweepSamples) {
    const samplePart: PropPart = {
      ...candidate,
      position: lerpTuple(original.position, candidate.position, t),
      rotation: lerpTuple(original.rotation, candidate.rotation, t),
      dimensions: lerpTuple(original.dimensions, candidate.dimensions, t),
    };
    const res = findFirstHit(samplePart, samplePart, obstacles);
    if (res.hit) {
      firstHitT = t;
      hitObstacle = res.obstacleName;
      break;
    }
    lastClearT = t;
  }

  if (firstHitT === -1) {
    return { safePatch, blockedBy };
  }

  // If original position already collides with the same obstacle and user is moving out, check endpoint only
  const startCheck = findFirstHit(original, original, obstacles);
  if (startCheck.hit) {
    const endObbs = getPartColliders(candidate, candidate);
    const startObbs = getPartColliders(original, original);
    let maxEndDepth = 0;
    let maxStartDepth = 0;
    for (const obs of obstacles) {
      const endRes = testCollidersOverlap(endObbs, obs.obbs);
      const startRes = testCollidersOverlap(startObbs, obs.obbs);
      if (endRes.depthCm > maxEndDepth) maxEndDepth = endRes.depthCm;
      if (startRes.depthCm > maxStartDepth) maxStartDepth = startRes.depthCm;
    }
    if (maxEndDepth <= maxStartDepth) {
      return { safePatch, blockedBy };
    }
  }

  // Binary search for exact contact tSafe on [lastClearT, firstHitT]
  let lo = lastClearT;
  let hi = firstHitT;
  for (let iter = 0; iter < BINARY_SEARCH_STEPS; iter++) {
    const mid = (lo + hi) / 2;
    const midPart: PropPart = {
      ...candidate,
      position: lerpTuple(original.position, candidate.position, mid),
      rotation: lerpTuple(original.rotation, candidate.rotation, mid),
      dimensions: lerpTuple(original.dimensions, candidate.dimensions, mid),
    };
    const res = findFirstHit(midPart, midPart, obstacles);
    if (res.hit) {
      hi = mid;
      hitObstacle = res.obstacleName ?? hitObstacle;
    } else {
      lo = mid;
    }
  }

  if (patch.position !== undefined) {
    safePatch.position = roundTuple(lerpTuple(original.position, candidate.position, lo));
  }
  if (patch.rotation !== undefined) {
    safePatch.rotation = roundTuple(lerpTuple(original.rotation, candidate.rotation, lo));
  }
  if (patch.dimensions !== undefined) {
    safePatch.dimensions = roundTuple(lerpTuple(original.dimensions, candidate.dimensions, lo));
  }

  return {
    safePatch,
    blockedBy: hitObstacle ?? blockedBy ?? 'vật cản khác',
  };
}

/**
 * Finds the nearest collision-free position above Y = 0 for a newly added or duplicated part.
 */
export function findClearSpawnPosition(
  existingParts: PropPart[],
  candidatePart: PropPart
): [number, number, number] {
  const basePos: [number, number, number] = [...candidatePart.position];
  const floorTest = getPartColliders(candidatePart, candidatePart, 0);
  const minY = Math.min(...floorTest.map(getObbMinY));
  if (minY < 0) {
    basePos[1] = Math.round((basePos[1] - minY) * 10) / 10;
  }

  const obstacles = existingParts
    .filter((p) => p.visible)
    .map((p) => {
      const obbs = getPartColliders(p, p);
      return { part: p, obbs, aabb: mergeAabbs(obbs.map(getObbAabb)) };
    });

  const testPos = (pos: [number, number, number]): boolean => {
    const res = findFirstHit({ ...candidatePart, position: pos }, { position: pos, rotation: candidatePart.rotation }, obstacles);
    return !res.hit;
  };

  if (testPos(basePos)) return roundTuple(basePos);

  const stepX = Math.max(25, candidatePart.dimensions[0] * 0.45);
  const stepZ = Math.max(25, candidatePart.dimensions[2] * 0.45);
  const maxRing = 12;

  for (let ring = 1; ring <= maxRing; ring++) {
    const candidates: Array<[number, number, number]> = [
      [basePos[0] + ring * stepX, basePos[1], basePos[2]],
      [basePos[0] - ring * stepX, basePos[1], basePos[2]],
      [basePos[0], basePos[1], basePos[2] + ring * stepZ],
      [basePos[0], basePos[1], basePos[2] - ring * stepZ],
      [basePos[0] + ring * stepX, basePos[1], basePos[2] + ring * stepZ],
      [basePos[0] - ring * stepX, basePos[1], basePos[2] + ring * stepZ],
      [basePos[0] + ring * stepX, basePos[1], basePos[2] - ring * stepZ],
      [basePos[0] - ring * stepX, basePos[1], basePos[2] - ring * stepZ],
    ];
    for (const c of candidates) {
      if (testPos(c)) return roundTuple(c);
    }
  }

  // Fallback: stack cleanly above highest obstacle
  const maxTopY = obstacles.reduce((acc, o) => Math.max(acc, o.aabb.maxY), 0);
  const halfH = candidatePart.dimensions[1] / 2;
  return roundTuple([basePos[0], maxTopY + halfH + 1, basePos[2]]);
}

/**
 * Iteratively separates overlapping non-locked parts along Minimum Translation Vectors
 * and lifts any part below the stage floor.
 */
export function resolveAllCollisions(parts: PropPart[]): PropPart[] {
  const nextParts: PropPart[] = parts.map((p) => ({
    ...p,
    dimensions: [...p.dimensions] as [number, number, number],
    position: [...p.position] as [number, number, number],
    rotation: [...p.rotation] as [number, number, number],
  }));

  const maxIterations = 24;
  for (let iter = 0; iter < maxIterations; iter++) {
    let movedAny = false;

    // Floor lift pass
    for (const part of nextParts) {
      if (!part.visible) continue;
      const obbs = getPartColliders(part, part, 0);
      const minY = Math.min(...obbs.map(getObbMinY));
      if (minY < -0.02) {
        part.position[1] = Math.round((part.position[1] - minY + 0.1) * 10) / 10;
        movedAny = true;
      }
    }

    // Pair separation pass
    for (let i = 0; i < nextParts.length; i++) {
      const partA = nextParts[i];
      if (!partA.visible) continue;
      for (let j = i + 1; j < nextParts.length; j++) {
        const partB = nextParts[j];
        if (!partB.visible) continue;

        const obbsA = getPartColliders(partA, partA);
        const obbsB = getPartColliders(partB, partB);
        if (!aabbOverlaps(mergeAabbs(obbsA.map(getObbAabb)), mergeAabbs(obbsB.map(getObbAabb)))) {
          continue;
        }
        const res = testCollidersOverlap(obbsA, obbsB);
        if (!res.overlapping) continue;

        movedAny = true;
        const push = res.mtv.clone();
        const extra = 0.25; // crisp 2.5 mm gap
        if (push.lengthSq() > EPS) {
          push.normalize().multiplyScalar(res.depthCm + extra);
        }

        if (!partA.locked && !partB.locked) {
          partA.position[0] += push.x * 0.5;
          partA.position[1] += push.y * 0.5;
          partA.position[2] += push.z * 0.5;
          partB.position[0] -= push.x * 0.5;
          partB.position[1] -= push.y * 0.5;
          partB.position[2] -= push.z * 0.5;
        } else if (!partA.locked) {
          partA.position[0] += push.x;
          partA.position[1] += push.y;
          partA.position[2] += push.z;
        } else if (!partB.locked) {
          partB.position[0] -= push.x;
          partB.position[1] -= push.y;
          partB.position[2] -= push.z;
        }
      }
    }

    if (!movedAny) break;
  }

  for (const part of nextParts) {
    part.position = roundTuple(part.position);
    const obbs = getPartColliders(part, part, 0);
    const minY = Math.min(...obbs.map(getObbMinY));
    if (minY < -0.02) {
      part.position[1] = Math.round((part.position[1] - minY) * 10) / 10;
    }
  }

  return nextParts;
}

/**
 * Evaluates the entire stage prop scene at a given simulation time.
 * When `preventCollisions` is true, every motion step sweeps its moving group
 * against static/external obstacles and the stage floor so nothing tunnels or clips.
 */
export function evaluateSceneAtTime(
  parts: PropPart[],
  steps: MotionStep[],
  time: number,
  preventCollisions: boolean
): SceneEvaluationResult {
  const transforms: Record<string, EvaluatedTransform> = {};
  const partMap = new Map<string, PropPart>();

  for (const part of parts) {
    partMap.set(part.id, part);
    transforms[part.id] = {
      position: [...part.position],
      rotation: [...part.rotation],
      opacityMultiplier: 1,
    };
  }

  const blockedMotions: BlockedMotion[] = [];
  const sortedSteps = [...steps].sort((a, b) => a.startTime - b.startTime);

  // Group steps that share the same startTime so synchronized mechanical assemblies
  // (e.g. a tabletop and its perimeter frame tilting together) move in exact lockstep.
  const batches: MotionStep[][] = [];
  for (const step of sortedSteps) {
    if (time <= step.startTime || step.partIds.length === 0) continue;
    const prevBatch = batches[batches.length - 1];
    if (
      prevBatch &&
      step.actionType !== 'opacity' &&
      prevBatch[0].actionType !== 'opacity' &&
      Math.abs(prevBatch[0].startTime - step.startTime) < 0.001
    ) {
      prevBatch.push(step);
    } else {
      batches.push([step]);
    }
  }

  for (const batch of batches) {
    if (batch.length === 1 && batch[0].actionType === 'opacity') {
      const step = batch[0];
      const dur = Math.max(0.05, step.duration);
      const rawProgress = Math.min(1, (time - step.startTime) / dur);
      const targetP = applyEasing(rawProgress, step.easing);
      if (typeof step.targetOpacity === 'number') {
        const target = Math.max(0, Math.min(1, step.targetOpacity));
        for (const pid of step.partIds) {
          const tr = transforms[pid];
          if (tr) {
            tr.opacityMultiplier = tr.opacityMultiplier + (target - tr.opacityMultiplier) * targetP;
          }
        }
      }
      continue;
    }

    // Collect all moving parts and per-step target progress in this simultaneous batch
    const movingSet = new Set<string>();
    const stepEntries = batch.map((step) => {
      const dur = Math.max(0.05, step.duration);
      const rawProgress = Math.min(1, (time - step.startTime) / dur);
      const targetP = applyEasing(rawProgress, step.easing);
      const deltaPos: [number, number, number] =
        step.actionType === 'translate' && step.deltaPosition ? step.deltaPosition : [0, 0, 0];
      const deltaRot: [number, number, number] =
        step.actionType === 'rotate' && step.deltaRotation ? step.deltaRotation : [0, 0, 0];
      const validIds = step.partIds.filter((pid) => partMap.has(pid));
      for (const pid of validIds) movingSet.add(pid);
      return { step, validIds, targetP, deltaPos, deltaRot };
    });

    const movingIds = Array.from(movingSet);
    if (movingIds.length === 0) continue;

    // Snapshot base transforms before this batch
    const baseTransforms = new Map<string, EvaluatedTransform>();
    for (const pid of movingIds) {
      const tr = transforms[pid];
      baseTransforms.set(pid, {
        position: [...tr.position],
        rotation: [...tr.rotation],
        opacityMultiplier: tr.opacityMultiplier,
      });
    }

    const computeBatchTransform = (scale: number): Map<string, EvaluatedTransform> => {
      const out = new Map<string, EvaluatedTransform>();
      for (const pid of movingIds) {
        const base = baseTransforms.get(pid)!;
        out.set(pid, {
          position: [...base.position],
          rotation: [...base.rotation],
          opacityMultiplier: base.opacityMultiplier,
        });
      }
      for (const entry of stepEntries) {
        const p = entry.targetP * scale;
        for (const pid of entry.validIds) {
          const tr = out.get(pid)!;
          tr.position[0] += entry.deltaPos[0] * p;
          tr.position[1] += entry.deltaPos[1] * p;
          tr.position[2] += entry.deltaPos[2] * p;
          tr.rotation[0] += entry.deltaRot[0] * p;
          tr.rotation[1] += entry.deltaRot[1] * p;
          tr.rotation[2] += entry.deltaRot[2] * p;
        }
      }
      return out;
    };

    const applyScale = (scale: number) => {
      const computed = computeBatchTransform(scale);
      for (const [pid, tr] of computed.entries()) {
        transforms[pid] = tr;
      }
    };

    if (!preventCollisions) {
      applyScale(1);
      continue;
    }

    // Build obstacle list from all active parts outside this moving batch
    const obstacles: Array<{ part: PropPart; obbs: OBB[]; aabb: AABB }> = [];
    for (const part of parts) {
      if (movingSet.has(part.id)) continue;
      const tr = transforms[part.id];
      if (!isPartActiveCollider(part, tr)) continue;
      const obbs = getPartColliders(part, tr);
      obstacles.push({ part, obbs, aabb: mergeAabbs(obbs.map(getObbAabb)) });
    }

    const checkGroupAt = (
      scale: number
    ): { hit: boolean; step?: MotionStep; movingPart?: PropPart; obstacleId?: string; obstacleName?: string } => {
      const computed = computeBatchTransform(scale);
      for (const pid of movingIds) {
        const part = partMap.get(pid)!;
        const tr = computed.get(pid)!;
        if (!isPartActiveCollider(part, tr)) continue;

        const obbs = getPartColliders(part, tr);
        const aabb = mergeAabbs(obbs.map(getObbAabb));
        const ownerStep = stepEntries.find((e) => e.validIds.includes(pid))?.step ?? batch[0];

        if (aabb.minY < FLOOR_TOLERANCE_CM) {
          return {
            hit: true,
            step: ownerStep,
            movingPart: part,
            obstacleId: '__floor__',
            obstacleName: 'Mặt sàn sân khấu',
          };
        }
        for (const obs of obstacles) {
          if (!aabbOverlaps(aabb, obs.aabb)) continue;
          if (testCollidersOverlap(obbs, obs.obbs).overlapping) {
            return {
              hit: true,
              step: ownerStep,
              movingPart: part,
              obstacleId: obs.part.id,
              obstacleName: obs.part.name,
            };
          }
        }
      }
      return { hit: false };
    };

    const samples = [0.25, 0.5, 0.75, 1.0];
    let lastClear = 0;
    let firstHit = -1;
    let hitInfo: { step?: MotionStep; movingPart?: PropPart; obstacleId?: string; obstacleName?: string } | null = null;

    for (const sp of samples) {
      const res = checkGroupAt(sp);
      if (res.hit) {
        firstHit = sp;
        hitInfo = res;
        break;
      }
      lastClear = sp;
    }

    if (firstHit === -1) {
      applyScale(1);
      continue;
    }

    // Binary search for exact contact scale
    let lo = lastClear;
    let hi = firstHit;
    for (let iter = 0; iter < BINARY_SEARCH_STEPS; iter++) {
      const mid = (lo + hi) / 2;
      const res = checkGroupAt(mid);
      if (res.hit) {
        hi = mid;
        hitInfo = res;
      } else {
        lo = mid;
      }
    }

    applyScale(lo);
    if (hitInfo?.movingPart && hitInfo.obstacleId && hitInfo.obstacleName && hitInfo.step) {
      blockedMotions.push({
        stepId: hitInfo.step.id,
        stepName: hitInfo.step.name,
        movingPartId: hitInfo.movingPart.id,
        movingPartName: hitInfo.movingPart.name,
        obstacleId: hitInfo.obstacleId,
        obstacleName: hitInfo.obstacleName,
      });
    }
  }

  const detection = detectSceneCollisions(parts, transforms);

  return {
    transforms,
    collisions: detection.collisions,
    floorViolations: detection.floorViolations,
    blockedMotions,
    collidingPartIds: detection.collidingPartIds,
  };
}
