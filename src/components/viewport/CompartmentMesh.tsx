import { useEffect, useState } from 'react';
import { Edges, Html, TransformControls } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useProjectStore } from '../../store/useProjectStore';
import type { HiddenCompartment, PerformerPose } from '../../types/illusion';
import {
  type CompartmentTransform,
  evaluateCompartmentFit,
  PERFORMER_POSE_META,
} from '../../utils/collision';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function PerformerFigure({
  pose,
  heightCm,
  color,
}: {
  pose: PerformerPose;
  heightCm: number;
  color: string;
}) {
  const s = Math.max(0.75, Math.min(1.25, heightCm / 165));
  const headColor = color;
  const matProps = {
    color,
    roughness: 0.55,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
  };

  if (pose === 'standing') {
    return (
      <group scale={[s, s, s]}>
        {/* Feet & legs */}
        <mesh position={[-0.075, -0.4, 0]}>
          <capsuleGeometry args={[0.048, 0.66, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0.075, -0.4, 0]}>
          <capsuleGeometry args={[0.048, 0.66, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Torso */}
        <mesh position={[0, 0.24, 0]}>
          <capsuleGeometry args={[0.12, 0.34, 6, 12]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Arms */}
        <mesh position={[-0.165, 0.2, 0]} rotation={[0, 0, -0.05]}>
          <capsuleGeometry args={[0.036, 0.44, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0.165, 0.2, 0]} rotation={[0, 0, 0.05]}>
          <capsuleGeometry args={[0.036, 0.44, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Head */}
        <mesh position={[0, 0.67, 0]}>
          <sphereGeometry args={[0.095, 16, 16]} />
          <meshStandardMaterial {...matProps} color={headColor} />
        </mesh>
      </group>
    );
  }

  if (pose === 'zig_zag_lean') {
    // Narrow S-lean tucked neatly inside a slim vertical rear baffle (34 x 164 x 26 cm)
    return (
      <group scale={[s, s, s]}>
        {/* Legs slightly angled */}
        <mesh position={[-0.06, -0.39, 0.015]} rotation={[0, 0, 0.06]}>
          <capsuleGeometry args={[0.044, 0.64, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0.06, -0.39, -0.01]} rotation={[0, 0, 0.04]}>
          <capsuleGeometry args={[0.044, 0.64, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Torso leaned slightly sideways into rear spine */}
        <mesh position={[0.02, 0.22, 0]} rotation={[0, 0, -0.09]}>
          <capsuleGeometry args={[0.105, 0.34, 6, 12]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Arms pressed close in front of torso */}
        <mesh position={[-0.085, 0.2, 0.065]} rotation={[0.15, 0, -0.06]}>
          <capsuleGeometry args={[0.032, 0.4, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0.1, 0.2, 0.065]} rotation={[0.15, 0, 0.06]}>
          <capsuleGeometry args={[0.032, 0.4, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Head tucked inline */}
        <mesh position={[-0.015, 0.64, 0]}>
          <sphereGeometry args={[0.088, 16, 16]} />
          <meshStandardMaterial {...matProps} color={headColor} />
        </mesh>
      </group>
    );
  }

  if (pose === 'crouched') {
    // Tightly crouched performer inside ~50 x 56 x 38 cm chamber
    return (
      <group scale={[s, s, s]}>
        {/* Folded thighs & calves tucked */}
        <mesh position={[-0.085, -0.14, 0.02]} rotation={[Math.PI / 2 - 0.28, 0, 0]}>
          <capsuleGeometry args={[0.048, 0.2, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0.085, -0.14, 0.02]} rotation={[Math.PI / 2 - 0.28, 0, 0]}>
          <capsuleGeometry args={[0.048, 0.2, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Angled hunched torso */}
        <mesh position={[0, -0.01, -0.06]} rotation={[0.55, 0, 0]}>
          <capsuleGeometry args={[0.105, 0.22, 6, 12]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Arms hugging knees */}
        <mesh position={[-0.13, -0.04, 0.04]} rotation={[1.05, 0, -0.1]}>
          <capsuleGeometry args={[0.034, 0.22, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0.13, -0.04, 0.04]} rotation={[1.05, 0, 0.1]}>
          <capsuleGeometry args={[0.034, 0.22, 6, 10]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* Head tucked low & forward */}
        <mesh position={[0, 0.17, 0.04]}>
          <sphereGeometry args={[0.086, 16, 16]} />
          <meshStandardMaterial {...matProps} color={headColor} />
        </mesh>
      </group>
    );
  }

  // 'lying' — horizontal figure along X axis (~158 x 30 x 42 cm)
  return (
    <group scale={[s, s, s]}>
      {/* Head at -X */}
      <mesh position={[-0.63, 0.01, 0]}>
        <sphereGeometry args={[0.088, 16, 16]} />
        <meshStandardMaterial {...matProps} color={headColor} />
      </mesh>
      {/* Torso along X */}
      <mesh position={[-0.24, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.105, 0.34, 6, 12]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      {/* Arms tucked alongside torso */}
      <mesh position={[-0.22, 0.02, 0.14]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.034, 0.36, 6, 10]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      <mesh position={[-0.22, 0.02, -0.14]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.034, 0.36, 6, 10]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      {/* Straight legs toward +X */}
      <mesh position={[0.32, -0.01, 0.068]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.045, 0.62, 6, 10]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      <mesh position={[0.32, -0.01, -0.068]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.045, 0.62, 6, 10]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
    </group>
  );
}

interface CompartmentMeshProps {
  compartment: HiddenCompartment;
  evaluatedTransform: CompartmentTransform;
  isSelected: boolean;
  isColliding: boolean;
}

export function CompartmentMesh({
  compartment,
  evaluatedTransform,
  isSelected,
  isColliding,
}: CompartmentMeshProps) {
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);

  const appMode = useProjectStore((s) => s.appMode);
  const xrayMode = useProjectStore((s) => s.xrayMode);
  const gizmoMode = useProjectStore((s) => s.gizmoMode);
  const setSelectedCompartmentId = useProjectStore((s) => s.setSelectedCompartmentId);
  const updateCompartment = useProjectStore((s) => s.updateCompartment);

  useEffect(() => {
    return () => {
      if (document.body.style.cursor === 'grab' || document.body.style.cursor === 'pointer') {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  if (!compartment.visible) return null;

  const fit = evaluateCompartmentFit(compartment);
  const w = Math.max(0.05, compartment.dimensions[0] / 100);
  const h = Math.max(0.05, compartment.dimensions[1] / 100);
  const d = Math.max(0.05, compartment.dimensions[2] / 100);

  const rx = evaluatedTransform.rotation[0] * DEG_TO_RAD;
  const ry = evaluatedTransform.rotation[1] * DEG_TO_RAD;
  const rz = evaluatedTransform.rotation[2] * DEG_TO_RAD;

  // Color hierarchy: Crimson = collision, Amber = too tight, Cyan = ergonomic OK
  const chamberColor = isColliding
    ? '#ef4444'
    : !fit.fits
    ? '#f59e0b'
    : '#06b6d4';
  const performerColor = isColliding
    ? '#fca5a5'
    : !fit.fits
    ? '#fcd34d'
    : '#67e8f9';

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setSelectedCompartmentId(compartment.id);
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (appMode !== 'design') return;
    e.stopPropagation();
    document.body.style.cursor = gizmoMode === 'select' ? 'pointer' : 'grab';
  };

  const handlePointerOut = () => {
    document.body.style.cursor = 'auto';
  };

  const commitTransform = () => {
    if (!groupObj) return;

    if (gizmoMode === 'scale') {
      const nextDims: [number, number, number] = [
        Math.max(10, Math.round(compartment.dimensions[0] * Math.abs(groupObj.scale.x) * 10) / 10),
        Math.max(10, Math.round(compartment.dimensions[1] * Math.abs(groupObj.scale.y) * 10) / 10),
        Math.max(10, Math.round(compartment.dimensions[2] * Math.abs(groupObj.scale.z) * 10) / 10),
      ];
      groupObj.scale.set(1, 1, 1);
      updateCompartment(compartment.id, {
        dimensions: nextDims,
        position: [
          Math.round(groupObj.position.x * 1000) / 10,
          Math.round(groupObj.position.y * 1000) / 10,
          Math.round(groupObj.position.z * 1000) / 10,
        ],
      });
    } else {
      updateCompartment(compartment.id, {
        position: [
          Math.round(groupObj.position.x * 1000) / 10,
          Math.round(groupObj.position.y * 1000) / 10,
          Math.round(groupObj.position.z * 1000) / 10,
        ],
        rotation: [
          Math.round(groupObj.rotation.x * RAD_TO_DEG * 10) / 10,
          Math.round(groupObj.rotation.y * RAD_TO_DEG * 10) / 10,
          Math.round(groupObj.rotation.z * RAD_TO_DEG * 10) / 10,
        ],
      });
    }

    // Snap immediately to post-clamp store state
    const st = useProjectStore.getState();
    const activeProj = st.projects.find((p) => p.id === st.activeProjectId);
    const latest = (activeProj?.compartments ?? []).find((c) => c.id === compartment.id);
    if (latest) {
      groupObj.position.set(
        latest.position[0] / 100,
        latest.position[1] / 100,
        latest.position[2] / 100
      );
      groupObj.rotation.set(
        latest.rotation[0] * DEG_TO_RAD,
        latest.rotation[1] * DEG_TO_RAD,
        latest.rotation[2] * DEG_TO_RAD
      );
      groupObj.scale.set(1, 1, 1);
    }
  };

  const showBadge = isSelected || xrayMode || isColliding;
  const showGizmo = isSelected && appMode === 'design' && gizmoMode !== 'select';

  return (
    <>
      <group
        ref={setGroupObj}
        position={[
          evaluatedTransform.position[0] / 100,
          evaluatedTransform.position[1] / 100,
          evaluatedTransform.position[2] / 100,
        ]}
        rotation={[rx, ry, rz]}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        {/* Translucent interior volume */}
        <mesh renderOrder={2}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial
            color={chamberColor}
            transparent
            opacity={isSelected ? 0.24 : xrayMode ? 0.19 : 0.12}
            depthWrite={false}
            roughness={0.4}
          />
          <Edges
            scale={1.002}
            color={isSelected ? '#ffffff' : chamberColor}
          />
        </mesh>

        {/* Articulated hidden performer figure */}
        {compartment.showPerformer && (
          <PerformerFigure
            pose={compartment.pose}
            heightCm={compartment.performerHeightCm}
            color={performerColor}
          />
        )}

        {/* Compact status badge */}
        {showBadge && (
          <Html position={[0, h / 2 + 0.14, 0]} center zIndexRange={[10, 0]}>
            <div
              className={`pointer-events-none select-none whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium shadow-lg backdrop-blur-sm ${
                isColliding
                  ? 'border-red-500/70 bg-red-950/90 text-red-200'
                  : !fit.fits
                  ? 'border-amber-500/70 bg-amber-950/90 text-amber-200'
                  : 'border-cyan-500/60 bg-[#0d1921]/92 text-cyan-200'
              }`}
            >
              {compartment.name} • {PERFORMER_POSE_META[compartment.pose].shortLabel}{' '}
              {compartment.performerHeightCm}cm •{' '}
              {isColliding ? 'VA CHẠM' : fit.fits ? 'Đạt chuẩn' : 'Chật'}
            </div>
          </Html>
        )}
      </group>

      {showGizmo && groupObj && (
        <TransformControls
          object={groupObj}
          mode={gizmoMode}
          size={0.7}
          onMouseUp={commitTransform}
        />
      )}
    </>
  );
}
