import {
  ArrowArcLeft,
  ArrowArcRight,
  CaretDown,
  ChartBar,
  Cube,
  DownloadSimple,
  FolderSimple,
  PlayCircle,
  Sparkle,
} from '@phosphor-icons/react';
import { useActiveProject, useProjectStore } from '../../store/useProjectStore';
import type { AppMode } from '../../types/illusion';
import { exportProjectJson } from '../../utils/export';

const MODE_TABS: Array<{ id: AppMode; label: string; icon: typeof Cube }> = [
  { id: 'design', label: 'Thiết kế', icon: Cube },
  { id: 'specs', label: 'Vật liệu & Thống kê', icon: ChartBar },
  { id: 'simulate', label: 'Mô phỏng chuyển động', icon: PlayCircle },
];

export function TopBar() {
  const project = useActiveProject();
  const projectsCount = useProjectStore((s) => s.projects.length);
  const appMode = useProjectStore((s) => s.appMode);
  const setAppMode = useProjectStore((s) => s.setAppMode);
  const unit = useProjectStore((s) => s.unit);
  const setUnit = useProjectStore((s) => s.setUnit);
  const setProjectModalOpen = useProjectStore((s) => s.setProjectModalOpen);
  const setIdeaModalOpen = useProjectStore((s) => s.setIdeaModalOpen);
  const canUndo = useProjectStore((s) => s.pastStack.length > 0);
  const canRedo = useProjectStore((s) => s.futureStack.length > 0);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#2a303d] bg-[#171a21] px-3.5">
      {/* Left: Brand + Project Switcher */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex shrink-0 items-center gap-2">
          {/* Minimal geometric stage prism mark for KMC */}
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="6" fill="#f59e0b" />
            <path d="M7 20L14 7L21 20H7Z" stroke="#111317" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M10.5 14H17.5" stroke="#111317" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="text-[15px] font-bold tracking-tight text-white">KMC</span>
        </div>

        <div className="h-5 w-px shrink-0 bg-[#2a303d]" />

        <button
          type="button"
          onClick={() => setProjectModalOpen(true)}
          className="group flex max-w-[260px] items-center gap-2 rounded-lg border border-[#2a303d] bg-[#1f242e] px-2.5 py-1.5 text-left transition hover:border-amber-500/50 hover:bg-[#252b37]"
          title="Quản lý & chuyển đổi dự án"
        >
          <FolderSimple size={15} weight="duotone" className="shrink-0 text-amber-400" />
          <span className="truncate text-xs font-medium text-slate-100">{project.name}</span>
          <span className="shrink-0 rounded bg-[#171a21] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            {projectsCount}
          </span>
          <CaretDown size={12} className="shrink-0 text-slate-400 transition group-hover:text-amber-400" />
        </button>

        <button
          type="button"
          onClick={() => setIdeaModalOpen(true)}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500 hover:text-slate-950 active:scale-[0.98]"
          title="KMC AI Studio: Tạo đạo cụ 3D, so sánh 3 phương án & Trợ lý AI sửa trực tiếp"
        >
          <Sparkle size={14} weight="duotone" />
          AI Studio
        </button>
      </div>

      {/* Center: 3-Mode Navigation */}
      <nav
        aria-label="Chế độ làm việc"
        className="flex shrink-0 items-center gap-1 rounded-lg border border-[#2a303d] bg-[#111317] p-1"
      >
        {MODE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = appMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAppMode(tab.id)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
              }`}
            >
              <Icon size={15} weight={active ? 'bold' : 'regular'} />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Undo/Redo, Unit Toggle, Export */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex items-center gap-0.5 rounded-lg border border-[#2a303d] bg-[#111317] p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Hoàn tác (Undo)"
            className="rounded p-1.5 text-slate-300 transition hover:bg-[#1f242e] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowArcLeft size={14} weight="bold" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Làm lại (Redo)"
            className="rounded p-1.5 text-slate-300 transition hover:bg-[#1f242e] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowArcRight size={14} weight="bold" />
          </button>
        </div>

        <div className="flex items-center rounded-lg border border-[#2a303d] bg-[#111317] p-0.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setUnit('cm')}
            className={`rounded px-2 py-1 font-medium transition ${
              unit === 'cm' ? 'bg-[#2a303d] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            cm
          </button>
          <button
            type="button"
            onClick={() => setUnit('mm')}
            className={`rounded px-2 py-1 font-medium transition ${
              unit === 'mm' ? 'bg-[#2a303d] text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            mm
          </button>
        </div>

        <button
          type="button"
          onClick={() => exportProjectJson(project)}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#2a303d] bg-[#1f242e] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
          title="Xuất file dự án .kmc.json"
        >
          <DownloadSimple size={14} weight="bold" />
          Xuất JSON
        </button>
      </div>
    </header>
  );
}
