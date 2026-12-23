import { Html, Line } from '@react-three/drei';

interface HumanReferenceProps {
  visible: boolean;
  offsetX?: number; // meters
}

/**
 * Sculpted anatomical 170 cm studio mannequin standing on Y = 0
 * with directional visor, articulated shoulder/elbow/knee joints, and boots.
 */
export function HumanReference({ visible, offsetX = -1.25 }: HumanReferenceProps) {
  if (!visible) return null;

  const bodyMat = { color: '#64748b', roughness: 0.52, metalness: 0.16, transparent: true, opacity: 0.82 };
  const jointMat = { color: '#334155', roughness: 0.42, metalness: 0.35, transparent: true, opacity: 0.9 };
  const bootMat = { color: '#1e293b', roughness: 0.65, metalness: 0.2, transparent: true, opacity: 0.9 };

  return (
    <group position={[offsetX, 0, 0]}>
      {/* Calibration floor ring */}
      <mesh position={[0, 0.006, 0]} receiveShadow>
        <cylinderGeometry args={[0.25, 0.26, 0.012, 32]} />
        <meshStandardMaterial color="#1e2430" roughness={0.75} metalness={0.3} transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, 0.013, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.22, 0.245, 32]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.45} />
      </mesh>

      {/* Boots & Ankles */}
      {([-0.088, 0.088] as const).map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <mesh position={[0, 0.038, 0.03]} castShadow>
            <boxGeometry args={[0.082, 0.068, 0.17]} />
            <meshStandardMaterial {...bootMat} />
          </mesh>
          {/* Calf */}
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.038, 0.37, 14]} />
            <meshStandardMaterial {...bodyMat} />
          </mesh>
          {/* Knee sphere */}
          <mesh position={[0, 0.455, 0.008]}>
            <sphereGeometry args={[0.05, 14, 14]} />
            <meshStandardMaterial {...jointMat} />
          </mesh>
          {/* Thigh */}
          <mesh position={[0, 0.675, 0]} castShadow>
            <cylinderGeometry args={[0.066, 0.05, 0.4, 14]} />
            <meshStandardMaterial {...bodyMat} />
          </mesh>
        </group>
      ))}

      {/* Pelvis */}
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.142, 0.125, 0.14, 18]} />
        <meshStandardMaterial {...jointMat} />
      </mesh>

      {/* Waist & Tapered Chest */}
      <mesh position={[0, 1.03, 0]} castShadow>
        <cylinderGeometry args={[0.132, 0.12, 0.16, 18]} />
        <meshStandardMaterial {...bodyMat} />
      </mesh>
      <mesh position={[0, 1.22, 0]} castShadow>
        <cylinderGeometry args={[0.162, 0.132, 0.26, 18]} />
        <meshStandardMaterial {...bodyMat} />
      </mesh>

      {/* Shoulder Yoke */}
      <mesh position={[0, 1.35, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.05, 0.29, 8, 12]} />
        <meshStandardMaterial {...jointMat} />
      </mesh>

      {/* Arms with Shoulder/Elbow Joints & Hands */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * 0.2, 1.34, 0]}>
            <sphereGeometry args={[0.048, 12, 12]} />
            <meshStandardMaterial {...jointMat} />
          </mesh>
          <mesh position={[side * 0.215, 1.18, 0]} rotation={[0, 0, side * 0.05]} castShadow>
            <cylinderGeometry args={[0.042, 0.035, 0.28, 12]} />
            <meshStandardMaterial {...bodyMat} />
          </mesh>
          <mesh position={[side * 0.225, 1.03, 0]}>
            <sphereGeometry args={[0.038, 12, 12]} />
            <meshStandardMaterial {...jointMat} />
          </mesh>
          <mesh position={[side * 0.232, 0.89, 0.015]} rotation={[0.08, 0, side * 0.03]} castShadow>
            <cylinderGeometry args={[0.034, 0.028, 0.25, 12]} />
            <meshStandardMaterial {...bodyMat} />
          </mesh>
          <mesh position={[side * 0.236, 0.74, 0.025]}>
            <sphereGeometry args={[0.032, 10, 10]} />
            <meshStandardMaterial {...jointMat} />
          </mesh>
        </group>
      ))}

      {/* Neck & Head + Directional Face Visor (faces +Z Audience) */}
      <mesh position={[0, 1.43, 0]}>
        <cylinderGeometry args={[0.042, 0.048, 0.09, 14]} />
        <meshStandardMaterial {...jointMat} />
      </mesh>
      <mesh position={[0, 1.585, 0]} castShadow>
        <sphereGeometry args={[0.108, 20, 20]} />
        <meshStandardMaterial {...bodyMat} />
      </mesh>
      {/* Visor facing +Z */}
      <mesh position={[0, 1.59, 0.095]}>
        <boxGeometry args={[0.125, 0.036, 0.03]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.25} metalness={0.6} />
      </mesh>

      {/* 170cm height ruler */}
      <Line
        points={[
          [-0.36, 0, 0],
          [-0.36, 1.7, 0],
        ]}
        color="#64748b"
        lineWidth={1}
        dashed
        dashSize={0.05}
        gapSize={0.04}
      />
      <Line
        points={[
          [-0.4, 1.7, 0],
          [-0.28, 1.7, 0],
        ]}
        color="#94a3b8"
        lineWidth={1.2}
      />
      <Html position={[-0.36, 1.78, 0]} center zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded border border-slate-700/80 bg-[#171a21]/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 backdrop-blur-sm">
          Người mẫu 170 cm
        </div>
      </Html>
    </group>
  );
}
