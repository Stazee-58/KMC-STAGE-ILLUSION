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
  | 'teleport_cabinet'
  | 'origami_box'
  | 'modern_art'
  | 'guillotine_stage'
  | 'twin_teleport';

export type DoorStyle = 'single_left' | 'double_wing' | 'acrylic_window';
export type BaseStyle = 'legs' | 'wheeled_plinth';
export type SpeedProfile = 'dramatic' | 'standard' | 'flash';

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
  speedProfile: SpeedProfile;
  customWidthCm?: number;
  customHeightCm?: number;
  customDepthCm?: number;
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
  performanceScript: string[];
  sightlineTips: string[];
  sourceEngine?: 'parametric' | 'llm_hybrid' | 'llm_generative';
}

export interface DesignVariantOption {
  id: 'standard' | 'touring' | 'grand_show';
  badge: string;
  title: string;
  subtitle: string;
  result: IdeaBuildResult;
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
  origami_box: {
    label: 'Hộp Origami gập & đâm kiếm',
    shortLabel: 'Hộp Origami',
    description: 'Hộp vuông nhỏ gọn trên bánh xe có nắp gập và khe đâm 3 kiếm xuyên tầng trên.',
  },
  modern_art: {
    label: 'Xuyên thân Modern Art',
    shortLabel: 'Modern Art',
    description: 'Tủ cắt thân trên trượt lệch sang mặt bàn trống bên phải đầy kịch tính.',
  },
  guillotine_stage: {
    label: 'Máy chém sân khấu lớn',
    shortLabel: 'Máy chém lớn',
    description: 'Tháp dẫn hướng cao 2m, gông cổ 2 mảnh mở đóng & lưỡi dao thép rơi rãnh tách biệt.',
  },
  twin_teleport: {
    label: 'Tủ đôi dịch chuyển 2 bên',
    shortLabel: 'Tủ đôi 2 bên',
    description: 'Cặp 2 tủ sân khấu đồng bộ đặt cách nhau 92cm, dịch chuyển tức thời từ trái sang phải.',
  },
};

export const IDEA_EXAMPLES: Array<{ label: string; prompt: string }> = [
  {
    label: 'Cắt đôi nằm ngang',
    prompt: 'Bàn ảo thuật cắt đôi người nằm ngang cho diễn viên cao 1m68, gỗ MDF đỏ sân khấu, lưỡi dao thép tách đôi 44cm',
  },
  {
    label: 'Hộp Origami 3 kiếm',
    prompt: 'Hộp Origami gập siêu gọn có 3 kiếm thép xuyên tầng trên cho nữ diễn viên 1m60, bánh xe khóa, màu đỏ đô',
  },
  {
    label: 'Modern Art trượt thân',
    prompt: 'Đạo cụ Modern Art cắt thân trên trượt sang mặt bàn trống 46cm cho người cao 1m65, sơn đen nhám viền nhôm',
  },
  {
    label: 'Máy chém sân khấu 2m',
    prompt: 'Máy chém sân khấu Guillotine cao 2m với lưỡi dao thép lớn rơi dứt khoát và gông cổ 2 mảnh, gỗ nâu sẫm',
  },
  {
    label: 'Tủ đôi dịch chuyển 2 bên',
    prompt: 'Cặp tủ đôi dịch chuyển 2 bên sân khấu cho diễn viên 1m70, cửa 2 cánh đối xứng xanh hoàng gia, tốc độ nhanh',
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

  // 1. Detect Archetype (12 full architectures)
  let archetype: IllusionArchetype = 'mirror_production';
  if (/(origami|hop gap|ep phang|thu gon|sieu gon)/.test(n)) {
    archetype = 'origami_box';
  } else if (/(modern art|xuyen than|truot than|ban cat ngang|ban trong)/.test(n)) {
    archetype = 'modern_art';
  } else if (/(may chem|guillotine|cat dau|chopper|gong co|dao roi)/.test(n)) {
    archetype = 'guillotine_stage';
  } else if (/(tu doi|2 tu|hai tu|cap tu|2 ben san khau|twin|song song)/.test(n)) {
    archetype = 'twin_teleport';
  } else if (/(cat doi|cua nguoi|cua doi|nam ngang|tach doi|sawing|two boxes)/.test(n)) {
    archetype = 'sawing_horizontal';
  } else if (
    /(dam\s+(?:\d+\s+)?(?:thanh\s+)?kiem|xuyen\s+(?:\d+\s+)?kiem|luoi kiem|sword|blade box|dam xuyen|\bkiem\b)/.test(
      n
    )
  ) {
    archetype = 'sword_box';
  } else if (/(long\s|long sat|long chim|long bien mat|cage|vanishing cage)/.test(n)) {
    archetype = 'vanishing_cage';
  } else if (/(dich chuyen|teleport|tu xuat hien|tu 2 canh|appearance cabinet)/.test(n)) {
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

  // 2. Performer height & explicit custom dimensions WxHxD
  let performerHeightCm = 165;
  const meterMatch = n.match(/(?:cao|nguoi|tro ly|dien vien|ca si)?\s*1\s*[m.,]\s*(\d{2})/);
  const cmMatch = n.match(/(1[4-8]\d)\s*cm/);
  const bareHeightMatch = n.match(/(?:cao|nguoi|tro ly|dien vien|ca si)[^0-9]{0,10}(1[4-8]\d)/);
  if (meterMatch) {
    performerHeightCm = clamp(100 + parseInt(meterMatch[1], 10), 145, 185);
  } else if (cmMatch) {
    performerHeightCm = clamp(parseInt(cmMatch[1], 10), 145, 185);
  } else if (bareHeightMatch) {
    performerHeightCm = clamp(parseInt(bareHeightMatch[1], 10), 145, 185);
  }

  let customWidthCm: number | undefined;
  let customHeightCm: number | undefined;
  let customDepthCm: number | undefined;
  const dimTriple = n.match(/(\d{2,3})\s*[x×]\s*(\d{2,3})\s*[x×]\s*(\d{2,3})/);
  if (dimTriple) {
    customWidthCm = clamp(parseInt(dimTriple[1], 10), 70, 260);
    customHeightCm = clamp(parseInt(dimTriple[2], 10), 70, 240);
    customDepthCm = clamp(parseInt(dimTriple[3], 10), 50, 160);
  } else {
    const wMatch = n.match(/(?:dai|rong|ngang)\s*(\d{2,3})\s*cm/);
    const dMatch = n.match(/(?:sau)\s*(\d{2,3})\s*cm/);
    const h2m = n.match(/cao\s*2\s*m/);
    if (wMatch) customWidthCm = clamp(parseInt(wMatch[1], 10), 70, 260);
    if (dMatch) customDepthCm = clamp(parseInt(dMatch[1], 10), 50, 160);
    if (h2m) customHeightCm = 202;
  }

  // 3. Distances, blades & speed profile
  let slideDistanceCm = 44;
  const slideMatch = n.match(/(?:truot|tach|keo)[^0-9]{0,12}(\d{2})/);
  if (slideMatch) slideDistanceCm = clamp(parseInt(slideMatch[1], 10), 30, 56);

  let liftHeightCm = 72;
  const liftMatch = n.match(/(?:nang|bay|cao len)[^0-9]{0,12}(\d{2})/);
  if (liftMatch) liftHeightCm = clamp(parseInt(liftMatch[1], 10), 50, 95);

  let bladeCount = archetype === 'origami_box' ? 3 : 4;
  const bladeMatch = n.match(/([2-6])\s*(?:thanh\s*)?(?:kiem|dao|luoi)/);
  if (bladeMatch) bladeCount = clamp(parseInt(bladeMatch[1], 10), 2, 6);

  let speedProfile: SpeedProfile = 'standard';
  if (/(nhanh|chop nhoang|toc do|flash|bat ngo)/.test(n)) speedProfile = 'flash';
  else if (/(cham|kich tinh|dramatic|hoi hop)/.test(n)) speedProfile = 'dramatic';

  // 4. Composable modifiers
  let doorStyle: DoorStyle =
    archetype === 'teleport_cabinet' || archetype === 'twin_teleport'
      ? 'double_wing'
      : 'single_left';
  if (/(2 canh|hai canh|cua doi|doi xung)/.test(n)) doorStyle = 'double_wing';
  else if (/(cua mica|cua kinh|trong suot|acrylic)/.test(n)) doorStyle = 'acrylic_window';
  else if (/(1 canh|mot canh)/.test(n)) doorStyle = 'single_left';

  let baseStyle: BaseStyle =
    archetype === 'zigzag_vertical' ||
    archetype === 'teleport_cabinet' ||
    archetype === 'vanishing_cage' ||
    archetype === 'origami_box' ||
    archetype === 'modern_art' ||
    archetype === 'guillotine_stage' ||
    archetype === 'twin_teleport'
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
  else if (/(do tham|do san khau|do do|\bdo\b)/.test(n)) colorOverride = '#8b2635';
  else if (/(vang dong|\bvang\b)/.test(n)) colorOverride = '#b45309';
  else if (/(trang|nga)/.test(n)) colorOverride = '#cbd5e1';
  else if (/(den nham|den tuyen|\bden\b)/.test(n)) colorOverride = '#17191f';
  else if (/(nau|go tu nhien|mau go)/.test(n)) colorOverride = '#7c4a2d';

  const defaultColorMap: Record<IllusionArchetype, string> = {
    sawing_horizontal: '#8b2635',
    sword_box: '#17191f',
    zigzag_vertical: '#8b2635',
    mirror_production: '#1e3a8a',
    sub_trunk: '#6d2828',
    levitation_table: '#17191f',
    vanishing_cage: '#b45309',
    teleport_cabinet: '#1e3a8a',
    origami_box: '#8b2635',
    modern_art: '#17191f',
    guillotine_stage: '#5c3a21',
    twin_teleport: '#1e3a8a',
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
    speedProfile,
    customWidthCm,
    customHeightCm,
    customDepthCm,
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

  if (/(origami|hop gap|thu gon)/.test(n)) next.archetype = 'origami_box';
  else if (/(modern art|xuyen than|truot than)/.test(n)) next.archetype = 'modern_art';
  else if (/(may chem|guillotine|cat dau|chopper)/.test(n)) next.archetype = 'guillotine_stage';
  else if (/(tu doi|2 tu|hai tu|twin|song song)/.test(n)) next.archetype = 'twin_teleport';
  else if (/(cat doi|nam ngang|sawing)/.test(n)) next.archetype = 'sawing_horizontal';
  else if (/(kiem|sword)/.test(n)) next.archetype = 'sword_box';
  else if (/(long|cage)/.test(n)) next.archetype = 'vanishing_cage';
  else if (/(dich chuyen|teleport)/.test(n)) next.archetype = 'teleport_cabinet';
  else if (/(zig|3 tang)/.test(n)) next.archetype = 'zigzag_vertical';
  else if (/(hoan doi|trunk|\bhom\b)/.test(n)) next.archetype = 'sub_trunk';
  else if (/(bay|lo lung|levitat)/.test(n)) next.archetype = 'levitation_table';
  else if (/(guong|mirror)/.test(n)) next.archetype = 'mirror_production';

  if (/(nhanh|chop nhoang|toc do|flash)/.test(n)) next.speedProfile = 'flash';
  else if (/(cham|kich tinh|dramatic)/.test(n)) next.speedProfile = 'dramatic';
  else if (/(toc do chuan|binh thuong)/.test(n)) next.speedProfile = 'standard';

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
      '{"archetype":"sawing_horizontal"|"sword_box"|"zigzag_vertical"|"mirror_production"|"sub_trunk"|"levitation_table"|"vanishing_cage"|"teleport_cabinet"|"origami_box"|"modern_art"|"guillotine_stage"|"twin_teleport",',
      '"projectName":"short Vietnamese name max 40 chars",',
      '"performerHeightCm":number 145..185,',
      '"primaryMaterial":"plywood"|"mdf"|"aluminum"|"steel"|"acrylic",',
      '"trimMaterial":"aluminum"|"steel",',
      '"doorStyle":"single_left"|"double_wing"|"acrylic_window",',
      '"baseStyle":"legs"|"wheeled_plinth",',
      '"addCurtainRig":boolean,',
      '"speedProfile":"dramatic"|"standard"|"flash",',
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
      'origami_box',
      'modern_art',
      'guillotine_stage',
      'twin_teleport',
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
// 9. ORIGAMI BOX (FOLDING COMPACT CUBE + 3 UPPER SWORDS)
// =========================================================================

function buildOrigamiBox(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(50 * s + 4);
  const compH = Math.ceil(56 * s + 4);
  const compD = Math.ceil(38 * s + 4);

  const boxW = Math.max(82, compW + 14, spec.customWidthCm ? Math.min(125, spec.customWidthCm) : 0);
  const boxD = Math.max(70, compD + 16, spec.customDepthCm ? Math.min(105, spec.customDepthCm) : 0);
  const lowerWallH = r1(compH + 2.4);
  const swordSlotH = 4.2;
  const upperWallH = 14.0;
  const totalWallH = r1(lowerWallH + swordSlotH + upperWallH);

  const baseSupport = buildBaseSupport({
    baseStyle: spec.baseStyle,
    width: boxW,
    depth: boxD,
    trimMaterial: spec.trimMaterial,
  });

  const yFloorBot = baseSupport.topY + 0.1;
  const yFloorTop = yFloorBot + 3.2;
  const yLowerStart = yFloorTop + 0.1;
  const yLowerMid = yLowerStart + lowerWallH / 2;
  const ySlotBot = yLowerStart + lowerWallH;
  const yBladeCenter = r1(ySlotBot + swordSlotH / 2);
  const yUpperStart = ySlotBot + swordSlotH;
  const yUpperMid = yUpperStart + upperWallH / 2;
  const yLidCenter = yUpperStart + upperWallH + 2.1;

  const topLidId = uid('part');
  const doorAssembly = buildDoorAssembly({
    doorStyle: spec.doorStyle,
    width: r1(boxW - 8),
    height: r1(totalWallH - 4),
    centerY: r1(yLowerStart + totalWallH / 2),
    centerZ: r1(boxD / 2 + 4.2),
    materialId: spec.primaryMaterial,
    colorOverride: spec.colorOverride,
    labelPrefix: 'Cửa gập Origami',
  });

  const swordCount = clamp(spec.bladeCount, 2, 4);
  const swordLen = r1(boxW + 18);
  const swordStartX = r1(boxW / 2 + swordLen / 2 + 3.0);
  const swordTravelX = r1(-(boxW + 12));
  const swordIds: string[] = [];
  const swordParts: PropPart[] = [];
  const usableZ = boxD - 22;
  for (let i = 0; i < swordCount; i++) {
    const zPos =
      swordCount === 1
        ? 0
        : r1(-usableZ / 2 + (usableZ * i) / (swordCount - 1));
    const sid = uid('part');
    swordIds.push(sid);
    swordParts.push({
      id: sid,
      name: `Kiếm Origami thép #${i + 1}`,
      shape: 'box',
      materialId: 'steel',
      dimensions: [swordLen, 1.5, 4.4],
      position: [swordStartX, yBladeCenter, zPos],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    });
  }

  const parts: PropPart[] = [
    ...baseSupport.parts,
    {
      id: uid('part'),
      name: 'Sàn lót EVA hộp Origami',
      shape: 'box',
      materialId: 'eva_foam',
      colorOverride: '#1e2430',
      dimensions: [boxW, 3.2, boxD],
      position: [0, r1(yFloorBot + 1.6), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    // Split Left/Right walls forming real machined sword slot
    {
      id: uid('part'),
      name: 'Vách trái dưới Origami',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, lowerWallH, boxD],
      position: [r1(-(boxW / 2 - 1.5)), r1(yLowerMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trái trên khe kiếm',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, upperWallH, boxD],
      position: [r1(-(boxW / 2 - 1.5)), r1(yUpperMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải dưới Origami',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, lowerWallH, boxD],
      position: [r1(boxW / 2 - 1.5), r1(yLowerMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải trên khe kiếm',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, upperWallH, boxD],
      position: [r1(boxW / 2 - 1.5), r1(yUpperMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách hậu Black Art Origami',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(boxW - 6.2), totalWallH, 3],
      position: [0, r1(yLowerStart + totalWallH / 2), r1(-(boxD / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Khung viền nhôm trước',
      shape: 'frame',
      materialId: spec.trimMaterial,
      dimensions: [boxW, totalWallH, 2.8],
      position: [0, r1(yLowerStart + totalWallH / 2), r1(boxD / 2 + 1.5)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
      frameThickness: 3.5,
    },
    ...doorAssembly.parts,
    {
      id: topLidId,
      name: 'Nắp gập trên Origami',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [boxW, 3.6, boxD],
      position: [0, r1(yLidCenter), 0],
      rotation: [0, 0, 0],
      pivot: 'back',
      role: 'moving',
      visible: true,
    },
    ...swordParts,
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Ngăn giấu ngồi co Origami',
      dimensions: [compW, compH, compD],
      position: [0, r1(yFloorTop + 1.2 + compH / 2), 0],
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
      name: 'Mở nắp gập Origami phía trên',
      partIds: [topLidId],
      actionType: 'rotate',
      deltaRotation: [-102, 0, 0],
      startTime: 0.0,
      duration: 0.9,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Mở cửa trước kiểm tra hộp gập',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -106, 0],
      startTime: 0.1,
      duration: 0.9,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Mở cánh cửa phải Origami',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 106, 0] as [number, number, number],
            startTime: 0.1,
            duration: 0.9,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Gập kín cửa trước & nắp hộp',
      partIds: [topLidId],
      actionType: 'rotate',
      deltaRotation: [102, 0, 0],
      startTime: 1.4,
      duration: 0.8,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Đóng cánh cửa trái Origami',
      partIds: [doorAssembly.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 106, 0],
      startTime: 1.4,
      duration: 0.8,
      easing: 'easeInOut',
    },
    ...(doorAssembly.rightId
      ? [
          {
            id: uid('step'),
            name: 'Đóng cánh cửa phải Origami',
            partIds: [doorAssembly.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, -106, 0] as [number, number, number],
            startTime: 1.4,
            duration: 0.8,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    ...swordIds.map((sid, idx) => ({
      id: uid('step'),
      name: `Đâm kiếm Origami #${idx + 1} xuyên hộp`,
      partIds: [sid],
      actionType: 'translate' as const,
      deltaPosition: [swordTravelX, 0, 0] as [number, number, number],
      startTime: r1(2.5 + idx * 0.45),
      duration: 0.55,
      easing: 'snap' as const,
    })),
    {
      id: uid('step'),
      name: 'Rút toàn bộ kiếm thép ra',
      partIds: swordIds,
      actionType: 'translate',
      deltaPosition: [r1(-swordTravelX), 0, 0],
      startTime: r1(3.4 + swordCount * 0.45),
      duration: 0.75,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Bật nắp Origami — diễn viên xuất hiện',
      partIds: [topLidId],
      actionType: 'rotate',
      deltaRotation: [-102, 0, 0],
      startTime: r1(4.3 + swordCount * 0.45),
      duration: 0.7,
      easing: 'snap',
    },
  ];

  const notes = [
    `Hộp Origami siêu gọn (${boxW}×${totalWallH}×${boxD} cm) chứa ngăn ngồi co ${compW}×${compH}×${compD} cm chuẩn diễn viên ${spec.performerHeightCm} cm.`,
    `Xẻ khe thật 4.2 cm phía trên vùng đầu, ${swordCount} kiếm thép đâm xuyên qua hộp với khoảng hở an toàn tuyệt đối.`,
    baseSupport.supportNote,
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Hộp Origami gập kèm ${swordCount} kiếm xuyên thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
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
// 10. MODERN ART (L-TABLE TORSO SLIDE ILLUSION)
// =========================================================================

function buildModernArt(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(50 * s + 4);
  const compH = Math.ceil(56 * s + 4);
  const compD = Math.ceil(38 * s + 4);

  const slide = clamp(spec.slideDistanceCm, 34, 52);
  const lowerW = Math.max(66, compW + 12);
  const lowerH = Math.max(66, compH + 10);
  const cabD = Math.max(58, compD + 14);
  const tableW = r1(lowerW + slide + 14);

  const baseSupport = buildBaseSupport({
    baseStyle: spec.baseStyle,
    width: tableW,
    depth: cabD,
    trimMaterial: spec.trimMaterial,
  });

  const yBaseTop = baseSupport.topY + 0.1;
  const yLowerFloorTop = yBaseTop + 3.0;
  const yLowerWallBot = yLowerFloorTop + 0.1;
  const yLowerMid = yLowerWallBot + lowerH / 2;
  const yTableBot = yLowerWallBot + lowerH + 0.1;
  const yTableTop = yTableBot + 3.4;

  const yBladeCenter = r1(yTableTop + 1.6);
  const upperH = Math.max(78, Math.round(84 * s));
  const yUpperBot = yTableTop + 3.6;
  const yUpperFloorTop = yUpperBot + 2.4;
  const yUpperWallMid = yUpperFloorTop + 0.1 + (upperH - 5) / 2;
  const yUpperTopMid = yUpperBot + upperH - 1.2;

  const xLower = r1(-(tableW / 2 - lowerW / 2 - 4));
  const xRightPillar = r1(tableW / 2 - 6);

  const bladeId = uid('part');
  const upFloorId = uid('part');
  const upLeftId = uid('part');
  const upRightId = uid('part');
  const upBackId = uid('part');
  const upTopId = uid('part');

  const upperDoor = buildDoorAssembly({
    doorStyle: spec.doorStyle,
    width: r1(lowerW - 8),
    height: r1(upperH - 8),
    centerY: r1(yUpperWallMid),
    centerZ: r1((cabD - 4) / 2 + 2.2),
    materialId: spec.primaryMaterial,
    colorOverride: spec.colorOverride,
    labelPrefix: 'Cửa khoang thân trên',
  });
  // Shift upper doors horizontally to align over left lower cabinet initially
  for (const dp of upperDoor.parts) {
    dp.position[0] = r1(dp.position[0] + xLower);
  }

  const upperGroupIds = [
    upFloorId,
    upLeftId,
    upRightId,
    upBackId,
    upTopId,
    upperDoor.leftId,
    ...(upperDoor.rightId ? [upperDoor.rightId] : []),
  ];

  const parts: PropPart[] = [
    ...baseSupport.parts,
    // Left hollow Black Art lower cabinet housing performer
    {
      id: uid('part'),
      name: 'Đáy khoang tủ dưới Modern Art',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [lowerW, 3.0, cabD],
      position: [xLower, r1(yBaseTop + 1.5), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách trái tủ dưới',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, lowerH, cabD],
      position: [r1(xLower - lowerW / 2 + 1.5), r1(yLowerMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách phải tủ dưới',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, lowerH, cabD],
      position: [r1(xLower + lowerW / 2 - 1.5), r1(yLowerMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Vách hậu Black Art tủ dưới',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(lowerW - 6.2), lowerH, 3],
      position: [xLower, r1(yLowerMid), r1(-(cabD / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'secret',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Mặt trước trang trí tủ dưới',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [r1(lowerW - 6.2), lowerH, 2.6],
      position: [xLower, r1(yLowerMid), r1(cabD / 2 - 1.3)],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    // Open right support pillar (creates authentic see-through Modern Art illusion)
    {
      id: uid('part'),
      name: 'Trụ đỡ phải thoáng khí',
      shape: 'box',
      materialId: spec.trimMaterial,
      dimensions: [6, r1(lowerH + 3.0), r1(cabD - 8)],
      position: [xRightPillar, r1(yBaseTop + (lowerH + 3.0) / 2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    // Full spanning Modern Art tabletop
    {
      id: uid('part'),
      name: 'Mặt bàn trượt Modern Art',
      shape: 'box',
      materialId: spec.trimMaterial,
      colorOverride: '#cbd5e1',
      dimensions: [tableW, 3.4, r1(cabD + 4)],
      position: [0, r1(yTableBot + 1.7), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    // Cutting steel blade gliding in gap between tabletop & upper box
    {
      id: bladeId,
      name: 'Lưỡi dao cắt ngang Modern Art',
      shape: 'box',
      materialId: 'steel',
      dimensions: [r1(lowerW + 10), 1.6, r1(cabD - 4)],
      position: [r1(xLower + slide + 6), yBladeCenter, 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    // Sliding Upper Torso Cabinet
    {
      id: upFloorId,
      name: 'Đáy trượt khoang trên',
      shape: 'box',
      materialId: spec.trimMaterial,
      dimensions: [lowerW, 2.4, r1(cabD - 4)],
      position: [xLower, r1(yUpperBot + 1.2), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: upLeftId,
      name: 'Vách trái khoang trên',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, r1(upperH - 5.2), r1(cabD - 4)],
      position: [r1(xLower - lowerW / 2 + 1.5), r1(yUpperWallMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: upRightId,
      name: 'Vách phải khoang trên',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [3, r1(upperH - 5.2), r1(cabD - 4)],
      position: [r1(xLower + lowerW / 2 - 1.5), r1(yUpperWallMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: upBackId,
      name: 'Vách hậu khoang trên',
      shape: 'box',
      materialId: 'black_art',
      dimensions: [r1(lowerW - 6.2), r1(upperH - 5.2), 3],
      position: [xLower, r1(yUpperWallMid), r1(-((cabD - 4) / 2 - 1.5))],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: upTopId,
      name: 'Nóc khoang trên Modern Art',
      shape: 'box',
      materialId: spec.trimMaterial,
      dimensions: [lowerW, 2.4, r1(cabD - 4)],
      position: [xLower, r1(yUpperTopMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    ...upperDoor.parts,
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Khoang giấu thân dưới Modern Art',
      dimensions: [compW, compH, compD],
      position: [xLower, r1(yLowerFloorTop + 1.4 + compH / 2), 0],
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
      name: 'Đẩy lưỡi dao thép cắt ngang mặt bàn',
      partIds: [bladeId],
      actionType: 'translate',
      deltaPosition: [r1(-(slide + 6)), 0, 0],
      startTime: 0.2,
      duration: 0.9,
      easing: 'snap',
    },
    {
      id: uid('step'),
      name: `Trượt khoang thân trên sang phải ${slide} cm`,
      partIds: upperGroupIds,
      actionType: 'translate',
      deltaPosition: [slide, 0, 0],
      startTime: 1.4,
      duration: 1.4,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Mở cửa khoang trên trình diễn',
      partIds: [upperDoor.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -104, 0],
      startTime: 3.1,
      duration: 0.85,
      easing: 'easeInOut',
    },
    ...(upperDoor.rightId
      ? [
          {
            id: uid('step'),
            name: 'Mở cánh cửa phải khoang trên',
            partIds: [upperDoor.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 104, 0] as [number, number, number],
            startTime: 3.1,
            duration: 0.85,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Đóng cửa khoang trên',
      partIds: [upperDoor.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 104, 0],
      startTime: 4.3,
      duration: 0.75,
      easing: 'easeInOut',
    },
    ...(upperDoor.rightId
      ? [
          {
            id: uid('step'),
            name: 'Đóng cánh cửa phải',
            partIds: [upperDoor.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, -104, 0] as [number, number, number],
            startTime: 4.3,
            duration: 0.75,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Trượt khoang trên ghép lại vị trí ban đầu',
      partIds: upperGroupIds,
      actionType: 'translate',
      deltaPosition: [-slide, 0, 0],
      startTime: 5.2,
      duration: 1.1,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Rút lưỡi dao thép',
      partIds: [bladeId],
      actionType: 'translate',
      deltaPosition: [r1(slide + 6), 0, 0],
      startTime: 6.4,
      duration: 0.75,
      easing: 'snap',
    },
  ];

  const notes = [
    `Kiến trúc Modern Art lộ khoảng trống xuyên thấu bên phải bàn, khoang trên trượt lệch ${slide} cm không va chạm.`,
    `Khoang giấu thân dưới Black Art (${compW}×${compH}×${compD} cm) nằm lệch trái dưới mặt bàn, tách biệt hoàn toàn khe dao cắt.`,
    baseSupport.supportNote,
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Đạo cụ Modern Art trượt thân trên ${slide} cm thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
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
// 11. STAGE GUILLOTINE (2M TOWER + SPLIT STOCK + DROP BLADE)
// =========================================================================

function buildStageGuillotine(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(50 * s + 4);
  const compH = Math.ceil(56 * s + 4);
  const compD = Math.ceil(38 * s + 4);

  const towerH = Math.max(196, spec.customHeightCm ? clamp(spec.customHeightCm, 185, 230) : 202);
  const frameSpanW = 86;
  const baseW = Math.max(106, frameSpanW + 18);
  const baseD = Math.max(82, compD + 36);

  const baseSupport = buildBaseSupport({
    baseStyle: spec.baseStyle,
    width: baseW,
    depth: baseD,
    trimMaterial: spec.trimMaterial,
  });

  const yFloor = baseSupport.topY + 0.1;
  const yColMid = yFloor + towerH / 2;
  const yHeaderMid = yFloor + towerH + 6.1;
  const yStockBot = r1(yFloor + compH + 14);
  const yStockTop = r1(yStockBot + 16);

  const bladeW = 64;
  const bladeH = 38;
  const yBladeHigh = r1(yFloor + towerH - bladeH / 2 - 8);
  const yBladeLow = r1(yFloor + bladeH / 2 + 6);
  const bladeDropY = r1(yBladeLow - yBladeHigh);

  const bladeId = uid('part');
  const bladeWeightId = uid('part');
  const upperStockFrontId = uid('part');
  const frontGateId = uid('part');

  const compZ = r1(-(compD / 2 + 12));

  const parts: PropPart[] = [
    ...baseSupport.parts,
    {
      id: uid('part'),
      name: 'Sàn bục đứng máy chém',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: '#1e2430',
      dimensions: [baseW, 3.2, baseD],
      position: [0, r1(yFloor + 1.6), -6],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    // Left & Right tall vertical guide columns (z = 0)
    {
      id: uid('part'),
      name: 'Trụ dẫn hướng trái',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [8, r1(towerH - 3.4), 12],
      position: [-39, r1(yColMid + 1.7), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Trụ dẫn hướng phải',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [8, r1(towerH - 3.4), 12],
      position: [39, r1(yColMid + 1.7), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Xà đỉnh cố định ròng rọc',
      shape: 'box',
      materialId: spec.trimMaterial,
      colorOverride: '#334155',
      dimensions: [96, 11.6, 14],
      position: [0, r1(yHeaderMid), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    // Split front/rear stock beams leaving a real vertical blade channel at z = 0,
    // with front stock clear ahead of the guide columns (col front face z = +6.0)
    {
      id: uid('part'),
      name: 'Thanh gông cổ dưới (mặt trước)',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [69.6, 10, 4],
      position: [0, r1(yStockBot), 8.8],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: uid('part'),
      name: 'Thanh gông cổ dưới (mặt sau)',
      shape: 'box',
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      dimensions: [69.6, 10, 4],
      position: [0, r1(yStockBot), -8.8],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'shell',
      visible: true,
    },
    {
      id: upperStockFrontId,
      name: 'Thanh khóa gông trên (mở bản lề)',
      shape: 'box',
      materialId: spec.trimMaterial,
      colorOverride: '#b45309',
      dimensions: [69.6, 8, 4],
      position: [0, r1(yStockTop), 8.8],
      rotation: [0, 0, 0],
      pivot: 'left',
      role: 'moving',
      visible: true,
    },
    {
      id: frontGateId,
      name: 'Tấm chắn an toàn phía trước',
      shape: 'box',
      materialId: spec.doorStyle === 'acrylic_window' ? 'acrylic' : spec.primaryMaterial,
      colorOverride: spec.doorStyle === 'acrylic_window' ? '#bae6fd' : '#1e2430',
      dimensions: [68, r1(yStockBot - yFloor - 14), 2.2],
      position: [0, r1(yFloor + 3.6 + (yStockBot - yFloor - 14) / 2), 12.8],
      rotation: [0, 0, 0],
      pivot: 'left',
      role: 'moving',
      visible: true,
    },
    // Giant Guillotine Steel Blade + Top Brass Weight Bar running in z=0 channel
    {
      id: bladeId,
      name: 'Lưỡi dao máy chém thép không gỉ',
      shape: 'box',
      materialId: 'steel',
      dimensions: [bladeW, bladeH, 1.6],
      position: [0, yBladeHigh, 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    {
      id: bladeWeightId,
      name: 'Thanh gia trọng đỉnh lưỡi dao',
      shape: 'box',
      materialId: 'aluminum',
      colorOverride: '#b45309',
      dimensions: [r1(bladeW + 4), 5, 3.6],
      position: [0, r1(yBladeHigh + bladeH / 2 + 2.7), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'moving',
      visible: true,
    },
    // Cushion stop block at floor level below blade
    {
      id: uid('part'),
      name: 'Đệm giảm chấn đáy lưỡi dao',
      shape: 'box',
      materialId: 'eva_foam',
      dimensions: [66, 2.4, 6],
      position: [0, r1(yFloor + 4.5), 0],
      rotation: [0, 0, 0],
      pivot: 'center',
      role: 'decor',
      visible: true,
    },
  ];

  const compartments: HiddenCompartment[] = [
    {
      id: uid('comp'),
      name: 'Vùng quỳ an toàn của trợ lý (phía sau rãnh dao)',
      dimensions: [compW, compH, compD],
      position: [0, r1(yFloor + 4.2 + compH / 2), compZ],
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
      name: 'Mở thanh gông cổ lên trên',
      partIds: [upperStockFrontId],
      actionType: 'rotate',
      deltaRotation: [0, 0, 58],
      startTime: 0.0,
      duration: 0.8,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Hạ khóa thanh gông cố định',
      partIds: [upperStockFrontId],
      actionType: 'rotate',
      deltaRotation: [0, 0, -58],
      startTime: 1.2,
      duration: 0.7,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'THẢ LƯỠI DAO THÉP RƠI TỰ DO!',
      partIds: [bladeId, bladeWeightId],
      actionType: 'translate',
      deltaPosition: [0, bladeDropY, 0],
      startTime: 2.3,
      duration: 0.45,
      easing: 'snap',
    },
    {
      id: uid('step'),
      name: 'Mở tấm chắn trước chứng minh an toàn',
      partIds: [frontGateId],
      actionType: 'rotate',
      deltaRotation: [0, -104, 0],
      startTime: 3.1,
      duration: 0.85,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Kéo lưỡi dao về vị trí khóa đỉnh',
      partIds: [bladeId, bladeWeightId],
      actionType: 'translate',
      deltaPosition: [0, r1(-bladeDropY), 0],
      startTime: 4.3,
      duration: 1.2,
      easing: 'easeInOut',
    },
    {
      id: uid('step'),
      name: 'Đóng tấm chắn trước',
      partIds: [frontGateId],
      actionType: 'rotate',
      deltaRotation: [0, 104, 0],
      startTime: 5.6,
      duration: 0.7,
      easing: 'easeInOut',
    },
  ];

  const notes = [
    `Tháp máy chém cao ${r1(towerH + 12)} cm với rãnh dao tách biệt 6.4 cm giữa 2 thanh gông trước/sau — 0 va chạm cơ khí.`,
    `Vùng quỳ an toàn (${compW}×${compH}×${compD} cm) cách mặt phẳng rơi lưỡi dao > 10 cm, chuẩn diễn viên ${spec.performerHeightCm} cm.`,
    baseSupport.supportNote,
  ];

  if (spec.addCurtainRig) {
    attachOverheadCurtainRig(parts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Máy chém sân khấu lớn cao ${towerH} cm thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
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
// 12. TWIN TELEPORTATION CABINETS (SYNCHRONIZED 2-CABINET STAGE ILLUSION)
// =========================================================================

function buildTwinTeleportCabinets(spec: IllusionBlueprintSpec): {
  project: IllusionProject;
  notes: string[];
} {
  const now = Date.now();
  const s = spec.performerHeightCm / 165;
  const compW = Math.ceil(42 * s + 4);
  const compH = Math.ceil(166 * s + 4);
  const compD = Math.ceil(28 * s + 4);

  const cabW = Math.max(76, compW + 24);
  const cabH = Math.max(182, compH + 12);
  const cabD = 56;
  const rearD = compD + 6;
  const rearW = compW + 6;
  const offsetX = r1(cabW / 2 + 46); // 92 cm open gap between the 2 cabinets

  const allParts: PropPart[] = [];
  const allComps: HiddenCompartment[] = [];
  const leftDoors: { leftId: string; rightId?: string } = { leftId: '' };
  const rightDoors: { leftId: string; rightId?: string } = { leftId: '' };

  const buildUnit = (side: 'left' | 'right') => {
    const cx = side === 'left' ? -offsetX : offsetX;
    const tag = side === 'left' ? 'Tủ Trái' : 'Tủ Phải';

    const baseSupport = buildBaseSupport({
      baseStyle: spec.baseStyle,
      width: cabW,
      depth: r1(cabD + rearD + 2),
      trimMaterial: spec.trimMaterial,
    });
    for (const bp of baseSupport.parts) {
      bp.name = `${tag} • ${bp.name}`;
      bp.position[0] = r1(bp.position[0] + cx);
      bp.position[2] = r1(bp.position[2] - rearD / 2);
    }

    const yCabBot = baseSupport.topY + 0.1;
    const yCabMid = yCabBot + cabH / 2;
    const rearFrontZ = -(cabD / 2 + 0.3);
    const rearBackZ = rearFrontZ - rearD;
    const rearCenterZ = r1((rearFrontZ + rearBackZ) / 2);

    const doors = buildDoorAssembly({
      doorStyle: spec.doorStyle,
      width: r1(cabW - 8),
      height: r1(cabH - 6),
      centerY: r1(yCabMid),
      centerZ: r1(cabD / 2 + 4.2),
      materialId: spec.primaryMaterial,
      colorOverride: spec.colorOverride,
      labelPrefix: `${tag} • Cửa`,
    });
    for (const dp of doors.parts) {
      dp.position[0] = r1(dp.position[0] + cx);
    }

    if (side === 'left') {
      leftDoors.leftId = doors.leftId;
      leftDoors.rightId = doors.rightId;
    } else {
      rightDoors.leftId = doors.leftId;
      rightDoors.rightId = doors.rightId;
    }

    allParts.push(
      ...baseSupport.parts,
      {
        id: uid('part'),
        name: `${tag} • Vách trái`,
        shape: 'box',
        materialId: spec.primaryMaterial,
        colorOverride: spec.colorOverride,
        dimensions: [3, cabH, cabD],
        position: [r1(cx - cabW / 2 + 1.5), r1(yCabMid), 0],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'shell',
        visible: true,
      },
      {
        id: uid('part'),
        name: `${tag} • Vách phải`,
        shape: 'box',
        materialId: spec.primaryMaterial,
        colorOverride: spec.colorOverride,
        dimensions: [3, cabH, cabD],
        position: [r1(cx + cabW / 2 - 1.5), r1(yCabMid), 0],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'shell',
        visible: true,
      },
      {
        id: uid('part'),
        name: `${tag} • Vách ngăn Black Art`,
        shape: 'box',
        materialId: 'black_art',
        dimensions: [r1(cabW - 6.2), cabH, 3],
        position: [cx, r1(yCabMid), r1(-(cabD / 2 - 1.5))],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'secret',
        visible: true,
      },
      {
        id: uid('part'),
        name: `${tag} • Khung mặt trước`,
        shape: 'frame',
        materialId: spec.trimMaterial,
        dimensions: [cabW, cabH, 2.8],
        position: [cx, r1(yCabMid), r1(cabD / 2 + 1.5)],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'decor',
        visible: true,
        frameThickness: 3.8,
      },
      ...doors.parts,
      {
        id: uid('part'),
        name: `${tag} • Nóc tủ`,
        shape: 'box',
        materialId: spec.trimMaterial,
        colorOverride: '#cbd5e1',
        dimensions: [r1(cabW + 4), 4, r1(cabD + 3)],
        position: [cx, r1(yCabBot + cabH + 2.1), 0],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'shell',
        visible: true,
      },
      // Rear Black Art hiding cavity
      {
        id: uid('part'),
        name: `${tag} • Vách trái khoang sau`,
        shape: 'box',
        materialId: 'black_art',
        dimensions: [2, cabH, rearD],
        position: [r1(cx - rearW / 2 + 1), r1(yCabMid), rearCenterZ],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'secret',
        visible: true,
      },
      {
        id: uid('part'),
        name: `${tag} • Vách phải khoang sau`,
        shape: 'box',
        materialId: 'black_art',
        dimensions: [2, cabH, rearD],
        position: [r1(cx + rearW / 2 - 1), r1(yCabMid), rearCenterZ],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'secret',
        visible: true,
      },
      {
        id: uid('part'),
        name: `${tag} • Vách hậu khoang sau`,
        shape: 'box',
        materialId: 'black_art',
        dimensions: [r1(rearW - 4.2), cabH, 2],
        position: [cx, r1(yCabMid), r1(rearBackZ + 1)],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'secret',
        visible: true,
      },
      {
        id: uid('part'),
        name: `${tag} • Sàn EVA khoang sau`,
        shape: 'box',
        materialId: 'eva_foam',
        dimensions: [r1(rearW - 4.2), 2, r1(rearD - 2.2)],
        position: [cx, r1(yCabBot + 1), r1(rearCenterZ + 1)],
        rotation: [0, 0, 0],
        pivot: 'center',
        role: 'secret',
        visible: true,
      }
    );

    allComps.push({
      id: uid('comp'),
      name: `${tag} • Ngăn giấu đứng (${spec.performerHeightCm} cm)`,
      dimensions: [compW, compH, compD],
      position: [cx, r1(yCabBot + 2.6 + compH / 2), r1(rearCenterZ + 0.5)],
      rotation: [0, 0, 0],
      pose: 'standing',
      performerHeightCm: spec.performerHeightCm,
      showPerformer: true,
      visible: true,
    });
  };

  buildUnit('left');
  buildUnit('right');

  const motionSteps: MotionStep[] = [
    {
      id: uid('step'),
      name: 'Mở cửa Tủ Trái (diễn viên bước vào)',
      partIds: [leftDoors.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -104, 0],
      startTime: 0.0,
      duration: 0.85,
      easing: 'easeInOut',
    },
    ...(leftDoors.rightId
      ? [
          {
            id: uid('step'),
            name: 'Mở cánh phải Tủ Trái',
            partIds: [leftDoors.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 104, 0] as [number, number, number],
            startTime: 0.0,
            duration: 0.85,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Đóng Tủ Trái & mở kiểm tra Tủ Phải trống',
      partIds: [leftDoors.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 104, 0],
      startTime: 1.2,
      duration: 0.75,
      easing: 'easeInOut',
    },
    ...(leftDoors.rightId
      ? [
          {
            id: uid('step'),
            name: 'Đóng cánh phải Tủ Trái',
            partIds: [leftDoors.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, -104, 0] as [number, number, number],
            startTime: 1.2,
            duration: 0.75,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Mở Tủ Phải chứng minh trống rỗng',
      partIds: [rightDoors.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -104, 0],
      startTime: 1.3,
      duration: 0.8,
      easing: 'easeInOut',
    },
    ...(rightDoors.rightId
      ? [
          {
            id: uid('step'),
            name: 'Mở cánh phải Tủ Phải',
            partIds: [rightDoors.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 104, 0] as [number, number, number],
            startTime: 1.3,
            duration: 0.8,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'Đóng Tủ Phải chuẩn bị dịch chuyển',
      partIds: [rightDoors.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 104, 0],
      startTime: 2.5,
      duration: 0.65,
      easing: 'easeInOut',
    },
    ...(rightDoors.rightId
      ? [
          {
            id: uid('step'),
            name: 'Đóng cánh phải Tủ Phải',
            partIds: [rightDoors.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, -104, 0] as [number, number, number],
            startTime: 2.5,
            duration: 0.65,
            easing: 'easeInOut' as const,
          },
        ]
      : []),
    {
      id: uid('step'),
      name: 'BUNG ĐỒNG BỘ 2 TỦ — DỊCH CHUYỂN TỨC THÌ!',
      partIds: [leftDoors.leftId, rightDoors.leftId],
      actionType: 'rotate',
      deltaRotation: [0, -104, 0],
      startTime: 3.5,
      duration: 0.55,
      easing: 'snap',
    },
    ...(leftDoors.rightId && rightDoors.rightId
      ? [
          {
            id: uid('step'),
            name: 'Bung đồng bộ 2 cánh phải',
            partIds: [leftDoors.rightId, rightDoors.rightId],
            actionType: 'rotate' as const,
            deltaRotation: [0, 104, 0] as [number, number, number],
            startTime: 3.5,
            duration: 0.55,
            easing: 'snap' as const,
          },
        ]
      : []),
  ];

  const notes = [
    `Hệ thống 2 tủ sân khấu song song cách nhau 92 cm — mỗi tủ tích hợp ngăn đứng Black Art ${compW}×${compH}×${compD} cm chuẩn người ${spec.performerHeightCm} cm.`,
    `Biên độ mở cánh 104° đã tính toán dư khoảng trống > 60 cm giữa hai tủ, không bao giờ va chạm chéo.`,
    `Kịch bản đóng mở luân phiên → bung đồng bộ ở giây 3.5 tạo hiệu ứng dịch chuyển tức thời xuyên sân khấu.`,
  ];

  if (spec.addCurtainRig) {
    // Close both cabinets cleanly before the finale velvet curtain drops in front
    motionSteps.push({
      id: uid('step'),
      name: 'Khép đồng bộ 2 tủ trước khi thả rèm kết màn',
      partIds: [leftDoors.leftId, rightDoors.leftId],
      actionType: 'rotate',
      deltaRotation: [0, 104, 0],
      startTime: 4.4,
      duration: 0.6,
      easing: 'easeInOut',
    });
    if (leftDoors.rightId && rightDoors.rightId) {
      motionSteps.push({
        id: uid('step'),
        name: 'Khép đồng bộ 2 cánh phải trước rèm',
        partIds: [leftDoors.rightId, rightDoors.rightId],
        actionType: 'rotate',
        deltaRotation: [0, -104, 0],
        startTime: 4.4,
        duration: 0.6,
        easing: 'easeInOut',
      });
    }
    attachOverheadCurtainRig(allParts, motionSteps, spec.trimMaterial, notes);
  }

  return {
    project: {
      id: uid('proj'),
      name: spec.projectName,
      description: `Cặp tủ đôi dịch chuyển 2 bên sân khấu thiết kế bởi AI KMC cho diễn viên ${spec.performerHeightCm} cm.`,
      category: 'AI Thiết kế',
      createdAt: now,
      updatedAt: now,
      parts: allParts,
      compartments: allComps,
      motionSteps,
    },
    notes,
  };
}

// =========================================================================
// STAGE PERFORMANCE SCRIPTS, SIGHTLINE TIPS & 3-VARIANT DESIGN STUDIO
// =========================================================================

function buildStagecraftGuidance(spec: IllusionBlueprintSpec): {
  performanceScript: string[];
  sightlineTips: string[];
} {
  const speedText =
    spec.speedProfile === 'flash'
      ? 'Nhịp diễn nhanh dứt khoát (Flash tempo)'
      : spec.speedProfile === 'dramatic'
        ? 'Nhịp diễn chậm tạo căng thẳng (Dramatic tempo)'
        : 'Nhịp diễn tiêu chuẩn sân khấu';

  const scriptMap: Record<IllusionArchetype, string[]> = {
    sawing_horizontal: [
      'Cue 1 (0.0s): Trợ lý bước vào nằm trên bàn đế, khóa kín 2 hộp thân trên và thân dưới.',
      'Cue 2 (1.5s): Cắm lưỡi dao thép vào rãnh trung tâm, ra hiệu trống dồn.',
      `Cue 3 (2.8s): Tách đôi 2 hộp ra xa ${spec.slideDistanceCm} cm, đi xuyên qua khe trống ở giữa để khán giả xác nhận.`,
    ],
    sword_box: [
      'Cue 1 (0.0s): Mở cửa hộp cho khán giả kiểm tra, trợ lý ngồi thu gọn vào vùng an toàn.',
      `Cue 2 (1.4s): Đâm lần lượt ${spec.bladeCount} thanh kiếm thép xuyên qua khe gia công tầng trên theo nhịp trống.`,
      'Cue 3 (cuối): Mở cửa chứng minh các lưỡi kiếm phủ kín khoang, sau đó rút kiếm và mở khóa.',
    ],
    zigzag_vertical: [
      'Cue 1 (0.0s): Trợ lý đứng vào tủ, đóng cửa khoang giữa & khoang trên, ép người vào khoang lưng Black Art.',
      'Cue 2 (1.1s): Đẩy đồng thời 2 lưỡi dao thép cắt chia tủ thành 3 tầng độc lập.',
      `Cue 3 (2.5s): Trượt khoang giữa sang phải ${spec.slideDistanceCm} cm, mở cửa kiểm tra tay/bụng rồi kéo về tâm.`,
    ],
    mirror_production: [
      'Cue 1 (0.0s): Mở cửa trước & nắp hộp — gương 45° phản chiếu vách hông tạo ảo giác hộp hoàn toàn trống rỗng.',
      'Cue 2 (1.5s): Đóng cửa kín, đánh sáng flash hoặc khói sân khấu.',
      `Cue 3 (2.6s): Bật nắp hộp & đẩy bệ nâng trợ lý trồi lên cao ${spec.liftHeightCm} cm trong tiếng pháo sáng.`,
    ],
    sub_trunk: [
      'Cue 1 (0.0s): Đóng nắp & khóa hòm, trợ lý trốn sẵn bên trong chuẩn bị bật cửa bí mật.',
      'Cue 2 (1.2s): Kéo rèm nhung che kín toàn bộ hòm trong tích tắc (< 1.5 giây).',
      'Cue 3 (2.2s): Rút rèm xuống — hoán đổi vị trí hoàn toàn giữa ảo thuật gia và trợ lý.',
    ],
    levitation_table: [
      'Cue 1 (0.0s): Trợ lý nằm vào khoang đế, phủ khăn che mặt bàn tạo điểm nhìn.',
      `Cue 2 (1.0s): Kích hoạt trụ thủy lực nâng mặt bàn bay lơ lửng lên cao ${spec.liftHeightCm} cm.`,
      'Cue 3 (2.5s): Nghiêng đồng bộ mặt bàn + viền nhôm chứng minh không có dây treo từ trần.',
    ],
    vanishing_cage: [
      'Cue 1 (0.0s): Trợ lý bước vào lồng khung thoáng nhìn xuyên thấu, đóng khóa cửa trước.',
      'Cue 2 (1.2s): Kéo màn rèm nhung phủ kín mặt trước trong 1 giây, trợ lý trượt xuống bệ rỗng.',
      'Cue 3 (2.3s): Giật nhanh màn rèm — lồng trống hoàn toàn trước ánh đèn rọi.',
    ],
    teleport_cabinet: [
      'Cue 1 (0.0s): Mở rộng cửa trước cho khán giả quan sát lòng tủ trống.',
      'Cue 2 (1.5s): Đóng cửa nhanh, trợ lý bước từ khoang đứng Black Art phía sau ra lòng tủ chính.',
      'Cue 3 (cuối): Mở bung 2 cánh cửa tạo màn xuất hiện đầy ấn tượng.',
    ],
    origami_box: [
      'Cue 1 (0.0s): Mở nắp gập & cửa hộp Origami cho thấy không gian bên trong cực nhỏ gọn.',
      'Cue 2 (1.4s): Gập kín hộp, ra hiệu trợ lý thu người xuống tầng dưới.',
      `Cue 3 (2.5s): Đâm dứt khoát ${clamp(spec.bladeCount, 2, 4)} kiếm thép qua khe tầng trên rồi bật nắp xuất hiện.`,
    ],
    modern_art: [
      'Cue 1 (0.2s): Đẩy lưỡi dao thép cắt ngang mặt bàn giữa phần trên và phần dưới.',
      `Cue 2 (1.4s): Trượt toàn bộ khoang thân trên sang phải ${spec.slideDistanceCm} cm ra trên khoảng không thoáng.`,
      'Cue 3 (3.1s): Mở cửa khoang trên cho khán giả thấy khoảng trống phía dưới rồi ghép lại nguyên vẹn.',
    ],
    guillotine_stage: [
      'Cue 1 (0.0s): Mở thanh gông cổ, trợ lý vào vị trí quỳ sau rãnh an toàn, hạ chốt khóa gông.',
      'Cue 2 (2.3s): Đếm ngược 3-2-1 và thả lưỡi dao thép rơi dứt khoát xuyên qua khe gông!',
      'Cue 3 (3.1s): Mở tấm chắn trước chứng minh an toàn tuyệt đối rồi kéo lưỡi dao lên.',
    ],
    twin_teleport: [
      'Cue 1 (0.0s): Mở Tủ Trái mời diễn viên bước vào; mở Tủ Phải chứng minh trống rỗng.',
      'Cue 2 (2.5s): Đóng kín cả hai tủ đặt cách nhau 92 cm dưới ánh đèn spotlight đôi.',
      'Cue 3 (3.5s): Bung đồng bộ cửa cả 2 tủ cùng lúc — diễn viên biến mất bên trái và xuất hiện ngay bên phải!',
    ],
  };

  const sightlineTips = [
    `${speedText} — bật lớp "Tầm nhìn" 3D (Trái 35° / Chính diện 0° / Phải 35°) để rà soát góc khán giả hai cánh.`,
    'Đặt đèn rọi (spotlight) hơi nghiêng từ trên xuống trước đạo cụ, tránh chiếu thẳng trực diện vào vách Black Art phía sau.',
    spec.baseStyle === 'wheeled_plinth'
      ? 'Luôn gạt chốt khóa cả 4 bánh xe trước khi kích hoạt bước trượt/đâm kiếm.'
      : 'Kiểm tra độ phẳng mặt sàn tại cả 4 chân đế để giữ biên độ chống lật ổn định tối đa.',
  ];

  return {
    performanceScript: scriptMap[spec.archetype],
    sightlineTips,
  };
}

function applySpeedProfile(steps: MotionStep[], profile: SpeedProfile): MotionStep[] {
  const factor = profile === 'flash' ? 0.68 : profile === 'dramatic' ? 1.35 : 1.0;
  if (factor === 1.0) return steps;
  return steps.map((st) => ({
    ...st,
    startTime: r1(st.startTime * factor),
    duration: Math.max(0.2, r1(st.duration * factor)),
  }));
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
    case 'origami_box':
      built = buildOrigamiBox(spec);
      break;
    case 'modern_art':
      built = buildModernArt(spec);
      break;
    case 'guillotine_stage':
      built = buildStageGuillotine(spec);
      break;
    case 'twin_teleport':
      built = buildTwinTeleportCabinets(spec);
      break;
    case 'levitation_table':
    default:
      built = buildLevitationParametric(spec);
      break;
  }

  built.project.motionSteps = applySpeedProfile(built.project.motionSteps, spec.speedProfile ?? 'standard');

  const verification = verifyIllusionProject(built.project);
  const guidance = buildStagecraftGuidance(spec);
  return {
    project: built.project,
    spec,
    verification,
    engineeringNotes: built.notes,
    performanceScript: guidance.performanceScript,
    sightlineTips: guidance.sightlineTips,
    sourceEngine: 'parametric',
  };
}

export function generateThreeDesignVariants(baseSpec: IllusionBlueprintSpec): DesignVariantOption[] {
  const standardSpec: IllusionBlueprintSpec = { ...baseSpec };

  const touringSpec: IllusionBlueprintSpec = {
    ...baseSpec,
    projectName: `${ARCHETYPE_META[baseSpec.archetype].shortLabel} • Lưu diễn nhẹ`,
    primaryMaterial: 'plywood',
    trimMaterial: 'aluminum',
    baseStyle: 'wheeled_plinth',
    addCurtainRig: false,
    speedProfile: 'flash',
  };

  const grandShowSpec: IllusionBlueprintSpec = {
    ...baseSpec,
    projectName: `${ARCHETYPE_META[baseSpec.archetype].shortLabel} • Grand Show`,
    doorStyle: 'double_wing',
    trimMaterial: 'steel',
    addCurtainRig: true,
    slideDistanceCm: clamp(baseSpec.slideDistanceCm + 6, 30, 56),
    liftHeightCm: clamp(baseSpec.liftHeightCm + 8, 50, 92),
    speedProfile: 'dramatic',
  };

  return [
    {
      id: 'standard',
      badge: 'Đề xuất chuẩn',
      title: 'Phương án A — Tiêu chuẩn',
      subtitle: 'Cân bằng đúng theo mô tả ý tưởng, độ bền và chi phí xưởng.',
      result: buildIllusionFromSpec(standardSpec),
    },
    {
      id: 'touring',
      badge: 'Tối ưu cân nặng',
      title: 'Phương án B — Siêu nhẹ lưu diễn',
      subtitle: 'Ván ép Plywood + khung nhôm + bánh xe khóa + nhịp diễn nhanh.',
      result: buildIllusionFromSpec(touringSpec),
    },
    {
      id: 'grand_show',
      badge: 'Sân khấu lớn',
      title: 'Phương án C — Grand Show',
      subtitle: 'Cửa 2 cánh đối xứng + giàn rèm nhung thả nhanh + viền thép kịch tính.',
      result: buildIllusionFromSpec(grandShowSpec),
    },
  ];
}
