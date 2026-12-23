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
      // Use primary panel face area for thin panels, or surface area for thick blocks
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
      // Mirror is always modeled as sheet + backing thickness
      volumeM3 = w * h * Math.max(d, 0.008);
      areaM2 = w * h;
      break;
    }
    case 'curtain': {
      // Account for pleat fullness ~1.35x width
      volumeM3 = w * h * Math.min(d, 0.025) * 0.7;
      areaM2 = w * h * 1.35;
      break;
    }
  }

  const weightKg = volumeM3 * mat.densityKgPerM3;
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
