import { Html, Line } from '@react-three/drei';
import type { LengthUnit, PropPart } from '../../types/illusion';
import { calculateProjectSummary, formatLength } from '../../utils/physics';

interface DimensionGuidesProps {
  visible: boolean;
  parts: PropPart[];
  selectedPart: PropPart | null;
  unit: LengthUnit;
}

export function DimensionGuides({ visible, parts, selectedPart, unit }: DimensionGuidesProps) {
  if (!visible || parts.length === 0) return null;

  const summary = calculateProjectSummary(parts);
  const [minX, minY, minZ] = summary.bounds.min.map((v) => v / 100);
  const [maxX, maxY, maxZ] = summary.bounds.max.map((v) => v / 100);
  const [sizeW, sizeH, sizeD] = summary.bounds.size;

  const pad = 0.14;
  const lineColor = '#f59e0b';
  const tickColor = '#94a3b8';

  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const midZ = (minZ + maxZ) / 2;

  return (
    <group>
      {/* Overall Width (X) line along front floor */}
      <Line
        points={[
          [minX, 0.015, maxZ + pad],
          [maxX, 0.015, maxZ + pad],
        ]}
        color={lineColor}
        lineWidth={1.5}
      />
      <Line
        points={[
          [minX, 0.015, maxZ + pad - 0.05],
          [minX, 0.015, maxZ + pad + 0.05],
        ]}
        color={lineColor}
        lineWidth={1.5}
      />
      <Line
        points={[
          [maxX, 0.015, maxZ + pad - 0.05],
          [maxX, 0.015, maxZ + pad + 0.05],
        ]}
        color={lineColor}
        lineWidth={1.5}
      />
      <Html position={[midX, 0.05, maxZ + pad + 0.06]} center zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded border border-amber-500/40 bg-[#111317]/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-300 tabular-nums">
          Dài: {formatLength(sizeW, unit)}
        </div>
      </Html>

      {/* Overall Depth (Z) line on right floor */}
      <Line
        points={[
          [maxX + pad, 0.015, minZ],
          [maxX + pad, 0.015, maxZ],
        ]}
        color={tickColor}
        lineWidth={1.2}
      />
      <Line
        points={[
          [maxX + pad - 0.04, 0.015, minZ],
          [maxX + pad + 0.04, 0.015, minZ],
        ]}
        color={tickColor}
        lineWidth={1.2}
      />
      <Line
        points={[
          [maxX + pad - 0.04, 0.015, maxZ],
          [maxX + pad + 0.04, 0.015, maxZ],
        ]}
        color={tickColor}
        lineWidth={1.2}
      />
      <Html position={[maxX + pad + 0.08, 0.05, midZ]} center zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded border border-slate-600/80 bg-[#111317]/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
          Sâu: {formatLength(sizeD, unit)}
        </div>
      </Html>

      {/* Overall Height (Y) line on right front corner */}
      <Line
        points={[
          [maxX + pad, Math.max(0, minY), maxZ + pad],
          [maxX + pad, maxY, maxZ + pad],
        ]}
        color={lineColor}
        lineWidth={1.5}
      />
      <Line
        points={[
          [maxX + pad - 0.04, maxY, maxZ + pad],
          [maxX + pad + 0.04, maxY, maxZ + pad],
        ]}
        color={lineColor}
        lineWidth={1.5}
      />
      <Html position={[maxX + pad + 0.14, midY, maxZ + pad]} center zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded border border-amber-500/40 bg-[#111317]/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-300 tabular-nums">
          Cao: {formatLength(sizeH, unit)}
        </div>
      </Html>

      {/* Selected part compact badge */}
      {selectedPart && selectedPart.visible && (
        <Html
          position={[
            selectedPart.position[0] / 100,
            selectedPart.position[1] / 100 + selectedPart.dimensions[1] / 200 + 0.16,
            selectedPart.position[2] / 100,
          ]}
          center
          zIndexRange={[10, 0]}
        >
          <div className="pointer-events-none select-none whitespace-nowrap rounded-md border border-amber-400/60 bg-[#171a21]/95 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-100 shadow-lg tabular-nums">
            <span className="text-amber-400">{selectedPart.name}</span>
            <span className="mx-1.5 text-slate-600">|</span>
            {formatLength(selectedPart.dimensions[0], unit, false)}×
            {formatLength(selectedPart.dimensions[1], unit, false)}×
            {formatLength(selectedPart.dimensions[2], unit)}
          </div>
        </Html>
      )}
    </group>
  );
}
