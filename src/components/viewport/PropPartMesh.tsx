import { useEffect, useMemo, useState } from 'react';
import { Edges, TransformControls } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { STAGE_MATERIALS } from '../../data/materials';
import { useProjectStore } from '../../store/useProjectStore';
import type { PropPart } from '../../types/illusion';
import { type EvaluatedTransform, getPivotOffsetCm } from '../../utils/animation';
import { computePartWorldFrame } from '../../utils/collision';
import { getMaterialTextures } from '../../utils/textures';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

interface PropPartMeshProps {
  part: PropPart;
  evaluatedTransform: EvaluatedTransform;
  isSelected: boolean;
  isColliding: boolean;
}

export function PropPartMesh({
  part,
  evaluatedTransform,
  isSelected,
  isColliding,
}: PropPartMeshProps) {
  const [groupObj, setGroupObj] = useState<THREE.Group | null>(null);

  const appMode = useProjectStore((s) => s.appMode);
  const xrayMode = useProjectStore((s) => s.xrayMode);
  const gizmoMode = useProjectStore((s) => s.gizmoMode);
  const setSelectedPartId = useProjectStore((s) => s.setSelectedPartId);
  const updatePart = useProjectStore((s) => s.updatePart);

  const materialDef = STAGE_MATERIALS[part.materialId];
  const color = part.colorOverride || materialDef.defaultColor;

  const transform = evaluatedTransform;

  const w = Math.max(0.005, part.dimensions[0] / 100);
  const h = Math.max(0.005, part.dimensions[1] / 100);
  const d = Math.max(0.005, part.dimensions[2] / 100);

  const pivotOffsetCm = getPivotOffsetCm(part.dimensions, part.pivot);
  const px = pivotOffsetCm[0] / 100;
  const py = pivotOffsetCm[1] / 100;
  const pz = pivotOffsetCm[2] / 100;

  const rx = transform.rotation[0] * DEG_TO_RAD;
  const ry = transform.rotation[1] * DEG_TO_RAD;
  const rz = transform.rotation[2] * DEG_TO_RAD;

  // Fixed world-space hinge pivot = center + UNROTATED pivotOffset.
  // Rotating the outer group swings the mesh center accurately around the hinge!
  const pivotWorldPos = useMemo(() => {
    const frame = computePartWorldFrame(part, transform);
    return [
      frame.pivotWorldCm.x / 100,
      frame.pivotWorldCm.y / 100,
      frame.pivotWorldCm.z / 100,
    ] as [number, number, number];
  }, [part, transform.position, transform.rotation]);

  // X-Ray & opacity logic
  const isShellXray = xrayMode && part.role === 'shell';
  const isSecretXray = xrayMode && part.role === 'secret';

  const finalOpacity = Math.max(
    0.04,
    (isShellXray ? 0.2 : materialDef.opacity) * transform.opacityMultiplier
  );
  const isTransparent =
    isShellXray || materialDef.transparent || transform.opacityMultiplier < 0.99;

  // Custom wedge geometry
  const wedgeGeo = useMemo(() => {
    if (part.shape !== 'wedge') return null;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -h / 2);
    shape.lineTo(w / 2, -h / 2);
    shape.lineTo(-w / 2, h / 2);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: false,
    });
    geo.translate(0, 0, -d / 2);
    geo.computeVertexNormals();
    return geo;
  }, [part.shape, w, h, d]);

  // Custom pleated curtain geometry
  const curtainGeo = useMemo(() => {
    if (part.shape !== 'curtain') return null;
    const segX = 28;
    const geo = new THREE.PlaneGeometry(w, h, segX, 1);
    const pos = geo.attributes.position;
    const amp = Math.min(d * 0.45, 0.032);
    const freq = Math.max(4, Math.round(w * 7));
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const u = (x + w / 2) / w;
      const z = Math.sin(u * Math.PI * 2 * freq) * amp;
      pos.setZ(i, z);
    }
    geo.computeVertexNormals();
    return geo;
  }, [part.shape, w, h, d]);

  useEffect(() => {
    return () => {
      wedgeGeo?.dispose();
    };
  }, [wedgeGeo]);

  useEffect(() => {
    return () => {
      curtainGeo?.dispose();
    };
  }, [curtainGeo]);

  useEffect(() => {
    return () => {
      if (document.body.style.cursor === 'grab' || document.body.style.cursor === 'pointer') {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  if (!part.visible) return null;

  const handleSelect = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setSelectedPartId(part.id);
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (appMode !== 'design' || part.locked) return;
    e.stopPropagation();
    document.body.style.cursor = gizmoMode === 'select' ? 'pointer' : 'grab';
  };

  const handlePointerOut = () => {
    document.body.style.cursor = 'auto';
  };

  const commitTransform = () => {
    if (!groupObj) return;

    if (gizmoMode === 'scale') {
      let rawW = Math.max(1, Math.round(part.dimensions[0] * Math.abs(groupObj.scale.x) * 10) / 10);
      const rawH = Math.max(1, Math.round(part.dimensions[1] * Math.abs(groupObj.scale.y) * 10) / 10);
      let rawD = Math.max(1, Math.round(part.dimensions[2] * Math.abs(groupObj.scale.z) * 10) / 10);

      // Keep cylinders circular when scaling X or Z
      if (part.shape === 'cylinder') {
        if (Math.abs(groupObj.scale.x - 1) >= Math.abs(groupObj.scale.z - 1)) {
          rawD = rawW;
        } else {
          rawW = rawD;
        }
      }

      const newPivotOffset = getPivotOffsetCm([rawW, rawH, rawD], part.pivot);
      const basePosCm: [number, number, number] = [
        Math.round((groupObj.position.x * 100 - newPivotOffset[0]) * 10) / 10,
        Math.round((groupObj.position.y * 100 - newPivotOffset[1]) * 10) / 10,
        Math.round((groupObj.position.z * 100 - newPivotOffset[2]) * 10) / 10,
      ];
      groupObj.scale.set(1, 1, 1);
      updatePart(part.id, {
        dimensions: [rawW, rawH, rawD],
        position: basePosCm,
      });
    } else {
      const newRotDeg: [number, number, number] = [
        Math.round(groupObj.rotation.x * RAD_TO_DEG * 10) / 10,
        Math.round(groupObj.rotation.y * RAD_TO_DEG * 10) / 10,
        Math.round(groupObj.rotation.z * RAD_TO_DEG * 10) / 10,
      ];
      // Since pivotWorld = part.position + UNROTATED pivotOffset,
      // recover part.position directly by subtracting unrotated pivotOffset.
      const basePosCm: [number, number, number] = [
        Math.round((groupObj.position.x * 100 - pivotOffsetCm[0]) * 10) / 10,
        Math.round((groupObj.position.y * 100 - pivotOffsetCm[1]) * 10) / 10,
        Math.round((groupObj.position.z * 100 - pivotOffsetCm[2]) * 10) / 10,
      ];
      updatePart(part.id, {
        position: basePosCm,
        rotation: newRotDeg,
      });
    }

    // Snap the Three.js object immediately to the post-clamp store state
    const st = useProjectStore.getState();
    const activeProj = st.projects.find((p) => p.id === st.activeProjectId);
    const latest = activeProj?.parts.find((p) => p.id === part.id);
    if (latest) {
      const frame = computePartWorldFrame(latest, latest);
      groupObj.position.set(
        frame.pivotWorldCm.x / 100,
        frame.pivotWorldCm.y / 100,
        frame.pivotWorldCm.z / 100
      );
      groupObj.rotation.copy(frame.rotationEuler);
      groupObj.scale.set(1, 1, 1);
    }
  };

  const showEdgeHighlight = isSelected || isSecretXray || isColliding;
  const edgeColor = isColliding ? '#ef4444' : isSelected ? '#f59e0b' : '#fbbf24';

  const textures = useMemo(() => getMaterialTextures(part.materialId), [part.materialId]);

  const sharedMaterialProps = {
    color: isSecretXray ? '#f59e0b' : color,
    roughness: materialDef.roughness,
    metalness: materialDef.metalness,
    map: isSecretXray ? undefined : textures.map,
    bumpMap: isSecretXray ? undefined : textures.bumpMap,
    bumpScale: textures.bumpScale ?? 0,
    transparent: isTransparent,
    opacity: finalOpacity,
    depthWrite: !isShellXray && finalOpacity > 0.65,
    emissive: isColliding ? '#7f1d1d' : isSecretXray ? '#92400e' : '#000000',
    emissiveIntensity: isColliding ? 0.35 : isSecretXray ? 0.35 : 0,
  };

  // Detect pure-visual stagecraft hardware details (zero collision footprint)
  const isHingedFrontDoor =
    part.shape === 'box' &&
    (part.pivot === 'left' || part.pivot === 'right') &&
    part.dimensions[2] <= 4 &&
    part.dimensions[0] >= 25 &&
    part.dimensions[1] >= 25;

  const isSteelBladeOrSword =
    part.shape === 'box' &&
    part.materialId === 'steel' &&
    part.role === 'moving' &&
    (part.dimensions[1] <= 2.2 || part.dimensions[0] <= 2.2);

  const isFloorCaster =
    part.shape === 'cylinder' &&
    part.position[1] <= 5.5 &&
    part.dimensions[1] <= 8;

  const showGizmo =
    isSelected &&
    appMode === 'design' &&
    gizmoMode !== 'select' &&
    !part.locked;

  return (
    <>
      <group
        ref={setGroupObj}
        position={pivotWorldPos}
        rotation={[rx, ry, rz]}
        onClick={handleSelect}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <group position={[-px, -py, -pz]}>
          {part.shape === 'box' && (
            <group>
              <mesh castShadow={!isShellXray} receiveShadow>
                <boxGeometry args={[w, h, d]} />
                <meshStandardMaterial {...sharedMaterialProps} />
                <Edges
                  scale={1.003}
                  color={showEdgeHighlight ? edgeColor : '#090b10'}
                  threshold={20}
                />
              </mesh>

              {/* Stagecraft door hardware: stainless barrel hinges + brass latch pull */}
              {isHingedFrontDoor && !isShellXray && (
                <group>
                  {([-h * 0.3, h * 0.3] as const).map((hy, idx) => (
                    <mesh
                      key={idx}
                      position={[part.pivot === 'left' ? -w / 2 : w / 2, hy, d / 2 + 0.005]}
                    >
                      <cylinderGeometry args={[0.007, 0.007, 0.055, 10]} />
                      <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.22} />
                    </mesh>
                  ))}
                  {/* Front handle bar */}
                  <mesh
                    position={[
                      part.pivot === 'left' ? w / 2 - 0.055 : -w / 2 + 0.055,
                      0,
                      d / 2 + 0.018,
                    ]}
                  >
                    <boxGeometry args={[0.014, 0.11, 0.012]} />
                    <meshStandardMaterial color="#d97706" metalness={0.85} roughness={0.25} />
                  </mesh>
                  <mesh
                    position={[
                      part.pivot === 'left' ? w / 2 - 0.055 : -w / 2 + 0.055,
                      0.042,
                      d / 2 + 0.008,
                    ]}
                  >
                    <boxGeometry args={[0.012, 0.012, 0.016]} />
                    <meshStandardMaterial color="#d97706" metalness={0.85} roughness={0.25} />
                  </mesh>
                  <mesh
                    position={[
                      part.pivot === 'left' ? w / 2 - 0.055 : -w / 2 + 0.055,
                      -0.042,
                      d / 2 + 0.008,
                    ]}
                  >
                    <boxGeometry args={[0.012, 0.012, 0.016]} />
                    <meshStandardMaterial color="#d97706" metalness={0.85} roughness={0.25} />
                  </mesh>
                </group>
              )}

              {/* Machined theatrical grip handle on cutting blades & swords */}
              {isSteelBladeOrSword && (
                <group>
                  {part.dimensions[1] <= 2.2 ? (
                    // Horizontal blade or sword
                    <mesh
                      position={[
                        part.position[0] > 0 ? w / 2 + 0.02 : -w / 2 - 0.02,
                        0,
                        0,
                      ]}
                    >
                      <boxGeometry args={[0.036, 0.032, Math.min(d * 0.65, 0.18)]} />
                      <meshStandardMaterial color="#d97706" metalness={0.78} roughness={0.3} />
                    </mesh>
                  ) : (
                    // Vertical dividing blade (e.g. Sawing in Half)
                    <mesh position={[0, h / 2 + 0.02, 0]}>
                      <boxGeometry args={[0.034, 0.034, Math.min(d * 0.45, 0.28)]} />
                      <meshStandardMaterial color="#d97706" metalness={0.78} roughness={0.3} />
                    </mesh>
                  )}
                </group>
              )}
            </group>
          )}

          {part.shape === 'cylinder' && (
            <group>
              {isFloorCaster ? (
                <group>
                  {/* Top mounting plate */}
                  <mesh position={[0, h / 2 - 0.006, 0]} castShadow>
                    <boxGeometry args={[w * 0.9, 0.012, d * 0.9]} />
                    <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.3} />
                  </mesh>
                  {/* Rubber wheel oriented vertically */}
                  <mesh position={[0, -0.004, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <cylinderGeometry args={[h * 0.44, h * 0.44, w * 0.34, 20]} />
                    <meshStandardMaterial color="#0f1116" roughness={0.92} metalness={0.05} />
                    {showEdgeHighlight && <Edges scale={1.01} color={edgeColor} />}
                  </mesh>
                  {/* Metallic hub */}
                  <mesh position={[0, -0.004, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[h * 0.22, h * 0.22, w * 0.38, 14]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.25} />
                  </mesh>
                </group>
              ) : (
                <mesh castShadow={!isShellXray} receiveShadow>
                  <cylinderGeometry args={[w / 2, w / 2, h, 32]} />
                  <meshStandardMaterial {...sharedMaterialProps} />
                  {showEdgeHighlight && <Edges scale={1.004} color={edgeColor} threshold={25} />}
                </mesh>
              )}
            </group>
          )}

          {part.shape === 'frame' && (() => {
            const t = Math.min(
              Math.max(0.01, (part.frameThickness ?? 5) / 100),
              Math.min(w, h) * 0.45
            );
            const innerH = Math.max(0.005, h - 2 * t);
            return (
              <group>
                {/* Top bar */}
                <mesh position={[0, h / 2 - t / 2, 0]} castShadow={!isShellXray} receiveShadow>
                  <boxGeometry args={[w, t, d]} />
                  <meshStandardMaterial {...sharedMaterialProps} />
                  {showEdgeHighlight && <Edges scale={1.003} color={edgeColor} />}
                </mesh>
                {/* Bottom bar */}
                <mesh position={[0, -h / 2 + t / 2, 0]} castShadow={!isShellXray} receiveShadow>
                  <boxGeometry args={[w, t, d]} />
                  <meshStandardMaterial {...sharedMaterialProps} />
                  {showEdgeHighlight && <Edges scale={1.003} color={edgeColor} />}
                </mesh>
                {/* Left bar */}
                <mesh position={[-w / 2 + t / 2, 0, 0]} castShadow={!isShellXray} receiveShadow>
                  <boxGeometry args={[t, innerH, d]} />
                  <meshStandardMaterial {...sharedMaterialProps} />
                  {showEdgeHighlight && <Edges scale={1.003} color={edgeColor} />}
                </mesh>
                {/* Right bar */}
                <mesh position={[w / 2 - t / 2, 0, 0]} castShadow={!isShellXray} receiveShadow>
                  <boxGeometry args={[t, innerH, d]} />
                  <meshStandardMaterial {...sharedMaterialProps} />
                  {showEdgeHighlight && <Edges scale={1.003} color={edgeColor} />}
                </mesh>
              </group>
            );
          })()}

          {part.shape === 'mirror_panel' && (
            <group>
              {/* Reflective front mirror sheet */}
              <mesh position={[0, 0, d * 0.15]} castShadow={!isShellXray} receiveShadow>
                <boxGeometry args={[w, h, Math.max(0.004, d * 0.65)]} />
                <meshStandardMaterial
                  color={isSecretXray ? '#fde68a' : '#f1f5f9'}
                  map={isSecretXray ? undefined : textures.map}
                  metalness={0.98}
                  roughness={0.04}
                  transparent={isTransparent}
                  opacity={finalOpacity}
                  depthWrite={!isShellXray && finalOpacity > 0.65}
                  emissive={isSecretXray ? '#d97706' : '#000000'}
                  emissiveIntensity={isSecretXray ? 0.28 : 0}
                />
                <Edges
                  scale={1.004}
                  color={isColliding ? '#ef4444' : isSelected || isSecretXray ? '#f59e0b' : '#94a3b8'}
                />
              </mesh>
              {/* Dark opaque backing plate */}
              <mesh position={[0, 0, -d * 0.35]} castShadow={!isShellXray}>
                <boxGeometry args={[w, h, Math.max(0.003, d * 0.35)]} />
                <meshStandardMaterial
                  color="#111317"
                  roughness={0.9}
                  metalness={0.1}
                  transparent={isTransparent}
                  opacity={finalOpacity}
                  depthWrite={!isShellXray && finalOpacity > 0.65}
                />
              </mesh>
            </group>
          )}

          {part.shape === 'wedge' && wedgeGeo && (
            <mesh geometry={wedgeGeo} castShadow={!isShellXray} receiveShadow>
              <meshStandardMaterial {...sharedMaterialProps} />
              {showEdgeHighlight && <Edges scale={1.004} color={edgeColor} threshold={15} />}
            </mesh>
          )}

          {part.shape === 'curtain' && curtainGeo && (
            <mesh geometry={curtainGeo} castShadow={!isShellXray} receiveShadow>
              <meshStandardMaterial {...sharedMaterialProps} side={THREE.DoubleSide} />
              {showEdgeHighlight && <Edges scale={1.004} color={edgeColor} threshold={25} />}
            </mesh>
          )}
        </group>

        {/* Pivot indicator dot when selected */}
        {isSelected && appMode === 'design' && part.pivot !== 'center' && (
          <mesh>
            <sphereGeometry args={[0.025, 14, 14]} />
            <meshBasicMaterial color="#f59e0b" />
          </mesh>
        )}
      </group>

      {showGizmo && groupObj && (
        <TransformControls
          object={groupObj}
          mode={gizmoMode}
          size={0.75}
          onMouseUp={commitTransform}
        />
      )}
    </>
  );
}
