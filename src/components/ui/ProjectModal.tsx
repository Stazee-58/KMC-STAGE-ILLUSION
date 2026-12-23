import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Cube,
  FolderSimple,
  PencilSimple,
  Plus,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import { TEMPLATE_CATALOG } from '../../data/templates';
import { useProjectStore } from '../../store/useProjectStore';
import type { TemplateKey } from '../../types/illusion';
import { parseImportedProjectJson } from '../../utils/export';
import { calculateProjectSummary, formatLength, formatWeight } from '../../utils/physics';

export function ProjectModal() {
  const open = useProjectStore((s) => s.projectModalOpen);
  const setOpen = useProjectStore((s) => s.setProjectModalOpen);
  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const unit = useProjectStore((s) => s.unit);

  const selectProject = useProjectStore((s) => s.selectProject);
  const createProject = useProjectStore((s) => s.createProject);
  const renameProject = useProjectStore((s) => s.renameProject);
  const duplicateProject = useProjectStore((s) => s.duplicateProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const importProject = useProjectStore((s) => s.importProject);

  const [tab, setTab] = useState<'list' | 'new'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [newName, setNewName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleStartRename = (id: string, currentName: string) => {
    setEditingId(id);
    setEditingName(currentName);
  };

  const handleCommitRename = () => {
    if (editingId && editingName.trim()) {
      renameProject(editingId, editingName.trim());
    }
    setEditingId(null);
  };

  const handleCreate = (key: TemplateKey) => {
    createProject(key, newName.trim() || undefined);
    setNewName('');
    setTab('list');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setImportError(null);
      const text = await file.text();
      const parsed = parseImportedProjectJson(text);
      importProject(parsed);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Không đọc được file dự án.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2a303d] bg-[#171a21] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2a303d] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <FolderSimple size={20} weight="duotone" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Quản lý Dự án KMC</h2>
              <p className="text-xs text-slate-400">
                Lưu tự động trên trình duyệt • Tạo, nhân bản hoặc nhập nhiều đạo cụ cùng lúc
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#1f242e] hover:text-white"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sub Tabs + Import Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a303d] bg-[#111317]/60 px-5 py-2.5">
          <div className="flex items-center gap-1 rounded-lg border border-[#2a303d] bg-[#111317] p-1">
            <button
              type="button"
              onClick={() => setTab('list')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === 'list'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-[#1f242e]'
              }`}
            >
              Dự án của tôi ({projects.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === 'new'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-[#1f242e]'
              }`}
            >
              <Plus size={13} weight="bold" />
              Tạo dự án mới
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-[#2a303d] bg-[#1f242e] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
            >
              <UploadSimple size={14} weight="bold" />
              Nhập file JSON
            </button>
          </div>
        </div>

        {importError && (
          <div className="mx-5 mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {importError}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'list' ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {projects.map((proj) => {
                const summary = calculateProjectSummary(proj.parts);
                const isActive = proj.id === activeProjectId;
                const isEditing = editingId === proj.id;

                return (
                  <div
                    key={proj.id}
                    className={`group flex flex-col justify-between rounded-xl border p-4 transition ${
                      isActive
                        ? 'border-amber-500/60 bg-amber-500/[0.06]'
                        : 'border-[#2a303d] bg-[#1f242e] hover:border-slate-500/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              type="text"
                              autoFocus
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCommitRename();
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              className="w-full rounded-md border border-amber-500/60 bg-[#111317] px-2 py-1 text-sm text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleCommitRename}
                              className="rounded-md bg-amber-500 p-1.5 text-slate-950"
                            >
                              <Check size={14} weight="bold" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => selectProject(proj.id)}
                            className="flex-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-semibold text-white group-hover:text-amber-300">
                                {proj.name}
                              </h3>
                              {isActive && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                  Đang mở
                                </span>
                              )}
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                              {proj.description}
                            </p>
                          </button>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-300 tabular-nums">
                        <span>{proj.parts.length} chi tiết</span>
                        <span className="text-slate-600">•</span>
                        <span>{proj.motionSteps.length} bước diễn</span>
                        <span className="text-slate-600">•</span>
                        <span>{formatWeight(summary.totalWeightKg)}</span>
                        <span className="text-slate-600">•</span>
                        <span className="text-slate-400">
                          {formatLength(summary.bounds.size[0], unit, false)}×
                          {formatLength(summary.bounds.size[1], unit, false)}×
                          {formatLength(summary.bounds.size[2], unit)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#2a303d] pt-3">
                      <span className="text-[11px] text-slate-500">
                        Cập nhật:{' '}
                        {new Date(proj.updatedAt).toLocaleString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartRename(proj.id, proj.name)}
                          title="Đổi tên"
                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-[#171a21] hover:text-white"
                        >
                          <PencilSimple size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateProject(proj.id)}
                          title="Nhân bản"
                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-[#171a21] hover:text-white"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={projects.length <= 1}
                          onClick={() => deleteProject(proj.id)}
                          title="Xóa dự án"
                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-500/15 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => selectProject(proj.id)}
                          className={`ml-1 rounded-md px-3 py-1 text-xs font-medium transition ${
                            isActive
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-[#171a21] text-slate-200 hover:bg-amber-500 hover:text-slate-950'
                          }`}
                        >
                          {isActive ? 'Tiếp tục' : 'Mở dự án'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Tên dự án (tùy chọn — để trống sẽ dùng tên mẫu)
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="VD: Hộp xuất hiện ca sĩ đêm diễn Gala..."
                  className="w-full rounded-lg border border-[#2a303d] bg-[#111317] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {TEMPLATE_CATALOG.map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => handleCreate(tpl.key)}
                    className="group flex flex-col justify-between rounded-xl border border-[#2a303d] bg-[#1f242e] p-4 text-left transition hover:border-amber-500/70 hover:bg-[#252b37]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                          <Cube size={17} weight="duotone" />
                        </div>
                        <span className="rounded border border-[#2a303d] bg-[#171a21] px-2 py-0.5 text-[10px] font-medium text-slate-400">
                          {tpl.category}
                        </span>
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-white group-hover:text-amber-300">
                        {tpl.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{tpl.subtitle}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#2a303d] pt-2.5">
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {tpl.dimensionsLabel}
                      </span>
                      <span className="text-xs font-medium text-amber-400 group-hover:underline">
                        Tạo ngay →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
