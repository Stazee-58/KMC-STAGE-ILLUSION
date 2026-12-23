import { create } from 'zustand';
import { createMirrorBoxTemplate, createProjectFromTemplate, createZigZagTemplate } from '../data/templates';
import type {
  AppMode,
  CameraPreset,
  GizmoMode,
  HiddenCompartment,
  IllusionProject,
  LengthUnit,
  MotionStep,
  PerformerPose,
  PropPart,
  QuickPartPreset,
  TemplateKey,
} from '../types/illusion';
import { getProjectDuration } from '../utils/animation';
import {
  clampCompartmentPatch,
  clampPartPatchAgainstObstacles,
  findClearCompartmentSpawn,
  findClearSpawnPosition,
  PERFORMER_POSE_META,
  resolveAllCollisions,
} from '../utils/collision';

const STORAGE_KEY = 'kmc-stage-illusion-v3';
const MAX_HISTORY = 30;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

interface PersistedData {
  projects: IllusionProject[];
  activeProjectId: string;
}

function loadInitialData(): PersistedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        const activeId =
          parsed.activeProjectId && parsed.projects.some((p) => p.id === parsed.activeProjectId)
            ? parsed.activeProjectId
            : parsed.projects[0].id;
        return {
          projects: parsed.projects.map((p) => ({
            ...p,
            compartments: Array.isArray(p.compartments) ? p.compartments : [],
          })),
          activeProjectId: activeId,
        };
      }
    }
  } catch {
    // Fallback to fresh starter projects if storage is corrupted
  }
  const zigzag = createZigZagTemplate();
  const mirrorBox = createMirrorBoxTemplate();
  return {
    projects: [zigzag, mirrorBox],
    activeProjectId: zigzag.id,
  };
}

function saveData(projects: IllusionProject[], activeProjectId: string): void {
  try {
    const payload: PersistedData = { projects, activeProjectId };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function cloneParts(parts: PropPart[]): PropPart[] {
  return parts.map((p) => ({
    ...p,
    dimensions: [...p.dimensions] as [number, number, number],
    position: [...p.position] as [number, number, number],
    rotation: [...p.rotation] as [number, number, number],
  }));
}

const initial = loadInitialData();

interface ProjectStore {
  // Projects
  projects: IllusionProject[];
  activeProjectId: string;

  // UI & Modes
  appMode: AppMode;
  unit: LengthUnit;
  projectModalOpen: boolean;
  ideaModalOpen: boolean;
  selectedPartId: string | null;
  selectedCompartmentId: string | null;
  selectedStepId: string | null;

  // Viewport
  xrayMode: boolean;
  showDimensions: boolean;
  showMannequin: boolean;
  showCompartments: boolean;
  stageTheme: 'workshop' | 'stage';
  showSightlines: boolean;
  gizmoMode: GizmoMode;
  cameraPreset: CameraPreset;
  cameraRequestId: number;
  collisionProtection: boolean;
  collisionNotice: string | null;

  // Undo/Redo (parts snapshots for active project)
  pastStack: PropPart[][];
  futureStack: PropPart[][];

  // Simulation playback
  isPlaying: boolean;
  currentTime: number;
  playbackSpeed: number;
  loopPlayback: boolean;

  // Actions: Projects
  createProject: (templateKey: TemplateKey, name?: string) => void;
  selectProject: (id: string) => void;
  renameProject: (id: string, name: string) => void;
  duplicateProject: (id: string) => void;
  deleteProject: (id: string) => void;
  importProject: (project: IllusionProject) => void;

  // Actions: UI
  setAppMode: (mode: AppMode) => void;
  setUnit: (unit: LengthUnit) => void;
  setProjectModalOpen: (open: boolean) => void;
  setIdeaModalOpen: (open: boolean) => void;
  loadGeneratedProject: (project: IllusionProject, autoSimulate?: boolean) => void;
  replaceActiveProject: (project: IllusionProject) => void;
  setSelectedPartId: (id: string | null) => void;
  setSelectedCompartmentId: (id: string | null) => void;
  setSelectedStepId: (id: string | null) => void;

  // Actions: Viewport
  toggleXrayMode: () => void;
  toggleShowDimensions: () => void;
  toggleShowMannequin: () => void;
  toggleShowCompartments: () => void;
  toggleStageTheme: () => void;
  toggleShowSightlines: () => void;
  setGizmoMode: (mode: GizmoMode) => void;
  requestCameraPreset: (preset: CameraPreset) => void;
  toggleCollisionProtection: () => void;
  clearCollisionNotice: () => void;
  autoResolveCollisions: () => void;

  // Actions: Compartments
  addCompartment: (pose?: PerformerPose) => void;
  updateCompartment: (id: string, patch: Partial<HiddenCompartment>) => void;
  deleteCompartment: (id: string) => void;
  duplicateCompartment: (id: string) => void;
  toggleCompartmentVisibility: (id: string) => void;

  // Actions: Parts
  addPart: (preset: QuickPartPreset) => void;
  updatePart: (id: string, patch: Partial<PropPart>, recordHistory?: boolean) => void;
  deletePart: (id: string) => void;
  duplicatePart: (id: string) => void;
  togglePartVisibility: (id: string) => void;
  undo: () => void;
  redo: () => void;

  // Actions: Motion Steps & Playback
  addMotionStep: (step?: Partial<Omit<MotionStep, 'id'>>) => void;
  updateMotionStep: (id: string, patch: Partial<MotionStep>) => void;
  deleteMotionStep: (id: string) => void;
  setCurrentTime: (t: number) => void;
  advanceSimulation: (deltaSeconds: number) => void;
  togglePlay: () => void;
  stopSimulation: () => void;
  setPlaybackSpeed: (speed: number) => void;
  toggleLoopPlayback: () => void;
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  projects: initial.projects,
  activeProjectId: initial.activeProjectId,

  appMode: 'design',
  unit: 'cm',
  projectModalOpen: false,
  ideaModalOpen: false,
  selectedPartId: null,
  selectedCompartmentId: null,
  selectedStepId: initial.projects[0]?.motionSteps[0]?.id ?? null,

  xrayMode: false,
  showDimensions: true,
  showMannequin: true,
  showCompartments: true,
  stageTheme: 'workshop',
  showSightlines: false,
  gizmoMode: 'translate',
  cameraPreset: 'free',
  cameraRequestId: 0,
  collisionProtection: true,
  collisionNotice: null,

  pastStack: [],
  futureStack: [],

  isPlaying: false,
  currentTime: 0,
  playbackSpeed: 1,
  loopPlayback: true,

  createProject: (templateKey, name) => {
    const newProj = createProjectFromTemplate(templateKey, name);
    const projects = [newProj, ...get().projects];
    saveData(projects, newProj.id);
    set({
      projects,
      activeProjectId: newProj.id,
      selectedPartId: null,
      selectedCompartmentId: null,
      selectedStepId: newProj.motionSteps[0]?.id ?? null,
      projectModalOpen: false,
      pastStack: [],
      futureStack: [],
      isPlaying: false,
      currentTime: 0,
      cameraPreset: 'free',
      cameraRequestId: get().cameraRequestId + 1,
    });
  },

  selectProject: (id) => {
    const proj = get().projects.find((p) => p.id === id);
    if (!proj) return;
    saveData(get().projects, id);
    set({
      activeProjectId: id,
      selectedPartId: null,
      selectedCompartmentId: null,
      selectedStepId: proj.motionSteps[0]?.id ?? null,
      projectModalOpen: false,
      pastStack: [],
      futureStack: [],
      isPlaying: false,
      currentTime: 0,
      cameraPreset: 'free',
      cameraRequestId: get().cameraRequestId + 1,
    });
  },

  renameProject: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const projects = get().projects.map((p) =>
      p.id === id ? { ...p, name: trimmed, updatedAt: Date.now() } : p
    );
    saveData(projects, get().activeProjectId);
    set({ projects });
  },

  duplicateProject: (id) => {
    const src = get().projects.find((p) => p.id === id);
    if (!src) return;
    const now = Date.now();
    const partIdMap = new Map<string, string>();
    const clonedParts = src.parts.map((p) => {
      const nextId = makeId('part');
      partIdMap.set(p.id, nextId);
      return {
        ...p,
        id: nextId,
        dimensions: [...p.dimensions] as [number, number, number],
        position: [...p.position] as [number, number, number],
        rotation: [...p.rotation] as [number, number, number],
      };
    });
    const clonedSteps = src.motionSteps.map((s) => ({
      ...s,
      id: makeId('step'),
      partIds: s.partIds.map((pid) => partIdMap.get(pid) ?? pid),
      deltaPosition: s.deltaPosition ? ([...s.deltaPosition] as [number, number, number]) : undefined,
      deltaRotation: s.deltaRotation ? ([...s.deltaRotation] as [number, number, number]) : undefined,
    }));
    const clonedCompartments: HiddenCompartment[] = (src.compartments ?? []).map((c) => ({
      ...c,
      id: makeId('comp'),
      dimensions: [...c.dimensions] as [number, number, number],
      position: [...c.position] as [number, number, number],
      rotation: [...c.rotation] as [number, number, number],
      linkedPartId: c.linkedPartId ? partIdMap.get(c.linkedPartId) : undefined,
    }));
    const copy: IllusionProject = {
      ...src,
      id: makeId('proj'),
      name: `${src.name} (Bản sao)`,
      createdAt: now,
      updatedAt: now,
      parts: clonedParts,
      compartments: clonedCompartments,
      motionSteps: clonedSteps,
    };
    const projects = [copy, ...get().projects];
    saveData(projects, copy.id);
    set({
      projects,
      activeProjectId: copy.id,
      selectedPartId: null,
      selectedCompartmentId: null,
      selectedStepId: copy.motionSteps[0]?.id ?? null,
      pastStack: [],
      futureStack: [],
      isPlaying: false,
      currentTime: 0,
    });
  },

  deleteProject: (id) => {
    const current = get().projects;
    if (current.length <= 1) return;
    const projects = current.filter((p) => p.id !== id);
    const activeProjectId =
      get().activeProjectId === id ? projects[0].id : get().activeProjectId;
    const nextProj = projects.find((p) => p.id === activeProjectId);
    saveData(projects, activeProjectId);
    set({
      projects,
      activeProjectId,
      selectedPartId: null,
      selectedCompartmentId: null,
      selectedStepId: nextProj?.motionSteps[0]?.id ?? null,
      pastStack: [],
      futureStack: [],
      isPlaying: false,
      currentTime: 0,
    });
  },

  importProject: (project) => {
    const projects = [project, ...get().projects];
    saveData(projects, project.id);
    set({
      projects,
      activeProjectId: project.id,
      selectedPartId: null,
      selectedCompartmentId: null,
      selectedStepId: project.motionSteps[0]?.id ?? null,
      projectModalOpen: false,
      pastStack: [],
      futureStack: [],
      isPlaying: false,
      currentTime: 0,
    });
  },

  setAppMode: (mode) => {
    const prev = get().appMode;
    if (prev === mode) return;
    if (mode !== 'simulate') {
      set({
        appMode: mode,
        isPlaying: false,
        gizmoMode: mode === 'design' && get().gizmoMode === 'select' ? 'translate' : get().gizmoMode,
      });
    } else {
      const proj = get().projects.find((p) => p.id === get().activeProjectId);
      set({
        appMode: mode,
        selectedStepId: get().selectedStepId ?? proj?.motionSteps[0]?.id ?? null,
        gizmoMode: 'select',
      });
    }
  },

  setUnit: (unit) => set({ unit }),
  setProjectModalOpen: (open) => set({ projectModalOpen: open }),
  setIdeaModalOpen: (open) => set({ ideaModalOpen: open }),
  loadGeneratedProject: (project, autoSimulate = false) => {
    const projects = [project, ...get().projects];
    saveData(projects, project.id);
    set({
      projects,
      activeProjectId: project.id,
      ideaModalOpen: false,
      projectModalOpen: false,
      selectedPartId: null,
      selectedCompartmentId: null,
      selectedStepId: project.motionSteps[0]?.id ?? null,
      pastStack: [],
      futureStack: [],
      collisionProtection: true,
      collisionNotice: null,
      showCompartments: true,
      appMode: autoSimulate ? 'simulate' : 'design',
      xrayMode: autoSimulate ? true : get().xrayMode,
      gizmoMode: autoSimulate ? 'select' : 'translate',
      currentTime: 0,
      isPlaying: autoSimulate,
      cameraPreset: 'free',
      cameraRequestId: get().cameraRequestId + 1,
    });
  },
  replaceActiveProject: (updated) => {
    const state = get();
    const current = state.projects.find((p) => p.id === state.activeProjectId);
    const pastStack = current
      ? [...state.pastStack.slice(-(MAX_HISTORY - 1)), cloneParts(current.parts)]
      : state.pastStack;
    const nextProject: IllusionProject = {
      ...updated,
      id: state.activeProjectId,
      updatedAt: Date.now(),
    };
    const projects = state.projects.map((p) => (p.id === state.activeProjectId ? nextProject : p));
    saveData(projects, state.activeProjectId);
    set({
      projects,
      pastStack,
      futureStack: [],
      selectedPartId: null,
      selectedCompartmentId: null,
      selectedStepId: nextProject.motionSteps[0]?.id ?? null,
      collisionNotice: null,
      currentTime: 0,
      isPlaying: false,
    });
  },
  setSelectedPartId: (id) =>
    set((s) => ({
      selectedPartId: id,
      selectedCompartmentId: id ? null : s.selectedCompartmentId,
    })),
  setSelectedCompartmentId: (id) =>
    set((s) => ({
      selectedCompartmentId: id,
      selectedPartId: id ? null : s.selectedPartId,
    })),
  setSelectedStepId: (id) => set({ selectedStepId: id }),

  toggleXrayMode: () => set((s) => ({ xrayMode: !s.xrayMode })),
  toggleShowDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
  toggleShowMannequin: () => set((s) => ({ showMannequin: !s.showMannequin })),
  toggleShowCompartments: () => set((s) => ({ showCompartments: !s.showCompartments })),
  toggleStageTheme: () =>
    set((s) => ({ stageTheme: s.stageTheme === 'workshop' ? 'stage' : 'workshop' })),
  toggleShowSightlines: () => set((s) => ({ showSightlines: !s.showSightlines })),
  setGizmoMode: (mode) => set({ gizmoMode: mode }),
  requestCameraPreset: (preset) =>
    set((s) => ({ cameraPreset: preset, cameraRequestId: s.cameraRequestId + 1 })),
  toggleCollisionProtection: () =>
    set((s) => ({
      collisionProtection: !s.collisionProtection,
      collisionNotice: null,
    })),
  clearCollisionNotice: () => set({ collisionNotice: null }),
  autoResolveCollisions: () => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const snapshot = cloneParts(proj.parts);
    const resolved = resolveAllCollisions(proj.parts);
    const projects = state.projects.map((p) =>
      p.id === proj.id ? { ...p, parts: resolved, updatedAt: Date.now() } : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      pastStack: [...state.pastStack.slice(-MAX_HISTORY + 1), snapshot],
      futureStack: [],
      collisionNotice: 'Đã tự động tách các chi tiết bị xuyên vật về vị trí an toàn.',
    });
  },

  addPart: (preset) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const basePart: PropPart = {
      ...preset.part,
      id: makeId('part'),
      dimensions: [...preset.part.dimensions] as [number, number, number],
      position: [...preset.part.position] as [number, number, number],
      rotation: [...preset.part.rotation] as [number, number, number],
    };
    const spawnPos = state.collisionProtection
      ? findClearSpawnPosition(proj.parts, basePart)
      : basePart.position;
    const newPart: PropPart = {
      ...basePart,
      position: spawnPos,
    };
    const snapshot = cloneParts(proj.parts);
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? { ...p, parts: [...p.parts, newPart], updatedAt: Date.now() }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      selectedPartId: newPart.id,
      selectedCompartmentId: null,
      pastStack: [...state.pastStack.slice(-MAX_HISTORY + 1), snapshot],
      futureStack: [],
    });
  },

  updatePart: (id, patch, recordHistory = true) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;

    let appliedPatch = patch;
    let notice: string | null = null;
    if (state.collisionProtection) {
      const { safePatch, blockedBy } = clampPartPatchAgainstObstacles(proj.parts, id, patch);
      appliedPatch = safePatch;
      if (blockedBy) {
        notice = `Đã chặn xuyên vật: chạm ${blockedBy}`;
      }
    }

    const snapshot = recordHistory ? cloneParts(proj.parts) : null;
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            updatedAt: Date.now(),
            parts: p.parts.map((part) => (part.id === id ? { ...part, ...appliedPatch } : part)),
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      collisionNotice: notice ?? state.collisionNotice,
      pastStack: snapshot ? [...state.pastStack.slice(-MAX_HISTORY + 1), snapshot] : state.pastStack,
      futureStack: recordHistory ? [] : state.futureStack,
    });
  },

  deletePart: (id) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const snapshot = cloneParts(proj.parts);
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            updatedAt: Date.now(),
            parts: p.parts.filter((part) => part.id !== id),
            compartments: (p.compartments ?? []).map((c) =>
              c.linkedPartId === id ? { ...c, linkedPartId: undefined } : c
            ),
            motionSteps: p.motionSteps
              .map((s) => ({ ...s, partIds: s.partIds.filter((pid) => pid !== id) }))
              .filter((s) => s.partIds.length > 0),
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      selectedPartId: state.selectedPartId === id ? null : state.selectedPartId,
      pastStack: [...state.pastStack.slice(-MAX_HISTORY + 1), snapshot],
      futureStack: [],
    });
  },

  duplicatePart: (id) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const src = proj.parts.find((p) => p.id === id);
    if (!src) return;
    const snapshot = cloneParts(proj.parts);
    const baseCopy: PropPart = {
      ...src,
      id: makeId('part'),
      name: `${src.name} (Sao)`,
      dimensions: [...src.dimensions] as [number, number, number],
      position: [src.position[0] + 16, src.position[1], src.position[2] + 8],
      rotation: [...src.rotation] as [number, number, number],
    };
    const copy: PropPart = {
      ...baseCopy,
      position: state.collisionProtection
        ? findClearSpawnPosition(proj.parts, baseCopy)
        : baseCopy.position,
    };
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? { ...p, parts: [...p.parts, copy], updatedAt: Date.now() }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      selectedPartId: copy.id,
      pastStack: [...state.pastStack.slice(-MAX_HISTORY + 1), snapshot],
      futureStack: [],
    });
  },

  togglePartVisibility: (id) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const target = proj.parts.find((p) => p.id === id);
    if (!target) return;
    get().updatePart(id, { visible: !target.visible }, false);
  },

  addCompartment: (pose = 'crouched') => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const req = PERFORMER_POSE_META[pose].baseRequiredCm;
    const dims: [number, number, number] = [req[0] + 4, req[1] + 4, req[2] + 4];
    const baseComp: HiddenCompartment = {
      id: makeId('comp'),
      name: `Ngăn giấu người ${(proj.compartments?.length ?? 0) + 1}`,
      dimensions: dims,
      position: [0, Math.round((dims[1] / 2 + 2) * 10) / 10, -45],
      rotation: [0, 0, 0],
      pose,
      performerHeightCm: 165,
      showPerformer: true,
      visible: true,
    };
    const spawnPos = state.collisionProtection
      ? findClearCompartmentSpawn(proj.parts, proj.compartments ?? [], baseComp)
      : baseComp.position;
    const newComp: HiddenCompartment = { ...baseComp, position: spawnPos };
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            compartments: [...(p.compartments ?? []), newComp],
            updatedAt: Date.now(),
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      selectedCompartmentId: newComp.id,
      selectedPartId: null,
      showCompartments: true,
    });
  },

  updateCompartment: (id, patch) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const comps = proj.compartments ?? [];
    let appliedPatch = patch;
    let notice: string | null = null;
    if (state.collisionProtection) {
      const { safePatch, blockedBy } = clampCompartmentPatch(comps, proj.parts, id, patch);
      appliedPatch = safePatch;
      if (blockedBy) {
        notice = `Đã chặn xuyên vật (ngăn giấu): chạm ${blockedBy}`;
      }
    }
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            updatedAt: Date.now(),
            compartments: (p.compartments ?? []).map((c) =>
              c.id === id ? { ...c, ...appliedPatch } : c
            ),
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      collisionNotice: notice ?? state.collisionNotice,
    });
  },

  deleteCompartment: (id) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            updatedAt: Date.now(),
            compartments: (p.compartments ?? []).filter((c) => c.id !== id),
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      selectedCompartmentId:
        state.selectedCompartmentId === id ? null : state.selectedCompartmentId,
    });
  },

  duplicateCompartment: (id) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const src = (proj.compartments ?? []).find((c) => c.id === id);
    if (!src) return;
    const baseCopy: HiddenCompartment = {
      ...src,
      id: makeId('comp'),
      name: `${src.name} (Sao)`,
      dimensions: [...src.dimensions] as [number, number, number],
      position: [src.position[0] + src.dimensions[0] + 10, src.position[1], src.position[2]],
      rotation: [...src.rotation] as [number, number, number],
      linkedPartId: undefined,
    };
    const copy: HiddenCompartment = {
      ...baseCopy,
      position: state.collisionProtection
        ? findClearCompartmentSpawn(proj.parts, proj.compartments ?? [], baseCopy)
        : baseCopy.position,
    };
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            updatedAt: Date.now(),
            compartments: [...(p.compartments ?? []), copy],
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      selectedCompartmentId: copy.id,
      selectedPartId: null,
    });
  },

  toggleCompartmentVisibility: (id) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const target = (proj.compartments ?? []).find((c) => c.id === id);
    if (!target) return;
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            compartments: (p.compartments ?? []).map((c) =>
              c.id === id ? { ...c, visible: !c.visible } : c
            ),
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({ projects });
  },

  undo: () => {
    const state = get();
    if (state.pastStack.length === 0) return;
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const previous = state.pastStack[state.pastStack.length - 1];
    const currentSnapshot = cloneParts(proj.parts);
    const projects = state.projects.map((p) =>
      p.id === proj.id ? { ...p, parts: previous, updatedAt: Date.now() } : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      pastStack: state.pastStack.slice(0, -1),
      futureStack: [currentSnapshot, ...state.futureStack.slice(0, MAX_HISTORY - 1)],
    });
  },

  redo: () => {
    const state = get();
    if (state.futureStack.length === 0) return;
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const next = state.futureStack[0];
    const currentSnapshot = cloneParts(proj.parts);
    const projects = state.projects.map((p) =>
      p.id === proj.id ? { ...p, parts: next, updatedAt: Date.now() } : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      pastStack: [...state.pastStack.slice(-MAX_HISTORY + 1), currentSnapshot],
      futureStack: state.futureStack.slice(1),
    });
  },

  addMotionStep: (partial) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const defaultPartId = state.selectedPartId ?? proj.parts[0]?.id;
    const lastEnd = proj.motionSteps.reduce(
      (max, s) => Math.max(max, s.startTime + s.duration),
      0
    );
    const newStep: MotionStep = {
      id: makeId('step'),
      name: partial?.name ?? `Bước chuyển động ${proj.motionSteps.length + 1}`,
      partIds: partial?.partIds ?? (defaultPartId ? [defaultPartId] : []),
      actionType: partial?.actionType ?? 'translate',
      deltaPosition: partial?.deltaPosition ?? [30, 0, 0],
      deltaRotation: partial?.deltaRotation ?? [0, -90, 0],
      targetOpacity: partial?.targetOpacity ?? 0,
      startTime: partial?.startTime ?? Math.round(lastEnd * 10) / 10,
      duration: partial?.duration ?? 1.2,
      easing: partial?.easing ?? 'easeInOut',
    };
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? { ...p, motionSteps: [...p.motionSteps, newStep], updatedAt: Date.now() }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({ projects, selectedStepId: newStep.id });
  },

  updateMotionStep: (id, patch) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const projects = state.projects.map((p) =>
      p.id === proj.id
        ? {
            ...p,
            updatedAt: Date.now(),
            motionSteps: p.motionSteps.map((step) =>
              step.id === id ? { ...step, ...patch } : step
            ),
          }
        : p
    );
    saveData(projects, state.activeProjectId);
    set({ projects });
  },

  deleteMotionStep: (id) => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) return;
    const remaining = proj.motionSteps.filter((s) => s.id !== id);
    const projects = state.projects.map((p) =>
      p.id === proj.id ? { ...p, motionSteps: remaining, updatedAt: Date.now() } : p
    );
    saveData(projects, state.activeProjectId);
    set({
      projects,
      selectedStepId: state.selectedStepId === id ? remaining[0]?.id ?? null : state.selectedStepId,
    });
  },

  setCurrentTime: (t) => {
    const proj = get().projects.find((p) => p.id === get().activeProjectId);
    const duration = getProjectDuration(proj?.motionSteps ?? []);
    const clamped = Math.max(0, Math.min(duration, t));
    set({ currentTime: clamped });
  },

  advanceSimulation: (deltaSeconds) => {
    const state = get();
    if (!state.isPlaying) return;
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    const duration = getProjectDuration(proj?.motionSteps ?? []);
    const next = state.currentTime + deltaSeconds * state.playbackSpeed;
    if (next >= duration) {
      if (state.loopPlayback) {
        set({ currentTime: 0 });
      } else {
        set({ currentTime: duration, isPlaying: false });
      }
    } else {
      set({ currentTime: next });
    }
  },

  togglePlay: () => {
    const state = get();
    const proj = state.projects.find((p) => p.id === state.activeProjectId);
    const duration = getProjectDuration(proj?.motionSteps ?? []);
    if (!state.isPlaying && state.currentTime >= duration - 0.05) {
      set({ isPlaying: true, currentTime: 0 });
    } else {
      set({ isPlaying: !state.isPlaying });
    }
  },

  stopSimulation: () => set({ isPlaying: false, currentTime: 0 }),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),
  toggleLoopPlayback: () => set((s) => ({ loopPlayback: !s.loopPlayback })),
}));

export function useActiveProject(): IllusionProject {
  return useProjectStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
}
