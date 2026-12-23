import type { EasingType, MotionStep, PivotMode, PropPart } from '../types/illusion';

export function applyEasing(t: number, easing: EasingType): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'linear':
      return x;
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'snap': {
      // Fast dramatic theatrical snap
      return 1 - Math.pow(1 - x, 5);
    }
    case 'bounce': {
      // Subtle mechanical overshoot
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
  }
}

export function getProjectDuration(steps: MotionStep[]): number {
  if (steps.length === 0) return 5;
  const maxEnd = steps.reduce((acc, s) => Math.max(acc, s.startTime + Math.max(0.1, s.duration)), 0);
  return Math.max(4, Math.ceil(maxEnd * 2) / 2);
}

export interface EvaluatedTransform {
  position: [number, number, number]; // center in cm
  rotation: [number, number, number]; // degrees
  opacityMultiplier: number;          // 0..1
}

export function evaluatePartTransform(
  part: PropPart,
  steps: MotionStep[],
  time: number
): EvaluatedTransform {
  const pos: [number, number, number] = [...part.position];
  const rot: [number, number, number] = [...part.rotation];
  let opacityMultiplier = 1;

  const matching = steps
    .filter((step) => step.partIds.includes(part.id))
    .sort((a, b) => a.startTime - b.startTime);

  for (const step of matching) {
    if (time <= step.startTime) continue;
    const dur = Math.max(0.05, step.duration);
    const rawProgress = Math.min(1, (time - step.startTime) / dur);
    const p = applyEasing(rawProgress, step.easing);

    if (step.actionType === 'translate' && step.deltaPosition) {
      pos[0] += step.deltaPosition[0] * p;
      pos[1] += step.deltaPosition[1] * p;
      pos[2] += step.deltaPosition[2] * p;
    } else if (step.actionType === 'rotate' && step.deltaRotation) {
      rot[0] += step.deltaRotation[0] * p;
      rot[1] += step.deltaRotation[1] * p;
      rot[2] += step.deltaRotation[2] * p;
    } else if (step.actionType === 'opacity' && typeof step.targetOpacity === 'number') {
      const target = Math.max(0, Math.min(1, step.targetOpacity));
      opacityMultiplier = opacityMultiplier + (target - opacityMultiplier) * p;
    }
  }

  return {
    position: pos,
    rotation: rot,
    opacityMultiplier,
  };
}

/**
 * Returns the offset (in cm) from the part's bounding-box center to its pivot point.
 */
export function getPivotOffsetCm(
  dimensions: [number, number, number],
  pivot: PivotMode
): [number, number, number] {
  const [w, h, d] = dimensions;
  switch (pivot) {
    case 'left':
      return [-w / 2, 0, 0];
    case 'right':
      return [w / 2, 0, 0];
    case 'top':
      return [0, h / 2, 0];
    case 'bottom':
      return [0, -h / 2, 0];
    case 'back':
      return [0, 0, -d / 2];
    case 'center':
    default:
      return [0, 0, 0];
  }
}

export const EASING_LABELS: Record<EasingType, string> = {
  easeInOut: 'Mượt (Ease In-Out)',
  linear: 'Đều (Linear)',
  snap: 'Nhanh dứt khoát (Snap)',
  bounce: 'Nảy nhẹ (Overshoot)',
};
