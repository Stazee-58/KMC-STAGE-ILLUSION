import type {
  EasingType,
  HiddenCompartment,
  IllusionProject,
  MaterialId,
  MotionActionType,
  MotionStep,
  PartRole,
  PartShape,
  PerformerPose,
  PivotMode,
  PropPart,
} from '../types/illusion';
import {
  applyAiCommandToProject,
  type AiCommandResult,
  repairGeneratedProject,
} from './aiSceneEngine';
import { evaluateSceneAtTime } from './collision';
import {
  buildIllusionFromSpec,
  type BaseStyle,
  type DoorStyle,
  type IdeaBuildResult,
  type IllusionArchetype,
  type IllusionBlueprintSpec,
  type SpeedProfile,
  verifyIllusionProject,
} from './ideaBuilder';

export type AiProviderType = 'offline' | 'gemini' | 'openai_compatible';

export interface AiEngineConfig {
  provider: AiProviderType;
  apiKey: string;
  model: string;
  baseUrl: string;
  creativeFreeform: boolean;
}

const AI_CONFIG_STORAGE = 'kmc-ai-engine-config-v1';
const LEGACY_GEMINI_KEY_STORAGE = 'kmc-gemini-api-key';

export const DEFAULT_AI_CONFIG: AiEngineConfig = {
  provider: 'offline',
  apiKey: '',
  model: 'gemini-2.5-flash',
  baseUrl: 'https://api.openai.com/v1',
  creativeFreeform: false,
};

export function loadAiConfig(): AiEngineConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiEngineConfig>;
      return { ...DEFAULT_AI_CONFIG, ...parsed };
    }
    const legacyKey = localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE);
    if (legacyKey && legacyKey.trim()) {
      return {
        ...DEFAULT_AI_CONFIG,
        provider: 'gemini',
        apiKey: legacyKey.trim(),
        model: 'gemini-2.5-flash',
      };
    }
  } catch {
    // Ignore storage access errors in non-browser runtimes
  }
  return { ...DEFAULT_AI_CONFIG };
}

export function saveAiConfig(cfg: AiEngineConfig): void {
  try {
    localStorage.setItem(AI_CONFIG_STORAGE, JSON.stringify(cfg));
    if (cfg.provider === 'gemini' && cfg.apiKey.trim()) {
      localStorage.setItem(LEGACY_GEMINI_KEY_STORAGE, cfg.apiKey.trim());
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function callLlmJson(
  config: AiEngineConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.25
): Promise<string | null> {
  const key = config.apiKey.trim();
  if (!key || config.provider === 'offline') return null;

  if (config.provider === 'gemini') {
    const model = config.model.trim() || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${systemPrompt}\n\nUSER REQUEST:\n${userPrompt}` }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature,
        },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  }

  // OpenAI-compatible (OpenAI, OpenRouter, Groq, DeepSeek, Ollama)
  const base = (config.baseUrl.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = config.model.trim() || 'gpt-4o-mini';
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? null;
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.round(Math.max(min, Math.min(max, n)) * 10) / 10;
}

function sanitizeTuple(
  v: unknown,
  min: number,
  max: number,
  fallback: [number, number, number]
): [number, number, number] {
  if (!Array.isArray(v) || v.length < 3) return fallback;
  return [
    clampNum(v[0], min, max, fallback[0]),
    clampNum(v[1], min, max, fallback[1]),
    clampNum(v[2], min, max, fallback[2]),
  ];
}

const VALID_SHAPES: PartShape[] = ['box', 'frame', 'cylinder', 'mirror_panel', 'wedge', 'curtain'];
const VALID_MATS: MaterialId[] = [
  'plywood',
  'mdf',
  'aluminum',
  'steel',
  'mirror',
  'acrylic',
  'glass',
  'black_art',
  'eva_foam',
  'velvet_curtain',
];
const VALID_PIVOTS: PivotMode[] = ['center', 'left', 'right', 'top', 'bottom', 'back'];
const VALID_ROLES: PartRole[] = ['shell', 'moving', 'secret', 'decor'];
const VALID_POSES: PerformerPose[] = ['standing', 'zig_zag_lean', 'crouched', 'lying'];
const VALID_ACTIONS: MotionActionType[] = ['translate', 'rotate', 'opacity'];
const VALID_EASINGS: EasingType[] = ['easeInOut', 'linear', 'snap', 'bounce'];

interface RawLlmScenePayload {
  projectName?: string;
  description?: string;
  parts?: Array<Record<string, unknown>>;
  compartments?: Array<Record<string, unknown>>;
  motionSteps?: Array<Record<string, unknown>>;
  engineeringNotes?: string[];
  performanceScript?: string[];
  sightlineTips?: string[];
}

function sanitizeLlmProject(raw: RawLlmScenePayload, fallbackName: string): IllusionProject | null {
  if (!Array.isArray(raw.parts) || raw.parts.length < 3) return null;
  const now = Date.now();
  const idMap = new Map<string, string>();
  const parts: PropPart[] = [];

  raw.parts.slice(0, 48).forEach((item, idx) => {
    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `p_${idx + 1}`;
    const safeId = `part_llm_${now.toString(36)}_${idx + 1}`;
    idMap.set(rawId, safeId);

    const shape = VALID_SHAPES.includes(item.shape as PartShape)
      ? (item.shape as PartShape)
      : 'box';
    const materialId = VALID_MATS.includes(item.materialId as MaterialId)
      ? (item.materialId as MaterialId)
      : 'mdf';
    const pivot = VALID_PIVOTS.includes(item.pivot as PivotMode)
      ? (item.pivot as PivotMode)
      : 'center';
    const role = VALID_ROLES.includes(item.role as PartRole)
      ? (item.role as PartRole)
      : 'shell';

    const dims = sanitizeTuple(item.dimensions, 1, 320, [40, 40, 4]);
    const pos = sanitizeTuple(item.position, -260, 260, [0, Math.max(dims[1] / 2, 20), 0]);
    pos[1] = Math.max(dims[1] / 2, pos[1]);
    const rot = sanitizeTuple(item.rotation, -180, 180, [0, 0, 0]);

    parts.push({
      id: safeId,
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 48)
          : `Chi tiết #${idx + 1}`,
      shape,
      materialId,
      colorOverride:
        typeof item.colorOverride === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.colorOverride)
          ? item.colorOverride
          : undefined,
      dimensions: dims,
      position: pos,
      rotation: rot,
      pivot,
      role,
      visible: true,
      frameThickness: shape === 'frame' ? clampNum(item.frameThickness, 2, 12, 4) : undefined,
    });
  });

  const compartments: HiddenCompartment[] = [];
  if (Array.isArray(raw.compartments)) {
    raw.compartments.slice(0, 4).forEach((item, idx) => {
      const pose = VALID_POSES.includes(item.pose as PerformerPose)
        ? (item.pose as PerformerPose)
        : 'crouched';
      const dims = sanitizeTuple(item.dimensions, 26, 200, [54, 60, 42]);
      const pos = sanitizeTuple(item.position, -220, 220, [0, dims[1] / 2 + 6, 0]);
      pos[1] = Math.max(dims[1] / 2 + 1, pos[1]);
      const rot = sanitizeTuple(item.rotation, -180, 180, [0, 0, 0]);
      const linked =
        typeof item.linkedPartId === 'string' ? idMap.get(item.linkedPartId) : undefined;

      compartments.push({
        id: `comp_llm_${now.toString(36)}_${idx + 1}`,
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 48)
            : `Ngăn giấu diễn viên #${idx + 1}`,
        dimensions: dims,
        position: pos,
        rotation: rot,
        pose,
        performerHeightCm: clampNum(item.performerHeightCm, 145, 185, 165),
        showPerformer: true,
        visible: true,
        linkedPartId: linked,
      });
    });
  }

  const motionSteps: MotionStep[] = [];
  if (Array.isArray(raw.motionSteps)) {
    raw.motionSteps.slice(0, 20).forEach((item, idx) => {
      const actionType = VALID_ACTIONS.includes(item.actionType as MotionActionType)
        ? (item.actionType as MotionActionType)
        : 'translate';
      const rawPartIds = Array.isArray(item.partIds) ? item.partIds : [];
      const mappedIds = rawPartIds
        .map((id) => (typeof id === 'string' ? idMap.get(id) : undefined))
        .filter((id): id is string => Boolean(id));
      if (mappedIds.length === 0) return;

      motionSteps.push({
        id: `step_llm_${now.toString(36)}_${idx + 1}`,
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 56)
            : `Bước chuyển động #${idx + 1}`,
        partIds: mappedIds,
        actionType,
        deltaPosition:
          actionType === 'translate'
            ? sanitizeTuple(item.deltaPosition, -200, 200, [0, 0, 0])
            : undefined,
        deltaRotation:
          actionType === 'rotate'
            ? sanitizeTuple(item.deltaRotation, -180, 180, [0, 0, 0])
            : undefined,
        targetOpacity:
          actionType === 'opacity' ? clampNum(item.targetOpacity, 0, 1, 0) : undefined,
        startTime: clampNum(item.startTime, 0, 20, idx * 0.9),
        duration: clampNum(item.duration, 0.25, 6, 0.9),
        easing: VALID_EASINGS.includes(item.easing as EasingType)
          ? (item.easing as EasingType)
          : 'easeInOut',
      });
    });
  }

  return {
    id: `proj_llm_${now.toString(36)}`,
    name:
      typeof raw.projectName === 'string' && raw.projectName.trim()
        ? raw.projectName.trim().slice(0, 48)
        : fallbackName,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 220)
        : 'Đạo cụ 3D CAD sáng tạo tự do do KMC AI Generative thiết kế & kiểm định vật lý.',
    category: 'AI Sáng tạo 3D',
    createdAt: now,
    updatedAt: now,
    parts,
    compartments,
    motionSteps,
  };
}

function summarizePhysicsViolations(project: IllusionProject): string {
  const lines: string[] = [];
  const rest = evaluateSceneAtTime(project.parts, [], 0, false, project.compartments);
  for (const c of rest.collisions.slice(0, 6)) {
    lines.push(`STATIC OVERLAP: "${c.partAName}" penetrates "${c.partBName}" by ${c.depthCm} cm.`);
  }
  for (const f of rest.floorViolations.slice(0, 4)) {
    lines.push(`FLOOR PENETRATION: "${f.partName}" goes below Y=0 by ${f.depthCm} cm.`);
  }
  for (const cc of rest.compartmentCollisions.slice(0, 4)) {
    lines.push(
      `COMPARTMENT COLLISION: "${cc.compartmentName}" overlaps "${cc.obstacleName}" by ${cc.depthCm} cm.`
    );
  }
  return lines.join('\n');
}

/**
 * Generates an illusion using the configured AI provider:
 * - Offline: 12-archetype zero-clipping parametric engine.
 * - LLM Hybrid: LLM deeply classifies, sets custom params & writes tailored stage scripts/notes,
 *   then builds with our guaranteed 0-clipping parametric geometry.
 * - LLM Generative Free-Form CAD: LLM invents brand-new custom 3D parts + compartments + motion
 *   choreography, verified by a self-correcting physics loop (deterministic solver + LLM repair pass).
 */
export async function buildIllusionWithAiEngine(
  prompt: string,
  baseSpec: IllusionBlueprintSpec,
  config: AiEngineConfig
): Promise<IdeaBuildResult> {
  if (config.provider === 'offline' || !config.apiKey.trim()) {
    return buildIllusionFromSpec(baseSpec);
  }

  // MODE A: Free-Form Generative 3D CAD + Self-Correcting Physics Loop
  if (config.creativeFreeform) {
    const cadSystem = [
      'You are KMC Master Stage Illusion CAD Engineer.',
      'Design a physically valid, non-overlapping 3D stage magic prop in centimeters.',
      'COORDINATE SYSTEM: X=left/right, Y=up (Y=0 is stage floor, all parts MUST satisfy posY - dimY/2 >= 0), Z=+front(audience)/-back.',
      'CRITICAL GEOMETRY RULE: Adjacent parts MUST have >= 0.2cm gap so NO two parts overlap (e.g. if floor top is Y=10, walls start at Y=10.2).',
      'Return ONLY valid JSON with keys:',
      '{',
      '  "projectName": "Short Vietnamese name",',
      '  "description": "1-sentence Vietnamese engineering summary",',
      '  "parts": [{ "id": "p1", "name": "Vietnamese part name", "shape": "box"|"frame"|"cylinder"|"mirror_panel"|"wedge"|"curtain", "materialId": "plywood"|"mdf"|"aluminum"|"steel"|"mirror"|"acrylic"|"black_art"|"eva_foam"|"velvet_curtain", "colorOverride": "#hex", "dimensions": [W,H,D], "position": [X,Y,Z], "rotation": [rx,ry,rz], "pivot": "center"|"left"|"right"|"back", "role": "shell"|"moving"|"secret"|"decor" }],',
      '  "compartments": [{ "name": "Vietnamese name", "dimensions": [W,H,D], "position": [X,Y,Z], "rotation": [0,0,0], "pose": "crouched"|"standing"|"lying"|"zig_zag_lean", "performerHeightCm": 165 }],',
      '  "motionSteps": [{ "name": "Vietnamese cue", "partIds": ["p5"], "actionType": "translate"|"rotate"|"opacity", "deltaPosition": [dx,dy,dz], "deltaRotation": [rx,ry,rz], "startTime": 0, "duration": 1, "easing": "easeInOut"|"snap" }],',
      '  "engineeringNotes": ["Vietnamese note 1", "note 2"],',
      '  "performanceScript": ["Cue 1...", "Cue 2...", "Cue 3..."],',
      '  "sightlineTips": ["Sightline tip 1", "tip 2"]',
      '}',
    ].join('\n');

    try {
      const rawText = await callLlmJson(config, cadSystem, prompt, 0.35);
      if (rawText) {
        let parsed = JSON.parse(rawText) as RawLlmScenePayload;
        let candidate = sanitizeLlmProject(parsed, baseSpec.projectName);
        if (candidate) {
          let repaired = repairGeneratedProject(candidate);
          candidate = repaired.project;
          let ver = verifyIllusionProject(candidate);

          // Self-correcting LLM feedback pass if deterministic solver still left overlaps
          if (!ver.passed) {
            const diag = summarizePhysicsViolations(candidate);
            const fixPrompt = `Original idea: ${prompt}\nPrevious blueprint had physics violations:\n${diag}\nFix coordinates/dimensions so ALL parts have >= 0.3cm gap and Y >= 0. Return corrected full JSON.`;
            const retryText = await callLlmJson(config, cadSystem, fixPrompt, 0.15);
            if (retryText) {
              const retryParsed = JSON.parse(retryText) as RawLlmScenePayload;
              const retryCand = sanitizeLlmProject(retryParsed, baseSpec.projectName);
              if (retryCand) {
                repaired = repairGeneratedProject(retryCand);
                candidate = repaired.project;
                ver = verifyIllusionProject(candidate);
                parsed = retryParsed;
              }
            }
          }

          if (ver.passed || ver.staticOverlaps === 0) {
            const notes = [
              ...(Array.isArray(parsed.engineeringNotes) ? parsed.engineeringNotes.slice(0, 4) : []),
              ...repaired.repairLog,
            ];
            return {
              project: candidate,
              spec: { ...baseSpec, projectName: candidate.name },
              verification: ver,
              engineeringNotes:
                notes.length > 0
                  ? notes
                  : ['Đạo cụ 3D CAD sáng tạo tự do được sinh bởi LLM và đã qua vòng lặp kiểm định vật lý KMC.'],
              performanceScript:
                Array.isArray(parsed.performanceScript) && parsed.performanceScript.length > 0
                  ? parsed.performanceScript.slice(0, 4)
                  : [
                      'Cue 1: Mở kiểm tra khung đạo cụ trước ánh đèn sân khấu.',
                      'Cue 2: Kích hoạt chuỗi cơ khí chuyển động theo nhịp trống.',
                      'Cue 3: Mở bung đạo cụ tạo cao trào xuất hiện / biến mất.',
                    ],
              sightlineTips:
                Array.isArray(parsed.sightlineTips) && parsed.sightlineTips.length > 0
                  ? parsed.sightlineTips.slice(0, 3)
                  : [
                      'Bật lớp Tầm nhìn 3D (Trái 35° / Phải 35°) để kiểm tra góc khán giả hai bên.',
                      'Kiểm tra lại độ ổn định trọng tâm CG trong tab Thông số trước khi gia công.',
                    ],
              sourceEngine: 'llm_generative',
            };
          }
        }
      }
    } catch {
      // Fall back cleanly to Hybrid / Parametric engine
    }
  }

  // MODE B: Hybrid Intelligent Planning (LLM classifies + extracts custom specs + writes custom scripts)
  const hybridSys = [
    'You are KMC Senior Illusion Designer. Analyze the Vietnamese/English magic illusion prompt.',
    'Return ONLY JSON matching:',
    '{',
    '  "archetype": "sawing_horizontal"|"sword_box"|"zigzag_vertical"|"mirror_production"|"sub_trunk"|"levitation_table"|"vanishing_cage"|"teleport_cabinet"|"origami_box"|"modern_art"|"guillotine_stage"|"twin_teleport",',
    '  "projectName": "short Vietnamese title max 42 chars",',
    '  "performerHeightCm": 145..185,',
    '  "primaryMaterial": "plywood"|"mdf"|"aluminum"|"steel"|"acrylic",',
    '  "trimMaterial": "aluminum"|"steel",',
    '  "doorStyle": "single_left"|"double_wing"|"acrylic_window",',
    '  "baseStyle": "legs"|"wheeled_plinth",',
    '  "addCurtainRig": boolean,',
    '  "speedProfile": "dramatic"|"standard"|"flash",',
    '  "colorOverride": "#hex",',
    '  "slideDistanceCm": 30..56,',
    '  "liftHeightCm": 50..95,',
    '  "bladeCount": 2..6,',
    '  "customEngineeringNotes": ["Vietnamese technical note 1", "note 2"],',
    '  "customPerformanceScript": ["Cue 1...", "Cue 2...", "Cue 3..."],',
    '  "customSightlineTips": ["Tip 1...", "Tip 2..."]',
    '}',
  ].join('\n');

  try {
    const raw = await callLlmJson(config, hybridSys, prompt, 0.25);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<IllusionBlueprintSpec> & {
        customEngineeringNotes?: string[];
        customPerformanceScript?: string[];
        customSightlineTips?: string[];
      };

      const validArchetypes: IllusionArchetype[] = [
        'sawing_horizontal',
        'sword_box',
        'zigzag_vertical',
        'mirror_production',
        'sub_trunk',
        'levitation_table',
        'vanishing_cage',
        'teleport_cabinet',
        'origami_box',
        'modern_art',
        'guillotine_stage',
        'twin_teleport',
      ];
      const validDoors: DoorStyle[] = ['single_left', 'double_wing', 'acrylic_window'];
      const validBases: BaseStyle[] = ['legs', 'wheeled_plinth'];
      const validSpeeds: SpeedProfile[] = ['dramatic', 'standard', 'flash'];

      const mergedSpec: IllusionBlueprintSpec = {
        ...baseSpec,
        archetype:
          parsed.archetype && validArchetypes.includes(parsed.archetype)
            ? parsed.archetype
            : baseSpec.archetype,
        projectName:
          typeof parsed.projectName === 'string' && parsed.projectName.trim()
            ? parsed.projectName.trim().slice(0, 44)
            : baseSpec.projectName,
        performerHeightCm: clampNum(parsed.performerHeightCm, 145, 185, baseSpec.performerHeightCm),
        primaryMaterial:
          parsed.primaryMaterial && VALID_MATS.includes(parsed.primaryMaterial)
            ? parsed.primaryMaterial
            : baseSpec.primaryMaterial,
        trimMaterial:
          parsed.trimMaterial === 'steel' || parsed.trimMaterial === 'aluminum'
            ? parsed.trimMaterial
            : baseSpec.trimMaterial,
        doorStyle:
          parsed.doorStyle && validDoors.includes(parsed.doorStyle)
            ? parsed.doorStyle
            : baseSpec.doorStyle,
        baseStyle:
          parsed.baseStyle && validBases.includes(parsed.baseStyle)
            ? parsed.baseStyle
            : baseSpec.baseStyle,
        addCurtainRig:
          typeof parsed.addCurtainRig === 'boolean' ? parsed.addCurtainRig : baseSpec.addCurtainRig,
        speedProfile:
          parsed.speedProfile && validSpeeds.includes(parsed.speedProfile)
            ? parsed.speedProfile
            : baseSpec.speedProfile,
        colorOverride:
          typeof parsed.colorOverride === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.colorOverride)
            ? parsed.colorOverride
            : baseSpec.colorOverride,
        slideDistanceCm: clampNum(parsed.slideDistanceCm, 30, 56, baseSpec.slideDistanceCm),
        liftHeightCm: clampNum(parsed.liftHeightCm, 50, 95, baseSpec.liftHeightCm),
        bladeCount: Math.round(clampNum(parsed.bladeCount, 2, 6, baseSpec.bladeCount)),
      };

      const built = buildIllusionFromSpec(mergedSpec);
      return {
        ...built,
        engineeringNotes:
          Array.isArray(parsed.customEngineeringNotes) && parsed.customEngineeringNotes.length > 0
            ? [...parsed.customEngineeringNotes.slice(0, 2), ...built.engineeringNotes]
            : built.engineeringNotes,
        performanceScript:
          Array.isArray(parsed.customPerformanceScript) && parsed.customPerformanceScript.length > 0
            ? parsed.customPerformanceScript.slice(0, 4)
            : built.performanceScript,
        sightlineTips:
          Array.isArray(parsed.customSightlineTips) && parsed.customSightlineTips.length > 0
            ? parsed.customSightlineTips.slice(0, 3)
            : built.sightlineTips,
        sourceEngine: 'llm_hybrid',
      };
    }
  } catch {
    // Graceful fallback to guaranteed offline parametric engine
  }

  return buildIllusionFromSpec(baseSpec);
}

/**
 * Live AI Co-Pilot command runner: runs offline deterministic engine first, and if the command
 * wasn't recognized and an LLM key is connected, asks the LLM to translate it into concrete commands.
 */
export async function executeLiveAiCommand(
  project: IllusionProject,
  rawCommand: string,
  config: AiEngineConfig
): Promise<AiCommandResult> {
  const localRes = applyAiCommandToProject(project, rawCommand);
  if (localRes.changed || config.provider === 'offline' || !config.apiKey.trim()) {
    return localRes;
  }

  // Ask LLM to map a free-form Vietnamese editing request into one or more supported KMC editing actions
  const sys = [
    'Map the user editing request for a 3D stage magic prop into a JSON object: {"commands": ["..."]}.',
    'Allowed canonical Vietnamese command phrases to combine:',
    '"sửa lỗi va chạm", "gia trọng chống lật", "nới ngăn giấu", "giảm cân nhẹ hơn", "gắn 4 bánh xe khóa",',
    '"thêm rèm nhung", "tự biên đạo chuyển động", "tăng tốc nhanh hơn", "làm chậm kịch tính",',
    '"đổi màu đỏ", "đổi màu đen", "đổi màu xanh", "đổi màu vàng", "đổi màu trắng", "đổi màu gỗ",',
    '"đổi vật liệu plywood", "đổi vật liệu nhôm", "đổi vật liệu mica", "đổi vật liệu thép",',
    '"phóng to 15%", "thu nhỏ 15%", "thêm ngăn giấu người ngồi", "thêm ngăn giấu người đứng", "nhân đôi 2 tủ song song".',
  ].join('\n');

  try {
    const raw = await callLlmJson(config, sys, rawCommand, 0.1);
    if (raw) {
      const parsed = JSON.parse(raw) as { commands?: string[] };
      if (Array.isArray(parsed.commands) && parsed.commands.length > 0) {
        let cur = project;
        const allActions: string[] = [];
        for (const cmd of parsed.commands.slice(0, 4)) {
          const stepRes = applyAiCommandToProject(cur, cmd);
          if (stepRes.changed) {
            cur = stepRes.updatedProject;
            allActions.push(...stepRes.appliedActions);
          }
        }
        return {
          updatedProject: cur,
          appliedActions: allActions,
          verification: verifyIllusionProject(cur),
          changed: allActions.length > 0,
        };
      }
    }
  } catch {
    // Ignore LLM failure
  }

  return localRes;
}
