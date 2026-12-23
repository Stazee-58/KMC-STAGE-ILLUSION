import {
  Cube,
  Cylinder,
  DoorOpen,
  Eye,
  EyeSlash,
  FrameCorners,
  Plus,
  Rectangle,
  Scissors,
  Sparkle,
  SquareHalf,
  Stack,
  Trash,
  UserCircleDashed,
} from '@phosphor-icons/react';
import { PART_ROLE_META, STAGE_MATERIALS } from '../../data/materials';
import { QUICK_PART_PRESETS } from '../../data/templates';
import { useActiveProject, useProjectStore } from '../../store/useProjectStore';
import type { MotionActionType, QuickPartPreset } from '../../types/illusion';
import { evaluateCompartmentFit, PERFORMER_POSE_META } from '../../utils/collision';

function PresetIcon({ icon }: { icon: QuickPartPreset['icon'] }) {
  switch (icon) {
    case 'wall':
      return <Rectangle size={16} weight="duotone" />;
    case 'frame':
      return <FrameCorners size={16} weight="duotone" />;
    case 'door':
      return <DoorOpen size={16} weight="duotone" />;
    case 'mirror':
      return <Sparkle size={16} weight="duotone" />;
    case 'blade':
      return <Scissors size={16} weight="duotone" />;
    case 'base':
      return <Stack size={16} weight="duotone" />;
    case 'cylinder':
      return <Cylinder size={16} weight="duotone" />;
    case 'curtain':
      return <SquareHalf size={16} weight="duotone" />;
    default:
      return <Cube size={16} weight="duotone" />;
  }
}

const ACTION_BADGE: Record<MotionActionType, { label: string; cls: string }> = {
  translate: { label: 'Trượt', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  rotate: { label: 'Xoay', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  opacity: { label: 'Ẩn/Hiện', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/30' },
};

export function LeftSidebar() {
  const project = useActiveProject();
  const appMode = useProjectStore((s) => s.appMode);
  const selectedPartId = useProjectStore((s) => s.selectedPartId);
  const setSelectedPartId = useProjectStore((s) => s.setSelectedPartId);
  const addPart = useProjectStore((s) => s.addPart);
  const togglePartVisibility = useProjectStore((s) => s.togglePartVisibility);

  const selectedCompartmentId = useProjectStore((s) => s.selectedCompartmentId);
  const setSelectedCompartmentId = useProjectStore((s) => s.setSelectedCompartmentId);
  const addCompartment = useProjectStore((s) => s.addCompartment);
  const toggleCompartmentVisibility = useProjectStore((s) => s.toggleCompartmentVisibility);

  const selectedStepId = useProjectStore((s) => s.selectedStepId);
  const setSelectedStepId = useProjectStore((s) => s.setSelectedStepId);
  const addMotionStep = useProjectStore((s) => s.addMotionStep);
  const deleteMotionStep = useProjectStore((s) => s.deleteMotionStep);

  if (appMode === 'simulate') {
    const sortedSteps = [...project.motionSteps].sort((a, b) => a.startTime - b.startTime);

    return (
      <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-[#2a303d] bg-[#171a21]">
        <div className="flex items-center justify-between border-b border-[#2a303d] px-3.5 py-3">
          <div>
            <h2 className="text-xs font-semibold text-white">Các bước diễn</h2>
            <p className="text-[11px] text-slate-400">{sortedSteps.length} chuyển động</p>
          </div>
          <button
            type="button"
            onClick={() => addMotionStep()}
            className="flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            <Plus size={13} weight="bold" />
            Thêm bước
          </button>
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
          {sortedSteps.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2a303d] p-4 text-center">
              <p className="text-xs text-slate-400">Chưa có bước chuyển động nào.</p>
              <button
                type="button"
                onClick={() => addMotionStep()}
                className="mt-2.5 text-xs font-medium text-amber-400 hover:underline"
              >
                + Tạo bước đầu tiên
              </button>
            </div>
          ) : (
            sortedSteps.map((step, index) => {
              const isSelected = step.id === selectedStepId;
              const badge = ACTION_BADGE[step.actionType];
              return (
                <div
                  key={step.id}
                  onClick={() => setSelectedStepId(step.id)}
                  className={`group cursor-pointer rounded-lg border p-2.5 transition ${
                    isSelected
                      ? 'border-amber-500/60 bg-amber-500/[0.08]'
                      : 'border-[#2a303d] bg-[#1f242e] hover:border-slate-500/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-[#171a21] text-slate-400'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="truncate text-xs font-medium text-slate-100">
                        {step.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteMotionStep(step.id);
                      }}
                      title="Xóa bước"
                      className="shrink-0 rounded p-1 text-slate-500 opacity-0 transition hover:bg-red-500/15 hover:text-red-400 group-hover:opacity-100"
                    >
                      <Trash size={12} />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {step.startTime.toFixed(1)}s → {(step.startTime + step.duration).toFixed(1)}s
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-500">{step.partIds.length} phần</span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    );
  }

  // Design Mode Sidebar
  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-[#2a303d] bg-[#171a21]">
      {/* Quick Add Grid */}
      <div className="border-b border-[#2a303d] p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-white">Thêm bộ phận nhanh</h2>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_PART_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => addPart(preset)}
              className="flex items-center gap-1.5 rounded-lg border border-[#2a303d] bg-[#1f242e] px-2 py-2 text-left text-[11px] font-medium text-slate-200 transition hover:border-amber-500/50 hover:bg-[#252b37] hover:text-amber-300 active:scale-[0.98]"
            >
              <span className="shrink-0 text-amber-400">
                <PresetIcon icon={preset.icon} />
              </span>
              <span className="truncate">{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Hidden Performer Compartments Section */}
      <div className="border-b border-[#2a303d] px-3 py-2.5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <UserCircleDashed size={14} weight="duotone" className="text-cyan-400" />
            Ngăn giấu người
            <span className="rounded bg-[#1f242e] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              {(project.compartments ?? []).length}
            </span>
          </h2>
          <button
            type="button"
            onClick={() => addCompartment('crouched')}
            className="flex items-center gap-0.5 rounded-md bg-cyan-500/15 px-2 py-1 text-[10px] font-semibold text-cyan-300 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/25"
          >
            <Plus size={11} weight="bold" />
            Thêm ngăn
          </button>
        </div>

        {(project.compartments ?? []).length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#2a303d] px-2.5 py-2 text-[11px] text-slate-500">
            Chưa có ngăn giấu người. Nhấn “Thêm ngăn” để đặt diễn viên vào đạo cụ.
          </p>
        ) : (
          <div className="max-h-36 space-y-1 overflow-y-auto">
            {(project.compartments ?? []).map((comp) => {
              const selected = comp.id === selectedCompartmentId;
              const fit = evaluateCompartmentFit(comp);
              return (
                <div
                  key={comp.id}
                  onClick={() => setSelectedCompartmentId(comp.id)}
                  className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                    selected
                      ? 'border-cyan-500/60 bg-cyan-500/[0.12]'
                      : 'border-transparent bg-[#1f242e]/60 hover:border-[#2a303d] hover:bg-[#1f242e]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: fit.fits ? '#22d3ee' : '#f59e0b' }}
                      title={fit.fits ? 'Đủ chỗ cho diễn viên' : 'Khoang chật so với người'}
                    />
                    <div className="min-w-0">
                      <div
                        className={`truncate text-[11px] font-medium ${
                          !comp.visible
                            ? 'text-slate-500 line-through'
                            : selected
                            ? 'text-cyan-200'
                            : 'text-slate-200'
                        }`}
                      >
                        {comp.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {PERFORMER_POSE_META[comp.pose].shortLabel} • {comp.performerHeightCm} cm •{' '}
                        {fit.fits ? 'Đạt chuẩn' : 'Chật'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCompartmentVisibility(comp.id);
                    }}
                    title={comp.visible ? 'Ẩn ngăn giấu' : 'Hiện ngăn giấu'}
                    className={`shrink-0 rounded p-1 transition ${
                      comp.visible
                        ? 'text-slate-500 opacity-0 hover:bg-[#171a21] hover:text-slate-200 group-hover:opacity-100'
                        : 'text-cyan-400 opacity-100 hover:bg-[#171a21]'
                    }`}
                  >
                    {comp.visible ? <Eye size={13} /> : <EyeSlash size={13} />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Parts Hierarchy List */}
      <div className="flex items-center justify-between px-3.5 pb-1.5 pt-3">
        <h2 className="text-xs font-semibold text-white">
          Danh sách chi tiết{' '}
          <span className="ml-1 rounded bg-[#1f242e] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            {project.parts.length}
          </span>
        </h2>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-3">
        {project.parts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#2a303d] p-4 text-center text-xs text-slate-500">
            Chưa có bộ phận nào. Hãy bấm thêm ở trên.
          </div>
        ) : (
          project.parts.map((part) => {
            const selected = part.id === selectedPartId;
            const roleMeta = PART_ROLE_META[part.role];
            const mat = STAGE_MATERIALS[part.materialId];
            return (
              <div
                key={part.id}
                onClick={() => setSelectedPartId(part.id)}
                className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                  selected
                    ? 'border-amber-500/60 bg-amber-500/[0.1]'
                    : 'border-transparent bg-transparent hover:border-[#2a303d] hover:bg-[#1f242e]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: roleMeta.dotColor }}
                    title={roleMeta.label}
                  />
                  <div className="min-w-0">
                    <div
                      className={`truncate text-xs font-medium ${
                        !part.visible
                          ? 'text-slate-500 line-through'
                          : selected
                          ? 'text-amber-300'
                          : 'text-slate-200'
                      }`}
                    >
                      {part.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                      <span>{mat.shortName}</span>
                      <span>•</span>
                      <span>{roleMeta.short}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePartVisibility(part.id);
                  }}
                  title={part.visible ? 'Ẩn bộ phận' : 'Hiện bộ phận'}
                  className={`shrink-0 rounded p-1 transition ${
                    part.visible
                      ? 'text-slate-500 opacity-0 hover:bg-[#171a21] hover:text-slate-200 group-hover:opacity-100'
                      : 'text-amber-400 opacity-100 hover:bg-[#171a21]'
                  }`}
                >
                  {part.visible ? <Eye size={14} /> : <EyeSlash size={14} />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
