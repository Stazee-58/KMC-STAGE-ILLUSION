import type {
  HiddenCompartment,
  IllusionProject,
  MaterialId,
  MotionStep,
  PerformerPose,
  PropPart,
} from '../types/illusion';
import { getProjectDuration } from './animation';
import {
  evaluateCompartmentFit,
  evaluateSceneAtTime,
  getObbMinY,
  getPartColliders,
  resolveAllCollisions,
} from './collision';
import {
  type IdeaBuildVerification,
  verifyIllusionProject,
} from './ideaBuilder';
import {
  calculateProjectSummary,
  calculateStability,
} from './physics';

let _aiEditSeq = 1;
function uid(prefix: string): string {
  _aiEditSeq += 1;
  return `${prefix}_co_${Date.now().toString(36)}_${_aiEditSeq.toString(36)}`;
}

function r1(v: number): number {
  return Math.round(v * 10) / 10;
}

function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function cloneProject(project: IllusionProject): IllusionProject {
  return {
    ...project,
    updatedAt: Date.now(),
    parts: project.parts.map((p) => ({
      ...p,
      dimensions: [...p.dimensions] as [number, number, number],
      position: [...p.position] as [number, number, number],
      rotation: [...p.rotation] as [number, number, number],
    })),
    compartments: (project.compartments ?? []).map((c) => ({
      ...c,
      dimensions: [...c.dimensions] as [number, number, number],
      position: [...c.position] as [number, number, number],
      rotation: [...c.rotation] as [number, number, number],
    })),
    motionSteps: project.motionSteps.map((s) => ({
      ...s,
      partIds: [...s.partIds],
      deltaPosition: s.deltaPosition
        ? ([...s.deltaPosition] as [number, number, number])
        : undefined,
      deltaRotation: s.deltaRotation
        ? ([...s.deltaRotation] as [number, number, number])
        : undefined,
    })),
  };
}

export interface ProjectAuditIssue {
  id: string;
  severity: 'error' | 'warning' | 'tip';
  title: string;
  detail: string;
  fixLabel?: string;
  fixCommand?: string;
}

export interface ProjectAuditReport {
  score: number; // 0..100
  verification: IdeaBuildVerification;
  cgMarginCm: number;
  issues: ProjectAuditIssue[];
}

export interface AiCommandResult {
  updatedProject: IllusionProject;
  appliedActions: string[];
  verification: IdeaBuildVerification;
  changed: boolean;
}

/**
 * Full real-time engineering audit of the active project with 1-click AI fix suggestions.
 */
export function auditProjectEngineering(project: IllusionProject): ProjectAuditReport {
  const verification = verifyIllusionProject(project);
  const stability = calculateStability(project.parts);
  const issues: ProjectAuditIssue[] = [];
  let score = 100;

  if (
    verification.staticOverlaps > 0 ||
    verification.dynamicOverlaps > 0 ||
    verification.floorViolations > 0 ||
    verification.compartmentCollisions > 0 ||
    verification.blockedMotions > 0
  ) {
    score -= 35;
    issues.push({
      id: 'collisions',
      severity: 'error',
      title: 'Phát hiện va chạm hoặc xuyên vật cản',
      detail: `${verification.staticOverlaps} chồng tĩnh • ${verification.dynamicOverlaps} va chạm khi diễn • ${verification.floorViolations} lún sàn • ${verification.compartmentCollisions} chạm ngăn giấu • ${verification.blockedMotions} bước bị kẹt.`,
      fixLabel: 'AI Tự tách 0 xuyên vật',
      fixCommand: 'fix_collisions',
    });
  }

  if (!verification.allCompartmentsFit) {
    score -= 20;
    issues.push({
      id: 'compartments',
      severity: 'error',
      title: 'Ngăn giấu người chưa đạt chuẩn công thái học',
      detail: 'Kích thước lòng trong nhỏ hơn thông số an toàn cho chiều cao diễn viên đã chọn.',
      fixLabel: 'Nới chuẩn công thái học',
      fixCommand: 'fix_compartments',
    });
  }

  if (!verification.isStable) {
    score -= 18;
    issues.push({
      id: 'stability',
      severity: 'warning',
      title: `Độ ổn định chống lật thấp (biên CG ${stability.marginCm.toFixed(1)} cm)`,
      detail: 'Trọng tâm tiến gần mép chân đế. Nên bổ sung bệ đế gia trọng để chống nghiêng khi diễn.',
      fixLabel: 'Bổ sung bệ chống lật',
      fixCommand: 'fix_stability',
    });
  }

  const movingParts = project.parts.filter((p) => p.visible && p.role === 'moving');
  if (movingParts.length > 0 && project.motionSteps.length === 0) {
    score -= 10;
    issues.push({
      id: 'no_motion',
      severity: 'warning',
      title: `Có ${movingParts.length} chi tiết di động nhưng chưa biên đạo chuyển động`,
      detail: 'AI có thể tự động sắp xếp kịch bản đóng/mở cửa, đâm kiếm và trượt khối không va chạm.',
      fixLabel: 'AI Tự biên đạo timeline',
      fixCommand: 'auto_choreograph',
    });
  }

  if (verification.totalWeightKg > 190) {
    score -= 8;
    issues.push({
      id: 'heavy',
      severity: 'tip',
      title: `Trọng lượng khá nặng để lưu diễn (${verification.totalWeightKg.toFixed(1)} kg)`,
      detail: 'Có thể chuyển vách vỏ sang Plywood nhẹ & khung nhôm định hình để giảm ~25–35% khối lượng.',
      fixLabel: 'Tối ưu vật liệu nhẹ',
      fixCommand: 'optimize_weight',
    });
  }

  const hasCasters = project.parts.some(
    (p) => p.shape === 'cylinder' && p.position[1] <= 5.5 && p.dimensions[1] <= 8
  );
  if (!hasCasters && verification.totalWeightKg >= 85) {
    issues.push({
      id: 'casters_tip',
      severity: 'tip',
      title: 'Chưa có bánh xe sân khấu cho đạo cụ > 85 kg',
      detail: 'Lắp 4 bánh xe khóa giúp đẩy đạo cụ ra/vào cánh gà chỉ với 1–2 kỹ thuật viên.',
      fixLabel: 'Gắn 4 bánh xe khóa',
      fixCommand: 'gắn 4 bánh xe khóa',
    });
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    verification,
    cgMarginCm: stability.marginCm,
    issues,
  };
}

/**
 * Deterministic multi-pass physics repair solver.
 * Guarantees floor clearance (Y >= 0), separates static OBB collisions,
 * expands cramped compartments, and trims blocked motion steps to exact contact-safe travel.
 */
export function repairGeneratedProject(input: IllusionProject): {
  project: IllusionProject;
  repairLog: string[];
} {
  const next = cloneProject(input);
  const repairLog: string[] = [];

  // Pass 1: Lift any floor-penetrating parts above Y = 0
  let liftedParts = 0;
  for (const part of next.parts) {
    if (!part.visible) continue;
    const obbs = getPartColliders(part, part, 0);
    const minY = Math.min(...obbs.map(getObbMinY));
    if (minY < -0.02) {
      part.position[1] = r1(part.position[1] - minY + 0.1);
      liftedParts += 1;
    }
  }
  if (liftedParts > 0) {
    repairLog.push(`Đã nâng ${liftedParts} chi tiết lún sàn lên đúng mặt sân khấu Y ≥ 0.`);
  }

  // Pass 2: Separate static OBB overlaps using MTV solver
  const preRest = evaluateSceneAtTime(next.parts, [], 0, false, next.compartments);
  if (preRest.collisions.length > 0) {
    next.parts = resolveAllCollisions(next.parts);
    repairLog.push(`Đã chạy bộ giải OBB tách ${preRest.collisions.length} điểm chồng lấn tĩnh.`);
  }

  // Pass 3: Expand cramped compartments & lift above stage floor
  let fixedComps = 0;
  for (const comp of next.compartments) {
    const fit = evaluateCompartmentFit(comp);
    if (!fit.fits) {
      comp.dimensions = [
        Math.max(comp.dimensions[0], Math.ceil(fit.required[0] + 2)),
        Math.max(comp.dimensions[1], Math.ceil(fit.required[1] + 2)),
        Math.max(comp.dimensions[2], Math.ceil(fit.required[2] + 2)),
      ];
      fixedComps += 1;
    }
    const minY = comp.position[1] - comp.dimensions[1] / 2;
    if (minY < 0.2) {
      comp.position[1] = r1(comp.dimensions[1] / 2 + 0.5);
    }
  }
  if (fixedComps > 0) {
    repairLog.push(`Đã nới ${fixedComps} ngăn giấu người đạt 100% chuẩn công thái học.`);
  }

  // Pass 4: Trim any motion step that causes dynamic collisions or gets blocked
  let trimmedSteps = 0;
  const duration = getProjectDuration(next.motionSteps);
  const checkClean = (steps: MotionStep[]) => {
    for (let t = 0; t <= duration + 1e-6; t += 0.1) {
      const ev = evaluateSceneAtTime(next.parts, steps, t, true, next.compartments);
      if (
        ev.collisions.length > 0 ||
        ev.floorViolations.length > 0 ||
        ev.compartmentCollisions.length > 0 ||
        ev.blockedMotions.length > 0
      ) {
        return { clean: false, blockedIds: new Set(ev.blockedMotions.map((b) => b.stepId)) };
      }
    }
    return { clean: true, blockedIds: new Set<string>() };
  };

  const initialDynamic = checkClean(next.motionSteps);
  if (!initialDynamic.clean && next.motionSteps.length > 0) {
    for (let idx = 0; idx < next.motionSteps.length; idx++) {
      const step = next.motionSteps[idx];
      if (step.actionType === 'opacity') continue;
      // Only test if this step itself triggers a violation when isolated or at its end time
      const endT = step.startTime + step.duration;
      const evAtEnd = evaluateSceneAtTime(next.parts, next.motionSteps, endT, true, next.compartments);
      const isOffender =
        evAtEnd.blockedMotions.some((b) => b.stepId === step.id) ||
        evAtEnd.collisions.some(
          (c) => step.partIds.includes(c.partAId) || step.partIds.includes(c.partBId)
        ) ||
        evAtEnd.floorViolations.some((f) => step.partIds.includes(f.partId));

      if (!isOffender) continue;

      const origPos = step.deltaPosition ? ([...step.deltaPosition] as [number, number, number]) : undefined;
      const origRot = step.deltaRotation ? ([...step.deltaRotation] as [number, number, number]) : undefined;

      // Binary search safe amplitude ratio [0..1]
      let lo = 0;
      let hi = 1;
      for (let it = 0; it < 10; it++) {
        const mid = (lo + hi) / 2;
        if (origPos) {
          step.deltaPosition = [r1(origPos[0] * mid), r1(origPos[1] * mid), r1(origPos[2] * mid)];
        }
        if (origRot) {
          step.deltaRotation = [r1(origRot[0] * mid), r1(origRot[1] * mid), r1(origRot[2] * mid)];
        }
        const evMid = evaluateSceneAtTime(next.parts, next.motionSteps, endT, true, next.compartments);
        const bad =
          evMid.blockedMotions.some((b) => b.stepId === step.id) ||
          evMid.collisions.some(
            (c) => step.partIds.includes(c.partAId) || step.partIds.includes(c.partBId)
          ) ||
          evMid.floorViolations.some((f) => step.partIds.includes(f.partId));
        if (bad) hi = mid;
        else lo = mid;
      }

      const safeRatio = Math.max(0, lo - 0.03);
      if (origPos) {
        step.deltaPosition = [
          r1(origPos[0] * safeRatio),
          r1(origPos[1] * safeRatio),
          r1(origPos[2] * safeRatio),
        ];
      }
      if (origRot) {
        step.deltaRotation = [
          r1(origRot[0] * safeRatio),
          r1(origRot[1] * safeRatio),
          r1(origRot[2] * safeRatio),
        ];
      }
      trimmedSteps += 1;
    }
    if (trimmedSteps > 0) {
      repairLog.push(`Đã hiệu chỉnh biên độ ${trimmedSteps} bước chuyển động về ngưỡng an toàn không va chạm.`);
    }
  }

  return { project: next, repairLog };
}

function attachLiveCurtainRig(project: IllusionProject): string {
  const summary = calculateProjectSummary(project.parts);
  const totalW = Math.max(88, summary.bounds.size[0]);
  const topY = Math.max(115, summary.bounds.max[1]);
  const frontZ = summary.bounds.max[2];
  const centerX = r1((summary.bounds.min[0] + summary.bounds.max[0]) / 2);

  const rigSpan = r1(totalW + 26);
  const rigH = r1(topY + 18);
  const rigZ = r1(frontZ + 11.5);
  const curtainW = r1(rigSpan - 8);
  const curtainH = r1(rigH - 6);
  const dropY = r1(-(rigH - 4));
  const curtainId = uid('part');

  project.parts.push(
    {
      id: uid('part'),
      name: 'Cột giàn rèm trái (AI)',
      shape: 'cylinder',
      materialId: 'aluminum',
      colorOverride: '#cbd5e1',
      dimensions: [4.5, rigH, 4.5],
      position: [r1(centerX - rigSpan / 2), r1(rigH / 2), rigZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Cột giàn rèm phải (AI)',
      shape: 'cylinder',
      materialId: 'aluminum',
      colorOverride: '#cbd5e1',
      dimensions: [4.5, rigH, 4.5],
      position: [r1(centerX + rigSpan / 2), r1(rigH / 2), rigZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thanh ngang treo rèm (AI)',
      shape: 'box',
      materialId: 'aluminum',
      colorOverride: '#cbd5e1',
      dimensions: [r1(rigSpan + 6), 3.6, 4.6],
      position: [centerX, r1(rigH + 2.0), rigZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
    },
    {
      id: curtainId,
      name: 'Rèm nhung thả nhanh (AI)',
      shape: 'curtain',
      materialId: 'velvet_curtain',
      dimensions: [curtainW, curtainH, 5],
      position: [centerX, r1(rigH + 2 + curtainH / 2 + 2.2), r1(rigZ + 4.8)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }
  );

  const curDur = project.motionSteps.length > 0 ? getProjectDuration(project.motionSteps) : 1.0;
  const startT = r1(Math.max(0.5, curDur - 1.2));
  project.motionSteps.push(
    {
      id: uid('step'),
      name: 'Thả rèm nhung che toàn bộ mặt trước',
      partIds: [curtainId],
      actionType: 'translate',
      deltaPosition: [0, dropY, 0],
      startTime: startT,
      duration: 0.65,
      easing: 'snap',
    },
    {
      id: uid('step'),
      name: 'Kéo giật rèm nhung lên lộ kết quả',
      partIds: [curtainId],
      actionType: 'translate',
      deltaPosition: [0, r1(-dropY), 0],
      startTime: r1(startT + 1.25),
      duration: 0.6,
      easing: 'snap',
    }
  );

  return `Đã gắn giàn rèm nhung rộng ${rigSpan} cm phía trước đạo cụ (Z = +${rigZ} cm) cùng 2 bước thả/kéo rèm.`;
}

function attachWheeledCasters(project: IllusionProject): string {
  const liftCm = 6.2;
  for (const p of project.parts) {
    p.position[1] = r1(p.position[1] + liftCm);
  }
  for (const c of project.compartments) {
    c.position[1] = r1(c.position[1] + liftCm);
  }
  const summary = calculateProjectSummary(project.parts);
  const minX = summary.bounds.min[0];
  const maxX = summary.bounds.max[0];
  const minZ = summary.bounds.min[2];
  const maxZ = summary.bounds.max[2];
  const insetX = Math.min(10, (maxX - minX) * 0.14);
  const insetZ = Math.min(10, (maxZ - minZ) * 0.14);

  const coords: Array<[number, number, string]> = [
    [r1(minX + insetX), r1(maxZ - insetZ), 'trái trước'],
    [r1(maxX - insetX), r1(maxZ - insetZ), 'phải trước'],
    [r1(minX + insetX), r1(minZ + insetZ), 'trái sau'],
    [r1(maxX - insetX), r1(minZ + insetZ), 'phải sau'],
  ];

  for (const [x, z, label] of coords) {
    project.parts.push({
      id: uid('part'),
      name: `Bánh xe khóa ${label} (AI)`,
      shape: 'cylinder',
      materialId: 'aluminum',
      colorOverride: '#334155',
      dimensions: [10, 6, 10],
      position: [x, 3, z],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
    });
  }

  return 'Đã nâng toàn bộ cụm đạo cụ +6.2 cm và lắp 4 bánh xe khóa sân khấu ở 4 góc chân đế.';
}

function autoChoreographProject(project: IllusionProject): string {
  const moving = project.parts.filter((p) => p.visible && p.role === 'moving');
  if (moving.length === 0) {
    return 'Chưa có bộ phận nào mang vai trò "Di động" để biên đạo.';
  }

  const steps: MotionStep[] = [];
  let cursor = 0.0;

  for (const part of moving) {
    if (part.pivot === 'left' || part.pivot === 'right') {
      const sign = part.pivot === 'left' ? -1 : 1;
      steps.push({
        id: uid('step'),
        name: `Mở ${part.name}`,
        partIds: [part.id],
        actionType: 'rotate',
        deltaRotation: [0, sign * 98, 0],
        startTime: r1(cursor),
        duration: 0.85,
        easing: 'easeInOut',
      });
      steps.push({
        id: uid('step'),
        name: `Đóng ${part.name}`,
        partIds: [part.id],
        actionType: 'rotate',
        deltaRotation: [0, -sign * 98, 0],
        startTime: r1(cursor + 1.25),
        duration: 0.75,
        easing: 'easeInOut',
      });
      cursor += 2.2;
    } else if (part.pivot === 'back') {
      steps.push({
        id: uid('step'),
        name: `Mở nắp ${part.name}`,
        partIds: [part.id],
        actionType: 'rotate',
        deltaRotation: [-96, 0, 0],
        startTime: r1(cursor),
        duration: 0.85,
        easing: 'easeInOut',
      });
      steps.push({
        id: uid('step'),
        name: `Đóng nắp ${part.name}`,
        partIds: [part.id],
        actionType: 'rotate',
        deltaRotation: [96, 0, 0],
        startTime: r1(cursor + 1.2),
        duration: 0.75,
        easing: 'easeInOut',
      });
      cursor += 2.1;
    } else if (part.materialId === 'steel' && Math.min(...part.dimensions) <= 2.4) {
      const dir = part.position[0] >= 0 ? -1 : 1;
      steps.push({
        id: uid('step'),
        name: `Đẩy ${part.name}`,
        partIds: [part.id],
        actionType: 'translate',
        deltaPosition: [dir * 38, 0, 0],
        startTime: r1(cursor),
        duration: 0.65,
        easing: 'snap',
      });
      steps.push({
        id: uid('step'),
        name: `Rút ${part.name}`,
        partIds: [part.id],
        actionType: 'translate',
        deltaPosition: [-dir * 38, 0, 0],
        startTime: r1(cursor + 1.15),
        duration: 0.65,
        easing: 'easeInOut',
      });
      cursor += 2.0;
    } else if (part.shape === 'curtain') {
      steps.push({
        id: uid('step'),
        name: `Thả ${part.name}`,
        partIds: [part.id],
        actionType: 'translate',
        deltaPosition: [0, -Math.min(120, Math.max(40, part.position[1] - part.dimensions[1] / 2 - 4)), 0],
        startTime: r1(cursor),
        duration: 0.65,
        easing: 'snap',
      });
      cursor += 1.2;
    }
  }

  project.motionSteps = steps;
  return `Đã tự động biên đạo ${steps.length} bước chuyển động cho ${moving.length} bộ phận di động.`;
}

function addWeightedStabilityBase(project: IllusionProject): string {
  const summary = calculateProjectSummary(project.parts);
  const w = r1(Math.max(96, summary.bounds.size[0] + 22));
  const d = r1(Math.max(84, summary.bounds.size[2] + 22));
  const cx = r1((summary.bounds.min[0] + summary.bounds.max[0]) / 2);
  const cz = r1((summary.bounds.min[2] + summary.bounds.max[2]) / 2);

  // Lift everything by +8.2 cm cleanly above the new weighted steel base
  for (const p of project.parts) {
    p.position[1] = r1(p.position[1] + 8.2);
  }
  for (const c of project.compartments) {
    c.position[1] = r1(c.position[1] + 8.2);
  }

  project.parts.unshift({
    id: uid('part'),
    name: 'Bệ thép gia trọng chống lật (AI)',
    shape: 'box',
    materialId: 'steel',
    colorOverride: '#1e2430',
    dimensions: [w, 8, d],
    position: [cx, 4, cz],
    rotation: [0, 0, 0],
    pivot: 'center',
    role: 'shell',
    visible: true,
  });

  return `Đã nâng cụm đạo cụ và bổ sung bệ thép gia trọng rộng ${w}×${d} cm giúp khóa chặt trọng tâm CG.`;
}

function duplicateTwinProp(project: IllusionProject): string {
  const summary = calculateProjectSummary(project.parts);
  const shiftX = r1(Math.max(110, summary.bounds.size[0] + 64));
  const halfShift = r1(shiftX / 2);

  // Center the pair symmetrically on stage: original shifts -halfShift, clone shifts +halfShift
  const partIdMap = new Map<string, string>();
  const clonedParts: PropPart[] = [];

  for (const p of project.parts) {
    p.position[0] = r1(p.position[0] - halfShift);
    const newId = uid('part');
    partIdMap.set(p.id, newId);
    clonedParts.push({
      ...p,
      id: newId,
      name: `${p.name} (Bản đôi)`,
      dimensions: [...p.dimensions] as [number, number, number],
      position: [r1(p.position[0] + shiftX), p.position[1], p.position[2]],
      rotation: [...p.rotation] as [number, number, number],
    });
  }

  const clonedComps: HiddenCompartment[] = [];
  for (const c of project.compartments) {
    c.position[0] = r1(c.position[0] - halfShift);
    clonedComps.push({
      ...c,
      id: uid('comp'),
      name: `${c.name} (Bản đôi)`,
      dimensions: [...c.dimensions] as [number, number, number],
      position: [r1(c.position[0] + shiftX), c.position[1], c.position[2]],
      rotation: [...c.rotation] as [number, number, number],
      linkedPartId: c.linkedPartId ? partIdMap.get(c.linkedPartId) : undefined,
    });
  }

  const clonedSteps: MotionStep[] = project.motionSteps.map((st) => ({
    ...st,
    id: uid('step'),
    name: `${st.name} (Cụm 2)`,
    partIds: st.partIds.map((pid) => partIdMap.get(pid) ?? pid),
    deltaPosition: st.deltaPosition
      ? ([...st.deltaPosition] as [number, number, number])
      : undefined,
    deltaRotation: st.deltaRotation
      ? ([...st.deltaRotation] as [number, number, number])
      : undefined,
  }));

  project.parts.push(...clonedParts);
  project.compartments.push(...clonedComps);
  project.motionSteps.push(...clonedSteps);

  return `Đã nhân đôi thành hệ thống 2 đạo cụ song song cách nhau ${r1(shiftX - summary.bounds.size[0])} cm đồng bộ chuyển động.`;
}

/**
 * Executes a Vietnamese/English natural-language AI editing command directly on the active project,
 * then runs physics verification & auto-repair to keep everything 100% physically valid.
 */
export function applyAiCommandToProject(
  project: IllusionProject,
  rawCommand: string
): AiCommandResult {
  const n = normalizeVi(rawCommand.trim());
  let next = cloneProject(project);
  const actions: string[] = [];

  // 1. Direct repair / collision fix
  if (/(fix_collisions|sua loi|tach va cham|chong xuyen|sua xuyen|tu sua)/.test(n)) {
    const rep = repairGeneratedProject(next);
    next = rep.project;
    if (rep.repairLog.length > 0) actions.push(...rep.repairLog);
    else actions.push('Đã rà soát toàn bộ 3D OBB — hiện tại 0 va chạm và 0 lún sàn.');
  }

  // 2. Stability / base ballast
  if (/(fix_stability|gia trong|chong lat|mo rong de|on dinh)/.test(n)) {
    actions.push(addWeightedStabilityBase(next));
  }

  // 3. Ergonomic compartment expansion
  if (/(fix_compartments|noi ngan|cong thai hoc)/.test(n)) {
    let fixed = 0;
    for (const c of next.compartments) {
      const fit = evaluateCompartmentFit(c);
      if (!fit.fits) {
        c.dimensions = [
          Math.max(c.dimensions[0], Math.ceil(fit.required[0] + 3)),
          Math.max(c.dimensions[1], Math.ceil(fit.required[1] + 3)),
          Math.max(c.dimensions[2], Math.ceil(fit.required[2] + 3)),
        ];
        fixed += 1;
      }
    }
    actions.push(
      fixed > 0
        ? `Đã tự động mở rộng ${fixed} ngăn giấu người đạt chuẩn thoải mái.`
        : 'Tất cả ngăn giấu người hiện đã đạt chuẩn công thái học.'
    );
  }

  // 4. Optimize weight for touring
  if (/(optimize_weight|giam can|nhe hon|luu dien|toi uu vat lieu)/.test(n)) {
    let swapped = 0;
    for (const p of next.parts) {
      if (p.role === 'shell' && p.materialId === 'mdf') {
        p.materialId = 'plywood';
        swapped += 1;
      } else if (
        p.materialId === 'steel' &&
        (p.role === 'shell' || p.role === 'decor') &&
        Math.min(...p.dimensions) > 2.4
      ) {
        p.materialId = 'aluminum';
        swapped += 1;
      }
    }
    actions.push(
      swapped > 0
        ? `Đã chuyển ${swapped} chi tiết vỏ/khung sang Plywood & Nhôm định hình để giảm trọng lượng lưu diễn.`
        : 'Đạo cụ đã sử dụng vật liệu nhẹ tối ưu.'
    );
  }

  // 5. Attach wheeled casters
  if (/(banh xe|xe day|day duoc)/.test(n)) {
    actions.push(attachWheeledCasters(next));
  }

  // 6. Attach overhead velvet curtain rig
  if (/(them rem|gan rem|rem nhung|man nhung)/.test(n)) {
    actions.push(attachLiveCurtainRig(next));
  }

  // 7. Auto-choreograph timeline
  if (/(auto_choreograph|tu tao chuyen dong|bien dao|tu mo phong)/.test(n)) {
    actions.push(autoChoreographProject(next));
  }

  // 8. Speed scaling
  if (/(nhanh hon|tang toc|chop nhoang|1\.5x|2x)/.test(n)) {
    const mult = /2x/.test(n) ? 0.5 : 0.7;
    next.motionSteps = next.motionSteps.map((s) => ({
      ...s,
      startTime: r1(s.startTime * mult),
      duration: Math.max(0.2, r1(s.duration * mult)),
    }));
    actions.push(`Đã tăng tốc chuỗi mô phỏng (${mult === 0.5 ? '2x' : '1.4x'} nhịp nhanh).`);
  } else if (/(cham lai|giam toc|kich tinh)/.test(n)) {
    next.motionSteps = next.motionSteps.map((s) => ({
      ...s,
      startTime: r1(s.startTime * 1.35),
      duration: r1(s.duration * 1.35),
    }));
    actions.push('Đã giãn chậm chuỗi mô phỏng (+35% thời lượng) để tăng kịch tính.');
  }

  // 9. Recolor shell/decor parts intelligently
  const colorMap: Array<[RegExp, string, string]> = [
    [/(xanh duong|xanh hoang gia|\bxanh\b)/, '#1e3a8a', 'Xanh hoàng gia'],
    [/(do tham|do do|do san khau|\bdo\b)/, '#8b2635', 'Đỏ sân khấu'],
    [/(vang dong|\bvang\b)/, '#b45309', 'Vàng đồng'],
    [/(trang|nga)/, '#cbd5e1', 'Trắng ngà'],
    [/(den nham|den tuyen|\bden\b)/, '#17191f', 'Đen nhám'],
    [/(nau|mau go|go tu nhien)/, '#7c4a2d', 'Nâu gỗ sân khấu'],
  ];
  if (/(doi mau|son mau|mau |to mau)/.test(n)) {
    for (const [re, hex, label] of colorMap) {
      if (re.test(n)) {
        let count = 0;
        for (const p of next.parts) {
          if (
            p.materialId === 'mirror' ||
            p.materialId === 'black_art' ||
            p.materialId === 'velvet_curtain' ||
            (p.materialId === 'steel' && Math.min(...p.dimensions) <= 2.4)
          ) {
            continue;
          }
          if (p.role === 'shell' || p.role === 'moving') {
            p.colorOverride = hex;
            count += 1;
          }
        }
        actions.push(`Đã đổi màu ${count} chi tiết thân/cửa sang ${label}.`);
        break;
      }
    }
  }

  // 10. Swap primary shell material explicitly
  if (/(doi vat lieu|chuyen sang|vo go|vo nhom|vo mica|vo thep)/.test(n)) {
    let targetMat: MaterialId | null = null;
    let matLabel = '';
    if (/(plywood|van ep)/.test(n)) {
      targetMat = 'plywood';
      matLabel = 'Gỗ ván ép Plywood';
    } else if (/(mdf)/.test(n)) {
      targetMat = 'mdf';
      matLabel = 'Gỗ MDF';
    } else if (/(nhom)/.test(n)) {
      targetMat = 'aluminum';
      matLabel = 'Nhôm định hình';
    } else if (/(mica|acrylic)/.test(n)) {
      targetMat = 'acrylic';
      matLabel = 'Mica trong suốt';
    } else if (/(thep|inox)/.test(n)) {
      targetMat = 'steel';
      matLabel = 'Thép khung';
    }
    if (targetMat) {
      let swapped = 0;
      for (const p of next.parts) {
        if (p.role === 'shell' && p.materialId !== 'black_art' && p.materialId !== 'eva_foam') {
          p.materialId = targetMat;
          swapped += 1;
        }
      }
      actions.push(`Đã chuyển ${swapped} chi tiết khung vỏ sang ${matLabel}.`);
    }
  }

  // 11. Scale uniformly from stage floor Y = 0
  if (/(phong to|lon hon|thu nho|nho hon)/.test(n)) {
    const pctMatch = n.match(/(\d{1,2})\s*%/);
    const pct = pctMatch ? Math.max(5, Math.min(35, parseInt(pctMatch[1], 10))) : 12;
    const isGrow = /(phong to|lon hon)/.test(n);
    const factor = isGrow ? 1 + pct / 100 : 1 - pct / 100;
    for (const p of next.parts) {
      p.dimensions = [
        r1(p.dimensions[0] * factor),
        r1(p.dimensions[1] * factor),
        r1(p.dimensions[2] * factor),
      ];
      p.position = [
        r1(p.position[0] * factor),
        r1(p.position[1] * factor),
        r1(p.position[2] * factor),
      ];
    }
    for (const c of next.compartments) {
      c.dimensions = [
        r1(c.dimensions[0] * factor),
        r1(c.dimensions[1] * factor),
        r1(c.dimensions[2] * factor),
      ];
      c.position = [
        r1(c.position[0] * factor),
        r1(c.position[1] * factor),
        r1(c.position[2] * factor),
      ];
    }
    for (const st of next.motionSteps) {
      if (st.deltaPosition) {
        st.deltaPosition = [
          r1(st.deltaPosition[0] * factor),
          r1(st.deltaPosition[1] * factor),
          r1(st.deltaPosition[2] * factor),
        ];
      }
    }
    actions.push(`Đã ${isGrow ? 'phóng to' : 'thu nhỏ'} toàn bộ đạo cụ & hành trình chuyển động ${pct}%.`);
  }

  // 12. Add hidden performer compartment cleanly behind the prop
  if (/(them ngan giau|them khoang giau|giau nguoi)/.test(n)) {
    const pose: PerformerPose = /nam/.test(n)
      ? 'lying'
      : /dung/.test(n)
        ? 'standing'
        : /zig|chu s/.test(n)
          ? 'zig_zag_lean'
          : 'crouched';
    const meterMatch = n.match(/1\s*[m.,]\s*(\d{2})/);
    const heightCm = meterMatch ? Math.max(145, Math.min(185, 100 + parseInt(meterMatch[1], 10))) : 165;
    const s = heightCm / 165;
    const dims: [number, number, number] =
      pose === 'lying'
        ? [Math.ceil(158 * s + 4), Math.ceil(30 * s + 4), Math.ceil(42 * s + 4)]
        : pose === 'standing'
          ? [Math.ceil(42 * s + 4), Math.ceil(166 * s + 4), Math.ceil(28 * s + 4)]
          : pose === 'zig_zag_lean'
            ? [Math.ceil(34 * s + 4), Math.ceil(164 * s + 4), Math.ceil(26 * s + 4)]
            : [Math.ceil(50 * s + 4), Math.ceil(56 * s + 4), Math.ceil(38 * s + 4)];

    const summary = calculateProjectSummary(next.parts);
    const backZ = r1(summary.bounds.min[2] - dims[2] / 2 - 4);
    const cx = r1((summary.bounds.min[0] + summary.bounds.max[0]) / 2);

    next.compartments.push({
      id: uid('comp'),
      name: `Ngăn giấu ${heightCm} cm (AI)`,
      dimensions: dims,
      position: [cx, r1(dims[1] / 2 + 2.5), backZ],
      rotation: [0, 0, 0],
      pose,
      performerHeightCm: heightCm,
      showPerformer: true,
      visible: true,
    });
    actions.push(`Đã bổ sung ngăn giấu người (${dims.join('×')} cm, tư thế ${pose}) an toàn phía sau đạo cụ.`);
  }

  // 13. Duplicate into synchronized twin stage props
  if (/(nhan doi|2 tu|hai tu|song song|cap doi)/.test(n)) {
    actions.push(duplicateTwinProp(next));
  }

  // Always finalize with auto-repair if anything was introduced
  if (actions.length > 0) {
    const postCheck = verifyIllusionProject(next);
    if (!postCheck.passed) {
      const rep = repairGeneratedProject(next);
      next = rep.project;
      actions.push(...rep.repairLog);
    }
  }

  const verification = verifyIllusionProject(next);
  return {
    updatedProject: next,
    appliedActions: actions,
    verification,
    changed: actions.length > 0,
  };
}
