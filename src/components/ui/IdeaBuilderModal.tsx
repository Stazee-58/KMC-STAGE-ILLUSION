import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  Cpu,
  Cube,
  Eye,
  GearSix,
  Lightning,
  ListChecks,
  MagicWand,
  Play,
  ShieldCheck,
  Sparkle,
  Stack,
  Warning,
  Wrench,
  X,
} from '@phosphor-icons/react';
import { STAGE_COLOR_SWATCHES } from '../../data/materials';
import { useActiveProject, useProjectStore } from '../../store/useProjectStore';
import type { MaterialId } from '../../types/illusion';
import {
  type AiEngineConfig,
  type AiProviderType,
  buildIllusionWithAiEngine,
  executeLiveAiCommand,
  loadAiConfig,
  saveAiConfig,
} from '../../utils/aiLlmEngine';
import {
  auditProjectEngineering,
} from '../../utils/aiSceneEngine';
import {
  ARCHETYPE_META,
  type BaseStyle,
  buildIllusionFromSpec,
  type DesignVariantOption,
  type DoorStyle,
  generateThreeDesignVariants,
  IDEA_EXAMPLES,
  type IdeaBuildResult,
  type IllusionArchetype,
  type IllusionBlueprintSpec,
  parseIdeaPrompt,
  refineSpecWithInstruction,
  type SpeedProfile,
} from '../../utils/ideaBuilder';
import { formatVnd, formatWeight } from '../../utils/physics';

type StudioTab = 'create' | 'copilot' | 'settings';
type DetailSubTab = 'notes' | 'script' | 'sightlines';

const ARCHETYPE_KEYS: IllusionArchetype[] = [
  'sawing_horizontal',
  'origami_box',
  'modern_art',
  'guillotine_stage',
  'twin_teleport',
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
const SPEED_PRESETS: Array<{ id: SpeedProfile; label: string }> = [
  { id: 'dramatic', label: 'Kịch tính' },
  { id: 'standard', label: 'Chuẩn' },
  { id: 'flash', label: 'Chớp nhoáng' },
];

const COPILOT_QUICK_COMMANDS: Array<{ label: string; command: string }> = [
  { label: 'Tự tách 0 xuyên vật', command: 'sửa lỗi va chạm và lún sàn' },
  { label: 'Giảm cân lưu diễn', command: 'tối ưu vật liệu nhẹ để lưu diễn' },
  { label: 'Gắn 4 bánh xe khóa', command: 'gắn 4 bánh xe khóa sân khấu' },
  { label: 'Thêm giàn rèm nhung', command: 'thêm rèm nhung thả nhanh phía trước' },
  { label: 'Tự biên đạo timeline', command: 'tự tạo chuyển động biên đạo cho các cửa và lưỡi dao' },
  { label: 'Tăng tốc diễn 1.4x', command: 'tăng tốc diễn nhanh hơn' },
  { label: 'Đổi màu đen nhám', command: 'đổi màu sang đen nhám' },
  { label: 'Nhân đôi thành 2 tủ', command: 'nhân đôi thành 2 tủ song song' },
];

const PROVIDER_PRESETS: Array<{
  label: string;
  baseUrl: string;
  model: string;
}> = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { label: 'Groq (Siêu nhanh)', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
];

export function IdeaBuilderModal() {
  const open = useProjectStore((s) => s.ideaModalOpen);
  const setOpen = useProjectStore((s) => s.setIdeaModalOpen);
  const loadGeneratedProject = useProjectStore((s) => s.loadGeneratedProject);
  const replaceActiveProject = useProjectStore((s) => s.replaceActiveProject);
  const activeProject = useActiveProject();

  const [tab, setTab] = useState<StudioTab>('create');
  const [prompt, setPrompt] = useState(IDEA_EXAMPLES[0].prompt);
  const [specOverride, setSpecOverride] = useState<Partial<IllusionBlueprintSpec>>({});
  const [refineText, setRefineText] = useState('');
  const [detailTab, setDetailTab] = useState<DetailSubTab>('notes');

  const [aiConfig, setAiConfig] = useState<AiEngineConfig>(() => loadAiConfig());
  const [isBuilding, setIsBuilding] = useState(false);
  const [result, setResult] = useState<IdeaBuildResult | null>(null);
  const [variants, setVariants] = useState<DesignVariantOption[] | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<DesignVariantOption['id']>('standard');

  // Co-pilot state
  const [copilotInput, setCopilotInput] = useState('');
  const [isApplyingCopilot, setIsApplyingCopilot] = useState(false);
  const [copilotHistory, setCopilotHistory] = useState<
    Array<{ id: string; command: string; actions: string[]; passed: boolean; weightKg: number }>
  >([]);

  useEffect(() => {
    if (!open) return;
    setRefineText('');
  }, [open]);

  const auditReport = useMemo(() => {
    if (!open) return null;
    return auditProjectEngineering(activeProject);
  }, [open, activeProject]);

  if (!open) return null;

  const baseSpec = parseIdeaPrompt(prompt);
  const effectiveSpec: IllusionBlueprintSpec = {
    ...baseSpec,
    ...specOverride,
    rawPrompt: prompt,
  };

  const updateConfig = (patch: Partial<AiEngineConfig>) => {
    setAiConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAiConfig(next);
      return next;
    });
  };

  const handleSelectExample = (exPrompt: string) => {
    setPrompt(exPrompt);
    setSpecOverride({});
    setResult(null);
    setVariants(null);
  };

  const handleBuildSingle = async () => {
    if (!prompt.trim()) return;
    setIsBuilding(true);
    setVariants(null);
    try {
      const built = await buildIllusionWithAiEngine(prompt.trim(), effectiveSpec, aiConfig);
      setResult(built);
      setDetailTab('notes');
    } finally {
      setIsBuilding(false);
    }
  };

  const handleBuildThreeVariants = () => {
    if (!prompt.trim()) return;
    setIsBuilding(true);
    try {
      const list = generateThreeDesignVariants(effectiveSpec);
      setVariants(list);
      setSelectedVariantId('standard');
      setResult(list[0].result);
      setDetailTab('notes');
    } finally {
      setIsBuilding(false);
    }
  };

  const handlePickVariant = (v: DesignVariantOption) => {
    setSelectedVariantId(v.id);
    setResult(v.result);
    setSpecOverride(v.result.spec);
  };

  const handleRefine = () => {
    if (!result || !refineText.trim()) return;
    const refinedSpec = refineSpecWithInstruction(result.spec, refineText.trim());
    setSpecOverride(refinedSpec);
    const built = buildIllusionFromSpec(refinedSpec);
    setResult(built);
    setVariants(null);
    setRefineText('');
  };

  const handleRunCopilot = async (cmdText: string) => {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    setIsApplyingCopilot(true);
    try {
      const res = await executeLiveAiCommand(activeProject, trimmed, aiConfig);
      if (res.changed) {
        replaceActiveProject(res.updatedProject);
      }
      setCopilotHistory((prev) => [
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          command: trimmed,
          actions:
            res.appliedActions.length > 0
              ? res.appliedActions
              : [
                  'Không nhận diện được lệnh sửa này. Hãy thử các lệnh như: "gắn 4 bánh xe", "thêm rèm nhung", "đổi màu đen nhám", "giảm cân lưu diễn", "nhân đôi 2 tủ", hoặc kết nối Gemini/OpenAI ở tab Cấu hình AI.',
                ],
          passed: res.verification.passed,
          weightKg: res.verification.totalWeightKg,
        },
        ...prev.slice(0, 7),
      ]);
      if (cmdText === copilotInput) {
        setCopilotInput('');
      }
    } finally {
      setIsApplyingCopilot(false);
    }
  };

  const handleOpenProject = (autoSimulate: boolean) => {
    if (!result) return;
    loadGeneratedProject(result.project, autoSimulate);
  };

  const activeEngineLabel =
    aiConfig.provider === 'offline' || !aiConfig.apiKey.trim()
      ? 'KMC Nội bộ Pro • 12 hệ'
      : aiConfig.provider === 'gemini'
        ? `Gemini (${aiConfig.model || '2.5-flash'})${aiConfig.creativeFreeform ? ' • CAD Tự do' : ''}`
        : `LLM (${aiConfig.model || 'OpenAI'})${aiConfig.creativeFreeform ? ' • CAD Tự do' : ''}`;

  const issueCount = auditReport?.issues.filter((i) => i.severity !== 'tip').length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#2a303d] bg-[#171a21] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a303d] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Sparkle size={22} weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">KMC AI Studio</h2>
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-300">
                  {activeEngineLabel}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                12 kiến trúc ảo thuật • So sánh 3 phương án • Trợ lý AI sửa trực tiếp 3D • Kiểm định 0 xuyên vật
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

        {/* 3-Tab Studio Switcher */}
        <div className="flex items-center gap-1 border-b border-[#2a303d] bg-[#111317] px-5 py-2">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'create'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <MagicWand size={14} weight="bold" />
            Thiết kế mới (12 hệ + 3 phương án)
          </button>
          <button
            type="button"
            onClick={() => setTab('copilot')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'copilot'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <Wrench size={14} weight="bold" />
            Trợ lý sửa trực tiếp (Co-Pilot)
            {issueCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  tab === 'copilot' ? 'bg-slate-950 text-amber-400' : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {issueCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'settings'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <GearSix size={14} weight="bold" />
            Kết nối AI nâng cao (LLM)
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* ===================== TAB 1: CREATE NEW ===================== */}
          {tab === 'create' && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                  Mô tả ý tưởng đạo cụ sân khấu (hỗ trợ kích thước riêng, tốc độ diễn, vật liệu, 2 tủ...)
                </label>
                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    setSpecOverride({});
                    setResult(null);
                    setVariants(null);
                  }}
                  placeholder="VD: Cặp tủ đôi dịch chuyển 2 bên sân khấu cho người 1m72, cửa 2 cánh xanh hoàng gia, tốc độ nhanh..."
                  className="w-full resize-none rounded-xl border border-[#2a303d] bg-[#111317] px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {/* 12 1-Click Idea Chips */}
              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-slate-400">
                  12 ý tưởng sân khấu mẫu bấm dùng ngay:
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-300">
                    Cấu hình mô-đun AI nhận diện (12 hệ cơ chế)
                  </span>
                  <span className="font-mono text-[10px] text-emerald-400">
                    Tự khớp 100% OBB • Công thái học • Trọng tâm CG
                  </span>
                </div>

                {/* 12 Archetypes Grid (4x3) */}
                <div>
                  <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                    {ARCHETYPE_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSpecOverride((o) => ({ ...o, archetype: key }));
                          setResult(null);
                          setVariants(null);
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
                  <p className="mt-1.5 text-[11px] text-slate-400">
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
                                setVariants(null);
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
                                setVariants(null);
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

                    <div className="flex flex-wrap items-center gap-3">
                      <div>
                        <span className="mb-1 block text-[10px] font-medium text-slate-400">
                          Nhịp độ diễn
                        </span>
                        <div className="flex items-center gap-1">
                          {SPEED_PRESETS.map((sp) => (
                            <button
                              key={sp.id}
                              type="button"
                              onClick={() => {
                                setSpecOverride((o) => ({ ...o, speedProfile: sp.id }));
                                setResult(null);
                                setVariants(null);
                              }}
                              className={`rounded border px-2 py-1 text-[10px] font-medium transition ${
                                effectiveSpec.speedProfile === sp.id
                                  ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                                  : 'border-[#2a303d] bg-[#1f242e] text-slate-300'
                              }`}
                            >
                              {sp.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="mt-3.5 flex flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#2a303d] bg-[#171a21] px-2.5 py-1.5 text-[11px] text-slate-200">
                        <span>Giàn rèm nhung</span>
                        <input
                          type="checkbox"
                          checked={effectiveSpec.addCurtainRig}
                          onChange={(e) => {
                            setSpecOverride((o) => ({ ...o, addCurtainRig: e.target.checked }));
                            setResult(null);
                            setVariants(null);
                          }}
                          className="h-3.5 w-3.5 accent-amber-500"
                        />
                      </label>
                    </div>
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
                                setVariants(null);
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
                                setVariants(null);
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
                              setVariants(null);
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
              </div>

              {/* Dual Primary Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isBuilding || !prompt.trim()}
                  onClick={handleBuildThreeVariants}
                  className="flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Stack size={16} weight="duotone" />
                  Sinh 3 phương án so sánh (Chuẩn / Nhẹ / Grand Show)
                </button>
                <button
                  type="button"
                  disabled={isBuilding || !prompt.trim()}
                  onClick={handleBuildSingle}
                  className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkle size={18} weight="fill" />
                  {isBuilding ? 'AI đang thiết kế & kiểm định 3D...' : 'AI Tự Build Đạo Cụ'}
                </button>
              </div>

              {/* 3-Variant Comparison Cards */}
              {variants && (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {variants.map((v) => {
                    const active = selectedVariantId === v.id;
                    const ver = v.result.verification;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handlePickVariant(v)}
                        className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/12 ring-1 ring-amber-400/50'
                            : 'border-[#2a303d] bg-[#111317] hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#1f242e] px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            {v.badge}
                          </span>
                          <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                            <CheckCircle size={12} weight="fill" />
                            {ver.passed ? '0 xuyên vật' : 'Cần kiểm tra'}
                          </span>
                        </div>
                        <div className="mt-2 text-xs font-bold text-white">{v.title}</div>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{v.subtitle}</p>
                        <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-[#2a303d] pt-2.5 font-mono text-[11px] tabular-nums">
                          <div>
                            <div className="text-[9px] text-slate-500">Nặng</div>
                            <div className="font-semibold text-amber-300">
                              {formatWeight(ver.totalWeightKg)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-500">Hở người</div>
                            <div className="font-semibold text-cyan-300">
                              {ver.minClearanceCm !== null ? `${ver.minClearanceCm}cm` : '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-500">Chi tiết</div>
                            <div className="font-semibold text-slate-100">
                              {ver.partCount}p / {ver.motionStepCount}s
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Verified Result Preview + Stage Script + Conversational Refinement */}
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
                          : 'Đã tự động tối ưu — nên rà soát lại va chạm nhỏ'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {result.sourceEngine && (
                        <span className="rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                          {result.sourceEngine === 'llm_generative'
                            ? 'LLM 3D CAD Tự do'
                            : result.sourceEngine === 'llm_hybrid'
                              ? 'LLM Hybrid'
                              : 'KMC 12-Hệ'}
                        </span>
                      )}
                      <span className="font-mono text-xs text-slate-300 tabular-nums">
                        {result.project.name}
                      </span>
                    </div>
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

                  {/* Result Sub-tabs: Engineering Notes / Performance Script / Sightline Tips */}
                  <div className="rounded-lg border border-[#2a303d] bg-[#111317] p-3">
                    <div className="mb-2 flex items-center gap-1 border-b border-[#2a303d] pb-2">
                      <button
                        type="button"
                        onClick={() => setDetailTab('notes')}
                        className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition ${
                          detailTab === 'notes'
                            ? 'bg-[#2a303d] text-amber-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Wrench size={12} />
                        Kỹ thuật cơ khí
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTab('script')}
                        className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition ${
                          detailTab === 'script'
                            ? 'bg-[#2a303d] text-amber-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <ListChecks size={12} />
                        Kịch bản biểu diễn (Cues)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTab('sightlines')}
                        className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition ${
                          detailTab === 'sightlines'
                            ? 'bg-[#2a303d] text-amber-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Eye size={12} />
                        Mẹo ánh sáng & góc nhìn
                      </button>
                    </div>

                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {(detailTab === 'notes'
                        ? result.engineeringNotes
                        : detailTab === 'script'
                          ? result.performanceScript
                          : result.sightlineTips
                      ).map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Conversational Follow-up Refinement */}
                  <div className="flex items-center gap-2 rounded-lg border border-[#2a303d] bg-[#111317] p-2">
                    <input
                      type="text"
                      value={refineText}
                      onChange={(e) => setRefineText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRefine();
                      }}
                      placeholder="Tinh chỉnh tiếp... VD: đổi cửa 2 cánh, thêm rèm nhung, tăng cao 1m78, tốc độ chớp nhoáng..."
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
            </>
          )}

          {/* ===================== TAB 2: LIVE AI CO-PILOT ===================== */}
          {tab === 'copilot' && auditReport && (
            <div className="space-y-4">
              {/* Engineering Audit Banner */}
              <div className="rounded-xl border border-[#2a303d] bg-[#111317] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl border font-mono text-lg font-bold tabular-nums ${
                        auditReport.score >= 90
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : auditReport.score >= 70
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                            : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {auditReport.score}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          Chẩn đoán dự án: {activeProject.name}
                        </span>
                        <span className="rounded bg-[#1f242e] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {auditReport.verification.partCount} chi tiết •{' '}
                          {formatWeight(auditReport.verification.totalWeightKg)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {auditReport.issues.length === 0
                          ? 'Xuất sắc! Đạo cụ đạt chuẩn 0 xuyên vật, trọng tâm vững và sẵn sàng chế tạo.'
                          : `Phát hiện ${auditReport.issues.length} đề xuất cải tiến kỹ thuật — bấm 1 chạm để AI sửa trực tiếp (hỗ trợ Ctrl+Z hoàn tác).`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-1.5 rounded-lg border border-[#2a303d] bg-[#1f242e] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
                  >
                    <Cube size={14} weight="bold" />
                    Xem trên 3D
                  </button>
                </div>

                {/* Actionable Audit Issues with 1-Click Auto-Fix */}
                {auditReport.issues.length > 0 && (
                  <div className="mt-3.5 space-y-2 border-t border-[#2a303d] pt-3">
                    {auditReport.issues.map((issue) => (
                      <div
                        key={issue.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                          issue.severity === 'error'
                            ? 'border-rose-500/40 bg-rose-500/[0.06]'
                            : issue.severity === 'warning'
                              ? 'border-amber-500/35 bg-amber-500/[0.06]'
                              : 'border-[#2a303d] bg-[#171a21]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                            {issue.severity === 'error' ? (
                              <Warning size={14} weight="fill" className="shrink-0 text-rose-400" />
                            ) : issue.severity === 'warning' ? (
                              <Warning size={14} weight="fill" className="shrink-0 text-amber-400" />
                            ) : (
                              <ShieldCheck
                                size={14}
                                weight="duotone"
                                className="shrink-0 text-cyan-400"
                              />
                            )}
                            {issue.title}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400">{issue.detail}</p>
                        </div>

                        {issue.fixCommand && issue.fixLabel && (
                          <button
                            type="button"
                            disabled={isApplyingCopilot}
                            onClick={() => handleRunCopilot(issue.fixCommand!)}
                            className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
                          >
                            <Lightning size={12} weight="fill" />
                            {issue.fixLabel}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Natural-Language Command Bar */}
              <div className="space-y-3 rounded-xl border border-[#2a303d] bg-[#111317] p-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Ra lệnh AI chỉnh sửa trực tiếp đạo cụ đang mở
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={copilotInput}
                      onChange={(e) => setCopilotInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRunCopilot(copilotInput);
                      }}
                      placeholder="VD: gắn 4 bánh xe khóa, thêm rèm nhung, đổi màu xanh hoàng gia, phóng to 15%, nhân đôi 2 tủ..."
                      className="flex-1 rounded-xl border border-[#2a303d] bg-[#171a21] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isApplyingCopilot || !copilotInput.trim()}
                      onClick={() => handleRunCopilot(copilotInput)}
                      className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
                    >
                      <Sparkle size={15} weight="fill" />
                      {isApplyingCopilot ? 'Đang sửa...' : 'Thực thi 3D'}
                    </button>
                  </div>
                </div>

                {/* 8 Quick Command Chips */}
                <div>
                  <span className="mb-1.5 block text-[11px] text-slate-400">
                    Lệnh nhanh 1 chạm (tự kiểm định va chạm & hỗ trợ Undo Ctrl+Z):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {COPILOT_QUICK_COMMANDS.map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        disabled={isApplyingCopilot}
                        onClick={() => handleRunCopilot(q.command)}
                        className="rounded-full border border-[#2a303d] bg-[#1f242e] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Execution Log */}
              {copilotHistory.length > 0 && (
                <div className="space-y-2 rounded-xl border border-[#2a303d] bg-[#111317] p-4">
                  <span className="text-xs font-semibold text-slate-300">
                    Nhật ký AI vừa chỉnh sửa trên 3D
                  </span>
                  <div className="space-y-2">
                    {copilotHistory.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-[#2a303d] bg-[#171a21] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-amber-300">“{item.command}”</span>
                          <span className="font-mono text-[10px] text-emerald-400 tabular-nums">
                            {item.passed ? '0 xuyên vật' : 'Đã cập nhật'} •{' '}
                            {formatWeight(item.weightKg)}
                          </span>
                        </div>
                        <ul className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                          {item.actions.map((act) => (
                            <li key={act} className="flex items-start gap-1.5">
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" />
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 3: ADVANCED LLM ENGINE ===================== */}
          {tab === 'settings' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {(
                  [
                    {
                      id: 'offline' as AiProviderType,
                      title: 'KMC Engine Nội bộ Pro',
                      badge: 'Miễn phí • Offline',
                      desc: '12 hệ kiến trúc chuẩn 0 xuyên vật, so sánh 3 phương án, Co-Pilot sửa trực tiếp tức thì không cần API key.',
                    },
                    {
                      id: 'gemini' as AiProviderType,
                      title: 'Google Gemini API',
                      badge: 'Khuyên dùng LLM',
                      desc: 'Phân tích câu chữ sáng tạo cực sâu, tự viết kịch bản diễn riêng & mở khóa chế độ sáng tạo 3D CAD tự do.',
                    },
                    {
                      id: 'openai_compatible' as AiProviderType,
                      title: 'OpenAI / Groq / OpenRouter',
                      badge: 'Đa mô hình',
                      desc: 'Tương thích GPT-4o, Llama 3.3 Groq, DeepSeek hoặc OpenRouter với vòng lặp tự sửa lỗi va chạm 3D.',
                    },
                  ] as const
                ).map((p) => {
                  const active = aiConfig.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        updateConfig({
                          provider: p.id,
                          model:
                            p.id === 'gemini'
                              ? 'gemini-2.5-flash'
                              : p.id === 'openai_compatible'
                                ? 'gpt-4o-mini'
                                : aiConfig.model,
                        })
                      }
                      className={`flex flex-col rounded-xl border p-4 text-left transition ${
                        active
                          ? 'border-amber-400 bg-amber-500/12 ring-1 ring-amber-400/50'
                          : 'border-[#2a303d] bg-[#111317] hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Cpu size={18} weight="duotone" className="text-amber-400" />
                        <span className="rounded bg-[#1f242e] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                          {p.badge}
                        </span>
                      </div>
                      <div className="mt-2.5 text-xs font-bold text-white">{p.title}</div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{p.desc}</p>
                    </button>
                  );
                })}
              </div>

              {aiConfig.provider !== 'offline' && (
                <div className="space-y-3 rounded-xl border border-[#2a303d] bg-[#111317] p-4">
                  {aiConfig.provider === 'openai_compatible' && (
                    <div>
                      <span className="mb-1.5 block text-[11px] font-medium text-slate-400">
                        Chọn nhanh nhà cung cấp tương thích OpenAI:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {PROVIDER_PRESETS.map((pr) => (
                          <button
                            key={pr.label}
                            type="button"
                            onClick={() =>
                              updateConfig({ baseUrl: pr.baseUrl, model: pr.model })
                            }
                            className="rounded-md border border-[#2a303d] bg-[#1f242e] px-2.5 py-1 text-[11px] text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
                          >
                            {pr.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-300">
                        API Key (chỉ lưu trên trình duyệt máy bạn)
                      </label>
                      <input
                        type="password"
                        value={aiConfig.apiKey}
                        onChange={(e) => updateConfig({ apiKey: e.target.value })}
                        placeholder={
                          aiConfig.provider === 'gemini' ? 'AIzaSy...' : 'sk-... hoặc gsk_...'
                        }
                        className="w-full rounded-lg border border-[#2a303d] bg-[#171a21] px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-300">
                        Tên Model
                      </label>
                      <input
                        type="text"
                        value={aiConfig.model}
                        onChange={(e) => updateConfig({ model: e.target.value })}
                        placeholder={
                          aiConfig.provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'
                        }
                        className="w-full rounded-lg border border-[#2a303d] bg-[#171a21] px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {aiConfig.provider === 'openai_compatible' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-300">
                        Base URL Endpoint
                      </label>
                      <input
                        type="text"
                        value={aiConfig.baseUrl}
                        onChange={(e) => updateConfig({ baseUrl: e.target.value })}
                        placeholder="https://api.openai.com/v1"
                        className="w-full rounded-lg border border-[#2a303d] bg-[#171a21] px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/[0.06] p-3">
                    <div>
                      <div className="text-xs font-semibold text-amber-200">
                        Chế độ Sáng tạo tự do 3D CAD + Vòng lặp tự sửa lỗi vật lý
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Khi bật, LLM tự sáng tạo hình khối, ngăn giấu và chuyển động hoàn toàn mới vượt ngoài 12 mẫu sẵn có; bộ giải OBB của KMC sẽ kiểm định từng 0.05s và gửi ngược lỗi va chạm cho AI tự sửa đến khi đạt chuẩn.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={aiConfig.creativeFreeform}
                      onChange={(e) => updateConfig({ creativeFreeform: e.target.checked })}
                      className="mt-1 h-4 w-4 shrink-0 accent-amber-500"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
