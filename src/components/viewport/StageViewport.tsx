import { useEffect, useMemo, useRef } from 'react';
import { Environment, Grid, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  AlignBottom,
  ArrowsOutCardinal,
  ArrowsOutSimple,
  ArrowClockwise,
  Copy,
  Cursor,
  Eye,
  Person,
  Play,
  Ruler,
  ShieldCheck,
  Trash,
  UserCircleDashed,
  Warning,
  Wrench,
} from '@phosphor-icons/react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useActiveProject, useProjectStore } from '../../store/useProjectStore';
import type { CameraPreset } from '../../types/illusion';
import { evaluateSceneAtTime } from '../../utils/collision';
import { calculateProjectSummary, formatLength, formatWeight } from '../../utils/physics';
import { CompartmentMesh } from './CompartmentMesh';
import { DimensionGuides } from './DimensionGuides';
import { HumanReference } from './HumanReference';
import { PropPartMesh } from './PropPartMesh';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number]; label: string }
> = {
  free: { pos: [2.5, 1.85, 3.2], target: [0, 0.9, 0], label: '3D' },
  front: { pos: [0, 1.15, 3.6], target: [0, 0.95, 0], label: 'Khán giả' },
  back: { pos: [0, 1.15, -3.6], target: [0, 0.95, 0], label: 'Hậu trường' },
  left: { pos: [-3.5, 1.15, 0], target: [0, 0.95, 0], label: 'Bên' },
  top: { pos: [0, 4.3, 0.02], target: [0, 0.6, 0], label: 'Trên' },
};

function CameraRig({ controlsRef }: { controlsRef: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree();
  const cameraPreset = useProjectStore((s) => s.cameraPreset);
  const cameraRequestId = useProjectStore((s) => s.cameraRequestId);

  const desiredPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.free.pos));
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_PRESETS.free.target));
  const animatingRef = useRef(false);

  useEffect(() => {
    if (cameraRequestId === 0) return;
    const preset = CAMERA_PRESETS[cameraPreset];
    desiredPos.current.set(...preset.pos);
    desiredTarget.current.set(...preset.target);
    animatingRef.current = true;
  }, [cameraPreset, cameraRequestId]);

  useFrame((_, delta) => {
    if (!animatingRef.current) return;
    const alpha = Math.min(1, delta * 7);
    camera.position.lerp(desiredPos.current, alpha);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget.current, alpha);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(desiredPos.current) < 0.02) {
      animatingRef.current = false;
    }
  });

  return null;
}

function SimulationTicker() {
  const advanceSimulation = useProjectStore((s) => s.advanceSimulation);
  useFrame((_, delta) => {
    advanceSimulation(Math.min(delta, 0.1));
  });
  return null;
}

function AudienceFloorMarker() {
  return (
    <group position={[0, 0.004, 1.65]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.4, 0.02]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.45} />
      </mesh>
      <mesh position={[0, 0, 0.08]} rotation={[-Math.PI / 2, 0, Math.PI]}>
        <coneGeometry args={[0.06, 0.1, 3]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

export function StageViewport() {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const project = useActiveProject();

  const appMode = useProjectStore((s) => s.appMode);
  const setAppMode = useProjectStore((s) => s.setAppMode);
  const setCurrentTime = useProjectStore((s) => s.setCurrentTime);
  const togglePlay = useProjectStore((s) => s.togglePlay);
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const currentTime = useProjectStore((s) => (s.appMode === 'simulate' ? s.currentTime : 0));
  const unit = useProjectStore((s) => s.unit);
  const selectedPartId = useProjectStore((s) => s.selectedPartId);
  const setSelectedPartId = useProjectStore((s) => s.setSelectedPartId);
  const updatePart = useProjectStore((s) => s.updatePart);
  const duplicatePart = useProjectStore((s) => s.duplicatePart);
  const deletePart = useProjectStore((s) => s.deletePart);
  const selectedCompartmentId = useProjectStore((s) => s.selectedCompartmentId);
  const setSelectedCompartmentId = useProjectStore((s) => s.setSelectedCompartmentId);
  const updateCompartment = useProjectStore((s) => s.updateCompartment);
  const duplicateCompartment = useProjectStore((s) => s.duplicateCompartment);
  const deleteCompartment = useProjectStore((s) => s.deleteCompartment);
  const xrayMode = useProjectStore((s) => s.xrayMode);
  const toggleXrayMode = useProjectStore((s) => s.toggleXrayMode);
  const showDimensions = useProjectStore((s) => s.showDimensions);
  const toggleShowDimensions = useProjectStore((s) => s.toggleShowDimensions);
  const showMannequin = useProjectStore((s) => s.showMannequin);
  const toggleShowMannequin = useProjectStore((s) => s.toggleShowMannequin);
  const showCompartments = useProjectStore((s) => s.showCompartments);
  const toggleShowCompartments = useProjectStore((s) => s.toggleShowCompartments);
  const collisionProtection = useProjectStore((s) => s.collisionProtection);
  const toggleCollisionProtection = useProjectStore((s) => s.toggleCollisionProtection);
  const collisionNotice = useProjectStore((s) => s.collisionNotice);
  const clearCollisionNotice = useProjectStore((s) => s.clearCollisionNotice);
  const autoResolveCollisions = useProjectStore((s) => s.autoResolveCollisions);
  const gizmoMode = useProjectStore((s) => s.gizmoMode);
  const setGizmoMode = useProjectStore((s) => s.setGizmoMode);
  const cameraPreset = useProjectStore((s) => s.cameraPreset);
  const requestCameraPreset = useProjectStore((s) => s.requestCameraPreset);

  useEffect(() => {
    if (!collisionNotice) return;
    const timer = window.setTimeout(clearCollisionNotice, 3200);
    return () => window.clearTimeout(timer);
  }, [collisionNotice, clearCollisionNotice]);

  const summary = useMemo(() => calculateProjectSummary(project.parts), [project.parts]);
  const selectedPart = useMemo(
    () => project.parts.find((p) => p.id === selectedPartId) ?? null,
    [project.parts, selectedPartId]
  );
  const selectedCompartment = useMemo(
    () => (project.compartments ?? []).find((c) => c.id === selectedCompartmentId) ?? null,
    [project.compartments, selectedCompartmentId]
  );

  const handleQuickPlay = () => {
    setAppMode('simulate');
    setCurrentTime(0);
    if (!isPlaying) togglePlay();
  };

  const handleQuickSnapFloor = () => {
    if (selectedPart) {
      updatePart(selectedPart.id, {
        position: [
          selectedPart.position[0],
          Math.round((selectedPart.dimensions[1] / 2) * 10) / 10,
          selectedPart.position[2],
        ],
      });
    } else if (selectedCompartment) {
      updateCompartment(selectedCompartment.id, {
        position: [
          selectedCompartment.position[0],
          Math.round((selectedCompartment.dimensions[1] / 2) * 10) / 10,
          selectedCompartment.position[2],
        ],
      });
    }
  };

  // Single authoritative scene evaluation & collision check per render/frame
  const compartments = project.compartments ?? [];
  const sceneEval = useMemo(
    () =>
      evaluateSceneAtTime(
        project.parts,
        appMode === 'simulate' ? project.motionSteps : [],
        appMode === 'simulate' ? currentTime : 0,
        collisionProtection,
        showCompartments ? compartments : []
      ),
    [project.parts, project.motionSteps, compartments, showCompartments, appMode, currentTime, collisionProtection]
  );

  const overlapCount =
    sceneEval.collisions.length +
    sceneEval.floorViolations.length +
    sceneEval.compartmentCollisions.length;
  const blockedCount = sceneEval.blockedMotions.length;

  // Place mannequin neatly beside the prop without overlapping
  const mannequinOffsetX = Math.min(-1.15, summary.bounds.min[0] / 100 - 0.65);

  return (
    <div className="relative isolate z-0 h-full w-full overflow-hidden bg-[#0f1116]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [2.5, 1.85, 3.2], fov: 42, near: 0.05, far: 40 }}
        onPointerMissed={() => {
          setSelectedPartId(null);
          setSelectedCompartmentId(null);
        }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      >
        <color attach="background" args={['#0f1116']} />
        <fog attach="fog" args={['#0f1116', 9, 22]} />

        {/* Procedural offline stage reflections (no external HDR network fetches) */}
        <Environment resolution={256} frames={1} environmentIntensity={0.75}>
          <Lightformer
            form="rect"
            intensity={2.2}
            position={[0, 6, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[10, 6, 1]}
            color="#f8fafc"
          />
          <Lightformer
            form="rect"
            intensity={1.6}
            position={[5, 3, 4]}
            rotation={[0, -Math.PI / 3, 0]}
            scale={[6, 4, 1]}
            color="#fde68a"
          />
          <Lightformer
            form="rect"
            intensity={1.2}
            position={[-5, 2.5, 2]}
            rotation={[0, Math.PI / 2.5, 0]}
            scale={[6, 4, 1]}
            color="#bae6fd"
          />
          <Lightformer
            form="rect"
            intensity={0.9}
            position={[0, 2, -5]}
            scale={[8, 3, 1]}
            color="#cbd5e1"
          />
        </Environment>

        {/* Stage lighting */}
        <ambientLight intensity={0.42} />
        <hemisphereLight args={['#e2e8f0', '#181c24', 0.55]} />
        <directionalLight
          position={[4, 6.5, 4.5]}
          intensity={1.65}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={1}
          shadow-camera-far={20}
          shadow-camera-left={-3}
          shadow-camera-right={3}
          shadow-camera-top={3}
          shadow-camera-bottom={-1}
          shadow-bias={-0.0004}
        />
        <pointLight position={[-3, 2.8, 3]} intensity={1.1} color="#fef3c7" decay={2} distance={10} />
        <pointLight position={[0, 3, -3.5]} intensity={0.9} color="#cbd5e1" decay={2} distance={10} />

        {/* Stage floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[28, 28]} />
          <meshStandardMaterial color="#141820" roughness={0.88} metalness={0.08} />
        </mesh>

        <Grid
          position={[0, 0.002, 0]}
          args={[16, 16]}
          cellSize={0.2}
          cellThickness={0.5}
          cellColor="#232936"
          sectionSize={1}
          sectionThickness={1}
          sectionColor="#333c4f"
          fadeDistance={12}
          fadeStrength={1.2}
          infiniteGrid
        />

        <AudienceFloorMarker />

        {/* Illusion prop parts */}
        {project.parts.map((part) => (
          <PropPartMesh
            key={part.id}
            part={part}
            evaluatedTransform={
              sceneEval.transforms[part.id] ?? {
                position: part.position,
                rotation: part.rotation,
                opacityMultiplier: 1,
              }
            }
            isSelected={part.id === selectedPartId}
            isColliding={sceneEval.collidingPartIds.has(part.id)}
          />
        ))}

        {/* Hidden performer compartments */}
        {showCompartments &&
          compartments.map((comp) => (
            <CompartmentMesh
              key={comp.id}
              compartment={comp}
              evaluatedTransform={
                sceneEval.compartmentTransforms[comp.id] ?? {
                  position: comp.position,
                  rotation: comp.rotation,
                }
              }
              isSelected={comp.id === selectedCompartmentId}
              isColliding={sceneEval.collidingCompartmentIds.has(comp.id)}
            />
          ))}

        {/* Scale Mannequin */}
        <HumanReference visible={showMannequin} offsetX={mannequinOffsetX} />

        {/* Dimension guides */}
        <DimensionGuides
          visible={showDimensions}
          parts={project.parts}
          selectedPart={selectedPart}
          unit={unit}
        />

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          target={[0, 0.9, 0]}
          maxPolarAngle={Math.PI / 2 - 0.02}
          minDistance={0.6}
          maxDistance={12}
        />
        <CameraRig controlsRef={controlsRef} />
        <SimulationTicker />
      </Canvas>

      {/* Top-Left Floating Viewport Controls */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        {appMode === 'design' && (
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-[#2a303d] bg-[#171a21]/92 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setGizmoMode('select')}
              title="Chỉ chọn bộ phận (Q)"
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                gizmoMode === 'select'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
              }`}
            >
              <Cursor size={14} weight="bold" />
              Chọn
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode('translate')}
              title="Kéo chuột để di chuyển trên 3D (W)"
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                gizmoMode === 'translate'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
              }`}
            >
              <ArrowsOutCardinal size={14} weight="bold" />
              Di chuyển
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode('scale')}
              title="Kéo chuột để tăng/giảm kích cỡ (R)"
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                gizmoMode === 'scale'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
              }`}
            >
              <ArrowsOutSimple size={14} weight="bold" />
              Kích cỡ
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode('rotate')}
              title="Kéo chuột để xoay quanh bản lề (E)"
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                gizmoMode === 'rotate'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
              }`}
            >
              <ArrowClockwise size={14} weight="bold" />
              Xoay
            </button>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-[#2a303d] bg-[#171a21]/92 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={toggleXrayMode}
            title="Làm mờ vỏ để soi cơ chế bí mật bên trong"
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              xrayMode
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <Eye size={14} weight={xrayMode ? 'duotone' : 'regular'} />
            X-Ray
          </button>
          <button
            type="button"
            onClick={toggleShowDimensions}
            title="Hiện đường đo kích thước"
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              showDimensions
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <Ruler size={14} weight={showDimensions ? 'duotone' : 'regular'} />
            Kích thước
          </button>
          <button
            type="button"
            onClick={toggleShowMannequin}
            title="Hiện người mẫu chuẩn 170 cm"
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              showMannequin
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <Person size={14} weight={showMannequin ? 'duotone' : 'regular'} />
            170 cm
          </button>
          <button
            type="button"
            onClick={toggleShowCompartments}
            title="Hiện/ẩn các ngăn giấu người và diễn viên bên trong đạo cụ"
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              showCompartments
                ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <UserCircleDashed size={14} weight={showCompartments ? 'duotone' : 'regular'} />
            Ngăn giấu
          </button>
          <button
            type="button"
            onClick={toggleCollisionProtection}
            title="Khóa vật cản thực tế — ngăn tuyệt đối vật đi xuyên vật hoặc lún sàn"
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              collisionProtection
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'text-slate-300 hover:bg-[#1f242e] hover:text-white'
            }`}
          >
            <ShieldCheck size={14} weight={collisionProtection ? 'duotone' : 'regular'} />
            Chống xuyên vật
          </button>
        </div>
      </div>

      {/* Transient Design-Mode Clamp Toast */}
      {collisionNotice && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-lg border border-amber-500/50 bg-[#171a21]/95 px-3 py-1.5 text-xs font-medium text-amber-200 shadow-xl backdrop-blur-md">
          {collisionNotice}
        </div>
      )}

      {/* Top-Right Compact Spec & Collision Status Badges */}
      <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-3 rounded-lg border border-[#2a303d] bg-[#171a21]/90 px-3 py-1.5 font-mono text-[11px] backdrop-blur-md tabular-nums">
          <div className="text-slate-400">
            D×C×R{' '}
            <span className="font-medium text-slate-100">
              {formatLength(summary.bounds.size[0], unit, false)}×
              {formatLength(summary.bounds.size[1], unit, false)}×
              {formatLength(summary.bounds.size[2], unit)}
            </span>
          </div>
          <div className="h-3 w-px bg-[#2a303d]" />
          <div className="text-slate-400">
            Nặng{' '}
            <span className="font-semibold text-amber-400">
              {formatWeight(summary.totalWeightKg)}
            </span>
          </div>
        </div>

        {overlapCount === 0 && blockedCount === 0 && (
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-[#171a21]/90 px-2.5 py-1 text-[11px] font-medium text-emerald-300 backdrop-blur-md">
              <ShieldCheck size={13} weight="fill" />
              0 xuyên vật
            </div>
            {appMode === 'design' && project.motionSteps.length > 0 && (
              <button
                type="button"
                onClick={handleQuickPlay}
                className="pointer-events-auto flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                <Play size={11} weight="fill" />
                Phát mô phỏng
              </button>
            )}
          </div>
        )}

        {blockedCount > 0 && (
          <div className="flex max-w-[300px] items-start gap-1.5 rounded-md border border-amber-500/50 bg-[#171a21]/95 px-2.5 py-1 text-[11px] text-amber-200 backdrop-blur-md">
            <Warning size={13} weight="fill" className="mt-0.5 shrink-0 text-amber-400" />
            <span className="truncate">
              Chạm vật cản ({blockedCount}): {sceneEval.blockedMotions[0].movingPartName} →{' '}
              {sceneEval.blockedMotions[0].obstacleName}
            </span>
          </div>
        )}

        {overlapCount > 0 && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-red-500/50 bg-[#171a21]/95 px-2.5 py-1 text-[11px] text-red-300 backdrop-blur-md">
            <Warning size={13} weight="fill" className="shrink-0 text-red-400" />
            <span>
              Xuyên vật ({overlapCount})
              {sceneEval.compartmentCollisions[0]
                ? `: ${sceneEval.compartmentCollisions[0].compartmentName} / ${sceneEval.compartmentCollisions[0].obstacleName}`
                : sceneEval.collisions[0]
                ? `: ${sceneEval.collisions[0].partAName} / ${sceneEval.collisions[0].partBName}`
                : sceneEval.floorViolations[0]
                ? `: ${sceneEval.floorViolations[0].partName} lún sàn`
                : ''}
            </span>
            {appMode === 'design' && (
              <button
                type="button"
                onClick={autoResolveCollisions}
                className="flex shrink-0 items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-200 transition hover:bg-red-500/35"
              >
                <Wrench size={11} weight="bold" />
                Tách ngay
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom-Center Quick Selection Bar */}
      {appMode === 'design' && (selectedPart || selectedCompartment) && (
        <div className="absolute bottom-12 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-[#2a303d] bg-[#171a21]/95 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
          <span className="max-w-[160px] truncate pr-1.5 text-[11px] font-medium text-slate-200">
            {selectedPart ? selectedPart.name : selectedCompartment?.name}
          </span>
          <div className="h-3.5 w-px bg-[#2a303d]" />
          <button
            type="button"
            onClick={handleQuickSnapFloor}
            title="Đặt sát mặt sàn Y = 0"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500/15"
          >
            <AlignBottom size={13} weight="bold" />
            Sát sàn
          </button>
          <button
            type="button"
            onClick={() =>
              selectedPart
                ? duplicatePart(selectedPart.id)
                : selectedCompartment && duplicateCompartment(selectedCompartment.id)
            }
            title="Nhân bản"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-[#1f242e]"
          >
            <Copy size={13} />
            Nhân bản
          </button>
          <button
            type="button"
            onClick={() =>
              selectedPart
                ? deletePart(selectedPart.id)
                : selectedCompartment && deleteCompartment(selectedCompartment.id)
            }
            title="Xóa"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-red-300 transition hover:bg-red-500/15"
          >
            <Trash size={13} />
            Xóa
          </button>
        </div>
      )}

      {/* Bottom-Left subtle audience orientation cue */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-md border border-[#2a303d]/80 bg-[#171a21]/80 px-2.5 py-1 text-[11px] text-slate-400 backdrop-blur-sm">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
        Vạch vàng: hướng <span className="font-medium text-slate-200">Khán giả</span>
        {appMode === 'design' && (
          <span className="text-slate-500">
            • Kéo trục: di chuyển (W), kích cỡ (R), xoay (E)
          </span>
        )}
      </div>

      {/* Bottom-Right Camera Presets */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-0.5 rounded-lg border border-[#2a303d] bg-[#171a21]/92 p-1 backdrop-blur-md">
        {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => requestCameraPreset(key)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              cameraPreset === key
                ? 'bg-[#2a303d] text-amber-300'
                : 'text-slate-400 hover:bg-[#1f242e] hover:text-slate-200'
            }`}
          >
            {CAMERA_PRESETS[key].label}
          </button>
        ))}
      </div>
    </div>
  );
}
