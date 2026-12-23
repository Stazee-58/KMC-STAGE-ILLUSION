import { PART_ROLE_META, PART_SHAPE_LABELS, STAGE_MATERIALS } from '../data/materials';
import type { IllusionProject } from '../types/illusion';
import { calculatePartMetrics } from './physics';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugifyFileName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'kmc-project';
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportCutListCsv(project: IllusionProject): void {
  const headers = [
    'STT',
    'Tên bộ phận',
    'Vai trò',
    'Hình dạng',
    'Vật liệu',
    'Dài X (cm)',
    'Cao Y (cm)',
    'Rộng/Sâu Z (cm)',
    'Diện tích (m2)',
    'Khối lượng (kg)',
    'Chi phí ước tính (VND)',
  ];

  const rows = project.parts.map((part, idx) => {
    const metrics = calculatePartMetrics(part);
    const mat = STAGE_MATERIALS[part.materialId];
    return [
      idx + 1,
      part.name,
      PART_ROLE_META[part.role].label,
      PART_SHAPE_LABELS[part.shape],
      mat.name,
      part.dimensions[0].toFixed(1),
      part.dimensions[1].toFixed(1),
      part.dimensions[2].toFixed(1),
      metrics.areaM2.toFixed(3),
      metrics.weightKg.toFixed(2),
      metrics.costVnd,
    ].map(escapeCsvCell);
  });

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `${slugifyFileName(project.name)}-bang-cat.csv`);
}

export function exportProjectJson(project: IllusionProject): void {
  const payload = JSON.stringify(project, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' });
  downloadBlob(blob, `${slugifyFileName(project.name)}.kmc.json`);
}

export function parseImportedProjectJson(rawText: string): IllusionProject {
  const parsed = JSON.parse(rawText) as Partial<IllusionProject>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.parts)) {
    throw new Error('File JSON không đúng định dạng dự án KMC.');
  }
  const now = Date.now();
  return {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: typeof parsed.name === 'string' && parsed.name.trim() ? `${parsed.name.trim()} (Nhập)` : 'Dự án nhập từ file',
    description: typeof parsed.description === 'string' ? parsed.description : 'Dự án được nhập từ file JSON KMC.',
    category: typeof parsed.category === 'string' ? parsed.category : 'Tùy chỉnh',
    createdAt: now,
    updatedAt: now,
    parts: parsed.parts,
    compartments: Array.isArray(parsed.compartments) ? parsed.compartments : [],
    motionSteps: Array.isArray(parsed.motionSteps) ? parsed.motionSteps : [],
  };
}
