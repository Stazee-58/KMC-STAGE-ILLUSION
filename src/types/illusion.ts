export type MaterialId =
  | 'plywood'
  | 'mdf'
  | 'aluminum'
  | 'steel'
  | 'mirror'
  | 'acrylic'
  | 'glass'
  | 'black_art'
  | 'eva_foam'
  | 'velvet_curtain';

export type MaterialCategory = 'Gỗ' | 'Kim loại' | 'Quang học' | 'Vải & Xốp';

export interface StageMaterial {
  id: MaterialId;
  name: string;
  shortName: string;
  category: MaterialCategory;
  densityKgPerM3: number;
  costVndPerM2: number;
  defaultColor: string;
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
  isReflective: boolean;
  description: string;
}

export type PartShape =
  | 'box'
  | 'frame'
  | 'cylinder'
  | 'mirror_panel'
  | 'wedge'
  | 'curtain';

export type PivotMode = 'center' | 'left' | 'right' | 'top' | 'bottom' | 'back';

export type PartRole = 'shell' | 'moving' | 'secret' | 'decor';

export interface PropPart {
  id: string;
  name: string;
  shape: PartShape;
  materialId: MaterialId;
  colorOverride?: string;
  dimensions: [number, number, number]; // [width(X), height(Y), depth(Z)] in cm
  position: [number, number, number];   // center [x, y, z] in cm, y=0 is stage floor
  rotation: [number, number, number];   // degrees [rx, ry, rz]
  pivot: PivotMode;
  role: PartRole;
  visible: boolean;
  locked?: boolean;
  frameThickness?: number;              // cm, used when shape === 'frame' (default 5)
}

export type MotionActionType = 'translate' | 'rotate' | 'opacity';
export type EasingType = 'easeInOut' | 'linear' | 'snap' | 'bounce';

export interface MotionStep {
  id: string;
  name: string;
  partIds: string[];
  actionType: MotionActionType;
  deltaPosition?: [number, number, number]; // cm
  deltaRotation?: [number, number, number]; // degrees
  targetOpacity?: number;                   // 0..1
  startTime: number;                        // seconds
  duration: number;                         // seconds
  easing: EasingType;
}

export interface IllusionProject {
  id: string;
  name: string;
  description: string;
  category: string;
  createdAt: number;
  updatedAt: number;
  parts: PropPart[];
  motionSteps: MotionStep[];
}

export type AppMode = 'design' | 'specs' | 'simulate';
export type LengthUnit = 'cm' | 'mm';
export type GizmoMode = 'select' | 'translate' | 'rotate';
export type CameraPreset = 'free' | 'front' | 'back' | 'left' | 'top';

export type TemplateKey = 'blank' | 'zigzag' | 'sub_trunk' | 'mirror_box' | 'levitation';

export interface QuickPartPreset {
  key: string;
  label: string;
  icon: 'wall' | 'frame' | 'door' | 'mirror' | 'blade' | 'base' | 'cylinder' | 'curtain';
  part: Omit<PropPart, 'id'>;
}
