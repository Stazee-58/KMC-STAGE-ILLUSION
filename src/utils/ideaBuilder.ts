import type {
  HiddenCompartment,
  IllusionProject,
  MaterialId,
  MotionStep,
  PropPart,
} from '../types/illusion';
import { getProjectDuration } from './animation';
import {
  computeMinCompartmentClearanceCm,
  evaluateCompartmentFit,
  evaluateSceneAtTime,
} from './collision';
import { calculateProjectSummary, calculateStability } from './physics';

export type IllusionArchetype =
  | 'sawing_horizontal'
  | 'sword_box'
  | 'zigzag_vertical'
  | 'mirror_production'
  | 'sub_trunk'
  | 'levitation_table'
  | 'vanishing_cage'
  | 'teleport_cabinet';

export type DoorStyle = 'single_left' | 'double_wing' | 'acrylic_window';
export type BaseStyle = 'legs' | 'wheeled_plinth';

export interface IllusionBlueprintSpec {
  archetype: IllusionArchetype;
  projectName: string;
  performerHeightCm: number; // 145..185
  primaryMaterial: MaterialId;
  trimMaterial: MaterialId;
  colorOverride?: string;
  accentColor: string;
  doorStyle: DoorStyle;
  baseStyle: BaseStyle;
  addCurtainRig: boolean;
  slideDistanceCm: number; // 30..56
  liftHeightCm: number;    // 50..95
  bladeCount: number;      // 2..6
  rawPrompt: string;
}

export interface IdeaBuildVerification {
  passed: boolean;
  staticOverlaps: number;
  dynamicOverlaps: number;
  floorViolations: number;
  compartmentCollisions: number;
  blockedMotions: number;
  allCompartmentsFit: boolean;
  isStable: boolean;
  minClearanceCm: number | null;
  partCount: number;
  motionStepCount: number;
  totalWeightKg: number;
  totalCostVnd: number;
}

export interface IdeaBuildResult {
  project: IllusionProject;
  spec: IllusionBlueprintSpec;
  verification: IdeaBuildVerification;
  engineeringNotes: string[];
}

export const ARCHETYPE_META: Record<
  IllusionArchetype,
  { label: string; shortLabel: string; description: string }
> = {
  sawing_horizontal: {
    label: 'Cắt đôi nằm ngang (Sawing)',
    shortLabel: 'Cắt đôi ngang',
    description: 'Bàn đế rỗng giấu người nằm, 2 khoang trên tách rời qua khe dao thép ở giữa.',
  },
  sword_box: {
    label: 'Hộp đâm kiếm xuyên người',
    shortLabel: 'Đâm kiếm',
    description: 'Vách hông xẻ khe thật phía trên vùng ngồi co, kiếm thép xuyên ngang an toàn.',
  },
  zigzag_vertical: {
    label: 'Tủ 3 tầng Zig-Zag',
    shortLabel: 'Zig-Zag 3 tầng',
    description: 'Khoang rỗng Black Art sau lưng tủ, 2 lưỡi dao cắt & khoang giữa trượt lệch tâm.',
  },
  mirror_production: {
    label: 'Hộp Gương 45° xuất hiện',
    shortLabel: 'Hộp Gương 45°',
    description: 'Gương dọc chéo 45° giấu khoang sau, bệ nâng trợ lý trồi lên khi mở nắp.',
  },
  sub_trunk: {
    label: 'Hòm hoán đổi (Sub Trunk)',
    shortLabel: 'Hòm hoán đổi',
    description: 'Hòm viền nhôm, cửa bí mật mở hất ra ngoài & rèm nhung thả nhanh.',
  },
  levitation_table: {
    label: 'Bàn bay thủy lực',
    shortLabel: 'Bàn bay',
    description: 'Đế hộp rỗng giấu người nằm ngang, trục thủy lực nâng và nghiêng mặt bàn.',
  },
  vanishing_cage: {
    label: 'Lồng biến mất người',
    shortLabel: 'Lồng biến mất',
    description: 'Lồng khung thanh đứng nhìn xuyên thấu đặt trên đế rỗng giấu người kèm rèm thả.',
  },
  teleport_cabinet: {
    label: 'Tủ dịch chuyển 2 cánh',
    shortLabel: 'Tủ dịch chuyển',
    description: 'Tủ cao có bánh xe, cửa 2 cánh đối xứng & khoang lưng đứng Black Art.',
  },
};

export const IDEA_EXAMPLES: Array<{ label: string; prompt: string }> = [
  {
    label: 'Cắt đôi nằm ngang',
    prompt: 'Bàn ảo thuật cắt đôi người nằm ngang cho diễn viên cao 1m68, gỗ MDF đỏ sân khấu, lưỡi dao thép tách đôi 44cm',
  },
  {
    label: 'Hộp đâm 6 kiếm thép',
    prompt: 'Hộp đâm 6 kiếm thép xuyên người cho trợ lý cao 1m62, gỗ plywood đen nhám viền nhôm, có bánh xe đẩy',
  },
  {
    label: 'Lồng biến mất người',
    prompt: 'Lồng sắt biến mất người cao 1m65 có rèm nhung phủ từ trên xuống, cửa 2 cánh đối xứng, bệ bánh xe',
  },
  {
    label: 'Tủ dịch chuyển 2 cánh',
    prompt: 'Tủ dịch chuyển xuất hiện ca sĩ cao 1m72, cửa 2 cánh đối xứng gỗ MDF xanh hoàng gia viền nhôm, có rèm nhung',
  },
  {
    label: 'Zig-Zag 3 tầng trượt xa',
    prompt: 'Tủ Zig-Zag 3 tầng cắt người cao 1m75, màu đỏ sân khấu viền nhôm, trượt khoang giữa 50cm',
  },
  {
    label: 'Hộp gương 45° cửa đôi',
    prompt: 'Hộp gương 45 độ xuất hiện ca sĩ cao 1m65, cửa 2 cánh, gỗ MDF xanh hoàng gia, bệ nâng cao 70cm',
  },
  {
    label: 'Hòm hoán đổi Sub Trunk',
    prompt: 'Hòm hoán đổi tốc độ Sub Trunk cho người cao 1m70, gỗ ván ép đỏ viền nhôm kèm rèm nhung',
  },
  {
    label: 'Bàn bay lơ lửng 85cm',
    prompt: 'Bàn bay thủy lực lơ lửng nâng cao 85cm cho diễn viên 1m72, sơn đen nhám viền nhôm bạc',
  },
];

let _ideaCounter = 1;
function uid(prefix: string): string {
  _ideaCounter += 1;
  return `${prefix}_ai_${Date.now().toString(36)}_${_ideaCounter.toString(36)}`;
}

function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function r1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function parseIdeaPrompt(rawPrompt: string): IllusionBlueprintSpec {
  const prompt = rawPrompt.trim();
  const n = normalizeVi(prompt);

  // 1. Detect Archetype (8 full architectures)
  let archetype: IllusionArchetype = 'mirror_production';
  if (/(cat doi|cua nguoi|cua doi|nam ngang|tach doi|sawing|two boxes)/.test(n)) {
    archetype = 'sawing_horizontal';
  } else if (
    /(dam\s+(?:\d+\s+)?(?:thanh\s+)?kiem|xuyen\s+(?:\d+\s+)?kiem|luoi kiem|sword|blade box|dam xuyen|\bkiem\b)/.test(
      n
    )
  ) {
    archetype = 'sword_box';
  } else if (/(long\s|long sat|long chim|long bien mat|cage|vanishing cage)/.test(n)) {
    archetype = 'vanishing_cage';
  } else if (/(dich chuyen|teleport|tu xuat hien|tu 2 canh|tu doi|appearance cabinet)/.test(n)) {
    archetype = 'teleport_cabinet';
  } else if (/(zig|3 tang|cat 3|truot giua|tu dung|tu 3 khoang)/.test(n)) {
    archetype = 'zigzag_vertical';
  } else if (/(hoan doi|sub trunk|trunk|metamorphosis|\bhom\b|ruong)/.test(n)) {
    archetype = 'sub_trunk';
  } else if (/(bay|lo lung|levitat|ban bay)/.test(n)) {
    archetype = 'levitation_table';
  } else if (/(guong|xuat hien|bien mat|45|mirror|ca si)/.test(n)) {
    archetype = 'mirror_production';
  } else if (/(cat|cua|luoi dao|dao)/.test(n)) {
    archetype = 'zigzag_vertical';
  }

  // 2. Performer height
  let performerHeightCm = 165;
  const meterMatch = n.match(/1\s*[m.,]\s*(\d{2})/);
  const cmMatch = n.match(/(1[4-8]\d)\s*cm/);
  const bareHeightMatch = n.match(/(?:cao|nguoi|tro ly|dien vien|ca si)[^0-9]{0,10}(1[4-8]\d)/);
  if (meterMatch) {
    performerHeightCm = clamp(100 + parseInt(meterMatch[1], 10), 145, 185);
  } else if (cmMatch) {
    performerHeightCm = clamp(parseInt(cmMatch[1], 10), 145, 185);
  } else if (bareHeightMatch) {
    performerHeightCm = clamp(parseInt(bareHeightMatch[1], 10), 145, 185);
  }

  // 3. Distances & blades
  let slideDistanceCm = 44;
  const slideMatch = n.match(/(?:truot|tach|keo)[^0-9]{0,12}(\d{2})/);
  if (slideMatch) slideDistanceCm = clamp(parseInt(slideMatch[1], 10), 30, 56);

  let liftHeightCm = 72;
  const liftMatch = n.match(/(?:nang|bay|cao len)[^0-9]{0,12}(\d{2})/);
  if (liftMatch) liftHeightCm = clamp(parseInt(liftMatch[1], 10), 50, 95);

  let bladeCount = 4;
  const bladeMatch = n.match(/([2-6])\s*(?:thanh\s*)?(?:kiem|dao|luoi)/);
  if (bladeMatch) bladeCount = clamp(parseInt(bladeMatch[1], 10), 2, 6);

  // 4. Composable modifiers
  let doorStyle: DoorStyle = archetype === 'teleport_cabinet' ? 'double_wing' : 'single_left';
  if (/(2 canh|hai canh|cua doi|doi xung)/.test(n)) doorStyle = 'double_wing';
  else if (/(cua mica|cua kinh|trong suot|acrylic)/.test(n)) doorStyle = 'acrylic_window';
  else if (/(1 canh|mot canh)/.test(n)) doorStyle = 'single_left';

  let baseStyle: BaseStyle =
    archetype === 'zigzag_vertical' ||
    archetype === 'teleport_cabinet' ||
    archetype === 'vanishing_cage'
      ? 'wheeled_plinth'
      : 'legs';
  if (/(banh xe|day duoc|be day)/.test(n)) baseStyle = 'wheeled_plinth';
  else if (/(chan cao|4 chan|chan nhom)/.test(n)) baseStyle = 'legs';

  const addCurtainRig =
    archetype === 'sub_trunk' ||
    archetype === 'vanishing_cage' ||
    /(rem|man nhung|phu rem|che rem)/.test(n);

  // 5. Material & Color
  let primaryMaterial: MaterialId = 'mdf';
  if (/(plywood|van ep|go ep)/.test(n)) primaryMaterial = 'plywood';
  else if (/(mica|acrylic|nhua trong)/.test(n)) primaryMaterial = 'acrylic';
  else if (/(thep|inox|long sat)/.test(n)) primaryMaterial = 'steel';
  else if (/(nhom)/.test(n)) primaryMaterial = 'aluminum';
  else if (/(mdf)/.test(n)) primaryMaterial = 'mdf';

  const trimMaterial: MaterialId = /(vien thep|khung thep|inox)/.test(n) ? 'steel' : 'aluminum';

  let colorOverride: string | undefined;
  if (/(xanh duong|xanh hoang gia|xanh bien|\bxanh\b)/.test(n)) colorOverride = '#1e3a8a';
  else if (/(do tham|do san khau|\bdo\b)/.test(n)) colorOverride = '#8b2635';
  else if (/(vang dong|\bvang\b)/.test(n)) colorOverride = '#b45309';
  else if (/(trang|nga)/.test(n)) colorOverride = '#cbd5e1';
  else if (/(den nham|den tuyen|\bden\b)/.test(n)) colorOverride = '#17191f';
  else if (/(go tu nhien|mau go)/.test(n)) colorOverride = '#b98b5b';

  const defaultColorMap: Record<IllusionArchetype, string> = {
    sawing_horizontal: '#8b2635',
    sword_box: '#17191f',
    zigzag_vertical: '#8b2635',
    mirror_production: '#1e3a8a',
    sub_trunk: '#6d2828',
    levitation_table: '#17191f',
    vanishing_cage: '#b45309',
    teleport_cabinet: '#1e3a8a',
  };
  if (!colorOverride) colorOverride = defaultColorMap[archetype];

  const metaTitle = ARCHETYPE_META[archetype].shortLabel;
  const projectName =
    prompt.length > 0 && prompt.length <= 42 ? prompt : `${metaTitle} (${performerHeightCm} cm)`;

  return {
    archetype,
    projectName,
    performerHeightCm,
    primaryMaterial,
    trimMaterial,
    colorOverride,
    accentColor: '#f59e0b',
    doorStyle,
    baseStyle,
    addCurtainRig,
    slideDistanceCm,
    liftHeightCm,
    bladeCount,
    rawPrompt: prompt,
  };
}

/**
 * Merges a conversational Vietnamese follow-up instruction into an existing spec
 * without losing previously chosen parameters.
 */
export function refineSpecWithInstruction(
  current: IllusionBlueprintSpec,
  instruction: string
): IllusionBlueprintSpec {
  const n = normalizeVi(instruction);
  const next: IllusionBlueprintSpec = {
    ...current,
    rawPrompt: `${current.rawPrompt} | ${instruction.trim()}`,
  };

  if (/(cat doi|nam ngang|sawing)/.test(n)) next.archetype = 'sawing_horizontal';
  else if (/(kiem|sword)/.test(n)) next.archetype = 'sword_box';
  else if (/(long|cage)/.test(n)) next.archetype = 'vanishing_cage';
  else if (/(dich chuyen|teleport)/.test(n)) next.archetype = 'teleport_cabinet';
  else if (/(zig|3 tang)/.test(n)) next.archetype = 'zigzag_vertical';
  else if (/(hoan doi|trunk|\bhom\b)/.test(n)) next.archetype = 'sub_trunk';
  else if (/(bay|lo lung|levitat)/.test(n)) next.archetype = 'levitation_table';
  else if (/(guong|mirror)/.test(n)) next.archetype = 'mirror_production';

  const meterMatch = n.match(/1\s*[m.,]\s*(\d{2})/);
  const cmMatch = n.match(/(1[4-8]\d)\s*cm/);
  const bareHeight = n.match(/(?:cao|nguoi|len)[^0-9]{0,8}(1[4-8]\d)/);
  if (meterMatch) next.performerHeightCm = clamp(100 + parseInt(meterMatch[1], 10), 145, 185);
  else if (cmMatch) next.performerHeightCm = clamp(parseInt(cmMatch[1], 10), 145, 185);
  else if (bareHeight) next.performerHeightCm = clamp(parseInt(bareHeight[1], 10), 145, 185);

  const slideMatch = n.match(/(?:truot|tach)[^0-9]{0,10}(\d{2})/);
  if (slideMatch) next.slideDistanceCm = clamp(parseInt(slideMatch[1], 10), 30, 56);

  const liftMatch = n.match(/(?:nang|bay)[^0-9]{0,10}(\d{2})/);
  if (liftMatch) next.liftHeightCm = clamp(parseInt(liftMatch[1], 10), 50, 95);

  const bladeMatch = n.match(/([2-6])\s*(?:thanh\s*)?(?:kiem|dao|luoi)/);
  if (bladeMatch) next.bladeCount = clamp(parseInt(bladeMatch[1], 10), 2, 6);

  if (/(2 canh|hai canh|cua doi)/.test(n)) next.doorStyle = 'double_wing';
  else if (/(mica|kinh|trong suot)/.test(n)) next.doorStyle = 'acrylic_window';
  else if (/(1 canh|mot canh)/.test(n)) next.doorStyle = 'single_left';

  if (/(banh xe|day)/.test(n)) next.baseStyle = 'wheeled_plinth';
  else if (/(chan cao|4 chan)/.test(n)) next.baseStyle = 'legs';

  if (/(bo rem|khong rem|an rem)/.test(n)) next.addCurtainRig = false;
  else if (/(them rem|co rem|rem nhung|man nhung)/.test(n)) next.addCurtainRig = true;

  if (/(plywood|van ep)/.test(n)) next.primaryMaterial = 'plywood';
  else if (/(mdf)/.test(n)) next.primaryMaterial = 'mdf';
  else if (/(nhom)/.test(n)) next.primaryMaterial = 'aluminum';
  else if (/(thep|inox)/.test(n)) next.primaryMaterial = 'steel';
  else if (/(mica|acrylic)/.test(n)) next.primaryMaterial = 'acrylic';

  if (/(xanh)/.test(n)) next.colorOverride = '#1e3a8a';
  else if (/(do)/.test(n)) next.colorOverride = '#8b2635';
  else if (/(vang)/.test(n)) next.colorOverride = '#b45309';
  else if (/(trang)/.test(n)) next.colorOverride = '#cbd5e1';
  else if (/(den)/.test(n)) next.colorOverride = '#17191f';
  else if (/(mau go|go tu nhien)/.test(n)) next.colorOverride = '#b98b5b';

  next.projectName = `${ARCHETYPE_META[next.archetype].shortLabel} (${next.performerHeightCm} cm)`;
  return next;
}

export async function enhanceSpecWithGemini(
  prompt: string,
  apiKey: string,
  fallback: IllusionBlueprintSpec
): Promise<IllusionBlueprintSpec> {
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    const sys = [
      'You are a stage magic illusion blueprint classifier.',
      'Return ONLY strict JSON matching these keys:',
      '{"archetype":"sawing_horizontal"|"sword_box"|"zigzag_vertical"|"mirror_production"|"sub_trunk"|"levitation_table"|"vanishing_cage"|"teleport_cabinet",',
      '"projectName":"short Vietnamese name max 40 chars",',
      '"performerHeightCm":number 145..185,',
      '"primaryMaterial":"plywood"|"mdf"|"aluminum"|"steel"|"acrylic",',
      '"trimMaterial":"aluminum"|"steel",',
      '"doorStyle":"single_left"|"double_wing"|"acrylic_window",',
      '"baseStyle":"legs"|"wheeled_plinth",',
      '"addCurtainRig":boolean,',
      '"colorOverride":"#hex",',
      '"slideDistanceCm":number 30..56,',
      '"liftHeightCm":number 50..95,',
      '"bladeCount":number 2..6}',
    ].join(' ');

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${sys}\nUser idea: ${prompt}` }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<IllusionBlueprintSpec>;
    const validArchetypes: IllusionArchetype[] = [
      'sawing_horizontal',
      'sword_box',
      'zigzag_vertical',
      'mirror_production',
      'sub_trunk',
      'levitation_table',
      'vanishing_cage',
      'teleport_cabinet',
    ];
    const validMaterials: MaterialId[] = ['plywood', 'mdf', 'aluminum', 'steel', 'acrylic'];
    const validDoors: DoorStyle[] = ['single_left', 'double_wing', 'acrylic_window'];
    const validBases: BaseStyle[] = ['legs', 'wheeled_plinth'];

    return {
      ...fallback,
      archetype:
        parsed.archetype && validArchetypes.includes(parsed.archetype)
          ? parsed.archetype
          : fallback.archetype,
      projectName:
        typeof parsed.projectName === 'string' && parsed.projectName.trim()
          ? parsed.projectName.trim().slice(0, 44)
          : fallback.projectName,
      performerHeightCm:
        typeof parsed.performerHeightCm === 'number'
          ? clamp(Math.round(parsed.performerHeightCm), 145, 185)
          : fallback.performerHeightCm,
      primaryMaterial:
        parsed.primaryMaterial && validMaterials.includes(parsed.primaryMaterial)
          ? parsed.primaryMaterial
          : fallback.primaryMaterial,
      trimMaterial:
        parsed.trimMaterial === 'steel' || parsed.trimMaterial === 'aluminum'
          ? parsed.trimMaterial
          : fallback.trimMaterial,
      doorStyle:
        parsed.doorStyle && validDoors.includes(parsed.doorStyle)
          ? parsed.doorStyle
          : fallback.doorStyle,
      baseStyle:
        parsed.baseStyle && validBases.includes(parsed.baseStyle)
          ? parsed.baseStyle
          : fallback.baseStyle,
      addCurtainRig:
        typeof parsed.addCurtainRig === 'boolean' ? parsed.addCurtainRig : fallback.addCurtainRig,
      colorOverride:
        typeof parsed.colorOverride === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.colorOverride)
          ? parsed.colorOverride
          : fallback.colorOverride,
      slideDistanceCm:
        typeof parsed.slideDistanceCm === 'number'
          ? clamp(Math.round(parsed.slideDistanceCm), 30, 56)
          : fallback.slideDistanceCm,
      liftHeightCm:
        typeof parsed.liftHeightCm === 'number'
          ? clamp(Math.round(parsed.liftHeightCm), 50, 95)
          : fallback.liftHeightCm,
      bladeCount:
        typeof parsed.bladeCount === 'number'
          ? clamp(Math.round(parsed.bladeCount), 2, 6)
          : fallback.bladeCount,
    };
  } catch {
    return fallback;
  }
}

// =========================================================================
// REUSABLE ZERO-OVERLAP HARDWARE & MODIFIER BUILDERS
// =========================================================================

function buildDoorAssembly(opts: {
  doorStyle: DoorStyle;
  width: number;
  height: number;
  centerY: number;
  centerZ: number;
  materialId: MaterialId;
  colorOverride?: string;
  labelPrefix: string;
}): { parts: PropPart[]; leftId: string; rightId?: string } {
  const mat: MaterialId = opts.doorStyle === 'acrylic_window' ? 'acrylic' : opts.materialId;
  const col = opts.doorStyle === 'acrylic_window' ? '#bae6fd' : opts.colorOverride;

  if (opts.doorStyle === 'double_wing') {
    const gap = 1.6;
    const leafW = r1((opts.width - gap) / 2);
    const leftId = uid('part');
    const rightId = uid('part');
    return {
      leftId,
      rightId,
      parts: [
        {
          id: leftId,
          name: `${opts.labelPrefix} (Cánh trái)`,
          shape: 'box',
          materialId: mat,
          colorOverride: col,
          dimensions: [leafW, opts.height, 2.2],
          position: [r1(-(gap / 2 + leafW / 2)), r1(opts.centerY), r1(opts.centerZ)],
          rotation: [0, 0, 0],
          pivot: 'left',
          role: 'moving',
          visible: true,
        },
        {
          id: rightId,
          name: `${opts.labelPrefix} (Cánh phải)`,
          shape: 'box',
          materialId: mat,
          colorOverride: col,
          dimensions: [leafW, opts.height, 2.2],
          position: [r1(gap / 2 + leafW / 2), r1(opts.centerY), r1(opts.centerZ)],
          rotation: [0, 0, 0],
          pivot: 'right',
          role: 'moving',
          visible: true,
        },
      ],
    };
  }

  const leftId = uid('part');
  return {
    leftId,
    parts: [
      {
        id: leftId,
        name: opts.doorStyle === 'acrylic_window' ? `${opts.labelPrefix} (Mica trong)` : opts.labelPrefix,
        shape: 'box',
        materialId: mat,
        colorOverride: col,
        dimensions: [opts.width, opts.height, 2.2],
        position: [0, r1(opts.centerY), r1(opts.centerZ)],
        rotation: [0, 0, 0],
        pivot: 'left',
        role: 'moving',
        visible: true,
      },
    ],
  };
}

function buildBaseSupport(opts: {
  baseStyle: BaseStyle;
  width: number;
  depth: number;
  trimMaterial: MaterialId;
}): { parts: PropPart[]; topY: number; supportNote: string } {
  if (opts.baseStyle === 'wheeled_plinth') {
    const wx = r1(opts.width / 2 - 9);
    const wz = r1(opts.depth / 2 - 9);
    const parts: PropPart[] = [
      ...([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).map((sz) => ({
          id: uid('part'),
          name: `Bánh xe khóa ${sx < 0 ? 'trái' : 'phải'} ${sz > 0 ? 'trước' : 'sau'}`,
          shape: 'cylinder' as const,
          materialId: opts.trimMaterial,
          colorOverride: '#334155',
          dimensions: [10, 6, 10] as [number, number, number],
          position: [r1(sx * wx), 3, r1(sz * wz)] as [number, number, number],
          rotation: [0, 0, 0] as [number, number, number],
          pivot: 'center' as const,
          role: 'decor' as const,
          visible: true,
        }))
      ),
      {
        id: uid('part'),
        name: 'Bệ thép khung di động',
        shape: 'box',
        materialId: 'steel',
        colorOverride: '#1e2430',
        dimensions: [r1(opts.width + 6), 10, r1(opts.depth + 6)],
        position: [0, 11.1, 0],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'shell',
        visible: true,
      },
    ];
    return {
      parts,
      topY: 16.1,
      supportNote: 'Bệ thép hộp gắn 4 bánh xe sân khấu có khóa chống trượt.',
    };
  }

  const lx = r1(opts.width / 2 - 5);
  const lz = r1(opts.depth / 2 - 5);
  const parts: PropPart[] = ([-1, 1] as const).flatMap((sx) =>
    ([-1, 1] as const).map((sz) => ({
      id: uid('part'),
      name: `Chân ${sx < 0 ? 'trái' : 'phải'} ${sz > 0 ? 'trước' : 'sau'}`,
      shape: 'cylinder' as const,
      materialId: opts.trimMaterial,
      dimensions: [5, 45, 5] as [number, number, number],
      position: [r1(sx * lx), 22.5, r1(sz * lz)] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      pivot: 'center' as const,
      role: 'shell' as const,
      visible: true,
    }))
  );
  return {
    parts,
    topY: 45.0,
    supportNote: '4 chân trụ cao 45 cm tạo gầm thoáng dưới sân khấu.',
  };
}

/**
 * Universal zero-collision overhead velvet curtain rig composable onto ANY archetype.
 * Computes exact prop bounds so the curtain hangs clear above at rest and drops strictly
 * in front of closed doors/frames without ever clipping the prop or stage floor.
 */
function attachOverheadCurtainRig(
  parts: PropPart[],
  motionSteps: MotionStep[],
  trimMaterial: MaterialId,
  notes: string[]
): void {
  const summary = calculateProjectSummary(parts);
  const propW = summary.bounds.size[0];
  const propMaxY = summary.bounds.max[1];
  const propMaxZ = summary.bounds.max[2];

  const curtainW = r1(propW + 18);
  const curtainH = r1(Math.min(180, Math.max(96, propMaxY - 12)));
  const curtainZ = r1(propMaxZ + 12);
  const restBottomY = r1(propMaxY + 12);
  const restCenterY = r1(restBottomY + curtainH / 2);
  const barCenterY = r1(restBottomY + curtainH + 2.5);
  const dropDist = r1(-(restBottomY - 12)); // stops 12 cm above stage floor!

  const barId = uid('part');
  const curtainId = uid('part');

  parts.push(
    {
      id: barId,
      name: 'Thanh treo rèm nhôm trên cao',
      shape: 'box',
      materialId: trimMaterial,
      dimensions: [r1(curtainW + 6), 4, 4],
      position: [0, barCenterY, curtainZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: curtainId,
      name: 'Rèm nhung che sân khấu',
      shape: 'curtain',
      materialId: 'velvet_curtain',
      dimensions: [curtainW, curtainH, 4],
      position: [0, restCenterY, curtainZ],
      rotation: [0, 0, 0],
      pivot: 'top',
      role: 'moving',
      visible: true,
    }
  );

  const lastEnd = motionSteps.reduce((acc, st) => Math.max(acc, st.startTime + st.duration), 0);
  const tDrop = r1(lastEnd + 0.3);
  motionSteps.push(
    {
      id: uid('step'),
      name: 'Thả rèm nhung phủ kín mặt trước',
      partIds: [barId, curtainId],
      actionType: 'translate',
      deltaPosition: [0, dropDist, 0],
      startTime: tDrop,
      duration: 0.7,
      easing: 'snap',
    },
    {
      id: uid('step'),
      name: 'Kéo rèm nhung lên kết màn',
      partIds: [barId, curtainId],
      actionType: 'translate',
      deltaPosition: [0, -dropDist, 0],
      startTime: r1(tDrop + 1.2),
      duration: 0.65,
      easing: 'snap',
    }
  );

  notes.push(
    `Gắn thêm giàn rèm nhung thả nhanh phía trước (cách mặt trước 12 cm, dừng cách sàn 12 cm).`
  );
}

// =========================================================================
// 8 PARAMETRIC ZERO-CLIPPING ILLUSION COMPILERS
// =========================================================================

function buildSawingHorizontal(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(158 * s + 8);
  const compH = Math.ceil(30 * s + 3);
  const compD = Math.ceil(42 * s + 4);

  const baseW = compW + 18;
  const baseD = compD + 22;
  const baseFloorT = 2;
  const baseDeckT = 2.4;
  const innerH = compH + 4;
  const baseFloorY = 50.1;
  const baseWallBottom = baseFloorY + baseFloorT + 0.1;
  const baseWallCenterY = baseWallBottom + innerH / 2;
  const deckCenterY = baseWallBottom + innerH + 0.1 + baseDeckT / 2;
  const deckTopY = baseWallBottom + innerH + 0.1 + baseDeckT;

  const legX = baseW / 2 - 10;
  const legZ = baseD / 2 - 10;

  const slotHalf = 2.3;
  const boxH = 52;
  const boxD = Math.max(54, compD + 6);
  const boxW = Math.floor((baseW - 14) / 2);
  const boxT = 2.4;
  const yBoxBase = deckTopY + 0.2;
  const yBoxMid = yBoxBase + boxH / 2;
  const leftCx = -slotHalf - boxW / 2;
  const rightCx = slotHalf + boxW / 2;

  const leftIds: string[] = [];
  const rightIds: string[] = [];
  const mkLeft = (part: Omit<PropPart, 'id'>): PropPart => {
    const id = uid('part');
    leftIds.push(id);
    return { ...part, id };
  };
  const mkRight = (part: Omit<PropPart, 'id'>): PropPart => {
    const id = uid('part');
    rightIds.push(id);
    return { ...part, id };
  };

  const bladeId = uid('part');
  const bladeH = boxH - 2;
  const bladeStartCenterY = yBoxBase + boxH + 6 + bladeH / 2;
  const bladeDrop = -(boxH + 5.5);
  const halfSlide = r1(spec.slideDistanceCm / 2);

  const parts: PropPart[] = [
    ...([-1, 1] as const).flatMap((sx) =>
      ([-1, 1] as const).map((sz) => ({
        id: uid('part'),
        name: `Chân bàn ${sx < 0 ? 'trái' : 'phải'} ${sz > 0 ? 'trước' : 'sau'}`,
        shape: 'cylinder' as const,
        materialId: spec.trimMaterial,
        dimensions: [6, 50, 6] as [number, number, number],
        position: [r1(sx * legX), 25, r1(sz * legZ)] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        pivot: 'center' as const,
        role: 'shell' as const,
        visible: true,
      }))
    ),
    {
      id: uid('part'),
      name: 'Đáy bệ bàn rỗng',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [baseW, baseFloorT, baseD],
      position: [0, r1(baseFloorY + baseFloorT / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành trái bệ bàn',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [3, innerH, baseD],
      position: [r1(-(baseW / 2 - 1.5)), r1(baseWallCenterY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành phải bệ bàn',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [3, innerH, baseD],
      position: [r1(baseW / 2 - 1.5), r1(baseWallCenterY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành trước bệ bàn',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(baseW - 6.2), innerH, 3],
      position: [0, r1(baseWallCenterY), r1(baseD / 2 - 1.5)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành sau bệ bàn',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(baseW - 6.2), innerH, 3],
      position: [0, r1(baseWallCenterY), r1(-(baseD / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Mặt bàn đỡ 2 khoang',
      shape: 'box',
      materialId: spec.trimMaterial,
      colorOverride: '#334155',
      dimensions: [baseW, baseDeckT, baseD],
      position: [0, r1(deckCenterY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    mkLeft({
      name: 'Đáy hộp trái (Đầu)',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxW, boxT, boxD],
      position: [r1(leftCx), r1(yBoxBase + boxT / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkLeft({
      name: 'Nóc hộp trái (Đầu)',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxW, boxT, boxD],
      position: [r1(leftCx), r1(yBoxBase + boxH - boxT / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkLeft({
      name: 'Vách ngoài hộp trái',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxT, r1(boxH - boxT * 2 - 0.2), boxD],
      position: [r1(leftCx - boxW / 2 + boxT / 2), r1(yBoxMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkLeft({
      name: 'Vách sau hộp trái',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: '#17191f',
      dimensions: [r1(boxW - boxT - 0.2), r1(boxH - boxT * 2 - 0.2), boxT],
      position: [r1(leftCx + boxT / 2 + 0.1), r1(yBoxMid), r1(-(boxD / 2 - boxT / 2))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkLeft({
      name: 'Mặt trước hộp trái',
      shape: 'box',
      materialId: spec.doorStyle === 'acrylic_window' ? 'acrylic' : spec.primaryMaterial,
      colorOverride: spec.doorStyle === 'acrylic_window' ? '#bae6fd' : spec.colorOverride,
      dimensions: [r1(boxW - boxT - 0.2), r1(boxH - boxT * 2 - 0.2), boxT],
      position: [r1(leftCx + boxT / 2 + 0.1), r1(yBoxMid), r1(boxD / 2 - boxT / 2)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkRight({
      name: 'Đáy hộp phải (Chân)',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxW, boxT, boxD],
      position: [r1(rightCx), r1(yBoxBase + boxT / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkRight({
      name: 'Nóc hộp phải (Chân)',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxW, boxT, boxD],
      position: [r1(rightCx), r1(yBoxBase + boxH - boxT / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkRight({
      name: 'Vách ngoài hộp phải',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxT, r1(boxH - boxT * 2 - 0.2), boxD],
      position: [r1(rightCx + boxW / 2 - boxT / 2), r1(yBoxMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkRight({
      name: 'Vách sau hộp phải',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: '#17191f',
      dimensions: [r1(boxW - boxT - 0.2), r1(boxH - boxT * 2 - 0.2), boxT],
      position: [r1(rightCx - boxT / 2 - 0.1), r1(yBoxMid), r1(-(boxD / 2 - boxT / 2))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    mkRight({
      name: 'Mặt trước hộp phải',
      shape: 'box',
      materialId: spec.doorStyle === 'acrylic_window' ? 'acrylic' : spec.primaryMaterial,
      colorOverride: spec.doorStyle === 'acrylic_window' ? '#bae6fd' : spec.colorOverride,
      dimensions: [r1(boxW - boxT - 0.2), r1(boxH - boxT * 2 - 0.2), boxT],
      position: [r1(rightCx - boxT / 2 - 0.1), r1(yBoxMid), r1(boxD / 2 - boxT / 2)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    }),
    {
      id: bladeId,
      name: 'Lưỡi dao thép cắt đôi',
      shape: 'box',
      materialId: 'steel',
      dimensions: [1.6, bladeH, boxD + 8],
      position: [0, r1(bladeStartCenterY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Ngăn giấu người nằm (Trong đế bàn)',
      dimensions: [compW, compH, compD],
      position: [0, r1(baseWallBottom + 1.5 + compH / 2), 0],
      rotation: [0, 0, 0],
      pose: 'lying',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    },
  ];

  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: 'Hạ lưỡi dao thép vào khe giữa',
      partIds: [bladeId],
      actionType: 'translate',
      deltaPosition: [0, bladeDrop, 0],
      startTime: 0.0,
      duration: 1.1,
      easing: 'snap',
    },
    {
      id: uid('step'),
      name: 'Tách khoang trái sang trái',
      partIds: leftIds,
      actionType: 'translate',
      deltaPosition: [-halfSlide, 0, 0],
      startTime: 1.4,
      duration: 1.4,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Tách khoang phải sang phải',
      partIds: rightIds,
      actionType: 'translate',
      deltaPosition: [halfSlide, 0, 0],
      startTime: 1.4,
      duration: 1.4,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Khép lại khoang trái',
      partIds: leftIds,
      actionType: 'translate',
      deltaPosition: [halfSlide, 0, 0],
      startTime: 3.3,
      duration: 1.2,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Khép lại khoang phải',
      partIds: rightIds,
      actionType: 'translate',
      deltaPosition: [-halfSlide, 0, 0],
      startTime: 3.3,
      duration: 1.2,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Rút lưỡi dao thép lên',
      partIds: [bladeId],
      actionType: 'translate',
      deltaPosition: [0, -bladeDrop, 0],
      startTime: 4.8,
      duration: 1.0,
      easing: 'snap',
    },
  ];

  const notes = [
    `Đế bàn rỗng Black Art kích thước lòng ${compW}×${compH}×${compD} cm chứa gọn diễn viên nằm ${spec.performerHeightCm} cm.`,
    `Hai khoang trên tách khe dao thật 4.6 cm; lưỡi dao thép 1.6 cm dừng cách mặt bàn 1.5 cm.`,
    `Hai khoang tách đối xứng ±${halfSlide} cm hoàn toàn không va chạm.`,
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Bàn cắt đôi người nằm ngang thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes,
  };
}

function buildSwordBox(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(50 * s + 6);
  const compH = Math.ceil(56 * s + 6);
  const compD = Math.ceil(38 * s + 6);

  const floorT = 3;
  const wallT = 3;
  const innerW = compW + 24;
  const innerD = compD + 22;
  const outerW = innerW + wallT * 2;
  const outerD = innerD + wallT * 2;

  const baseSupport = buildBaseSupport({
    baseStyle: spec.baseStyle,
    width: outerW,
    depth: outerD,
    trimMaterial: spec.trimMaterial,
  });

  const yFloorTop = baseSupport.topY + 0.1 + floorT;
  const yWallBottom = yFloorTop + 0.1;
  const compBottomY = yWallBottom + 1.4;
  const compTopY = compBottomY + compH;
  const compCx = innerW / 2 - compW / 2 - 2;
  const compCz = -(innerD / 2 - compD / 2 - 2);

  const slotH = 3.6;
  const slot1Y = compTopY + 8;
  const slot2Y = compTopY + 20;
  const innerTopY = slot2Y + 12;

  const band0H = slot1Y - slotH / 2 - yWallBottom;
  const band1H = slot2Y - slotH / 2 - (slot1Y + slotH / 2);
  const band2H = innerTopY - (slot2Y + slotH / 2);
  const innerH = innerTopY - yWallBottom;

  const makeSlottedSide = (side: -1 | 1): PropPart[] => {
    const xPos = r1(side * (innerW / 2 + wallT / 2));
    const sideLabel = side < 0 ? 'trái' : 'phải';
    return [
      {
        id: uid('part'),
        name: `Vách ${sideLabel} tầng dưới`,
        shape: 'box',
        materialId: spec.primaryMaterial,
        colorOverride: spec.colorOverride,
        dimensions: [wallT, r1(band0H), outerD],
        position: [xPos, r1(yWallBottom + band0H / 2), 0],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'shell',
        visible: true,
      },
      {
        id: uid('part'),
        name: `Vách ${sideLabel} thanh giữa khe kiếm`,
        shape: 'box',
        materialId: spec.primaryMaterial,
        colorOverride: spec.colorOverride,
        dimensions: [wallT, r1(band1H), outerD],
        position: [xPos, r1(slot1Y + slotH / 2 + band1H / 2), 0],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'shell',
        visible: true,
      },
      {
        id: uid('part'),
        name: `Vách ${sideLabel} thanh trên`,
        shape: 'box',
        materialId: spec.primaryMaterial,
        colorOverride: spec.colorOverride,
        dimensions: [wallT, r1(band2H), outerD],
        position: [xPos, r1(slot2Y + slotH / 2 + band2H / 2), 0],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'shell',
        visible: true,
      },
    ];
  };

  const doorAssembly = buildDoorAssembly({
    doorStyle: spec.doorStyle,
    width: r1(outerW - 10),
    height: r1(innerH - 8),
    centerY: r1(yWallBottom + innerH / 2),
    centerZ: r1(innerD / 2 + wallT + 4.4),
    materialId: spec.primaryMaterial,
    colorOverride: spec.colorOverride,
    labelPrefix: 'Cửa trước hộp kiếm',
  });

  const parts: PropPart[] = [
    ...baseSupport.parts,
    {
      id: uid('part'),
      name: 'Đáy hộp đâm kiếm',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [outerW, floorT, outerD],
      position: [0, r1(baseSupport.topY + 0.1 + floorT / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    ...makeSlottedSide(-1),
    ...makeSlottedSide(1),
    {
      id: uid('part'),
      name: 'Vách sau hộp',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(innerW - 0.2), r1(innerH), wallT],
      position: [0, r1(yWallBottom + innerH / 2), r1(-(innerD / 2 + wallT / 2))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Khung mặt trước nhôm',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [outerW, r1(innerH + 0.2), 3],
      position: [0, r1(yWallBottom + innerH / 2), r1(innerD / 2 + wallT + 1.6)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
      frameThickness: 4,
    },
    ...doorAssembly.parts,
    {
      id: uid('part'),
      name: 'Nắp hộp đâm kiếm',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [outerW, 3.6, outerD],
      position: [0, r1(innerTopY + 0.2 + 1.8), 0],
      rotation: [0, 0, 0],
      pivot: 'back',
      role: 'moving',
      visible: true,
    },
  ];

  const swordLen = outerW + 18;
  const maxZ = Math.max(8, innerD / 2 - 10);
  const zOffsets = [-maxZ * 0.7, 0, maxZ * 0.7];
  const motionSteps: MotionStep[] = [];

  for (let i = 0; i < spec.bladeCount; i++) {
    const tierY = i % 2 === 0 ? slot1Y : slot2Y;
    const zPos = zOffsets[Math.floor(i / 2) % zOffsets.length];
    const fromLeft = i % 2 === 0;
    const id = uid('part');

    const startX = fromLeft
      ? -(outerW / 2 + swordLen / 2 + 4)
      : outerW / 2 + swordLen / 2 + 4;
    const plungeX = fromLeft ? swordLen - 6 : -(swordLen - 6);

    parts.push({
      id,
      name: `Thanh kiếm thép #${i + 1}`,
      shape: 'box',
      materialId: 'steel',
      dimensions: [swordLen, 1.5, 4.2],
      position: [r1(startX), r1(tierY), r1(zPos)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    });

    const tStart = r1(i * 0.45);
    motionSteps.push({
      id: uid('step'),
      name: `Đâm kiếm thép #${i + 1} qua khe`,
      partIds: [id],
      actionType: 'translate',
      deltaPosition: [r1(plungeX), 0, 0],
      startTime: tStart,
      duration: 0.7,
      easing: 'snap',
    });
    motionSteps.push({
      id: uid('step'),
      name: `Rút kiếm thép #${i + 1}`,
      partIds: [id],
      actionType: 'translate',
      deltaPosition: [r1(-plungeX), 0, 0],
      startTime: r1(spec.bladeCount * 0.45 + 1.2 + i * 0.25),
      duration: 0.6,
      easing: 'snap',
    });
  }

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Vùng an toàn người ngồi (Dưới khe kiếm)',
      dimensions: [compW, compH, compD],
      position: [r1(compCx), r1(compBottomY + compH / 2), r1(compCz)],
      rotation: [0, 0, 0],
      pose: 'crouched',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    },
  ];

  const notes = [
    `Xẻ 2 tầng khe kiếm thật rộng 3.6 cm xuyên vách trái/phải, nằm cao hơn đỉnh đầu diễn viên 6.2 cm.`,
    baseSupport.supportNote,
    `Đồng bộ ${spec.bladeCount} thanh kiếm thép có tay cầm, đâm/rút tuần tự 0 va chạm.`,
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Hộp đâm ${spec.bladeCount} kiếm thép thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes,
  };
}

function buildZigZagParametric(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(34 * s + 3);
  const compH = Math.ceil(164 * s + 6);
  const compD = Math.ceil(26 * s + 3);

  const tierTotalH = compH + 6.4;
  const botH = Math.round(tierTotalH * 0.33);
  const midH = Math.round(tierTotalH * 0.33);
  const topH = r1(tierTotalH - botH - midH - 6.4);
  const midWallH = r1(midH - 5.0);

  const yBaseTop = 18.1;
  const yBotStart = yBaseTop + 0.1;
  const yBotMid = yBotStart + botH / 2;
  const yBlade1 = yBotStart + botH + 1.6;
  const yMidStart = yBotStart + botH + 3.2;
  const yMidMid = yMidStart + midH / 2;
  const yBlade2 = yMidStart + midH + 1.6;
  const yTopStart = yMidStart + midH + 3.2;
  const yTopMid = yTopStart + topH / 2;
  const yRoofCenter = yTopStart + topH + 2.1;

  const rearChamberW = compW + 6;
  const rearChamberD = compD + 5;
  const rearLeftEdge = -40;
  const rearCenterX = rearLeftEdge + rearChamberW / 2;
  const rearFrontZ = -31.5;
  const rearBackZ = rearFrontZ - rearChamberD;
  const rearCenterZ = rearFrontZ - rearChamberD / 2;
  const rearH = r1(yTopStart + topH - yBotStart);

  const baseDepth = rearChamberD + 68;
  const baseCenterZ = r1(34 - baseDepth / 2);

  const doorMidId = uid('part');
  const doorTopId = uid('part');
  const blade1Id = uid('part');
  const blade2Id = uid('part');
  const midLeftId = uid('part');
  const midRightId = uid('part');
  const midBackId = uid('part');
  const midBotId = uid('part');
  const midTopId = uid('part');

  const doorMat: MaterialId = spec.doorStyle === 'acrylic_window' ? 'acrylic' : spec.primaryMaterial;
  const doorCol = spec.doorStyle === 'acrylic_window' ? '#bae6fd' : spec.colorOverride;

  const parts: PropPart[] = [
    {
      id: uid('part'),
      name: 'Bệ thép có bánh xe',
      shape: 'box',
      materialId: 'steel',
      colorOverride: '#1e2430',
      dimensions: [86, 12, r1(baseDepth)],
      position: [0, 12.1, baseCenterZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    ...([-34, 34] as const).flatMap((x) =>
      ([25, r1(rearBackZ + 8)] as const).map((z) => ({
        id: uid('part'),
        name: `Bánh xe (${x < 0 ? 'trái' : 'phải'})`,
        shape: 'cylinder' as const,
        materialId: spec.trimMaterial,
        colorOverride: '#334155',
        dimensions: [10, 6, 10] as [number, number, number],
        position: [x, 3, z] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        pivot: 'center' as const,
        role: 'decor' as const,
        visible: true,
      }))
    ),
    {
      id: uid('part'),
      name: 'Vách trái khoang dưới',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, botH, 62],
      position: [-38.5, r1(yBotMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải khoang dưới',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, botH, 62],
      position: [38.5, r1(yBotMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách sau khoang dưới',
      shape: 'box',
      materialId: 'plywood',
      colorOverride: '#17191f',
      dimensions: [73.8, botH, 3],
      position: [0, r1(yBotMid), -29.5],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Khung nhôm trước dưới',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [80, botH, 2.8],
      position: [0, r1(yBotMid), 32.5],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
      frameThickness: 3.5,
    },
    {
      id: uid('part'),
      name: 'Cửa trước khoang dưới',
      shape: 'box',
      materialId: doorMat,
      colorOverride: doorCol,
      dimensions: [72, r1(botH - 8), 2.2],
      position: [0, r1(yBotMid), 35.1],
      rotation: [0, 0, 0],
      pivot: 'left',
      role: 'shell',
      visible: true,
    },
    {
      id: blade1Id,
      name: 'Lưỡi dao thép dưới',
      shape: 'box',
      materialId: 'steel',
      dimensions: [84, 1.6, 62],
      position: [-36, r1(yBlade1), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: midBotId,
      name: 'Đáy trượt khoang giữa',
      shape: 'box',
      materialId: spec.trimMaterial,
      dimensions: [80, 2.4, 62],
      position: [0, r1(yMidStart + 1.2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: midLeftId,
      name: 'Vách trái khoang giữa',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, midWallH, 62],
      position: [-38.5, r1(yMidMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: midRightId,
      name: 'Vách phải khoang giữa',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, midWallH, 62],
      position: [38.5, r1(yMidMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: midBackId,
      name: 'Vách sau khoang giữa',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [73.8, midWallH, 3],
      position: [0, r1(yMidMid), -29.5],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: midTopId,
      name: 'Nóc trượt khoang giữa',
      shape: 'box',
      materialId: spec.trimMaterial,
      dimensions: [80, 2.4, 62],
      position: [0, r1(yMidStart + midH - 1.2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: doorMidId,
      name: 'Cửa trước khoang giữa',
      shape: 'box',
      materialId: doorMat,
      colorOverride: doorCol,
      dimensions: [72, r1(midH - 6), 2.2],
      position: [0, r1(yMidMid), 32.3],
      rotation: [0, -52, 0],
      pivot: 'left',
      role: 'moving',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trái khoang giấu lưng',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [2, rearH, rearChamberD],
      position: [r1(rearLeftEdge + 1), r1(yBotStart + rearH / 2), r1(rearCenterZ)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải khoang giấu lưng',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [2, rearH, rearChamberD],
      position: [r1(rearLeftEdge + rearChamberW - 1), r1(yBotStart + rearH / 2), r1(rearCenterZ)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách hậu khoang giấu lưng',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(rearChamberW - 4.2), rearH, 2],
      position: [r1(rearCenterX), r1(yBotStart + rearH / 2), r1(rearBackZ + 1)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Đáy khoang giấu lưng',
      shape: 'box',
      materialId: 'eva_foam',
      dimensions: [r1(rearChamberW - 4.2), 2, r1(rearChamberD - 2.2)],
      position: [r1(rearCenterX), r1(yBotStart + 1), r1(rearCenterZ + 1)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Nóc khoang giấu lưng',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [rearChamberW, 2, r1(rearChamberD - 1.2)],
      position: [r1(rearCenterX), r1(yTopStart + topH + 1.1), r1(rearCenterZ - 0.6)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: blade2Id,
      name: 'Lưỡi dao thép trên',
      shape: 'box',
      materialId: 'steel',
      dimensions: [84, 1.6, 62],
      position: [-36, r1(yBlade2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trái khoang trên',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, topH, 62],
      position: [-38.5, r1(yTopMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải khoang trên',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, topH, 62],
      position: [38.5, r1(yTopMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách sau khoang trên',
      shape: 'box',
      materialId: 'plywood',
      colorOverride: '#17191f',
      dimensions: [73.8, topH, 3],
      position: [0, r1(yTopMid), -29.5],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Khung nhôm trước trên',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [80, topH, 2.8],
      position: [0, r1(yTopMid), 32.5],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
      frameThickness: 3.5,
    },
    {
      id: doorTopId,
      name: 'Cửa trước khoang trên',
      shape: 'box',
      materialId: doorMat,
      colorOverride: doorCol,
      dimensions: [72, r1(topH - 8), 2.2],
      position: [0, r1(yTopMid), 35.1],
      rotation: [0, -32, 0],
      pivot: 'left',
      role: 'moving',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Nóc tủ khoang trên',
      shape: 'box',
      materialId: spec.trimMaterial,
      colorOverride: '#cbd5e1',
      dimensions: [84, 4, 65],
      position: [0, r1(yRoofCenter), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Ngăn giấu trợ lý (Khoang lưng)',
      dimensions: [compW, compH, compD],
      position: [r1(rearCenterX), r1(yBotStart + 2.6 + compH / 2), r1(rearCenterZ + 0.5)],
      rotation: [0, 0, 0],
      pose: 'zig_zag_lean',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    },
  ];

  const slide = spec.slideDistanceCm;
  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: 'Đóng cửa khoang giữa',
      partIds: [doorMidId],
      actionType: 'rotate',
      deltaRotation: [0, 52, 0],
      startTime: 0.0,
      duration: 0.9,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Đóng cửa khoang trên',
      partIds: [doorTopId],
      actionType: 'rotate',
      deltaRotation: [0, 32, 0],
      startTime: 0.2,
      duration: 0.8,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Đẩy 2 lưỡi dao thép cắt ngang',
      partIds: [blade1Id, blade2Id],
      actionType: 'translate',
      deltaPosition: [36, 0, 0],
      startTime: 1.1,
      duration: 1.1,
      easing: 'snap',
    },
    {
      id: uid('step'),
      name: `Trượt khoang giữa sang phải ${slide} cm`,
      partIds: [midLeftId, midRightId, midBackId, midBotId, midTopId, doorMidId],
      actionType: 'translate',
      deltaPosition: [slide, 0, 0],
      startTime: 2.5,
      duration: 1.5,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Mở cửa khoang giữa kiểm tra',
      partIds: [doorMidId],
      actionType: 'rotate',
      deltaRotation: [0, -100, 0],
      startTime: 4.3,
      duration: 0.9,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Đóng cửa khoang giữa',
      partIds: [doorMidId],
      actionType: 'rotate',
      deltaRotation: [0, 100, 0],
      startTime: 5.5,
      duration: 0.7,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Trượt khoang giữa về tâm',
      partIds: [midLeftId, midRightId, midBackId, midBotId, midTopId, doorMidId],
      actionType: 'translate',
      deltaPosition: [-slide, 0, 0],
      startTime: 6.3,
      duration: 1.1,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Rút 2 lưỡi dao thép',
      partIds: [blade1Id, blade2Id],
      actionType: 'translate',
      deltaPosition: [-36, 0, 0],
      startTime: 7.5,
      duration: 0.8,
      easing: 'snap',
    },
  ];

  const notes = [
    `Khoang rỗng 5 vách Black Art phía sau (${compW}×${compH}×${compD} cm) khớp chuẩn người ${spec.performerHeightCm} cm.`,
    `Hai khe dao tách biệt 3.2 cm, lưỡi dao thép có tay cầm không bao giờ chạm vào khoang giấu trợ lý.`,
    `Khoang giữa trượt lệch tâm đúng ${slide} cm rồi quay về tâm mượt mà.`,
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Tủ Zig-Zag 3 tầng thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes,
  };
}

function buildMirrorBoxParametric(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(50 * s + 4);
  const compH = Math.ceil(56 * s + 14);
  const compD = Math.ceil(38 * s + 3);

  const mirrorGap = 3.2;
  const compOffset = r1(-(compD / 2 + mirrorGap) / Math.SQRT2);
  const compMaxReach = Math.abs(compOffset) + (compW / 2 + compD / 2) / Math.SQRT2;
  const innerHalf = Math.ceil(compMaxReach + 2.5);
  const boxSize = Math.max(106, innerHalf * 2 + 6);
  const wallH = Math.max(92, compH + 18);
  const mirrorW = Math.floor((innerHalf - 2.2) * 2 * Math.SQRT2 - 2);

  const baseSupport = buildBaseSupport({
    baseStyle: spec.baseStyle,
    width: boxSize,
    depth: boxSize,
    trimMaterial: spec.trimMaterial,
  });

  const topLidId = uid('part');
  const mirrorId = uid('part');
  const liftPadId = uid('part');

  const yFloorBottom = baseSupport.topY + 0.1;
  const yFloorTop = yFloorBottom + 4;
  const yWallMid = yFloorTop + 0.1 + wallH / 2;
  const yLidCenter = yFloorTop + 0.1 + wallH + 2.2;

  const doorAssembly = buildDoorAssembly({
    doorStyle: spec.doorStyle,
    width: r1(boxSize - 10),
    height: r1(wallH - 4),
    centerY: r1(yWallMid),
    centerZ: r1(boxSize / 2 + 4.4),
    materialId: spec.primaryMaterial,
    colorOverride: spec.colorOverride,
    labelPrefix: 'Cửa trước trưng bày',
  });

  const parts: PropPart[] = [
    ...baseSupport.parts,
    {
      id: uid('part'),
      name: 'Đáy hộp Black Art',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [boxSize, 4, boxSize],
      position: [0, r1(yFloorBottom + 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trái hộp',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: '#1e2430',
      dimensions: [3, wallH, boxSize],
      position: [r1(-(boxSize / 2 - 1.5)), r1(yWallMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải hộp',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: '#1e2430',
      dimensions: [3, wallH, boxSize],
      position: [r1(boxSize / 2 - 1.5), r1(yWallMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách sau Black Art',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(boxSize - 6.2), wallH, 3],
      position: [0, r1(yWallMid), r1(-(boxSize / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Khung mặt trước nhôm',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [boxSize, r1(wallH + 4), 3],
      position: [0, r1(yWallMid - 2), r1(boxSize / 2 + 1.6)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
      frameThickness: 4.5,
    },
    ...doorAssembly.parts,
    {
      id: topLidId,
      name: 'Nắp mở trên hộp',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxSize, 4, boxSize],
      position: [0, r1(yLidCenter), 0],
      rotation: [0, 0, 0],
      pivot: 'back',
      role: 'moving',
      visible: true,
    },
    {
      id: mirrorId,
      name: 'Tấm gương quang học 45°',
      shape: 'mirror_panel',
      materialId: 'mirror',
      dimensions: [mirrorW, r1(wallH - 4), 1.2],
      position: [0, r1(yWallMid), 0],
      rotation: [0, 45, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: liftPadId,
      name: 'Bệ nâng trợ lý (Sau gương)',
      shape: 'box',
      materialId: 'eva_foam',
      colorOverride: '#334155',
      dimensions: [r1(compW - 2), 2.4, r1(compD - 2)],
      position: [compOffset, r1(yFloorTop + 1.5), compOffset],
      rotation: [0, 45, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
  ];

  const liftH = clamp(spec.liftHeightCm, 50, 90);
  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Ngăn giấu người sau gương 45°',
      dimensions: [compW, compH, compD],
      position: [compOffset, r1(yFloorTop + 3.1 + compH / 2), compOffset],
      rotation: [0, 45, 0],
      pose: 'crouched',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
      linkedPartId: liftPadId,
    },
  ];

  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: 'Mở cửa trái cho khán giả xem hộp rỗng',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -108, 0],
      startTime: 0.0,
      duration: 1.1,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Mở cửa phải đồng bộ',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 108, 0] as [number, number, number],
            startTime: 0.0,
            duration: 1.1,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Đóng cửa trái',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 108, 0],
      startTime: 1.7,
      duration: 1.0,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Đóng cửa phải',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, -108, 0] as [number, number, number],
            startTime: 1.7,
            duration: 1.0,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Mở nắp trên hộp',
      partIds: [topLidId],
      actionType: 'rotate',
      deltaRotation: [-105, 0, 0],
      startTime: 2.9,
      duration: 1.0,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: `Nâng trợ lý xuất hiện lên ${liftH} cm`,
      partIds: [liftPadId],
      actionType: 'translate',
      deltaPosition: [0, liftH, 0],
      startTime: 4.1,
      duration: 1.4,
      easing: 'easeInOut',
    },
  ];

  const notes = [
    `Hộp tự mở rộng lên ${boxSize}×${wallH}×${boxSize} cm với gương chéo 45° không chạm vách.`,
    baseSupport.supportNote,
    `Ngăn ngồi co (${compW}×${compH}×${compD} cm) gắn bệ nâng, nâng thẳng đứng +${liftH} cm khi mở nắp.`,
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Hộp gương 45° (${boxSize}×${wallH}×${boxSize} cm) thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes,
  };
}

function buildSubTrunkParametric(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.max(86, Math.ceil(50 * s + 16));
  const compH = Math.ceil(56 * s + 4);
  const compD = Math.max(52, Math.ceil(38 * s + 8));

  const trunkW = compW + 24;
  const trunkD = compD + 14;
  const trunkH = compH + 10;
  const plinthW = trunkW + 34;
  const plinthD = trunkD + 30;
  const yWallBottom = 10.1;
  const yWallMid = yWallBottom + trunkH / 2;

  const lidId = uid('part');
  const secretPanelId = uid('part');
  const curtainFrontId = uid('part');
  const curtainBarId = uid('part');

  const curtainH = trunkH + 62;
  const curtainZ = r1(trunkD / 2 + 8);
  const curtainRestCenterY = r1(10.1 + trunkH + 22 + curtainH / 2);
  const curtainBarY = r1(curtainRestCenterY + curtainH / 2 + 2.5);
  const curtainDrop = -(trunkH + 20);

  const parts: PropPart[] = [
    {
      id: uid('part'),
      name: 'Bệ gỗ sân khấu',
      shape: 'box',
      materialId: 'plywood',
      colorOverride: '#1e2430',
      dimensions: [plinthW, 10, plinthD],
      position: [0, 5, 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Mặt trước hòm',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [r1(trunkW - 6.2), trunkH, 3],
      position: [0, r1(yWallMid), r1(trunkD / 2 - 1.5)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trái hòm',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, trunkH, trunkD],
      position: [r1(-(trunkW / 2 - 1.5)), r1(yWallMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải hòm',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, trunkH, trunkD],
      position: [r1(trunkW / 2 - 1.5), r1(yWallMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Đáy lót xốp EVA',
      shape: 'box',
      materialId: 'eva_foam',
      dimensions: [r1(trunkW - 6.4), 4, r1(trunkD - 6.4)],
      position: [0, 12.1, 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Khung viền nhôm trước',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [trunkW, trunkH, 2.8],
      position: [0, r1(yWallMid), r1(trunkD / 2 + 1.5)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
      frameThickness: 4.5,
    },
    {
      id: uid('part'),
      name: 'Khung viền nhôm sau',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [trunkW, trunkH, 2.8],
      position: [0, r1(yWallMid), r1(-(trunkD / 2 + 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
      frameThickness: 4.5,
    },
    {
      id: secretPanelId,
      name: 'Cửa thoát hiểm bí mật (Sau)',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(trunkW - 32), r1(trunkH - 14), 2.2],
      position: [0, r1(yWallMid), r1(-(trunkD / 2 + 4.2))],
      rotation: [0, 0, 0],
      pivot: 'bottom',
      role: 'secret',
      visible: true,
    },
    {
      id: lidId,
      name: 'Nắp hòm bản lề sau',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: '#451a1a',
      dimensions: [r1(trunkW + 2), 6, r1(trunkD + 2)],
      position: [0, r1(yWallBottom + trunkH + 3.2), 0],
      rotation: [-36, 0, 0],
      pivot: 'back',
      role: 'moving',
      visible: true,
    },
    {
      id: curtainBarId,
      name: 'Thanh nâng rèm nhôm',
      shape: 'box',
      materialId: spec.trimMaterial,
      dimensions: [r1(trunkW + 22), 4, 4],
      position: [0, curtainBarY, curtainZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: curtainFrontId,
      name: 'Rèm nhung che hoán đổi',
      shape: 'curtain',
      materialId: 'velvet_curtain',
      dimensions: [r1(trunkW + 18), curtainH, 4],
      position: [0, curtainRestCenterY, curtainZ],
      rotation: [0, 0, 0],
      pivot: 'top',
      role: 'moving',
      visible: true,
    },
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Ngăn giấu người trong hòm',
      dimensions: [compW, compH, compD],
      position: [0, r1(14.5 + compH / 2), 0],
      rotation: [0, 0, 0],
      pose: 'crouched',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    },
  ];

  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: 'Đóng nắp hòm',
      partIds: [lidId],
      actionType: 'rotate',
      deltaRotation: [36, 0, 0],
      startTime: 0.0,
      duration: 1.0,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Hạ rèm nhung che kín hòm',
      partIds: [curtainBarId, curtainFrontId],
      actionType: 'translate',
      deltaPosition: [0, r1(curtainDrop), 0],
      startTime: 1.2,
      duration: 0.7,
      easing: 'snap',
    },
    {
      id: uid('step'),
      name: 'Mở cửa bí mật phía sau ra ngoài',
      partIds: [secretPanelId],
      actionType: 'rotate',
      deltaRotation: [-85, 0, 0],
      startTime: 2.1,
      duration: 0.8,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Đóng cửa bí mật',
      partIds: [secretPanelId],
      actionType: 'rotate',
      deltaRotation: [85, 0, 0],
      startTime: 3.3,
      duration: 0.7,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Kéo rèm lên hoàn tất hoán đổi',
      partIds: [curtainBarId, curtainFrontId],
      actionType: 'translate',
      deltaPosition: [0, r1(-curtainDrop), 0],
      startTime: 4.3,
      duration: 0.6,
      easing: 'snap',
    },
  ];

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Hòm hoán đổi Sub Trunk thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes: [
      `Lòng hòm ${compW}×${compH}×${compD} cm đủ rộng cho diễn viên ngồi co ${spec.performerHeightCm} cm.`,
      `Cửa thoát hiểm sau mở hất ra ngoài -85° hoàn toàn không cạ khung nhôm.`,
      `Rèm nhung thả nhanh dừng cách mặt bệ 2 cm phía trước khung.`,
    ],
  };
}

function buildLevitationParametric(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(158 * s + 8);
  const compH = Math.ceil(30 * s + 2);
  const compD = Math.ceil(42 * s + 4);

  const baseW = compW + 18;
  const baseD = compD + 46;
  const baseH = compH + 6;
  const sideWallH = baseH - 2.1;
  const topBoardW = baseW - 12;
  const topBoardD = Math.max(66, compD + 20);
  const topBoardY = baseH + 10;
  const liftH = clamp(spec.liftHeightCm, 50, 95);

  const pistonZ = r1(-(baseD / 2 - 18));
  const compZ = r1(baseD / 2 - compD / 2 - 8);
  const topBoardId = uid('part');
  const topTrimId = uid('part');
  const pistonId = uid('part');

  const collarH = Math.max(18, baseH - 14);
  const pistonTopY = topBoardY - 4.3;
  const pistonH = r1(pistonTopY - (2.1 + collarH + 0.2));

  const parts: PropPart[] = [
    {
      id: uid('part'),
      name: 'Đáy hộp bệ sân khấu',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [baseW, 2, baseD],
      position: [0, 1, 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trái bệ sân khấu',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [3, r1(sideWallH), baseD],
      position: [r1(-(baseW / 2 - 1.5)), r1(2.1 + sideWallH / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải bệ sân khấu',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [3, r1(sideWallH), baseD],
      position: [r1(baseW / 2 - 1.5), r1(2.1 + sideWallH / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trước bệ sân khấu',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(baseW - 6.2), r1(sideWallH), 3],
      position: [0, r1(2.1 + sideWallH / 2), r1(baseD / 2 - 1.5)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách sau bệ sân khấu',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(baseW - 6.2), r1(sideWallH), 3],
      position: [0, r1(2.1 + sideWallH / 2), r1(-(baseD / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Rèm nhung viền chân đế',
      shape: 'curtain',
      materialId: 'velvet_curtain',
      dimensions: [r1(baseW + 2), r1(baseH - 0.2), 3.2],
      position: [0, r1(baseH / 2), r1(baseD / 2 + 1.8)],
      rotation: [0, 0, 0],
      pivot: 'top',
      role: 'decor',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Ống trụ ngoài cố định',
      shape: 'cylinder',
      materialId: 'steel',
      colorOverride: '#334155',
      dimensions: [18, collarH, 18],
      position: [0, r1(2.1 + collarH / 2), pistonZ],
      rotation: [0, 0, 0],
      pivot: 'bottom',
      role: 'secret',
      visible: true,
    },
    {
      id: pistonId,
      name: 'Trục nâng thép thủy lực',
      shape: 'cylinder',
      materialId: 'steel',
      dimensions: [10, pistonH, 10],
      position: [0, r1(2.1 + collarH + 0.2 + pistonH / 2), pistonZ],
      rotation: [0, 0, 0],
      pivot: 'bottom',
      role: 'secret',
      visible: true,
    },
    {
      id: topBoardId,
      name: 'Mặt bàn bay',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [topBoardW, 6, topBoardD],
      position: [0, r1(topBoardY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: topTrimId,
      name: 'Viền nhôm ôm mặt bàn',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [r1(topBoardW + 8), r1(topBoardD + 8), 4],
      position: [0, r1(topBoardY), 0],
      rotation: [90, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
      frameThickness: 3.8,
    },
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Ngăn giấu người trong đế bàn',
      dimensions: [compW, compH, compD],
      position: [0, r1(3.1 + compH / 2), compZ],
      rotation: [0, 0, 0],
      pose: 'lying',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    },
  ];

  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: `Nâng bàn bay lên ${liftH} cm`,
      partIds: [topBoardId, topTrimId, pistonId],
      actionType: 'translate',
      deltaPosition: [0, liftH, 0],
      startTime: 0.0,
      duration: 2.0,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Nghiêng mặt bàn lơ lửng',
      partIds: [topBoardId],
      actionType: 'rotate',
      deltaRotation: [0, 0, 6],
      startTime: 2.2,
      duration: 0.9,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Nghiêng viền nhôm đồng bộ',
      partIds: [topTrimId],
      actionType: 'rotate',
      deltaRotation: [0, 6, 0],
      startTime: 2.2,
      duration: 0.9,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Cân bằng mặt bàn',
      partIds: [topBoardId],
      actionType: 'rotate',
      deltaRotation: [0, 0, -6],
      startTime: 3.3,
      duration: 0.8,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Cân bằng viền nhôm',
      partIds: [topTrimId],
      actionType: 'rotate',
      deltaRotation: [0, -6, 0],
      startTime: 3.3,
      duration: 0.8,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Hạ bàn bay về vị trí gốc',
      partIds: [topBoardId, topTrimId, pistonId],
      actionType: 'translate',
      deltaPosition: [0, -liftH, 0],
      startTime: 4.3,
      duration: 1.8,
      easing: 'easeInOut',
    },
  ];

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Bàn bay thủy lực thiết kế bởi AI KMC nâng cao ${liftH} cm, đế rỗng giấu diễn viên nằm ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes: [
      `Đế rỗng Black Art (${compW}×${compH}×${compD} cm) giấu trọn diễn viên nằm ${spec.performerHeightCm} cm.`,
      `Trụ thủy lực đặt tách phía sau, hoàn toàn không chạm ngăn giấu người.`,
      `Mặt bàn và viền nhôm nâng ${liftH} cm rồi nghiêng đồng bộ ±6° theo chuẩn Euler.`,
    ],
  };
}

/**
 * NEW Archetype 7: Vanishing Cage (Lồng Biến Mất Người)
 * See-through vertical steel/aluminum bar cage mounted above a hollow deceptive plinth
 * concealing a crouched assistant, complete with drop-curtain vanish routine.
 */
function buildVanishingCage(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.max(76, Math.ceil(50 * s + 12));
  const compH = Math.ceil(56 * s + 4);
  const compD = Math.max(52, Math.ceil(38 * s + 8));

  const baseW = compW + 24;
  const baseD = compD + 22;
  const baseFloorT = 2.4;
  const baseDeckT = 2.6;
  const innerBaseH = compH + 5;

  const wheeled = spec.baseStyle === 'wheeled_plinth';
  const baseStartY = wheeled ? 6.1 : 18.1;
  const wallBotY = baseStartY + baseFloorT + 0.1;
  const wallMidY = wallBotY + innerBaseH / 2;
  const deckY = wallBotY + innerBaseH + 0.1 + baseDeckT / 2;
  const deckTopY = wallBotY + innerBaseH + 0.1 + baseDeckT;

  const cageW = baseW - 12;
  const cageD = baseD - 12;
  const cageH = 112;
  const yBarBot = deckTopY + 0.2;
  const yBarMid = yBarBot + cageH / 2;
  const yCrownCenter = yBarBot + cageH + 2.1;

  const barMat: MaterialId = spec.primaryMaterial === 'steel' || spec.primaryMaterial === 'aluminum'
    ? spec.primaryMaterial
    : spec.trimMaterial;
  const barCol = spec.colorOverride || '#b45309';

  // Support casters or short legs under deceptive plinth
  const supportParts: PropPart[] = ([-1, 1] as const).flatMap((sx) =>
    ([-1, 1] as const).map((sz) => ({
      id: uid('part'),
      name: wheeled
        ? `Bánh xe khóa ${sx < 0 ? 'trái' : 'phải'}`
        : `Chân đỡ ${sx < 0 ? 'trái' : 'phải'}`,
      shape: 'cylinder' as const,
      materialId: spec.trimMaterial,
      colorOverride: '#334155',
      dimensions: (wheeled ? [10, 6, 10] : [6, 18, 6]) as [number, number, number],
      position: [
        r1(sx * (baseW / 2 - 9)),
        wheeled ? 3 : 9,
        r1(sz * (baseD / 2 - 9)),
      ] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      pivot: 'center' as const,
      role: 'decor' as const,
      visible: true,
    }))
  );

  // 10 open vertical cage bars (4 corners + 2 per left/right/back sides)
  const hx = cageW / 2 - 1.5;
  const hz = cageD / 2 - 1.5;
  const barPositions: Array<[number, number, string]> = [
    [-hx, hz, 'Trụ lồng trước trái'],
    [hx, hz, 'Trụ lồng trước phải'],
    [-hx, -hz, 'Trụ lồng sau trái'],
    [hx, -hz, 'Trụ lồng sau phải'],
    [-hx, 0, 'Song lồng giữa trái'],
    [hx, 0, 'Song lồng giữa phải'],
    [-hx * 0.45, -hz, 'Song lồng sau 1'],
    [0, -hz, 'Song lồng sau 2'],
    [hx * 0.45, -hz, 'Song lồng sau 3'],
  ];

  const doorAssembly = buildDoorAssembly({
    doorStyle: spec.doorStyle,
    width: r1(cageW - 8),
    height: r1(cageH - 6),
    centerY: r1(yBarMid),
    centerZ: r1(hz + 3.2),
    materialId: spec.doorStyle === 'acrylic_window' ? 'acrylic' : barMat,
    colorOverride: spec.doorStyle === 'acrylic_window' ? '#bae6fd' : barCol,
    labelPrefix: 'Cửa lồng trước',
  });

  const parts: PropPart[] = [
    ...supportParts,
    {
      id: uid('part'),
      name: 'Đáy bệ giấu người',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [baseW, baseFloorT, baseD],
      position: [0, r1(baseStartY + baseFloorT / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành trái bệ giấu người',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [3, innerBaseH, baseD],
      position: [r1(-(baseW / 2 - 1.5)), r1(wallMidY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành phải bệ giấu người',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [3, innerBaseH, baseD],
      position: [r1(baseW / 2 - 1.5), r1(wallMidY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành trước bệ giấu người',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(baseW - 6.2), innerBaseH, 3],
      position: [0, r1(wallMidY), r1(baseD / 2 - 1.5)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thành sau bệ giấu người',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(baseW - 6.2), innerBaseH, 3],
      position: [0, r1(wallMidY), r1(-(baseD / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Mặt sàn lồng có cửa sập ẩn',
      shape: 'box',
      materialId: spec.trimMaterial,
      colorOverride: '#334155',
      dimensions: [baseW, baseDeckT, baseD],
      position: [0, r1(deckY), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    ...barPositions.map(([bx, bz, name]) => ({
      id: uid('part'),
      name,
      shape: 'cylinder' as const,
      materialId: barMat,
      colorOverride: barCol,
      dimensions: [3, cageH, 3] as [number, number, number],
      position: [r1(bx), r1(yBarMid), r1(bz)] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      pivot: 'center' as const,
      role: 'shell' as const,
      visible: true,
    })),
    {
      id: uid('part'),
      name: 'Khung nóc lồng trên',
      shape: 'frame',
      materialId: barMat,
      colorOverride: barCol,
      dimensions: [cageW, cageD, 3.8],
      position: [0, r1(yCrownCenter), 0],
      rotation: [90, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
      frameThickness: 4,
    },
    ...doorAssembly.parts,
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Ngăn giấu người trong bệ lồng',
      dimensions: [compW, compH, compD],
      position: [0, r1(wallBotY + 2 + compH / 2), 0],
      rotation: [0, 0, 0],
      pose: 'crouched',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    },
  ];

  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: 'Mở cửa lồng kiểm tra bên trong',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -105, 0],
      startTime: 0.0,
      duration: 1.0,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Mở cánh cửa phải đồng bộ',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 105, 0] as [number, number, number],
            startTime: 0.0,
            duration: 1.0,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Đóng cửa lồng chuẩn bị biến mất',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 105, 0],
      startTime: 1.4,
      duration: 0.9,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Đóng cánh cửa phải',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, -105, 0] as [number, number, number],
            startTime: 1.4,
            duration: 0.9,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
  ];

  const notes = [
    `Khung lồng 9 thanh đứng nhìn xuyên thấu toàn bộ không gian trên, gắn trên bệ rỗng Black Art (${compW}×${compH}×${compD} cm).`,
    wheeled ? 'Lắp 4 bánh xe khóa dễ xoay chuyển trên sân khấu.' : '4 chân đỡ vững chắc cân bằng trọng tâm thấp.',
  ];

  // Vanishing cage gets the dramatic overhead drop curtain by default or when requested
  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Lồng biến mất người thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes,
  };
}

/**
 * NEW Archetype 8: Teleport / Double-Door Appearance Cabinet (Tủ Dịch Chuyển 2 Cánh)
 * Full-height theatrical cabinet with symmetrical double wing front doors and
 * a concealed 5-walled Black Art standing chamber behind the back wall.
 */
function buildTeleportCabinet(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(42 * s + 4);
  const compH = Math.ceil(166 * s + 6);
  const compD = Math.ceil(28 * s + 4);

  const cabW = Math.max(92, compW + 38);
  const cabD = 64;
  const cabH = compH + 10;
  const rearD = compD + 6;
  const rearW = compW + 6;

  const baseDepth = cabD + rearD + 12;
  const baseCenterZ = r1(cabD / 2 + 4 - baseDepth / 2);
  const yBaseTop = 18.1;
  const yCabBot = yBaseTop + 0.1;
  const yCabMid = yCabBot + cabH / 2;
  const rearFrontZ = r1(-(cabD / 2 + 0.5));
  const rearBackZ = r1(rearFrontZ - rearD);
  const rearCenterZ = r1(rearFrontZ - rearD / 2);

  const doorAssembly = buildDoorAssembly({
    doorStyle: spec.doorStyle,
    width: r1(cabW - 10),
    height: r1(cabH - 8),
    centerY: r1(yCabMid),
    centerZ: r1(cabD / 2 + 4.4),
    materialId: spec.primaryMaterial,
    colorOverride: spec.colorOverride,
    labelPrefix: 'Cửa tủ dịch chuyển',
  });

  const parts: PropPart[] = [
    {
      id: uid('part'),
      name: 'Bệ thép khung tủ có bánh xe',
      shape: 'box',
      materialId: 'steel',
      colorOverride: '#1e2430',
      dimensions: [r1(cabW + 8), 12, r1(baseDepth)],
      position: [0, 12.1, baseCenterZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    ...([-1, 1] as const).flatMap((sx) =>
      ([r1(cabD / 2 - 4), r1(rearBackZ + 6)] as const).map((z) => ({
        id: uid('part'),
        name: `Bánh xe khóa ${sx < 0 ? 'trái' : 'phải'}`,
        shape: 'cylinder' as const,
        materialId: spec.trimMaterial,
        colorOverride: '#334155',
        dimensions: [10, 6, 10] as [number, number, number],
        position: [r1(sx * (cabW / 2 - 6)), 3, z] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        pivot: 'center' as const,
        role: 'decor' as const,
        visible: true,
      }))
    ),
    {
      id: uid('part'),
      name: 'Vách trái tủ chính',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, cabH, cabD],
      position: [r1(-(cabW / 2 - 1.5)), r1(yCabMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải tủ chính',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, cabH, cabD],
      position: [r1(cabW / 2 - 1.5), r1(yCabMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách hậu ngăn giữa (Black Art)',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(cabW - 6.2), cabH, 3],
      position: [0, r1(yCabMid), r1(-(cabD / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Khung mặt trước nhôm',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [cabW, cabH, 3],
      position: [0, r1(yCabMid), r1(cabD / 2 + 1.6)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
      frameThickness: 4,
    },
    ...doorAssembly.parts,
    {
      id: uid('part'),
      name: 'Nóc tủ chính',
      shape: 'box',
      materialId: spec.trimMaterial,
      colorOverride: '#cbd5e1',
      dimensions: [r1(cabW + 4), 4, r1(cabD + 3)],
      position: [0, r1(yCabBot + cabH + 2.1), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    // Rear hollow standing Black Art chamber
    {
      id: uid('part'),
      name: 'Vách trái khoang đứng sau',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [2, cabH, rearD],
      position: [r1(-(rearW / 2 - 1)), r1(yCabMid), rearCenterZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải khoang đứng sau',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [2, cabH, rearD],
      position: [r1(rearW / 2 - 1), r1(yCabMid), rearCenterZ],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách hậu khoang đứng sau',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(rearW - 4.2), cabH, 2],
      position: [0, r1(yCabMid), r1(rearBackZ + 1)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Sàn lót EVA khoang sau',
      shape: 'box',
      materialId: 'eva_foam',
      dimensions: [r1(rearW - 4.2), 2, r1(rearD - 2.2)],
      position: [0, r1(yCabBot + 1), r1(rearCenterZ + 1)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Nóc khoang đứng sau',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [rearW, 2, r1(rearD - 1.2)],
      position: [0, r1(yCabBot + cabH + 1.1), r1(rearCenterZ - 0.6)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Khoang đứng ẩn sau lưng tủ',
      dimensions: [compW, compH, compD],
      position: [0, r1(yCabBot + 2.6 + compH / 2), r1(rearCenterZ + 0.5)],
      rotation: [0, 0, 0],
      pose: 'standing',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    },
  ];

  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: 'Mở cửa trái cho khán giả kiểm tra tủ trống',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -108, 0],
      startTime: 0.0,
      duration: 1.0,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Mở cửa phải đồng bộ',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 108, 0] as [number, number, number],
            startTime: 0.0,
            duration: 1.0,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Đóng cửa trái',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 108, 0],
      startTime: 1.5,
      duration: 0.9,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Đóng cửa phải',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, -108, 0] as [number, number, number],
            startTime: 1.5,
            duration: 0.9,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
  ];

  const notes = [
    `Khoang đứng Black Art phía sau (${compW}×${compH}×${compD} cm) đủ rộng cho người đứng thẳng ${spec.performerHeightCm} cm.`,
    spec.doorStyle === 'double_wing'
      ? 'Thiết kế cửa 2 cánh mở đối xứng -108° / +108° với bản lề & tay nắm đồng bộ.'
      : 'Thiết kế cửa trước mở bản lề trái -108° có bản lề inox và tay nắm.',
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Tủ dịch chuyển thiết kế bởi AI KMC cho diễn viên đứng thẳng ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts,
      compartments,
      motionSteps,
    },
    notes,
  };
}

// =========================================================================
// VERIFICATION GATE & MASTER BUILD ENTRYPOINT
// =========================================================================

export function verifyIllusionProject(project: IllusionProject): IdeaBuildVerification {
  const comps = project.compartments ?? [];
  const duration = getProjectDuration(project.motionSteps);
  const summary = calculateProjectSummary(project.parts);
  const stability = calculateStability(project.parts);

  const allCompartmentsFit = comps.every((c) => evaluateCompartmentFit(c).fits);
  const atRest = evaluateSceneAtTime(project.parts, [], 0, false, comps);
  const staticOverlaps = atRest.collisions.length;
  let floorViolations = atRest.floorViolations.length;
  let compartmentCollisions = atRest.compartmentCollisions.length;
  let dynamicOverlaps = 0;
  let blockedMotions = 0;
  let minClearanceCm: number | null = computeMinCompartmentClearanceCm(
    project.parts,
    atRest.transforms,
    comps,
    atRest.compartmentTransforms
  );

  for (let t = 0; t <= duration + 1e-6; t += 0.05) {
    const rawEval = evaluateSceneAtTime(project.parts, project.motionSteps, t, false, comps);
    dynamicOverlaps += rawEval.collisions.length;
    floorViolations += rawEval.floorViolations.length;
    compartmentCollisions += rawEval.compartmentCollisions.length;

    const cGap = computeMinCompartmentClearanceCm(
      project.parts,
      rawEval.transforms,
      comps,
      rawEval.compartmentTransforms
    );
    if (cGap !== null) {
      minClearanceCm = minClearanceCm === null ? cGap : Math.min(minClearanceCm, cGap);
    }

    const guardedEval = evaluateSceneAtTime(project.parts, project.motionSteps, t, true, comps);
    blockedMotions += guardedEval.blockedMotions.length;
  }

  const passed =
    staticOverlaps === 0 &&
    dynamicOverlaps === 0 &&
    floorViolations === 0 &&
    compartmentCollisions === 0 &&
    blockedMotions === 0 &&
    allCompartmentsFit;

  return {
    passed,
    staticOverlaps,
    dynamicOverlaps,
    floorViolations,
    compartmentCollisions,
    blockedMotions,
    allCompartmentsFit,
    isStable: stability.isStable,
    minClearanceCm,
    partCount: project.parts.length,
    motionStepCount: project.motionSteps.length,
    totalWeightKg: summary.totalWeightKg,
    totalCostVnd: summary.totalCostVnd,
  };
}

export function buildIllusionFromSpec(spec: IllusionBlueprintSpec): IdeaBuildResult {
  let built: { project: IllusionProject; notes: string[] };
  switch (spec.archetype) {
    case 'sawing_horizontal':
      built = buildSawingHorizontal(spec);
      break;
    case 'sword_box':
      built = buildSwordBox(spec);
      break;
    case 'zigzag_vertical':
      built = buildZigZagParametric(spec);
      break;
    case 'mirror_production':
      built = buildMirrorBoxParametric(spec);
      break;
    case 'sub_trunk':
      built = buildSubTrunkParametric(spec);
      break;
    case 'vanishing_cage':
      built = buildVanishingCage(spec);
      break;
    case 'teleport_cabinet':
      built = buildTeleportCabinet(spec);
      break;
    case 'levitation_table':
    default:
      built = buildLevitationParametric(spec);
      break;
  }

  const verification = verifyIllusionProject(built.project);
  return {
    project: built.project,
    spec,
    verification,
    engineeringNotes: built.notes,
  };
}
