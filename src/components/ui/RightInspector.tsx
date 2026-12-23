import {
  AlignBottom,
  CheckCircle,
  Copy,
  Lock,
  LockOpen,
  MagicWand,
  PlayCircle,
  Plus,
  Trash,
  UserCircleDashed,
  Warning,
} from '@phosphor-icons/react';
import {
  MATERIAL_LIST,
  PART_ROLE_META,
  PART_SHAPE_LABELS,
  PIVOT_LABELS,
  STAGE_COLOR_SWATCHES,
  STAGE_MATERIALS,
} from '../../data/materials';
import { useActiveProject, useProjectStore } from '../../store/useProjectStore';
import type {
  EasingType,
  MotionActionType,
  PartRole,
  PartShape,
  PerformerPose,
  PivotMode,
} from '../../types/illusion';
import { EASING_LABELS } from '../../utils/animation';
import { evaluateCompartmentFit, PERFORMER_POSE_META } from '../../utils/collision';
import {
  calculatePartMetrics,
  calculateProjectSummary,
  formatLength,
  formatVnd,
  formatWeight,
  fromUnitInput,
  toUnitInput,
} from '../../utils/physics';

const ROLE_OPTIONS: PartRole[] = ['shell', 'moving', 'secret', 'decor'];
const PIVOT_OPTIONS: PivotMode[] = ['center', 'left', 'right', 'top', 'bottom', 'back'];

function NumberField({
  label,
  value,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  suffix?: string;
  onChange: (next: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-medium text-slate-400">{label}</span>
      <div className="relative">
        <input
          type="number"
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (!Number.isNaN(v)) onChange(v);
          }}
          className="w-full rounded-md border border-[#2a303d] bg-[#111317] px-2 py-1.5 font-mono text-xs text-slate-100 tabular-nums transition focus:border-amber-500 focus:outline-none"
        />
        {suffix && (
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-slate-500">
            {suffix}
          </span>
        )}
      </div>
    </label>
  );
}

export function RightInspector() {
  const project = useActiveProject();
  const appMode = useProjectStore((s) => s.appMode);
  const unit = useProjectStore((s) => s.unit);

  const selectedPartId = useProjectStore((s) => s.selectedPartId);
  const updatePart = useProjectStore((s) => s.updatePart);
  const duplicatePart = useProjectStore((s) => s.duplicatePart);
  const deletePart = useProjectStore((s) => s.deletePart);

  const selectedCompartmentId = useProjectStore((s) => s.selectedCompartmentId);
  const updateCompartment = useProjectStore((s) => s.updateCompartment);
  const duplicateCompartment = useProjectStore((s) => s.duplicateCompartment);
  const deleteCompartment = useProjectStore((s) => s.deleteCompartment);

  const selectedStepId = useProjectStore((s) => s.selectedStepId);
  const updateMotionStep = useProjectStore((s) => s.updateMotionStep);
  const addMotionStep = useProjectStore((s) => s.addMotionStep);
  const deleteMotionStep = useProjectStore((s) => s.deleteMotionStep);

  // ---------------- SIMULATE MODE INSPECTOR ----------------
  if (appMode === 'simulate') {
    const step = project.motionSteps.find((s) => s.id === selectedStepId) ?? null;

    if (!step) {
      return (
        <aside className="flex h-full w-[300px] shrink-0 flex-col items-center justify-center border-l border-[#2a303d] bg-[#171a21] p-5 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <PlayCircle size={24} weight="duotone" />
          </div>
          <h3 className="text-sm font-semibold text-white">Chọn bước chuyển động</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            Chọn một bước ở thanh bên trái hoặc trên timeline để chỉnh góc xoay, độ trượt và thời gian.
          </p>
          <button
            type="button"
            onClick={() => addMotionStep()}
            className="mt-4 flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            <Plus size={14} weight="bold" />
            Tạo chuyển động mới
          </button>
        </aside>
      );
    }

    const deltaPos = step.deltaPosition ?? [0, 0, 0];
    const deltaRot = step.deltaRotation ?? [0, 0, 0];
    const togglePartInStep = (partId: string) => {
      const exists = step.partIds.includes(partId);
      const nextIds = exists
        ? step.partIds.filter((id) => id !== partId)
        : [...step.partIds, partId];
      updateMotionStep(step.id, { partIds: nextIds });
    };

    const applyPreset = (
      name: string,
      actionType: MotionActionType,
      patch: Partial<typeof step>
    ) => {
      updateMotionStep(step.id, { name, actionType, ...patch });
    };

    return (
      <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-[#2a303d] bg-[#171a21]">
        <div className="flex items-center justify-between border-b border-[#2a303d] px-3.5 py-3">
          <h2 className="text-xs font-semibold text-white">Chỉnh sửa chuyển động</h2>
          <button
            type="button"
            onClick={() => deleteMotionStep(step.id)}
            title="Xóa bước này"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-500/15 hover:text-red-400"
          >
            <Trash size={14} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
          {/* Step Name */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-400">Tên bước diễn</label>
            <input
              type="text"
              value={step.name}
              onChange={(e) => updateMotionStep(step.id, { name: e.target.value })}
              className="w-full rounded-lg border border-[#2a303d] bg-[#111317] px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          {/* Action Type */}
          <div>
            <span className="mb-1.5 block text-[11px] font-medium text-slate-400">Loại chuyển động</span>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#2a303d] bg-[#111317] p-1">
              {(
                [
                  { id: 'translate', label: 'Trượt thẳng' },
                  { id: 'rotate', label: 'Xoay bản lề' },
                  { id: 'opacity', label: 'Ẩn / Hiện' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateMotionStep(step.id, { actionType: opt.id })}
                  className={`rounded-md py-1.5 text-[11px] font-medium transition ${
                    step.actionType === opt.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-[#1f242e]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Templates */}
          <div>
            <span className="mb-1.5 block text-[11px] font-medium text-slate-400">Mẫu nhanh 1 chạm</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  applyPreset('Mở cửa -95°', 'rotate', { deltaRotation: [0, -95, 0] })
                }
                className="rounded-md border border-[#2a303d] bg-[#1f242e] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
              >
                Mở cửa -95°
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset('Đóng cửa +95°', 'rotate', { deltaRotation: [0, 95, 0] })
                }
                className="rounded-md border border-[#2a303d] bg-[#1f242e] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
              >
                Đóng cửa +95°
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset('Trượt phải +45 cm', 'translate', { deltaPosition: [45, 0, 0] })
                }
                className="rounded-md border border-[#2a303d] bg-[#1f242e] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
              >
                Trượt phải +45
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset('Nâng lên +60 cm', 'translate', { deltaPosition: [0, 60, 0] })
                }
                className="rounded-md border border-[#2a303d] bg-[#1f242e] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
              >
                Nâng lên +60
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset('Xoay 180°', 'rotate', { deltaRotation: [0, 180, 0] })
                }
                className="rounded-md border border-[#2a303d] bg-[#1f242e] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
              >
                Xoay 180°
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset('Biến mất (Fade)', 'opacity', { targetOpacity: 0 })
                }
                className="rounded-md border border-[#2a303d] bg-[#1f242e] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
              >
                Biến mất
              </button>
            </div>
          </div>

          {/* Transform Value Inputs */}
          {step.actionType === 'translate' && (
            <div className="space-y-2 rounded-lg border border-[#2a303d] bg-[#1f242e]/60 p-3">
              <span className="block text-[11px] font-medium text-slate-300">
                Độ dịch chuyển ({unit})
              </span>
              <div className="grid grid-cols-3 gap-2">
                <NumberField
                  label="Trục X"
                  value={toUnitInput(deltaPos[0], unit)}
                  step={unit === 'mm' ? 10 : 1}
                  onChange={(v) =>
                    updateMotionStep(step.id, {
                      deltaPosition: [fromUnitInput(v, unit), deltaPos[1], deltaPos[2]],
                    })
                  }
                />
                <NumberField
                  label="Cao Y"
                  value={toUnitInput(deltaPos[1], unit)}
                  step={unit === 'mm' ? 10 : 1}
                  onChange={(v) =>
                    updateMotionStep(step.id, {
                      deltaPosition: [deltaPos[0], fromUnitInput(v, unit), deltaPos[2]],
                    })
                  }
                />
                <NumberField
                  label="Sâu Z"
                  value={toUnitInput(deltaPos[2], unit)}
                  step={unit === 'mm' ? 10 : 1}
                  onChange={(v) =>
                    updateMotionStep(step.id, {
                      deltaPosition: [deltaPos[0], deltaPos[1], fromUnitInput(v, unit)],
                    })
                  }
                />
              </div>
            </div>
          )}

          {step.actionType === 'rotate' && (
            <div className="space-y-2 rounded-lg border border-[#2a303d] bg-[#1f242e]/60 p-3">
              <span className="block text-[11px] font-medium text-slate-300">Góc xoay thêm (°)</span>
              <div className="grid grid-cols-3 gap-2">
                <NumberField
                  label="Gập X"
                  value={deltaRot[0]}
                  step={5}
                  suffix="°"
                  onChange={(v) =>
                    updateMotionStep(step.id, { deltaRotation: [v, deltaRot[1], deltaRot[2]] })
                  }
                />
                <NumberField
                  label="Quay Y"
                  value={deltaRot[1]}
                  step={5}
                  suffix="°"
                  onChange={(v) =>
                    updateMotionStep(step.id, { deltaRotation: [deltaRot[0], v, deltaRot[2]] })
                  }
                />
                <NumberField
                  label="Nghiêng Z"
                  value={deltaRot[2]}
                  step={5}
                  suffix="°"
                  onChange={(v) =>
                    updateMotionStep(step.id, { deltaRotation: [deltaRot[0], deltaRot[1], v] })
                  }
                />
              </div>
            </div>
          )}

          {step.actionType === 'opacity' && (
            <div className="space-y-2 rounded-lg border border-[#2a303d] bg-[#1f242e]/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">Độ hiển thị đích</span>
                <span className="font-mono text-xs text-amber-400 tabular-nums">
                  {Math.round((step.targetOpacity ?? 0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round((step.targetOpacity ?? 0) * 100)}
                onChange={(e) =>
                  updateMotionStep(step.id, { targetOpacity: Number(e.target.value) / 100 })
                }
                className="kmc-range w-full"
              />
            </div>
          )}

          {/* Timing & Easing */}
          <div className="space-y-2.5 rounded-lg border border-[#2a303d] bg-[#1f242e]/60 p-3">
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label="Bắt đầu"
                value={step.startTime}
                step={0.1}
                suffix="s"
                onChange={(v) => updateMotionStep(step.id, { startTime: Math.max(0, v) })}
              />
              <NumberField
                label="Thời lượng"
                value={step.duration}
                step={0.1}
                suffix="s"
                onChange={(v) => updateMotionStep(step.id, { duration: Math.max(0.1, v) })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium text-slate-400">
                Kiểu gia tốc
              </label>
              <select
                value={step.easing}
                onChange={(e) =>
                  updateMotionStep(step.id, { easing: e.target.value as EasingType })
                }
                className="w-full rounded-md border border-[#2a303d] bg-[#111317] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                {(Object.keys(EASING_LABELS) as EasingType[]).map((k) => (
                  <option key={k} value={k}>
                    {EASING_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Target Parts Checklist */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-400">
                Bộ phận áp dụng ({step.partIds.length})
              </span>
            </div>
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-[#2a303d] bg-[#111317] p-1.5">
              {project.parts.map((part) => {
                const checked = step.partIds.includes(part.id);
                return (
                  <label
                    key={part.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs transition ${
                      checked ? 'bg-amber-500/15 text-amber-200' : 'text-slate-300 hover:bg-[#1f242e]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePartInStep(part.id)}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                    <span className="truncate">{part.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // ---------------- DESIGN MODE: HIDDEN COMPARTMENT INSPECTOR ----------------
  const selectedComp = (project.compartments ?? []).find((c) => c.id === selectedCompartmentId) ?? null;
  if (selectedComp) {
    const fit = evaluateCompartmentFit(selectedComp);
    const autoFitDimensions = () => {
      updateCompartment(selectedComp.id, {
        dimensions: [
          Math.max(selectedComp.dimensions[0], fit.required[0] + 2),
          Math.max(selectedComp.dimensions[1], fit.required[1] + 2),
          Math.max(selectedComp.dimensions[2], fit.required[2] + 2),
        ],
      });
    };
    const snapCompToFloor = () => {
      updateCompartment(selectedComp.id, {
        position: [
          selectedComp.position[0],
          Math.round((selectedComp.dimensions[1] / 2) * 10) / 10,
          selectedComp.position[2],
        ],
      });
    };

    return (
      <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-[#2a303d] bg-[#171a21]">
        <div className="flex items-center justify-between border-b border-[#2a303d] px-3.5 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
            <UserCircleDashed size={15} weight="duotone" />
            Ngăn giấu người
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => duplicateCompartment(selectedComp.id)}
              title="Nhân bản ngăn giấu"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-[#1f242e] hover:text-white"
            >
              <Copy size={14} />
            </button>
            <button
              type="button"
              onClick={() => deleteCompartment(selectedComp.id)}
              title="Xóa ngăn giấu"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-500/15 hover:text-red-400"
            >
              <Trash size={14} />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
          {/* Ergonomic Fit Card */}
          <div
            className={`rounded-xl border p-3 ${
              fit.fits
                ? 'border-cyan-500/40 bg-cyan-500/[0.08]'
                : 'border-amber-500/50 bg-amber-500/[0.08]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              {fit.fits ? (
                <>
                  <CheckCircle size={15} weight="fill" className="text-cyan-400" />
                  <span className="text-cyan-200">Đủ chỗ cho diễn viên {selectedComp.performerHeightCm} cm</span>
                </>
              ) : (
                <>
                  <Warning size={15} weight="fill" className="text-amber-400" />
                  <span className="text-amber-200">Khoang hơi chật</span>
                </>
              )}
            </div>
            <div className="mt-1.5 font-mono text-[10px] text-slate-300 tabular-nums">
              Tối thiểu cần: {fit.required[0]} × {fit.required[1]} × {fit.required[2]} cm
            </div>
            {!fit.fits && (
              <>
                <ul className="mt-1 space-y-0.5 text-[11px] text-amber-200/90">
                  {fit.issues.map((iss) => (
                    <li key={iss}>• {iss}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={autoFitDimensions}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 transition hover:bg-amber-400"
                >
                  <MagicWand size={13} weight="bold" />
                  Tự động vừa khít người
                </button>
              </>
            )}
          </div>

          {/* Name & Pose */}
          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-[10px] font-medium text-slate-400">Tên ngăn giấu</label>
              <input
                type="text"
                value={selectedComp.name}
                onChange={(e) => updateCompartment(selectedComp.id, { name: e.target.value })}
                className="w-full rounded-lg border border-[#2a303d] bg-[#111317] px-2.5 py-1.5 text-xs font-medium text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1 block text-[10px] font-medium text-slate-400">
                Tư thế diễn viên bên trong
              </span>
              <div className="grid grid-cols-2 gap-1">
                {(['standing', 'zig_zag_lean', 'crouched', 'lying'] as PerformerPose[]).map(
                  (pose) => {
                    const active = selectedComp.pose === pose;
                    return (
                      <button
                        key={pose}
                        type="button"
                        onClick={() => updateCompartment(selectedComp.id, { pose })}
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                          active
                            ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                            : 'border-[#2a303d] bg-[#111317] text-slate-300 hover:bg-[#1f242e]'
                        }`}
                      >
                        {PERFORMER_POSE_META[pose].shortLabel}
                      </button>
                    );
                  }
                )}
              </div>
              <p className="mt-1 text-[10px] leading-snug text-slate-400">
                {PERFORMER_POSE_META[selectedComp.pose].description}
              </p>
            </div>

            {/* Performer Height */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-medium text-slate-400">Chiều cao diễn viên</span>
                <span className="font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                  {selectedComp.performerHeightCm} cm
                </span>
              </div>
              <input
                type="range"
                min={140}
                max={185}
                value={selectedComp.performerHeightCm}
                onChange={(e) =>
                  updateCompartment(selectedComp.id, {
                    performerHeightCm: Number(e.target.value),
                  })
                }
                className="kmc-range w-full"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#2a303d] bg-[#111317] px-2.5 py-2 text-xs text-slate-200">
              <span>Hiện mô hình người 3D</span>
              <input
                type="checkbox"
                checked={selectedComp.showPerformer}
                onChange={(e) =>
                  updateCompartment(selectedComp.id, { showPerformer: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-cyan-500"
              />
            </label>
          </div>

          {/* Interior Clear Dimensions */}
          <div className="space-y-2 border-t border-[#2a303d] pt-3.5">
            <span className="block text-xs font-semibold text-white">
              Kích thước lòng trong ({unit})
            </span>
            <div className="grid grid-cols-3 gap-2">
              <NumberField
                label="Rộng (X)"
                value={toUnitInput(selectedComp.dimensions[0], unit)}
                step={unit === 'mm' ? 10 : 1}
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    dimensions: [
                      Math.max(10, fromUnitInput(v, unit)),
                      selectedComp.dimensions[1],
                      selectedComp.dimensions[2],
                    ],
                  })
                }
              />
              <NumberField
                label="Cao (Y)"
                value={toUnitInput(selectedComp.dimensions[1], unit)}
                step={unit === 'mm' ? 10 : 1}
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    dimensions: [
                      selectedComp.dimensions[0],
                      Math.max(10, fromUnitInput(v, unit)),
                      selectedComp.dimensions[2],
                    ],
                  })
                }
              />
              <NumberField
                label="Sâu (Z)"
                value={toUnitInput(selectedComp.dimensions[2], unit)}
                step={unit === 'mm' ? 10 : 1}
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    dimensions: [
                      selectedComp.dimensions[0],
                      selectedComp.dimensions[1],
                      Math.max(10, fromUnitInput(v, unit)),
                    ],
                  })
                }
              />
            </div>
          </div>

          {/* Position & Rotation */}
          <div className="space-y-2.5 border-t border-[#2a303d] pt-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Vị trí ({unit})</span>
              <button
                type="button"
                onClick={snapCompToFloor}
                className="flex items-center gap-1 rounded bg-[#1f242e] px-2 py-1 text-[10px] font-medium text-cyan-300 transition hover:bg-cyan-500/20"
              >
                <AlignBottom size={12} weight="bold" />
                Đặt sát sàn
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <NumberField
                label="X"
                value={toUnitInput(selectedComp.position[0], unit)}
                step={unit === 'mm' ? 10 : 1}
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    position: [
                      fromUnitInput(v, unit),
                      selectedComp.position[1],
                      selectedComp.position[2],
                    ],
                  })
                }
              />
              <NumberField
                label="Y (Cao)"
                value={toUnitInput(selectedComp.position[1], unit)}
                step={unit === 'mm' ? 10 : 1}
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    position: [
                      selectedComp.position[0],
                      fromUnitInput(v, unit),
                      selectedComp.position[2],
                    ],
                  })
                }
              />
              <NumberField
                label="Z"
                value={toUnitInput(selectedComp.position[2], unit)}
                step={unit === 'mm' ? 10 : 1}
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    position: [
                      selectedComp.position[0],
                      selectedComp.position[1],
                      fromUnitInput(v, unit),
                    ],
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-semibold text-white">Góc xoay (°)</span>
              <div className="flex items-center gap-1">
                {[0, 45, 90].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() =>
                      updateCompartment(selectedComp.id, {
                        rotation: [selectedComp.rotation[0], deg, selectedComp.rotation[2]],
                      })
                    }
                    className="rounded bg-[#1f242e] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 transition hover:bg-cyan-500/20 hover:text-cyan-300"
                  >
                    Y {deg}°
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <NumberField
                label="Rx"
                value={selectedComp.rotation[0]}
                step={5}
                suffix="°"
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    rotation: [v, selectedComp.rotation[1], selectedComp.rotation[2]],
                  })
                }
              />
              <NumberField
                label="Ry"
                value={selectedComp.rotation[1]}
                step={5}
                suffix="°"
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    rotation: [selectedComp.rotation[0], v, selectedComp.rotation[2]],
                  })
                }
              />
              <NumberField
                label="Rz"
                value={selectedComp.rotation[2]}
                step={5}
                suffix="°"
                onChange={(v) =>
                  updateCompartment(selectedComp.id, {
                    rotation: [selectedComp.rotation[0], selectedComp.rotation[1], v],
                  })
                }
              />
            </div>
          </div>

          {/* Link to moving part */}
          <div className="space-y-1.5 border-t border-[#2a303d] pt-3.5">
            <label className="block text-xs font-semibold text-white">
              Gắn chuyển động theo bộ phận
            </label>
            <select
              value={selectedComp.linkedPartId ?? ''}
              onChange={(e) =>
                updateCompartment(selectedComp.id, {
                  linkedPartId: e.target.value || undefined,
                })
              }
              className="w-full rounded-md border border-[#2a303d] bg-[#111317] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="">Cố định (không gắn bộ phận)</option>
              {project.parts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-slate-400">
              Khi mô phỏng, ngăn giấu người sẽ tự nâng/trượt đồng bộ cùng bộ phận được gắn.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  // ---------------- DESIGN MODE INSPECTOR ----------------
  const selectedPart = project.parts.find((p) => p.id === selectedPartId) ?? null;

  if (!selectedPart) {
    const summary = calculateProjectSummary(project.parts);
    return (
      <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-[#2a303d] bg-[#171a21] p-4">
        <h2 className="text-xs font-semibold text-white">Tổng quan đạo cụ</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Nhấn vào một bộ phận trên mô hình 3D hoặc ở danh sách bên trái để chỉnh vật liệu, độ dài và bản lề.
        </p>

        <div className="mt-4 space-y-2.5">
          <div className="rounded-xl border border-[#2a303d] bg-[#1f242e] p-3">
            <span className="text-[11px] text-slate-400">Kích thước tổng thể</span>
            <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
              {formatLength(summary.bounds.size[0], unit, false)} ×{' '}
              {formatLength(summary.bounds.size[1], unit, false)} ×{' '}
              {formatLength(summary.bounds.size[2], unit)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#2a303d] bg-[#1f242e] p-3">
              <span className="text-[11px] text-slate-400">Khối lượng</span>
              <div className="mt-1 font-mono text-sm font-semibold text-amber-400 tabular-nums">
                {formatWeight(summary.totalWeightKg)}
              </div>
            </div>
            <div className="rounded-xl border border-[#2a303d] bg-[#1f242e] p-3">
              <span className="text-[11px] text-slate-400">Số chi tiết</span>
              <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                {summary.partCount}
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-[#2a303d] bg-[#1f242e] p-3">
            <span className="text-[11px] text-slate-400">Chi phí vật liệu ước tính</span>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {formatVnd(summary.totalCostVnd)}
            </div>
          </div>
        </div>

        <div className="mt-auto rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-3 text-[11px] leading-relaxed text-amber-200/90">
          Mẹo: Bật <span className="font-semibold">X-Ray</span> ở góc trên màn hình 3D để nhìn xuyên khung vỏ và kiểm tra gương 45°, cửa bí mật hoặc trục nâng bên trong.
        </div>
      </aside>
    );
  }

  const metrics = calculatePartMetrics(selectedPart);
  const currentMat = STAGE_MATERIALS[selectedPart.materialId];
  const currentColor = selectedPart.colorOverride || currentMat.defaultColor;

  const snapToFloor = () => {
    const newY = Math.round((selectedPart.dimensions[1] / 2) * 10) / 10;
    updatePart(selectedPart.id, {
      position: [selectedPart.position[0], newY, selectedPart.position[2]],
    });
  };

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-[#2a303d] bg-[#171a21]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#2a303d] px-3.5 py-2.5">
        <span className="text-xs font-semibold text-white">Thuộc tính bộ phận</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => updatePart(selectedPart.id, { locked: !selectedPart.locked }, false)}
            title={selectedPart.locked ? 'Mở khóa kéo 3D' : 'Khóa vị trí kéo 3D'}
            className={`rounded-md p-1.5 transition ${
              selectedPart.locked
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            {selectedPart.locked ? <Lock size={14} weight="bold" /> : <LockOpen size={14} />}
          </button>
          <button
            type="button"
            onClick={() => duplicatePart(selectedPart.id)}
            title="Nhân bản bộ phận"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-[#1f242e] hover:text-white"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            onClick={() => deletePart(selectedPart.id)}
            title="Xóa bộ phận"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-500/15 hover:text-red-400"
          >
            <Trash size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* Basic Info */}
        <div className="space-y-2.5">
          <div>
            <label className="mb-1 block text-[10px] font-medium text-slate-400">Tên chi tiết</label>
            <input
              type="text"
              value={selectedPart.name}
              onChange={(e) => updatePart(selectedPart.id, { name: e.target.value }, false)}
              className="w-full rounded-lg border border-[#2a303d] bg-[#111317] px-2.5 py-1.5 text-xs font-medium text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-medium text-slate-400">Vai trò</span>
            <div className="grid grid-cols-2 gap-1">
              {ROLE_OPTIONS.map((role) => {
                const meta = PART_ROLE_META[role];
                const active = selectedPart.role === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => updatePart(selectedPart.id, { role })}
                    className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                      active
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                        : 'border-[#2a303d] bg-[#111317] text-slate-300 hover:bg-[#1f242e]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.dotColor }}
                    />
                    {meta.short === 'Vỏ' ? 'Khung vỏ' : meta.short === 'Động' ? 'Di động' : meta.short === 'Bí mật' ? 'Bí mật' : 'Trang trí'}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-medium text-slate-400">Hình dạng</label>
            <select
              value={selectedPart.shape}
              onChange={(e) =>
                updatePart(selectedPart.id, { shape: e.target.value as PartShape })
              }
              className="w-full rounded-md border border-[#2a303d] bg-[#111317] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {(Object.keys(PART_SHAPE_LABELS) as PartShape[]).map((k) => (
                <option key={k} value={k}>
                  {PART_SHAPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Material & Color */}
        <div className="space-y-2.5 border-t border-[#2a303d] pt-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Vật liệu & Màu sắc</span>
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300 tabular-nums">
              {formatWeight(metrics.weightKg)}
            </span>
          </div>

          <select
            value={selectedPart.materialId}
            onChange={(e) => {
              const nextMatId = e.target.value as typeof selectedPart.materialId;
              updatePart(selectedPart.id, {
                materialId: nextMatId,
                colorOverride: undefined,
              });
            }}
            className="w-full rounded-md border border-[#2a303d] bg-[#111317] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {MATERIAL_LIST.map((mat) => (
              <option key={mat.id} value={mat.id}>
                [{mat.category}] {mat.name}
              </option>
            ))}
          </select>

          <p className="text-[11px] leading-snug text-slate-400">
            {currentMat.description}{' '}
            <span className="font-mono text-slate-300 tabular-nums">
              ({currentMat.densityKgPerM3} kg/m³ • {formatVnd(metrics.costVnd)})
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {STAGE_COLOR_SWATCHES.map((sw) => {
              const active = currentColor.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  onClick={() => updatePart(selectedPart.id, { colorOverride: sw.hex })}
                  className={`h-6 w-6 rounded-md border transition ${
                    active ? 'scale-110 border-amber-400 ring-2 ring-amber-500/40' : 'border-white/15 hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              );
            })}
            <label
              className="flex h-6 cursor-pointer items-center gap-1 rounded-md border border-[#2a303d] bg-[#111317] px-1.5 text-[10px] text-slate-300 hover:border-slate-500"
              title="Chọn màu tùy ý"
            >
              <input
                type="color"
                value={currentColor}
                onChange={(e) => updatePart(selectedPart.id, { colorOverride: e.target.value }, false)}
                className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
              />
              Khác
            </label>
          </div>
        </div>

        {/* Dimensions */}
        <div className="space-y-2.5 border-t border-[#2a303d] pt-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Kích thước ({unit})</span>
            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
              {metrics.areaM2.toFixed(2)} m²
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <NumberField
              label="Dài (X)"
              value={toUnitInput(selectedPart.dimensions[0], unit)}
              step={unit === 'mm' ? 5 : 0.5}
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  dimensions: [
                    Math.max(0.5, fromUnitInput(v, unit)),
                    selectedPart.dimensions[1],
                    selectedPart.dimensions[2],
                  ],
                })
              }
            />
            <NumberField
              label="Cao (Y)"
              value={toUnitInput(selectedPart.dimensions[1], unit)}
              step={unit === 'mm' ? 5 : 0.5}
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  dimensions: [
                    selectedPart.dimensions[0],
                    Math.max(0.5, fromUnitInput(v, unit)),
                    selectedPart.dimensions[2],
                  ],
                })
              }
            />
            <NumberField
              label="Rộng/Sâu (Z)"
              value={toUnitInput(selectedPart.dimensions[2], unit)}
              step={unit === 'mm' ? 5 : 0.5}
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  dimensions: [
                    selectedPart.dimensions[0],
                    selectedPart.dimensions[1],
                    Math.max(0.5, fromUnitInput(v, unit)),
                  ],
                })
              }
            />
          </div>

          {selectedPart.shape === 'frame' && (
            <NumberField
              label={`Độ dày thanh khung (${unit})`}
              value={toUnitInput(selectedPart.frameThickness ?? 5, unit)}
              step={unit === 'mm' ? 5 : 0.5}
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  frameThickness: Math.max(1, fromUnitInput(v, unit)),
                })
              }
            />
          )}
        </div>

        {/* Position & Rotation & Pivot */}
        <div className="space-y-2.5 border-t border-[#2a303d] pt-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Vị trí ({unit})</span>
            <button
              type="button"
              onClick={snapToFloor}
              className="flex items-center gap-1 rounded bg-[#1f242e] px-2 py-1 text-[10px] font-medium text-amber-300 transition hover:bg-amber-500/20"
            >
              <AlignBottom size={12} weight="bold" />
              Đặt sát sàn
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <NumberField
              label="X"
              value={toUnitInput(selectedPart.position[0], unit)}
              step={unit === 'mm' ? 10 : 1}
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  position: [
                    fromUnitInput(v, unit),
                    selectedPart.position[1],
                    selectedPart.position[2],
                  ],
                })
              }
            />
            <NumberField
              label="Y (Cao)"
              value={toUnitInput(selectedPart.position[1], unit)}
              step={unit === 'mm' ? 10 : 1}
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  position: [
                    selectedPart.position[0],
                    fromUnitInput(v, unit),
                    selectedPart.position[2],
                  ],
                })
              }
            />
            <NumberField
              label="Z"
              value={toUnitInput(selectedPart.position[2], unit)}
              step={unit === 'mm' ? 10 : 1}
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  position: [
                    selectedPart.position[0],
                    selectedPart.position[1],
                    fromUnitInput(v, unit),
                  ],
                })
              }
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-semibold text-white">Góc xoay (°)</span>
            <div className="flex items-center gap-1">
              {[0, 45, 90].map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() =>
                    updatePart(selectedPart.id, {
                      rotation: [selectedPart.rotation[0], deg, selectedPart.rotation[2]],
                    })
                  }
                  className="rounded bg-[#1f242e] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 transition hover:bg-amber-500/20 hover:text-amber-300"
                >
                  Y {deg}°
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <NumberField
              label="Rx"
              value={selectedPart.rotation[0]}
              step={5}
              suffix="°"
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  rotation: [v, selectedPart.rotation[1], selectedPart.rotation[2]],
                })
              }
            />
            <NumberField
              label="Ry"
              value={selectedPart.rotation[1]}
              step={5}
              suffix="°"
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  rotation: [selectedPart.rotation[0], v, selectedPart.rotation[2]],
                })
              }
            />
            <NumberField
              label="Rz"
              value={selectedPart.rotation[2]}
              step={5}
              suffix="°"
              onChange={(v) =>
                updatePart(selectedPart.id, {
                  rotation: [selectedPart.rotation[0], selectedPart.rotation[1], v],
                })
              }
            />
          </div>

          <div className="pt-1">
            <span className="mb-1.5 block text-[10px] font-medium text-slate-400">
              Điểm bản lề (Pivot)
            </span>
            <div className="grid grid-cols-3 gap-1">
              {PIVOT_OPTIONS.map((piv) => (
                <button
                  key={piv}
                  type="button"
                  onClick={() => updatePart(selectedPart.id, { pivot: piv })}
                  className={`rounded-md border py-1 text-[11px] font-medium transition ${
                    selectedPart.pivot === piv
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                      : 'border-[#2a303d] bg-[#111317] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {PIVOT_LABELS[piv]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
