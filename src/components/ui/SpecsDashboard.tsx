import { useMemo, useState } from 'react';
import {
  CheckCircle,
  Cube,
  DownloadSimple,
  FileCsv,
  Ruler,
  Scales,
  UserCircleDashed,
  Wallet,
  Warning,
} from '@phosphor-icons/react';
import { PART_ROLE_META, PART_SHAPE_LABELS, STAGE_MATERIALS } from '../../data/materials';
import { useActiveProject, useProjectStore } from '../../store/useProjectStore';
import type { PartRole } from '../../types/illusion';
import { evaluateCompartmentFit, PERFORMER_POSE_META } from '../../utils/collision';
import { exportCutListCsv, exportProjectJson } from '../../utils/export';
import {
  calculatePartMetrics,
  calculateProjectSummary,
  formatLength,
  formatVnd,
  formatWeight,
} from '../../utils/physics';

export function SpecsDashboard() {
  const project = useActiveProject();
  const unit = useProjectStore((s) => s.unit);
  const setAppMode = useProjectStore((s) => s.setAppMode);
  const setSelectedPartId = useProjectStore((s) => s.setSelectedPartId);
  const setSelectedCompartmentId = useProjectStore((s) => s.setSelectedCompartmentId);

  const [roleFilter, setRoleFilter] = useState<'all' | PartRole>('all');

  const summary = useMemo(() => calculateProjectSummary(project.parts), [project.parts]);

  const filteredParts = useMemo(() => {
    if (roleFilter === 'all') return project.parts;
    return project.parts.filter((p) => p.role === roleFilter);
  }, [project.parts, roleFilter]);

  const handleJumpToPart = (partId: string) => {
    setSelectedPartId(partId);
    setAppMode('design');
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[#111317] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">Vật liệu & Bảng thống kê cắt</h1>
            <p className="mt-1 text-sm text-slate-400">
              {project.name} • Tự động tính toán khối lượng, diện tích vật liệu và chi phí ước tính.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportCutListCsv(project)}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              <FileCsv size={16} weight="bold" />
              Xuất bảng cắt CSV (Excel)
            </button>
            <button
              type="button"
              onClick={() => exportProjectJson(project)}
              className="flex items-center gap-1.5 rounded-lg border border-[#2a303d] bg-[#1f242e] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
            >
              <DownloadSimple size={15} weight="bold" />
              Xuất JSON
            </button>
          </div>
        </div>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#2a303d] bg-[#171a21] p-4">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs">Tổng khối lượng</span>
              <Scales size={17} weight="duotone" className="text-amber-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {formatWeight(summary.totalWeightKg)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Tổng diện tích bề mặt {summary.totalAreaM2.toFixed(2)} m²
            </div>
          </div>

          <div className="rounded-xl border border-[#2a303d] bg-[#171a21] p-4">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs">Kích thước phủ bì</span>
              <Ruler size={17} weight="duotone" className="text-amber-400" />
            </div>
            <div className="mt-2 font-mono text-xl font-bold text-white tabular-nums">
              {formatLength(summary.bounds.size[0], unit, false)} ×{' '}
              {formatLength(summary.bounds.size[1], unit, false)} ×{' '}
              {formatLength(summary.bounds.size[2], unit)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Dài × Cao × Rộng/Sâu</div>
          </div>

          <div className="rounded-xl border border-[#2a303d] bg-[#171a21] p-4">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs">Tổng chi tiết</span>
              <Cube size={17} weight="duotone" className="text-amber-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {summary.partCount}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {summary.movingPartCount} di động • {summary.secretPartCount} cơ chế bí mật
            </div>
          </div>

          <div className="rounded-xl border border-[#2a303d] bg-[#171a21] p-4">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs">Chi phí vật liệu ước tính</span>
              <Wallet size={17} weight="duotone" className="text-amber-400" />
            </div>
            <div className="mt-2 font-mono text-xl font-bold text-amber-400 tabular-nums">
              {formatVnd(summary.totalCostVnd)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Tham khảo chưa gồm nhân công</div>
          </div>
        </div>

        {/* Material Breakdown */}
        <section className="rounded-xl border border-[#2a303d] bg-[#171a21] p-5">
          <h2 className="text-sm font-semibold text-white">Phân bổ theo vật liệu</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {summary.materialBreakdown.map((item) => (
              <div
                key={item.materialId}
                className="rounded-lg border border-[#2a303d] bg-[#1f242e] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate text-xs font-semibold text-white">
                      {item.shortName}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                    {item.weightPercent.toFixed(1)}%
                  </span>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#111317]">
                  <div
                    className="h-full rounded-full bg-amber-500"
                    style={{ width: `${Math.max(3, item.weightPercent)}%` }}
                  />
                </div>

                <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                  <span>{item.partCount} chi tiết • {item.areaM2.toFixed(2)} m²</span>
                  <span className="text-slate-200">{formatWeight(item.weightKg)}</span>
                </div>
                <div className="mt-1 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                  {formatVnd(item.costVnd)}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Hidden Performer Compartments Ergonomic Summary */}
        {(project.compartments ?? []).length > 0 && (
          <section className="rounded-xl border border-[#2a303d] bg-[#171a21] p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <UserCircleDashed size={17} weight="duotone" className="text-cyan-400" />
              Ngăn giấu người & Kiểm tra không gian diễn viên ({(project.compartments ?? []).length})
            </h2>
            <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
              {(project.compartments ?? []).map((comp) => {
                const fit = evaluateCompartmentFit(comp);
                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => {
                      setSelectedCompartmentId(comp.id);
                      setAppMode('design');
                    }}
                    className={`flex flex-col rounded-lg border p-3.5 text-left transition hover:brightness-110 ${
                      fit.fits
                        ? 'border-cyan-500/35 bg-cyan-500/[0.06]'
                        : 'border-amber-500/45 bg-amber-500/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{comp.name}</span>
                      <span
                        className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          fit.fits
                            ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                            : 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {fit.fits ? (
                          <CheckCircle size={11} weight="fill" />
                        ) : (
                          <Warning size={11} weight="fill" />
                        )}
                        {fit.fits ? 'Đạt chuẩn' : 'Hơi chật'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
                      <span>{PERFORMER_POSE_META[comp.pose].label}</span>
                      <span className="text-slate-600">•</span>
                      <span>Người {comp.performerHeightCm} cm</span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                      Lòng trong: {formatLength(comp.dimensions[0], unit, false)} ×{' '}
                      {formatLength(comp.dimensions[1], unit, false)} ×{' '}
                      {formatLength(comp.dimensions[2], unit)} (cần tối thiểu{' '}
                      {formatLength(fit.required[0], unit, false)}×
                      {formatLength(fit.required[1], unit, false)}×
                      {formatLength(fit.required[2], unit)})
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Full Cut List Table */}
        <section className="rounded-xl border border-[#2a303d] bg-[#171a21]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a303d] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-white">
              Bảng kê cắt chi tiết ({filteredParts.length})
            </h2>
            <div className="flex items-center gap-1 rounded-lg border border-[#2a303d] bg-[#111317] p-0.5">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'shell', label: 'Khung vỏ' },
                  { id: 'moving', label: 'Di động' },
                  { id: 'secret', label: 'Bí mật' },
                  { id: 'decor', label: 'Trang trí' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRoleFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    roleFilter === opt.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2a303d] bg-[#111317]/60 text-[11px] font-medium text-slate-400">
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">Tên bộ phận</th>
                  <th className="px-4 py-2.5">Vai trò</th>
                  <th className="px-4 py-2.5">Vật liệu</th>
                  <th className="px-4 py-2.5 text-right">Dài × Cao × Sâu ({unit})</th>
                  <th className="px-4 py-2.5 text-right">Diện tích</th>
                  <th className="px-4 py-2.5 text-right">Khối lượng</th>
                  <th className="px-4 py-2.5 text-right">Ước tính</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2a303d]">
                {filteredParts.map((part, idx) => {
                  const metrics = calculatePartMetrics(part);
                  const mat = STAGE_MATERIALS[part.materialId];
                  const roleMeta = PART_ROLE_META[part.role];
                  return (
                    <tr
                      key={part.id}
                      onClick={() => handleJumpToPart(part.id)}
                      className="cursor-pointer transition hover:bg-[#1f242e]"
                      title="Nhấn để sửa trong tab Thiết kế"
                    >
                      <td className="px-4 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-100">{part.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {PART_SHAPE_LABELS[part.shape]}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.short}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">{mat.shortName}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-200 tabular-nums">
                        {formatLength(part.dimensions[0], unit, false)} ×{' '}
                        {formatLength(part.dimensions[1], unit, false)} ×{' '}
                        {formatLength(part.dimensions[2], unit, false)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                        {metrics.areaM2.toFixed(2)} m²
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-medium text-amber-300 tabular-nums">
                        {formatWeight(metrics.weightKg)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                        {formatVnd(metrics.costVnd)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
