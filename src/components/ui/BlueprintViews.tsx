import { useMemo, useState } from 'react';
import {
  Crosshair,
  DownloadSimple,
  Printer,
  Ruler,
  UserCircleDashed,
} from '@phosphor-icons/react';
import type { IllusionProject, LengthUnit, PropPart } from '../../types/illusion';
import {
  getCompartmentCollider,
  getPartColliders,
  type OBB,
} from '../../utils/collision';
import {
  calculateStability,
  formatLength,
  formatWeight,
  calculateProjectSummary,
} from '../../utils/physics';

interface BlueprintViewsProps {
  project: IllusionProject;
  unit: LengthUnit;
  onSelectPart?: (partId: string) => void;
}

type ViewType = 'front' | 'side' | 'top';

interface Pt2 {
  x: number;
  y: number;
}

interface ProjectedShape {
  id: string;
  partId?: string;
  name: string;
  role: PropPart['role'] | 'compartment' | 'mirror';
  shapeKind: 'polygon' | 'ellipse';
  points?: Pt2[];
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  depthOrder: number;
  label?: string;
}

const VIEW_W = 400;
const VIEW_H = 310;
const PAD_L = 54;
const PAD_R = 26;
const PAD_T = 26;
const PAD_B = 46;
const DRAW_W = VIEW_W - PAD_L - PAD_R;
const DRAW_H = VIEW_H - PAD_T - PAD_B;

function slugifyFileName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'kmc-blueprint'
  );
}

function getObbCorners(obb: OBB): Array<[number, number, number]> {
  const { center, axes, halfExtents } = obb;
  const corners: Array<[number, number, number]> = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x =
          center.x +
          axes[0].x * halfExtents.x * sx +
          axes[1].x * halfExtents.y * sy +
          axes[2].x * halfExtents.z * sz;
        const y =
          center.y +
          axes[0].y * halfExtents.x * sx +
          axes[1].y * halfExtents.y * sy +
          axes[2].y * halfExtents.z * sz;
        const z =
          center.z +
          axes[0].z * halfExtents.x * sx +
          axes[1].z * halfExtents.y * sy +
          axes[2].z * halfExtents.z * sz;
        corners.push([x, y, z]);
      }
    }
  }
  return corners;
}

function convexHull2D(rawPoints: Pt2[]): Pt2[] {
  if (rawPoints.length <= 2) return rawPoints;
  const pts = [...rawPoints].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const dedup: Pt2[] = [];
  for (const p of pts) {
    const prev = dedup[dedup.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.05) {
      dedup.push(p);
    }
  }
  if (dedup.length <= 2) return dedup;

  const cross = (o: Pt2, a: Pt2, b: Pt2) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Pt2[] = [];
  for (const p of dedup) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Pt2[] = [];
  for (let i = dedup.length - 1; i >= 0; i--) {
    const p = dedup[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function getStyleForRole(
  role: ProjectedShape['role'],
  isHovered: boolean,
  printMode = false
): {
  fill: string;
  stroke: string;
  strokeWidth: number;
  dashArray?: string;
} {
  if (printMode) {
    switch (role) {
      case 'compartment':
        return {
          fill: 'rgba(8, 145, 178, 0.10)',
          stroke: '#0891b2',
          strokeWidth: 1.4,
          dashArray: '5 3',
        };
      case 'mirror':
        return {
          fill: 'rgba(148, 163, 184, 0.35)',
          stroke: '#0f172a',
          strokeWidth: 2.2,
        };
      case 'moving':
        return {
          fill: 'rgba(2, 132, 199, 0.12)',
          stroke: '#0284c7',
          strokeWidth: 1.3,
          dashArray: '4 2.5',
        };
      case 'secret':
        return {
          fill: 'rgba(217, 119, 6, 0.14)',
          stroke: '#b45309',
          strokeWidth: 1.4,
        };
      case 'decor':
        return {
          fill: 'rgba(100, 116, 139, 0.08)',
          stroke: '#64748b',
          strokeWidth: 0.9,
        };
      case 'shell':
      default:
        return {
          fill: 'rgba(30, 41, 59, 0.08)',
          stroke: '#1e293b',
          strokeWidth: 1.25,
        };
    }
  }

  if (isHovered) {
    return {
      fill: 'rgba(245, 158, 11, 0.28)',
      stroke: '#fbbf24',
      strokeWidth: 2.1,
    };
  }

  switch (role) {
    case 'compartment':
      return {
        fill: 'rgba(34, 211, 238, 0.14)',
        stroke: '#22d3ee',
        strokeWidth: 1.5,
        dashArray: '5 3',
      };
    case 'mirror':
      return {
        fill: 'rgba(226, 232, 240, 0.32)',
        stroke: '#e2e8f0',
        strokeWidth: 2.1,
      };
    case 'moving':
      return {
        fill: 'rgba(56, 189, 248, 0.14)',
        stroke: '#38bdf8',
        strokeWidth: 1.35,
        dashArray: '4 2.5',
      };
    case 'secret':
      return {
        fill: 'rgba(245, 158, 11, 0.16)',
        stroke: '#f59e0b',
        strokeWidth: 1.4,
      };
    case 'decor':
      return {
        fill: 'rgba(100, 116, 139, 0.12)',
        stroke: '#64748b',
        strokeWidth: 0.9,
      };
    case 'shell':
    default:
      return {
        fill: 'rgba(148, 163, 184, 0.11)',
        stroke: '#94a3b8',
        strokeWidth: 1.2,
      };
  }
}

interface ProjectionData {
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
    spanX: number;
    spanY: number;
    spanZ: number;
  };
  scale: number;
  views: Record<
    ViewType,
    {
      title: string;
      axisHint: string;
      shapes: ProjectedShape[];
      mapPoint: (x: number, y: number, z: number) => Pt2;
      boxRect: { x: number; y: number; w: number; h: number };
      floorY?: number;
      bottomDimLabel: string;
      leftDimLabel: string;
      leftFooterNote?: string;
      rightFooterNote?: string;
    }
  >;
}

function buildProjectionData(
  project: IllusionProject,
  unit: LengthUnit,
  showCompartments: boolean
): ProjectionData {
  const visibleParts = project.parts.filter((p) => p.visible);
  const visibleComps = showCompartments
    ? (project.compartments ?? []).filter((c) => c.visible)
    : [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = 0; // Always include stage floor Y = 0
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const partObbsList: Array<{ part: PropPart; obbs: OBB[] }> = [];
  for (const part of visibleParts) {
    const obbs = getPartColliders(part, part, 0);
    partObbsList.push({ part, obbs });
    for (const obb of obbs) {
      for (const [x, y, z] of getObbCorners(obb)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    }
  }

  const compObbsList: Array<{
    comp: IllusionProject['compartments'][number];
    obb: OBB;
  }> = [];
  for (const comp of visibleComps) {
    const obb = getCompartmentCollider(
      comp,
      { position: comp.position, rotation: comp.rotation },
      0
    );
    compObbsList.push({ comp, obb });
    for (const [x, y, z] of getObbCorners(obb)) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  if (!Number.isFinite(minX)) {
    minX = -60;
    maxX = 60;
    minY = 0;
    maxY = 120;
    minZ = -40;
    maxZ = 40;
  }

  minY = Math.min(0, minY);
  const spanX = Math.max(20, maxX - minX);
  const spanY = Math.max(20, maxY - minY);
  const spanZ = Math.max(20, maxZ - minZ);

  // Unified scale locked across all 3 orthographic views (true 1:1 ISO projection)
  const scaleFront = Math.min(DRAW_W / spanX, DRAW_H / spanY);
  const scaleSide = Math.min(DRAW_W / spanZ, DRAW_H / spanY);
  const scaleTop = Math.min(DRAW_W / spanX, DRAW_H / spanZ);
  const scale = Math.min(scaleFront, scaleSide, scaleTop) * 0.94;

  const makeView = (type: ViewType) => {
    const uSpan = type === 'side' ? spanZ : spanX;
    const vSpan = type === 'top' ? spanZ : spanY;

    const usedW = uSpan * scale;
    const usedH = vSpan * scale;
    const ox = PAD_L + (DRAW_W - usedW) / 2;
    const oy = PAD_T + (DRAW_H - usedH) / 2;

    const mapPoint = (x: number, y: number, z: number): Pt2 => {
      if (type === 'front') {
        return {
          x: ox + (x - minX) * scale,
          y: oy + (maxY - y) * scale,
        };
      }
      if (type === 'side') {
        return {
          x: ox + (z - minZ) * scale,
          y: oy + (maxY - y) * scale,
        };
      }
      // top view: -Z (rear) at top, +Z (audience) at bottom
      return {
        x: ox + (x - minX) * scale,
        y: oy + (z - minZ) * scale,
      };
    };

    const shapes: ProjectedShape[] = [];

    for (const { part, obbs } of partObbsList) {
      const effectiveRole: ProjectedShape['role'] =
        part.shape === 'mirror_panel' || part.materialId === 'mirror'
          ? 'mirror'
          : part.role;

      const isUprightCylinder =
        type === 'top' &&
        part.shape === 'cylinder' &&
        Math.abs(part.rotation[0]) < 5 &&
        Math.abs(part.rotation[2]) < 5;

      if (isUprightCylinder) {
        const c = mapPoint(part.position[0], part.position[1], part.position[2]);
        shapes.push({
          id: `${type}-${part.id}`,
          partId: part.id,
          name: part.name,
          role: effectiveRole,
          shapeKind: 'ellipse',
          cx: c.x,
          cy: c.y,
          rx: (part.dimensions[0] / 2) * scale,
          ry: (part.dimensions[2] / 2) * scale,
          depthOrder: part.position[1],
        });
        continue;
      }

      obbs.forEach((obb, idx) => {
        const projected = getObbCorners(obb).map(([x, y, z]) => mapPoint(x, y, z));
        const hull = convexHull2D(projected);
        const depthOrder =
          type === 'front'
            ? obb.center.z
            : type === 'side'
              ? obb.center.x
              : obb.center.y;
        shapes.push({
          id: `${type}-${part.id}-${idx}`,
          partId: part.id,
          name: part.name,
          role: effectiveRole,
          shapeKind: 'polygon',
          points: hull,
          depthOrder,
        });
      });
    }

    // Painter's order (back to front)
    shapes.sort((a, b) => a.depthOrder - b.depthOrder);

    // Draw hidden compartments on top so they remain clearly legible
    for (const { comp, obb } of compObbsList) {
      const projected = getObbCorners(obb).map(([x, y, z]) => mapPoint(x, y, z));
      const hull = convexHull2D(projected);
      shapes.push({
        id: `${type}-comp-${comp.id}`,
        name: comp.name,
        role: 'compartment',
        shapeKind: 'polygon',
        points: hull,
        depthOrder: 1e6,
        label: `${comp.performerHeightCm}cm`,
      });
    }

    const boxRect = {
      x: ox,
      y: oy,
      w: uSpan * scale,
      h: vSpan * scale,
    };

    const floorY = type === 'top' ? undefined : mapPoint(0, 0, 0).y;

    return {
      title:
        type === 'front'
          ? 'Mặt trước (Elevation X–Y)'
          : type === 'side'
            ? 'Mặt bên phải (Side Z–Y)'
            : 'Mặt bằng (Plan X–Z)',
      axisHint:
        type === 'front'
          ? 'Nhìn từ phía khán giả (+Z)'
          : type === 'side'
            ? 'Trái: Hậu trường (-Z) • Phải: Khán giả (+Z)'
            : 'Trên: Hậu trường (-Z) • Dưới: Khán giả (+Z)',
      shapes,
      mapPoint,
      boxRect,
      floorY,
      bottomDimLabel:
        type === 'side'
          ? `D = ${formatLength(maxZ - minZ, unit)}`
          : `W = ${formatLength(maxX - minX, unit)}`,
      leftDimLabel:
        type === 'top'
          ? `D = ${formatLength(maxZ - minZ, unit)}`
          : `H = ${formatLength(maxY - minY, unit)}`,
      leftFooterNote:
        type === 'side' ? '← Hậu trường (-Z)' : type === 'top' ? 'Hậu trường (-Z) ↑' : undefined,
      rightFooterNote:
        type === 'side' ? 'Khán giả (+Z) →' : type === 'top' ? 'Khán giả (+Z) ↓' : undefined,
    };
  };

  return {
    bounds: { minX, maxX, minY, maxY, minZ, maxZ, spanX, spanY, spanZ },
    scale,
    views: {
      front: makeView('front'),
      side: makeView('side'),
      top: makeView('top'),
    },
  };
}

function polygonCentroid(pts: Pt2[]): Pt2 {
  if (pts.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateStandaloneBlueprintSvg(
  project: IllusionProject,
  unit: LengthUnit,
  proj: ProjectionData,
  showCg: boolean
): string {
  const stability = calculateStability(project.parts);
  const summary = calculateProjectSummary(project.parts);
  const totalW = 1320;
  const totalH = 500;
  const panelW = 410;
  const panelGap = 25;
  const startX = 20;
  const startY = 56;

  const viewOrder: ViewType[] = ['front', 'side', 'top'];
  const panelMarkup = viewOrder
    .map((vType, idx) => {
      const view = proj.views[vType];
      const tx = startX + idx * (panelW + panelGap);
      const shapesSvg = view.shapes
        .map((sh) => {
          const st = getStyleForRole(sh.role, false, true);
          const dash = st.dashArray ? ` stroke-dasharray="${st.dashArray}"` : '';
          if (sh.shapeKind === 'ellipse' && sh.cx !== undefined && sh.cy !== undefined) {
            return `<ellipse cx="${sh.cx.toFixed(1)}" cy="${sh.cy.toFixed(1)}" rx="${(sh.rx ?? 2).toFixed(1)}" ry="${(sh.ry ?? 2).toFixed(1)}" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${st.strokeWidth}"${dash} />`;
          }
          if (!sh.points || sh.points.length < 2) return '';
          const ptsStr = sh.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          let labelXml = '';
          if (sh.role === 'compartment' && sh.label) {
            const c = polygonCentroid(sh.points);
            labelXml = `<text x="${c.x.toFixed(1)}" y="${(c.y + 3).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="9" font-weight="700" fill="#0e7490">${escapeXml(sh.label)}</text>`;
          }
          return `<polygon points="${ptsStr}" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${st.strokeWidth}" stroke-linejoin="round"${dash} />${labelXml}`;
        })
        .join('\n      ');

      const floorSvg =
        view.floorY !== undefined
          ? `<line x1="20" y1="${view.floorY.toFixed(1)}" x2="${VIEW_W - 14}" y2="${view.floorY.toFixed(1)}" stroke="#d97706" stroke-width="1.2" stroke-dasharray="6 3" />
      <text x="${VIEW_W - 16}" y="${(view.floorY - 4).toFixed(1)}" text-anchor="end" font-family="monospace" font-size="8.5" fill="#b45309">SÀN Y=0</text>`
          : '';

      // Support footprint on top view
      let supportSvg = '';
      if (vType === 'top') {
        const p1 = view.mapPoint(stability.supportBounds.minX, 0, stability.supportBounds.minZ);
        const p2 = view.mapPoint(stability.supportBounds.maxX, 0, stability.supportBounds.maxZ);
        supportSvg = `<rect x="${Math.min(p1.x, p2.x).toFixed(1)}" y="${Math.min(p1.y, p2.y).toFixed(1)}" width="${Math.abs(p2.x - p1.x).toFixed(1)}" height="${Math.abs(p2.y - p1.y).toFixed(1)}" fill="none" stroke="#10b981" stroke-width="1" stroke-dasharray="3 3" />`;
      }

      // CG crosshair
      let cgSvg = '';
      if (showCg) {
        const cgPt = view.mapPoint(stability.cog[0], stability.cog[1], stability.cog[2]);
        const cgColor = stability.isStable ? '#d97706' : '#dc2626';
        cgSvg = `<g>
        <circle cx="${cgPt.x.toFixed(1)}" cy="${cgPt.y.toFixed(1)}" r="5" fill="#ffffff" stroke="${cgColor}" stroke-width="1.5" />
        <line x1="${(cgPt.x - 8).toFixed(1)}" y1="${cgPt.y.toFixed(1)}" x2="${(cgPt.x + 8).toFixed(1)}" y2="${cgPt.y.toFixed(1)}" stroke="${cgColor}" stroke-width="1.2" />
        <line x1="${cgPt.x.toFixed(1)}" y1="${(cgPt.y - 8).toFixed(1)}" x2="${cgPt.x.toFixed(1)}" y2="${(cgPt.y + 8).toFixed(1)}" stroke="${cgColor}" stroke-width="1.2" />
        <text x="${(cgPt.x + 8).toFixed(1)}" y="${(cgPt.y - 6).toFixed(1)}" font-family="monospace" font-size="9" font-weight="700" fill="${cgColor}">CG</text>
      </g>`;
      }

      // Outer dimension arrows
      const { x: bx, y: by, w: bw, h: bh } = view.boxRect;
      const dimY = by + bh + 18;
      const dimX = bx - 16;
      const dimsSvg = `
      <line x1="${bx.toFixed(1)}" y1="${(by + bh + 3).toFixed(1)}" x2="${bx.toFixed(1)}" y2="${(dimY + 4).toFixed(1)}" stroke="#64748b" stroke-width="0.8" />
      <line x1="${(bx + bw).toFixed(1)}" y1="${(by + bh + 3).toFixed(1)}" x2="${(bx + bw).toFixed(1)}" y2="${(dimY + 4).toFixed(1)}" stroke="#64748b" stroke-width="0.8" />
      <line x1="${bx.toFixed(1)}" y1="${dimY.toFixed(1)}" x2="${(bx + bw).toFixed(1)}" y2="${dimY.toFixed(1)}" stroke="#334155" stroke-width="1" />
      <text x="${(bx + bw / 2).toFixed(1)}" y="${(dimY + 13).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="10" font-weight="700" fill="#0f172a">${escapeXml(view.bottomDimLabel)}</text>

      <line x1="${(bx - 3).toFixed(1)}" y1="${by.toFixed(1)}" x2="${(dimX - 4).toFixed(1)}" y2="${by.toFixed(1)}" stroke="#64748b" stroke-width="0.8" />
      <line x1="${(bx - 3).toFixed(1)}" y1="${(by + bh).toFixed(1)}" x2="${(dimX - 4).toFixed(1)}" y2="${(by + bh).toFixed(1)}" stroke="#64748b" stroke-width="0.8" />
      <line x1="${dimX.toFixed(1)}" y1="${by.toFixed(1)}" x2="${dimX.toFixed(1)}" y2="${(by + bh).toFixed(1)}" stroke="#334155" stroke-width="1" />
      <text x="${(dimX - 6).toFixed(1)}" y="${(by + bh / 2).toFixed(1)}" text-anchor="middle" transform="rotate(-90 ${(dimX - 6).toFixed(1)} ${(by + bh / 2).toFixed(1)})" font-family="monospace" font-size="10" font-weight="700" fill="#0f172a">${escapeXml(view.leftDimLabel)}</text>
      `;

      return `<g transform="translate(${tx}, ${startY})">
      <rect x="0" y="0" width="${panelW}" height="${VIEW_H + 34}" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" />
      <rect x="0" y="0" width="${panelW}" height="28" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1" />
      <text x="12" y="18" font-family="sans-serif" font-size="11.5" font-weight="700" fill="#0f172a">${escapeXml(view.title)}</text>
      <text x="${panelW - 10}" y="18" text-anchor="end" font-family="sans-serif" font-size="9" fill="#64748b">${escapeXml(view.axisHint)}</text>
      <g transform="translate(5, 30)">
        ${supportSvg}
        ${floorSvg}
        ${shapesSvg}
        ${cgSvg}
        ${dimsSvg}
      </g>
    </g>`;
    })
    .join('\n');

  const dateStr = new Date().toLocaleDateString('vi-VN');
  const dimsText = `${formatLength(summary.bounds.size[0], unit, false)} × ${formatLength(summary.bounds.size[1], unit, false)} × ${formatLength(summary.bounds.size[2], unit)}`;
  const cgText = `CG (${formatLength(stability.cog[0], unit, false)}, ${formatLength(stability.cog[1], unit, false)}, ${formatLength(stability.cog[2], unit)})`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <rect width="${totalW}" height="${totalH}" fill="#f1f5f9" />
  <rect x="10" y="10" width="${totalW - 20}" height="${totalH - 20}" rx="8" fill="#ffffff" stroke="#0f172a" stroke-width="1.6" />

  <!-- Header Bar -->
  <text x="24" y="34" font-family="sans-serif" font-size="16" font-weight="800" fill="#0f172a">KMC STAGE ILLUSION • BẢN VẼ KỸ THUẬT 3 HÌNH CHIẾU</text>
  <text x="${totalW - 24}" y="34" text-anchor="end" font-family="monospace" font-size="11" fill="#475569">TỶ LỆ ĐỒNG BỘ 1:1 • ĐƠN VỊ: ${unit.toUpperCase()} • NGÀY: ${escapeXml(dateStr)}</text>
  <line x1="20" y1="45" x2="${totalW - 20}" y2="45" stroke="#cbd5e1" stroke-width="1" />

  ${panelMarkup}

  <!-- CAD Title Block Footer -->
  <g transform="translate(20, 412)">
    <rect x="0" y="0" width="${totalW - 40}" height="68" rx="6" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2" />
    <line x1="420" y1="0" x2="420" y2="68" stroke="#cbd5e1" stroke-width="1" />
    <line x1="840" y1="0" x2="840" y2="68" stroke="#cbd5e1" stroke-width="1" />

    <text x="14" y="22" font-family="sans-serif" font-size="9.5" font-weight="700" fill="#64748b">DỰ ÁN ĐẠO CỤ</text>
    <text x="14" y="42" font-family="sans-serif" font-size="14" font-weight="800" fill="#0f172a">${escapeXml(project.name)}</text>
    <text x="14" y="58" font-family="sans-serif" font-size="10" fill="#475569">${project.parts.length} chi tiết • ${(project.compartments ?? []).length} ngăn giấu người • ${project.motionSteps.length} bước mô phỏng</text>

    <text x="434" y="22" font-family="sans-serif" font-size="9.5" font-weight="700" fill="#64748b">THÔNG SỐ KỸ THUẬT &amp; TRỌNG TÂM</text>
    <text x="434" y="41" font-family="monospace" font-size="12" font-weight="700" fill="#0f172a">Phủ bì: ${escapeXml(dimsText)}  |  Nặng: ${escapeXml(formatWeight(summary.totalWeightKg))}</text>
    <text x="434" y="58" font-family="monospace" font-size="10.5" fill="${stability.isStable ? '#047857' : '#b91c1c'}">${escapeXml(cgText)} • ${stability.isStable ? `Ổn định (+${stability.marginCm.toFixed(1)} cm)` : 'Cảnh báo: cần gia trọng đáy'}</text>

    <text x="854" y="22" font-family="sans-serif" font-size="9.5" font-weight="700" fill="#64748b">CHÚ GIẢI KÝ HIỆU</text>
    <rect x="854" y="32" width="12" height="8" fill="rgba(30,41,59,0.12)" stroke="#1e293b" stroke-width="1.2" />
    <text x="872" y="39" font-family="sans-serif" font-size="10" fill="#334155">Khung vỏ</text>
    <rect x="942" y="32" width="12" height="8" fill="rgba(2,132,199,0.15)" stroke="#0284c7" stroke-width="1.2" stroke-dasharray="3 2" />
    <text x="960" y="39" font-family="sans-serif" font-size="10" fill="#334155">Di động</text>
    <rect x="1028" y="32" width="12" height="8" fill="rgba(217,119,6,0.18)" stroke="#b45309" stroke-width="1.2" />
    <text x="1046" y="39" font-family="sans-serif" font-size="10" fill="#334155">Cơ chế bí mật</text>
    <rect x="1144" y="32" width="12" height="8" fill="rgba(8,145,178,0.15)" stroke="#0891b2" stroke-width="1.2" stroke-dasharray="3 2" />
    <text x="1162" y="39" font-family="sans-serif" font-size="10" fill="#334155">Ngăn giấu người</text>
    <text x="854" y="58" font-family="sans-serif" font-size="9.5" fill="#64748b">Mặt bằng: viền xanh lục nét đứt = chân đế tiếp sàn • Tâm CG = điểm trọng tâm toàn cụm</text>
  </g>
</svg>`;
}

export function BlueprintViews({ project, unit, onSelectPart }: BlueprintViewsProps) {
  const [showCompartments, setShowCompartments] = useState(true);
  const [showCg, setShowCg] = useState(true);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);

  const stability = useMemo(() => calculateStability(project.parts), [project.parts]);
  const projection = useMemo(
    () => buildProjectionData(project, unit, showCompartments),
    [project, unit, showCompartments]
  );

  const hoveredPart = useMemo(
    () => project.parts.find((p) => p.id === hoveredPartId) ?? null,
    [project.parts, hoveredPartId]
  );

  const handleDownloadSvg = () => {
    const svgContent = generateStandaloneBlueprintSvg(project, unit, projection, showCg);
    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugifyFileName(project.name)}-ban-ve-2d.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const viewKeys: ViewType[] = ['front', 'side', 'top'];

  return (
    <section className="rounded-xl border border-[#2a303d] bg-[#171a21] p-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Ruler size={17} weight="duotone" className="text-amber-400" />
            Bản vẽ kỹ thuật 2D — 3 hình chiếu đồng bộ (1:1)
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Chiếu trực giao chính xác góc nghiêng gương, khung rỗng và ngăn giấu diễn viên • Rê chuột lên chi tiết để soi đồng bộ cả 3 mặt.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCompartments((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
              showCompartments
                ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-300'
                : 'border-[#2a303d] bg-[#1f242e] text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserCircleDashed size={13} weight="bold" />
            Ngăn giấu
          </button>

          <button
            type="button"
            onClick={() => setShowCg((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
              showCg
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                : 'border-[#2a303d] bg-[#1f242e] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair size={13} weight="bold" />
            Trọng tâm CG
          </button>

          <button
            type="button"
            onClick={handleDownloadSvg}
            className="flex items-center gap-1.5 rounded-lg border border-[#2a303d] bg-[#1f242e] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
          >
            <DownloadSimple size={13} weight="bold" />
            Tải bản vẽ SVG
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 rounded-lg border border-[#2a303d] bg-[#1f242e] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
          >
            <Printer size={13} weight="bold" />
            In bản vẽ
          </button>
        </div>
      </div>

      {/* 3 Orthographic Views Grid */}
      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
        {viewKeys.map((vType) => {
          const view = projection.views[vType];
          const { x: bx, y: by, w: bw, h: bh } = view.boxRect;
          const dimY = by + bh + 18;
          const dimX = bx - 16;
          const cgPt = view.mapPoint(stability.cog[0], stability.cog[1], stability.cog[2]);

          // Subtle 20 cm CAD grid lines
          const gridStepPx = Math.max(16, 20 * projection.scale);

          return (
            <div
              key={vType}
              className="overflow-hidden rounded-lg border border-[#2a303d] bg-[#111317]"
            >
              <div className="flex items-center justify-between border-b border-[#2a303d] bg-[#161922] px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-200">{view.title}</span>
                <span className="text-[10px] text-slate-500">
                  {vType === 'front' ? 'X–Y' : vType === 'side' ? 'Z–Y' : 'X–Z'}
                </span>
              </div>

              <svg
                viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                className="block h-auto w-full select-none"
                role="img"
                aria-label={view.title}
              >
                <defs>
                  <pattern
                    id={`cad-grid-${vType}`}
                    width={gridStepPx}
                    height={gridStepPx}
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d={`M ${gridStepPx} 0 L 0 0 0 ${gridStepPx}`}
                      fill="none"
                      stroke="#1f2430"
                      strokeWidth="0.7"
                    />
                  </pattern>
                </defs>

                {/* CAD Grid Background */}
                <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill={`url(#cad-grid-${vType})`} />

                {/* Support base footprint on Top view */}
                {vType === 'top' &&
                  (() => {
                    const p1 = view.mapPoint(
                      stability.supportBounds.minX,
                      0,
                      stability.supportBounds.minZ
                    );
                    const p2 = view.mapPoint(
                      stability.supportBounds.maxX,
                      0,
                      stability.supportBounds.maxZ
                    );
                    return (
                      <rect
                        x={Math.min(p1.x, p2.x)}
                        y={Math.min(p1.y, p2.y)}
                        width={Math.abs(p2.x - p1.x)}
                        height={Math.abs(p2.y - p1.y)}
                        fill="rgba(16, 185, 129, 0.04)"
                        stroke="#10b981"
                        strokeOpacity={0.55}
                        strokeWidth={1}
                        strokeDasharray="4 3"
                      />
                    );
                  })()}

                {/* Stage Floor Datum Line (Front & Side views) */}
                {view.floorY !== undefined && (
                  <g>
                    <line
                      x1={14}
                      y1={view.floorY}
                      x2={VIEW_W - 14}
                      y2={view.floorY}
                      stroke="#f59e0b"
                      strokeOpacity={0.55}
                      strokeWidth={1.1}
                      strokeDasharray="6 3"
                    />
                    <text
                      x={VIEW_W - 16}
                      y={view.floorY - 4}
                      textAnchor="end"
                      fill="#f59e0b"
                      fillOpacity={0.75}
                      fontSize={8.5}
                      fontFamily="monospace"
                    >
                      SÀN 0.0
                    </text>
                  </g>
                )}

                {/* Projected Prop Parts & Hidden Compartments */}
                {view.shapes.map((sh) => {
                  const isHovered = Boolean(sh.partId && sh.partId === hoveredPartId);
                  const st = getStyleForRole(sh.role, isHovered, false);
                  const interactive = Boolean(sh.partId);

                  if (sh.shapeKind === 'ellipse' && sh.cx !== undefined && sh.cy !== undefined) {
                    return (
                      <ellipse
                        key={sh.id}
                        cx={sh.cx}
                        cy={sh.cy}
                        rx={Math.max(1.5, sh.rx ?? 2)}
                        ry={Math.max(1.5, sh.ry ?? 2)}
                        fill={st.fill}
                        stroke={st.stroke}
                        strokeWidth={st.strokeWidth}
                        strokeDasharray={st.dashArray}
                        className={interactive ? 'cursor-pointer transition-opacity' : undefined}
                        onMouseEnter={interactive ? () => setHoveredPartId(sh.partId!) : undefined}
                        onMouseLeave={interactive ? () => setHoveredPartId(null) : undefined}
                        onClick={
                          interactive && onSelectPart ? () => onSelectPart(sh.partId!) : undefined
                        }
                      >
                        <title>{sh.name}</title>
                      </ellipse>
                    );
                  }

                  if (!sh.points || sh.points.length < 2) return null;
                  const ptsStr = sh.points
                    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                    .join(' ');
                  const centroid = sh.label ? polygonCentroid(sh.points) : null;

                  return (
                    <g key={sh.id}>
                      <polygon
                        points={ptsStr}
                        fill={st.fill}
                        stroke={st.stroke}
                        strokeWidth={st.strokeWidth}
                        strokeLinejoin="round"
                        strokeDasharray={st.dashArray}
                        className={interactive ? 'cursor-pointer' : undefined}
                        onMouseEnter={interactive ? () => setHoveredPartId(sh.partId!) : undefined}
                        onMouseLeave={interactive ? () => setHoveredPartId(null) : undefined}
                        onClick={
                          interactive && onSelectPart ? () => onSelectPart(sh.partId!) : undefined
                        }
                      >
                        <title>{sh.name}</title>
                      </polygon>
                      {centroid && sh.label && (
                        <text
                          x={centroid.x}
                          y={centroid.y + 3}
                          textAnchor="middle"
                          fill="#67e8f9"
                          fontSize={9}
                          fontWeight={700}
                          fontFamily="monospace"
                          pointerEvents="none"
                        >
                          {sh.label}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Center of Gravity (CG) Crosshair */}
                {showCg && (
                  <g pointerEvents="none">
                    <circle
                      cx={cgPt.x}
                      cy={cgPt.y}
                      r={5}
                      fill="#111317"
                      stroke={stability.isStable ? '#f59e0b' : '#fb7185'}
                      strokeWidth={1.6}
                    />
                    <line
                      x1={cgPt.x - 8}
                      y1={cgPt.y}
                      x2={cgPt.x + 8}
                      y2={cgPt.y}
                      stroke={stability.isStable ? '#f59e0b' : '#fb7185'}
                      strokeWidth={1.2}
                    />
                    <line
                      x1={cgPt.x}
                      y1={cgPt.y - 8}
                      x2={cgPt.x}
                      y2={cgPt.y + 8}
                      stroke={stability.isStable ? '#f59e0b' : '#fb7185'}
                      strokeWidth={1.2}
                    />
                    <text
                      x={cgPt.x + 8}
                      y={cgPt.y - 6}
                      fill={stability.isStable ? '#fbbf24' : '#fda4af'}
                      fontSize={9}
                      fontWeight={700}
                      fontFamily="monospace"
                    >
                      CG
                    </text>
                  </g>
                )}

                {/* Bottom Dimension Line */}
                <g pointerEvents="none">
                  <line
                    x1={bx}
                    y1={by + bh + 3}
                    x2={bx}
                    y2={dimY + 4}
                    stroke="#475569"
                    strokeWidth={0.8}
                  />
                  <line
                    x1={bx + bw}
                    y1={by + bh + 3}
                    x2={bx + bw}
                    y2={dimY + 4}
                    stroke="#475569"
                    strokeWidth={0.8}
                  />
                  <line
                    x1={bx}
                    y1={dimY}
                    x2={bx + bw}
                    y2={dimY}
                    stroke="#94a3b8"
                    strokeWidth={1}
                  />
                  <line
                    x1={bx - 3}
                    y1={dimY + 3}
                    x2={bx + 3}
                    y2={dimY - 3}
                    stroke="#cbd5e1"
                    strokeWidth={1.1}
                  />
                  <line
                    x1={bx + bw - 3}
                    y1={dimY + 3}
                    x2={bx + bw + 3}
                    y2={dimY - 3}
                    stroke="#cbd5e1"
                    strokeWidth={1.1}
                  />
                  <text
                    x={bx + bw / 2}
                    y={dimY + 13}
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="monospace"
                  >
                    {view.bottomDimLabel}
                  </text>
                </g>

                {/* Left Dimension Line */}
                <g pointerEvents="none">
                  <line
                    x1={bx - 3}
                    y1={by}
                    x2={dimX - 4}
                    y2={by}
                    stroke="#475569"
                    strokeWidth={0.8}
                  />
                  <line
                    x1={bx - 3}
                    y1={by + bh}
                    x2={dimX - 4}
                    y2={by + bh}
                    stroke="#475569"
                    strokeWidth={0.8}
                  />
                  <line
                    x1={dimX}
                    y1={by}
                    x2={dimX}
                    y2={by + bh}
                    stroke="#94a3b8"
                    strokeWidth={1}
                  />
                  <line
                    x1={dimX - 3}
                    y1={by + 3}
                    x2={dimX + 3}
                    y2={by - 3}
                    stroke="#cbd5e1"
                    strokeWidth={1.1}
                  />
                  <line
                    x1={dimX - 3}
                    y1={by + bh + 3}
                    x2={dimX + 3}
                    y2={by + bh - 3}
                    stroke="#cbd5e1"
                    strokeWidth={1.1}
                  />
                  <text
                    x={dimX - 7}
                    y={by + bh / 2}
                    textAnchor="middle"
                    transform={`rotate(-90 ${dimX - 7} ${by + bh / 2})`}
                    fill="#e2e8f0"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="monospace"
                  >
                    {view.leftDimLabel}
                  </text>
                </g>

                {/* Orientation helper notes */}
                {view.leftFooterNote && (
                  <text
                    x={12}
                    y={16}
                    fill="#64748b"
                    fontSize={8.5}
                    fontFamily="sans-serif"
                  >
                    {view.leftFooterNote}
                  </text>
                )}
                {view.rightFooterNote && (
                  <text
                    x={VIEW_W - 12}
                    y={16}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize={8.5}
                    fontFamily="sans-serif"
                  >
                    {view.rightFooterNote}
                  </text>
                )}
              </svg>
            </div>
          );
        })}
      </div>

      {/* Legend + Live Cross-View Hover Readout */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2a303d] bg-[#111317] px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] border border-slate-400 bg-slate-400/20" />
            Khung vỏ
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] border border-dashed border-sky-400 bg-sky-400/15" />
            Di động
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] border border-amber-400 bg-amber-400/20" />
            Bí mật
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] border-2 border-slate-200 bg-slate-200/30" />
            Gương 45°
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] border border-dashed border-cyan-400 bg-cyan-400/15" />
            Ngăn giấu
          </span>
        </div>

        <div className="font-mono text-[11px] text-slate-300 tabular-nums">
          {hoveredPart ? (
            <span>
              <strong className="text-amber-300">{hoveredPart.name}</strong> •{' '}
              {formatLength(hoveredPart.dimensions[0], unit, false)}×
              {formatLength(hoveredPart.dimensions[1], unit, false)}×
              {formatLength(hoveredPart.dimensions[2], unit)} (nhấn để mở 3D)
            </span>
          ) : (
            <span className="text-slate-500">
              CG: ({formatLength(stability.cog[0], unit, false)},{' '}
              {formatLength(stability.cog[1], unit, false)},{' '}
              {formatLength(stability.cog[2], unit)})
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
