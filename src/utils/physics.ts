import { STAGE_MATERIALS } from '../data/materials';
import type { LengthUnit, MaterialId, PropPart } from '../types/illusion';

export interface PartMetrics {
  volumeM3: number;
  areaM2: number;
  weightKg: number;
  costVnd: number;
}

export interface MaterialBreakdownItem {
  materialId: MaterialId;
  name: string;
  shortName: string;
  color: string;
  partCount: number;
  areaM2: number;
  weightKg: number;
  costVnd: number;
  weightPercent: number;
}

export interface ProjectSummary {
  totalWeightKg: number;
  totalCostVnd: number;
  totalAreaM2: number;
  partCount: number;
  secretPartCount: number;
  movingPartCount: number;
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number]; // [W, H, D] in cm
  };
  materialBreakdown: MaterialBreakdownItem[];
}

export interface StabilityAnalysis {
  cog: [number, number, number]; // [x, y, z] cm
  supportBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  isStable: boolean;
  marginCm: number;
}

export interface HardwareBomEstimate {
  hinges: number;
  casters: number;
  handles: number;
  cornerBrackets: number;
  fasteners: number;
}

export function calculatePartMetrics(part: PropPart): PartMetrics {
  const mat = STAGE_MATERIALS[part.materialId];
  const w = Math.max(0.1, part.dimensions[0]) / 100; // m
  const h = Math.max(0.1, part.dimensions[1]) / 100; // m
  const d = Math.max(0.1, part.dimensions[2]) / 100; // m

  let volumeM3 = w * h * d;
  let areaM2 = Math.max(w * h, w * d, h * d);

  switch (part.shape) {
    case 'box': {
      volumeM3 = w * h * d;
      const minDim = Math.min(w, h, d);
      if (minDim <= 0.06) {
        areaM2 = Math.max(w * h, w * d, h * d);
      } else {
        areaM2 = 2 * (w * h + w * d + h * d);
      }
      break;
    }
    case 'frame': {
      const t = Math.min(
        Math.max(0.5, part.frameThickness ?? 5) / 100,
        Math.min(w, h) * 0.45
      );
      const innerW = Math.max(0, w - 2 * t);
      const innerH = Math.max(0, h - 2 * t);
      volumeM3 = (w * h - innerW * innerH) * d;
      areaM2 = (w * h - innerW * innerH) * 2;
      break;
    }
    case 'cylinder': {
      const rx = w / 2;
      const rz = d / 2;
      volumeM3 = Math.PI * rx * rz * h;
      const avgR = (rx + rz) / 2;
      areaM2 = 2 * Math.PI * avgR * h + 2 * Math.PI * rx * rz;
      break;
    }
    case 'wedge': {
      volumeM3 = 0.5 * w * h * d;
      const hyp = Math.sqrt(w * w + h * h);
      areaM2 = w * h + (w + h + hyp) * d;
      break;
    }
    case 'mirror_panel': {
      volumeM3 = w * h * Math.max(d, 0.008);
      areaM2 = w * h;
      break;
    }
    case 'curtain': {
      volumeM3 = w * h * Math.min(d, 0.012) * 0.6;
      areaM2 = w * h * 1.35;
      break;
    }
  }

  // Real stagecraft structural factor:
  // Thick bases/columns/plinths are welded hollow tube or ribbed wooden torsion boxes,
  // and theatrical mirrors, acrylic windows & blades are 3-5 mm real sheets rather than 20 mm solid slabs.
  let structuralFillFactor = 1.0;
  const minDimCm = Math.min(part.dimensions[0], part.dimensions[1], part.dimensions[2]);
  if (part.materialId === 'steel') {
    if (minDimCm > 3.5) {
      structuralFillFactor = 0.085; // welded hollow 30x30x1.5mm steel chassis + skin
    } else if (minDimCm <= 2.2) {
      structuralFillFactor = 0.22; // 3mm stainless blade/sword sheet
    } else {
      structuralFillFactor = 0.25;
    }
  } else if (part.materialId === 'aluminum') {
    if (minDimCm > 3.5) {
      structuralFillFactor = 0.16; // hollow extruded 6061 aluminum profile
    } else {
      structuralFillFactor = 0.32;
    }
  } else if (part.materialId === 'plywood' || part.materialId === 'mdf') {
    if (minDimCm > 6) {
      structuralFillFactor = 0.24; // hollow ribbed stage torsion box / plinth (18mm skins + ribs)
    } else if (minDimCm > 2.5) {
      structuralFillFactor = 0.65; // standard 18mm stagecraft panel modeled at 3cm CAD thickness
    }
  } else if (
    part.materialId === 'mirror' ||
    part.materialId === 'acrylic' ||
    part.materialId === 'glass'
  ) {
    if (minDimCm > 0.8) {
      structuralFillFactor = Math.min(1.0, 0.5 / minDimCm); // real 5mm theatrical sheet
    }
  } else if (part.materialId === 'black_art' && minDimCm > 6) {
    structuralFillFactor = 0.28; // hollow baffle wrapped in black velvet
  }

  const weightKg = volumeM3 * mat.densityKgPerM3 * structuralFillFactor;
  const costVnd = Math.round(areaM2 * mat.costVndPerM2);

  return {
    volumeM3,
    areaM2,
    weightKg,
    costVnd,
  };
}

export function calculateProjectSummary(parts: PropPart[]): ProjectSummary {
  if (parts.length === 0) {
    return {
      totalWeightKg: 0,
      totalCostVnd: 0,
      totalAreaM2: 0,
      partCount: 0,
      secretPartCount: 0,
      movingPartCount: 0,
      bounds: {
        min: [0, 0, 0],
        max: [0, 0, 0],
        size: [0, 0, 0],
      },
      materialBreakdown: [],
    };
  }

  let totalWeightKg = 0;
  let totalCostVnd = 0;
  let totalAreaM2 = 0;
  let secretPartCount = 0;
  let movingPartCount = 0;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const grouped = new Map<
    MaterialId,
    { partCount: number; areaM2: number; weightKg: number; costVnd: number }
  >();

  for (const part of parts) {
    const metrics = calculatePartMetrics(part);
    totalWeightKg += metrics.weightKg;
    totalCostVnd += metrics.costVnd;
    totalAreaM2 += metrics.areaM2;

    if (part.role === 'secret') secretPartCount += 1;
    if (part.role === 'moving') movingPartCount += 1;

    const existing = grouped.get(part.materialId);
    if (existing) {
      existing.partCount += 1;
      existing.areaM2 += metrics.areaM2;
      existing.weightKg += metrics.weightKg;
      existing.costVnd += metrics.costVnd;
    } else {
      grouped.set(part.materialId, {
        partCount: 1,
        areaM2: metrics.areaM2,
        weightKg: metrics.weightKg,
        costVnd: metrics.costVnd,
      });
    }

    const hx = part.dimensions[0] / 2;
    const hy = part.dimensions[1] / 2;
    const hz = part.dimensions[2] / 2;
    minX = Math.min(minX, part.position[0] - hx);
    maxX = Math.max(maxX, part.position[0] + hx);
    minY = Math.min(minY, part.position[1] - hy);
    maxY = Math.max(maxY, part.position[1] + hy);
    minZ = Math.min(minZ, part.position[2] - hz);
    maxZ = Math.max(maxZ, part.position[2] + hz);
  }

  const materialBreakdown: MaterialBreakdownItem[] = Array.from(grouped.entries())
    .map(([materialId, stats]) => {
      const mat = STAGE_MATERIALS[materialId];
      return {
        materialId,
        name: mat.name,
        shortName: mat.shortName,
        color: mat.defaultColor,
        partCount: stats.partCount,
        areaM2: stats.areaM2,
        weightKg: stats.weightKg,
        costVnd: stats.costVnd,
        weightPercent: totalWeightKg > 0 ? (stats.weightKg / totalWeightKg) * 100 : 0,
      };
    })
    .sort((a, b) => b.weightKg - a.weightKg);

  return {
    totalWeightKg,
    totalCostVnd,
    totalAreaM2,
    partCount: parts.length,
    secretPartCount,
    movingPartCount,
    bounds: {
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
      size: [Math.max(0, maxX - minX), Math.max(0, maxY - minY), Math.max(0, maxZ - minZ)],
    },
    materialBreakdown,
  };
}

/**
 * Computes mass-weighted Center of Gravity and compares it against the ground support footprint.
 */
export function calculateStability(parts: PropPart[]): StabilityAnalysis {
  if (parts.length === 0) {
    return {
      cog: [0, 0, 0],
      supportBounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
      isStable: true,
      marginCm: 0,
    };
  }

  let totalMass = 0;
  let wx = 0;
  let wy = 0;
  let wz = 0;

  let supMinX = Infinity;
  let supMaxX = -Infinity;
  let supMinZ = Infinity;
  let supMaxZ = -Infinity;

  for (const part of parts) {
    if (!part.visible) continue;
    const m = Math.max(0.05, calculatePartMetrics(part).weightKg);
    totalMass += m;
    wx += part.position[0] * m;
    wy += part.position[1] * m;
    wz += part.position[2] * m;

    const bottomY = part.position[1] - part.dimensions[1] / 2;
    if (bottomY <= 12) {
      supMinX = Math.min(supMinX, part.position[0] - part.dimensions[0] / 2);
      supMaxX = Math.max(supMaxX, part.position[0] + part.dimensions[0] / 2);
      supMinZ = Math.min(supMinZ, part.position[2] - part.dimensions[2] / 2);
      supMaxZ = Math.max(supMaxZ, part.position[2] + part.dimensions[2] / 2);
    }
  }

  // Fallback to overall footprint if no ground parts detected
  if (!Number.isFinite(supMinX)) {
    const s = calculateProjectSummary(parts);
    supMinX = s.bounds.min[0];
    supMaxX = s.bounds.max[0];
    supMinZ = s.bounds.min[2];
    supMaxZ = s.bounds.max[2];
  }

  const cgX = totalMass > 0 ? Math.round((wx / totalMass) * 10) / 10 : 0;
  const cgY = totalMass > 0 ? Math.round((wy / totalMass) * 10) / 10 : 0;
  const cgZ = totalMass > 0 ? Math.round((wz / totalMass) * 10) / 10 : 0;

  const marginX = Math.min(cgX - supMinX, supMaxX - cgX);
  const marginZ = Math.min(cgZ - supMinZ, supMaxZ - cgZ);
  const marginCm = Math.round(Math.min(marginX, marginZ) * 10) / 10;

  return {
    cog: [cgX, cgY, cgZ],
    supportBounds: { minX: supMinX, maxX: supMaxX, minZ: supMinZ, maxZ: supMaxZ },
    isStable: marginCm >= 2,
    marginCm,
  };
}

export function estimateHardwareBom(parts: PropPart[]): HardwareBomEstimate {
  let hinges = 0;
  let casters = 0;
  let handles = 0;
  let cornerBrackets = 0;

  for (const p of parts) {
    if (p.pivot !== 'center' && (p.role === 'moving' || p.role === 'secret')) {
      hinges += 2;
      handles += 1;
    }
    if (p.shape === 'cylinder' && p.position[1] <= 5 && p.dimensions[1] <= 8) {
      casters += 1;
    }
    if (p.materialId === 'steel' && Math.min(...p.dimensions) <= 2.2 && p.role === 'moving') {
      handles += 1;
    }
    if ((p.shape === 'box' || p.shape === 'frame') && p.role === 'shell') {
      cornerBrackets += 2;
    }
  }

  const fasteners = Math.max(12, parts.length * 6 + hinges * 4 + cornerBrackets * 2);
  return {
    hinges,
    casters,
    handles,
    cornerBrackets,
    fasteners,
  };
}

export function formatLength(cm: number, unit: LengthUnit, withUnit = true): string {
  if (unit === 'mm') {
    const val = Math.round(cm * 10);
    return withUnit ? `${val} mm` : `${val}`;
  }
  const rounded = Math.abs(cm - Math.round(cm)) < 0.05 ? Math.round(cm).toString() : cm.toFixed(1);
  return withUnit ? `${rounded} cm` : rounded;
}

export function fromUnitInput(value: number, unit: LengthUnit): number {
  if (!Number.isFinite(value)) return 0;
  return unit === 'mm' ? value / 10 : value;
}

export function toUnitInput(cm: number, unit: LengthUnit): number {
  return unit === 'mm' ? Math.round(cm * 10) : Math.round(cm * 10) / 10;
}

export function formatWeight(kg: number): string {
  return `${kg.toFixed(kg >= 100 ? 1 : 2)} kg`;
}

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))} ₫`;
}
