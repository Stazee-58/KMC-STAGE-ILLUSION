import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CaretDown,
  CaretUp,
  CheckCircle,
  Cube,
  Play,
  Sparkle,
  Warning,
  X,
} from '@phosphor-icons/react';
import { STAGE_COLOR_SWATCHES } from '../../data/materials';
import { useProjectStore } from '../../store/useProjectStore';
import type { MaterialId } from '../../types/illusion';
import {
  ARCHETYPE_META,
  type BaseStyle,
  buildIllusionFromSpec,
  type DoorStyle,
  enhanceSpecWithGemini,
  IDEA_EXAMPLES,
  type IdeaBuildResult,
  type IllusionArchetype,
  type IllusionBlueprintSpec,
  parseIdeaPrompt,
  refineSpecWithInstruction,
} from '../../utils/ideaBuilder';
import { formatVnd, formatWeight } from '../../utils/physics';

const GEMINI_KEY_STORAGE = 'kmc-gemini-api-key';
const ARCHETYPE_KEYS: IllusionArchetype[] = [
  'sawing_horizontal',
  'sword_box',
  'vanishing_cage',
  'teleport_cabinet',
  'zigzag_vertical',
  'mirror_production',
  'sub_trunk',
  'levitation_table',
];
const HEIGHT_PRESETS = [155, 165, 175, 180];
const MATERIAL_PRESETS: Array<{ id: MaterialId; label: string }> = [
  { id: 'mdf', label: 'MDF' },
  { id: 'plywood', label: 'Plywood' },
  { id: 'aluminum', label: 'Nhôm' },
  { id: 'steel', label: 'Thép' },
  { id: 'acrylic', label: 'Mica' },
];
const DOOR_PRESETS: Array<{ id: DoorStyle; label: string }> = [
  { id: 'single_left', label: '1 cánh' },
  { id: 'double_wing', label: '2 cánh đôi' },
  { id: 'acrylic_window', label: 'Mica trong' },
];
const BASE_PRESETS: Array<{ id: BaseStyle; label: string }> = [
  { id: 'wheeled_plinth', label: 'Bệ bánh xe' },
  { id: 'legs', label: '4 chân cao' },
];

export function IdeaBuilderModal() {
  const open = useProjectStore((s) => s.ideaModalOpen);
  const setOpen = useProjectStore((s) => s.setIdeaModalOpen);
  const loadGeneratedProject = useProjectStore((s) => s.loadGeneratedProject);

  const [prompt, setPrompt] = useState(IDEA_EXAMPLES[0].prompt);
  const [specOverride, setSpecOverride] = useState<Partial<IllusionBlueprintSpec>>({});
  const [refineText, setRefineText] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [apiKey, setApiKey] = useState(() => {
    try {
      return localStorage.getItem(GEMINI_KEY_STORAGE) ?? '';
    } catch {
      return '';
    }
  });
  const [isBuilding, setIsBuilding] = useState(false);
  const [result, setResult] = useState<IdeaBuildResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setResult(null);
    setRefineText('');
  }, [open]);

  if (!open) return null;

  const baseSpec = parseIdeaPrompt(prompt);
  const effectiveSpec: IllusionBlueprintSpec = {
    ...baseSpec,
    ...specOverride,
    rawPrompt: prompt,
  };

  const handleSelectExample = (exPrompt: string) => {
    setPrompt(exPrompt);
    setSpecOverride({});
    setResult(null);
  };

  const handleSaveApiKey = (val: string) => {
    setApiKey(val);
    try {
      if (val.trim()) localStorage.setItem(GEMINI_KEY_STORAGE, val.trim());
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
    } catch {
      // Ignore storage error
    }
  };

  const handleBuild = async () => {
    if (!prompt.trim()) return;
    setIsBuilding(true);
    try {
      let targetSpec = effectiveSpec;
      if (apiKey.trim()) {
        targetSpec = await enhanceSpecWithGemini(prompt.trim(), apiKey.trim(), effectiveSpec);
      }
      const built = buildIllusionFromSpec(targetSpec);
      setResult(built);
    } finally {
      setIsBuilding(false);
    }
  };

  const handleRefine = () => {
    if (!result || !refineText.trim()) return;
    const refinedSpec = refineSpecWithInstruction(result.spec, refineText.trim());
    setSpecOverride(refinedSpec);
    const built = buildIllusionFromSpec(refinedSpec);
    setResult(built);
    setRefineText('');
  };

  const handleOpenProject = (autoSimulate: boolean) => {
    if (!result) return;
    loadGeneratedProject(result.project, autoSimulate);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2a303d] bg-[#171a21] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2a303d] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Sparkle size={22} weight="duotone" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">AI Tự Build Đạo Cụ từ Ý Tưởng</h2>
              <p className="text-xs text-slate-400">
                8 kiến trúc sân khấu ghép mô-đun • tự tính ngăn giấu người, phụ kiện, trọng tâm & kiểm định 0 xuyên vật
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

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Prompt Input */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-200">
              Mô tả ý tưởng đạo cụ sân khấu của bạn
            </label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                setSpecOverride({});
                setResult(null);
              }}
              placeholder="VD: Lồng sắt biến mất người cao 1m70 có rèm nhung phủ từ trên xuống, cửa 2 cánh đối xứng, bệ bánh xe..."
              className="w-full resize-none rounded-xl border border-[#2a303d] bg-[#111317] px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {/* 8 1-Click Idea Chips */}
          <div>
            <span className="mb-1.5 block text-[11px] font-medium text-slate-400">
              8 ý tưởng mẫu sẵn sàng:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {IDEA_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => handleSelectExample(ex.prompt)}
                  className="rounded-full border border-[#2a303d] bg-[#1f242e] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-amber-500/50 hover:text-amber-300"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Parsed & Composable Spec Controls */}
          <div className="space-y-3 rounded-xl border border-[#2a303d] bg-[#111317]/75 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-300">
                Cấu hình mô-đun AI nhận diện (tùy chỉnh trực tiếp)
              </span>
              <span className="font-mono text-[10px] text-emerald-400">
                Tự khớp 100% cơ khí & công thái học
              </span>
            </div>

            {/* 8 Archetypes Grid */}
            <div>
              <span className="mb-1 block text-[10px] font-medium text-slate-400">
                Kiến trúc ảo thuật (8 hệ cơ chế)
              </span>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                {ARCHETYPE_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSpecOverride((o) => ({ ...o, archetype: key }));
                      setResult(null);
                    }}
                    className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
                      effectiveSpec.archetype === key
                        ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                        : 'border-[#2a303d] bg-[#1f242e] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {ARCHETYPE_META[key].shortLabel}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {ARCHETYPE_META[effectiveSpec.archetype].description}
              </p>
            </div>

            {/* Composable Modifiers Row */}
            <div className="grid grid-cols-1 gap-3 border-t border-[#2a303d] pt-3 md:grid-cols-2">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <span className="mb-1 block text-[10px] font-medium text-slate-400">
                      Kiểu cửa trước
                    </span>
                    <div className="flex items-center gap-1">
                      {DOOR_PRESETS.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setSpecOverride((o) => ({ ...o, doorStyle: d.id }));
                            setResult(null);
                          }}
                          className={`rounded border px-2 py-1 text-[10px] font-medium transition ${
                            effectiveSpec.doorStyle === d.id
                              ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                              : 'border-[#2a303d] bg-[#1f242e] text-slate-300'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-medium text-slate-400">
                      Chân đế
                    </span>
                    <div className="flex items-center gap-1">
                      {BASE_PRESETS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setSpecOverride((o) => ({ ...o, baseStyle: b.id }));
                            setResult(null);
                          }}
                          className={`rounded border px-2 py-1 text-[10px] font-medium transition ${
                            effectiveSpec.baseStyle === b.id
                              ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                              : 'border-[#2a303d] bg-[#1f242e] text-slate-300'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#2a303d] bg-[#171a21] px-2.5 py-1.5 text-[11px] text-slate-200">
                  <span>Lắp giàn rèm nhung thả nhanh phía trước</span>
                  <input
                    type="checkbox"
                    checked={effectiveSpec.addCurtainRig}
                    onChange={(e) => {
                      setSpecOverride((o) => ({ ...o, addCurtainRig: e.target.checked }));
                      setResult(null);
                    }}
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <span className="mb-1 block text-[10px] font-medium text-slate-400">
                      Chiều cao diễn viên
                    </span>
                    <div className="flex items-center gap-1">
                      {HEIGHT_PRESETS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => {
                            setSpecOverride((o) => ({ ...o, performerHeightCm: h }));
                            setResult(null);
                          }}
                          className={`rounded border px-2 py-1 font-mono text-[10px] transition ${
                            effectiveSpec.performerHeightCm === h
                              ? 'border-cyan-500/70 bg-cyan-500/20 text-cyan-200'
                              : 'border-[#2a303d] bg-[#1f242e] text-slate-300'
                          }`}
                        >
                          {h}cm
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-medium text-slate-400">
                      Màu chủ đạo
                    </span>
                    <div className="flex items-center gap-1">
                      {STAGE_COLOR_SWATCHES.slice(0, 6).map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.label}
                          onClick={() => {
                            setSpecOverride((o) => ({ ...o, colorOverride: sw.hex }));
                            setResult(null);
                          }}
                          className={`h-6 w-6 rounded border transition ${
                            effectiveSpec.colorOverride?.toLowerCase() === sw.hex.toLowerCase()
                              ? 'scale-110 border-amber-400 ring-1 ring-amber-400'
                              : 'border-white/15'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-[10px] font-medium text-slate-400">
                    Vật liệu chính
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {MATERIAL_PRESETS.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => {
                          setSpecOverride((o) => ({ ...o, primaryMaterial: mat.id }));
                          setResult(null);
                        }}
                        className={`rounded border px-2.5 py-1 text-[10px] font-medium transition ${
                          effectiveSpec.primaryMaterial === mat.id
                            ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                            : 'border-[#2a303d] bg-[#1f242e] text-slate-300'
                        }`}
                      >
                        {mat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Gemini API key */}
            <div className="border-t border-[#2a303d] pt-2">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-slate-200"
              >
                {showAdvanced ? <CaretUp size={12} /> : <CaretDown size={12} />}
                Tùy chọn nâng cao: Gemini API Key (mặc định chạy engine nội bộ siêu nhanh)
              </button>
              {showAdvanced && (
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => handleSaveApiKey(e.target.value)}
                  placeholder="Dán Gemini API key nếu muốn mở rộng phân tích câu chữ tự do..."
                  className="mt-2 w-full rounded-lg border border-[#2a303d] bg-[#171a21] px-3 py-1.5 font-mono text-xs text-slate-200 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* Primary Build Button */}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isBuilding || !prompt.trim()}
              onClick={handleBuild}
              className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkle size={18} weight="fill" />
              {isBuilding ? 'Đang build & kiểm định 3D...' : 'AI Tự Build Đạo Cụ'}
            </button>
          </div>

          {/* Verified Result Preview + Conversational Refinement */}
          {result && (
            <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-500/[0.06] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {result.verification.passed ? (
                    <CheckCircle size={20} weight="fill" className="text-emerald-400" />
                  ) : (
                    <Warning size={20} weight="fill" className="text-amber-400" />
                  )}
                  <span className="text-sm font-semibold text-emerald-200">
                    {result.verification.passed
                      ? 'Kiểm định vật lý: Đạt 100% • 0 xuyên vật • Trọng tâm ổn định'
                      : 'Cảnh báo: cần rà soát lại va chạm'}
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-300 tabular-nums">
                  {result.project.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <div className="rounded-lg border border-[#2a303d] bg-[#171a21] p-2.5">
                  <div className="text-[10px] text-slate-400">Chi tiết</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                    {result.verification.partCount}
                  </div>
                </div>
                <div className="rounded-lg border border-[#2a303d] bg-[#171a21] p-2.5">
                  <div className="text-[10px] text-slate-400">Bước diễn</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                    {result.verification.motionStepCount}
                  </div>
                </div>
                <div className="rounded-lg border border-[#2a303d] bg-[#171a21] p-2.5">
                  <div className="text-[10px] text-slate-400">Hở an toàn</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-cyan-300 tabular-nums">
                    {result.verification.minClearanceCm !== null
                      ? `${result.verification.minClearanceCm} cm`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#2a303d] bg-[#171a21] p-2.5">
                  <div className="text-[10px] text-slate-400">Khối lượng</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                    {formatWeight(result.verification.totalWeightKg)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#2a303d] bg-[#171a21] p-2.5">
                  <div className="text-[10px] text-slate-400">Ước tính</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-slate-100 tabular-nums">
                    {formatVnd(result.verification.totalCostVnd)}
                  </div>
                </div>
              </div>

              <ul className="space-y-1 text-xs text-slate-300">
                {result.engineeringNotes.map((note) => (
                  <li key={note} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>

              {/* Conversational Follow-up Refinement */}
              <div className="flex items-center gap-2 rounded-lg border border-[#2a303d] bg-[#111317] p-2">
                <input
                  type="text"
                  value={refineText}
                  onChange={(e) => setRefineText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRefine();
                  }}
                  placeholder="Tinh chỉnh tiếp... VD: đổi cửa 2 cánh, thêm rèm nhung, tăng cao 1m78, màu vàng đồng"
                  className="flex-1 bg-transparent px-2 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!refineText.trim()}
                  onClick={handleRefine}
                  className="flex shrink-0 items-center gap-1 rounded-md bg-[#2a303d] px-2.5 py-1.5 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500 hover:text-slate-950 disabled:opacity-40"
                >
                  Cập nhật
                  <ArrowRight size={12} weight="bold" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-emerald-500/25 pt-3">
                <button
                  type="button"
                  onClick={() => handleOpenProject(false)}
                  className="flex items-center gap-1.5 rounded-lg border border-[#2a303d] bg-[#1f242e] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
                >
                  <Cube size={15} weight="bold" />
                  Mở để chỉnh sửa (Thiết kế)
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenProject(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Play size={14} weight="fill" />
                  Mở 3D & Chạy mô phỏng ngay
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
