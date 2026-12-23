import { Html, Line } from '@react-three/drei';

interface HumanReferenceProps {
  visible: boolean;
  offsetX?: number; // meters
}

/**
 * Stylized 170 cm human reference mannequin standing on Y = 0
 * for instant scale calibration of large stage illusions.
 */
export function HumanReference({ visible, offsetX = -1.25 }: HumanReferenceProps) {
  if (!visible) return null;

  const skinColor = '#475569';
  const accentColor = '#64748b';

  return (
    <group position={[offsetX, 0, 0]}>
      {/* Base disk */}
      <mesh position={[0, 0.008, 0]} receiveShadow>
        <cylinderGeometry args={[0.24, 0.25, 0.016, 28]} />
        <meshStandardMaterial color="#1f2937" roughness={0.8} metalness={0.2} transparent opacity={0.85} />
      </mesh>

      {/* Left & Right Legs */}
      <mesh position={[-0.085, 0.44, 0]} castShadow>
        <capsuleGeometry args={[0.055, 0.72, 6, 12]} />
        <meshStandardMaterial color={skinColor} roughness={0.7} metalness={0.1} transparent opacity={0.75} />
      </mesh>
      <mesh position={[0.085, 0.44, 0]} castShadow>
        <capsuleGeometry args={[0.055, 0.72, 6, 12]} />
        <meshStandardMaterial color={skinColor} roughness={0.7} metalness={0.1} transparent opacity={0.75} />
      </mesh>

      {/* Torso */}
      <mesh position={[0, 1.13, 0]} castShadow>
        <capsuleGeometry args={[0.145, 0.34, 8, 16]} />
        <meshStandardMaterial color={accentColor} roughness={0.65} metalness={0.15} transparent opacity={0.78} />
      </mesh>

      {/* Left & Right Arms */}
      <mesh position={[-0.21, 1.07, 0]} rotation={[0, 0, -0.06]} castShadow>
        <capsuleGeometry args={[0.04, 0.5, 6, 10]} />
        <meshStandardMaterial color={skinColor} roughness={0.7} metalness={0.1} transparent opacity={0.72} />
      </mesh>
      <mesh position={[0.21, 1.07, 0]} rotation={[0, 0, 0.06]} castShadow>
        <capsuleGeometry args={[0.04, 0.5, 6, 10]} />
        <meshStandardMaterial color={skinColor} roughness={0.7} metalness={0.1} transparent opacity={0.72} />
      </mesh>

      {/* Neck & Head (top at 1.70 m) */}
      <mesh position={[0, 1.44, 0]}>
        <cylinderGeometry args={[0.045, 0.05, 0.08, 12]} />
        <meshStandardMaterial color={skinColor} roughness={0.7} transparent opacity={0.75} />
      </mesh>
      <mesh position={[0, 1.59, 0]} castShadow>
        <sphereGeometry args={[0.105, 18, 18]} />
        <meshStandardMaterial color={accentColor} roughness={0.6} transparent opacity={0.82} />
      </mesh>

      {/* 170cm height ruler */}
      <Line
        points={[
          [-0.33, 0, 0],
          [-0.33, 1.7, 0],
        ]}
        color="#64748b"
        lineWidth={1}
        dashed
        dashSize={0.05}
        gapSize={0.04}
      />
      <Line
        points={[
          [-0.37, 1.7, 0],
          [-0.25, 1.7, 0],
        ]}
        color="#94a3b8"
        lineWidth={1}
      />
      <Html position={[-0.33, 1.78, 0]} center zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded border border-slate-700/80 bg-[#171a21]/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 backdrop-blur-sm">
          170 cm
        </div>
      </Html>
    </group>
  );
}
