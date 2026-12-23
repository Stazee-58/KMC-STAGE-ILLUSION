import { useMemo } from 'react';
import {
  ArrowCounterClockwise,
  Eye,
  Pause,
  Play,
  Repeat,
  VideoCamera,
  Warning,
} from '@phosphor-icons/react';
import { useActiveProject, useProjectStore } from '../../store/useProjectStore';
import type { MotionActionType } from '../../types/illusion';
import { getProjectDuration } from '../../utils/animation';
import { evaluateSceneAtTime } from '../../utils/collision';

const STEP_BAR_STYLE: Record<MotionActionType, string> = {
  translate: 'bg-sky-500/35 border-sky-400/70 text-sky-100',
  rotate: 'bg-amber-500/35 border-amber-400/70 text-amber-100',
  opacity: 'bg-violet-500/35 border-violet-400/70 text-violet-100',
};

const SPEED_OPTIONS = [0.5, 1, 1.5, 2];

export function SimulationDock() {
  const project = useActiveProject();
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const currentTime = useProjectStore((s) => s.currentTime);
  const playbackSpeed = useProjectStore((s) => s.playbackSpeed);
  const loopPlayback = useProjectStore((s) => s.loopPlayback);
  const selectedStepId = useProjectStore((s) => s.selectedStepId);
  const xrayMode = useProjectStore((s) => s.xrayMode);
  const collisionProtection = useProjectStore((s) => s.collisionProtection);

  const togglePlay = useProjectStore((s) => s.togglePlay);
  const stopSimulation = useProjectStore((s) => s.stopSimulation);
  const setCurrentTime = useProjectStore((s) => s.setCurrentTime);
  const setPlaybackSpeed = useProjectStore((s) => s.setPlaybackSpeed);
  const toggleLoopPlayback = useProjectStore((s) => s.toggleLoopPlayback);
  const setSelectedStepId = useProjectStore((s) => s.setSelectedStepId);
  const toggleXrayMode = useProjectStore((s) => s.toggleXrayMode);
  const requestCameraPreset = useProjectStore((s) => s.requestCameraPreset);

  const duration = getProjectDuration(project.motionSteps);
  const ticks = Array.from({ length: Math.floor(duration) + 1 }, (_, i) => i);
  const progressPercent = Math.min(100, Math.max(0, (currentTime / duration) * 100));
  const sortedSteps = [...project.motionSteps].sort((a, b) => a.startTime - b.startTime);

  const blockedMotions = useMemo(() => {
    if (!collisionProtection) return [];
    return evaluateSceneAtTime(
      project.parts,
      project.motionSteps,
      currentTime,
      true,
      project.compartments ?? []
    ).blockedMotions;
  }, [project.parts, project.motionSteps, project.compartments, currentTime, collisionProtection]);

  const handleTrackPointer = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setCurrentTime(ratio * duration);
  };

  return (
    <div className="flex h-[188px] shrink-0 flex-col border-t border-[#2a303d] bg-[#171a21]">
      {/* Transport Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-[#2a303d] px-3.5 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 active:scale-[0.98]"
          >
            {isPlaying ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}
            {isPlaying ? 'Tạm dừng' : 'Phát mô phỏng'}
          </button>

          <button
            type="button"
            onClick={stopSimulation}
            title="Đưa về 0.0s"
            className="rounded-lg border border-[#2a303d] bg-[#1f242e] p-1.5 text-slate-300 transition hover:text-white"
          >
            <ArrowCounterClockwise size={15} weight="bold" />
          </button>

          <button
            type="button"
            onClick={toggleLoopPlayback}
            title="Lặp lại liên tục"
            className={`rounded-lg border p-1.5 transition ${
              loopPlayback
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-[#2a303d] bg-[#1f242e] text-slate-400 hover:text-white'
            }`}
          >
            <Repeat size={15} weight="bold" />
          </button>

          <div className="ml-1 rounded-md border border-[#2a303d] bg-[#111317] px-2.5 py-1 font-mono text-xs text-slate-200 tabular-nums">
            <span className="font-semibold text-amber-400">{currentTime.toFixed(1)}s</span>
            <span className="mx-1 text-slate-600">/</span>
            <span className="text-slate-400">{duration.toFixed(1)}s</span>
          </div>

          {blockedMotions.length > 0 && (
            <div className="flex max-w-[300px] items-center gap-1.5 rounded-md border border-amber-500/45 bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-200">
              <Warning size={13} weight="fill" className="shrink-0 text-amber-400" />
              <span className="truncate">
                Bị chặn: {blockedMotions[0].movingPartName} → {blockedMotions[0].obstacleName}
              </span>
            </div>
          )}
        </div>

        {/* Speed + Quick Audience/X-Ray */}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-[#2a303d] bg-[#111317] p-0.5 font-mono text-[11px]">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setPlaybackSpeed(sp)}
                className={`rounded px-2 py-0.5 transition ${
                  playbackSpeed === sp
                    ? 'bg-[#2a303d] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleXrayMode}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              xrayMode
                ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                : 'border-[#2a303d] bg-[#1f242e] text-slate-300 hover:text-white'
            }`}
          >
            <Eye size={14} weight={xrayMode ? 'duotone' : 'regular'} />
            Soi X-Ray
          </button>

          <button
            type="button"
            onClick={() => requestCameraPreset('front')}
            className="flex items-center gap-1 rounded-lg border border-[#2a303d] bg-[#1f242e] px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300"
          >
            <VideoCamera size={14} weight="duotone" />
            Góc khán giả
          </button>
        </div>
      </div>

      {/* Interactive Timeline Track */}
      <div className="relative flex flex-1 flex-col overflow-hidden px-4 py-2">
        {/* Time Ruler */}
        <div
          onClick={handleTrackPointer}
          className="relative h-5 shrink-0 cursor-pointer border-b border-[#2a303d]"
        >
          {ticks.map((sec) => {
            const left = (sec / duration) * 100;
            return (
              <div
                key={sec}
                className="pointer-events-none absolute top-0 flex h-full flex-col justify-between"
                style={{ left: `${left}%` }}
              >
                <span className="font-mono text-[10px] text-slate-500 tabular-nums -translate-x-1/2">
                  {sec}s
                </span>
                <span className="h-1.5 w-px bg-[#384152]" />
              </div>
            );
          })}
        </div>

        {/* Step Bars Area */}
        <div
          onClick={handleTrackPointer}
          className="relative mt-1.5 flex-1 cursor-pointer space-y-1 overflow-y-auto pr-1"
        >
          {sortedSteps.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              Chưa có chuyển động — nhấn “+ Thêm bước” ở cột trái để tạo kịch bản biểu diễn.
            </div>
          ) : (
            sortedSteps.map((step) => {
              const leftPct = Math.min(100, (step.startTime / duration) * 100);
              const widthPct = Math.max(
                4,
                Math.min(100 - leftPct, (step.duration / duration) * 100)
              );
              const isSelected = step.id === selectedStepId;
              return (
                <div key={step.id} className="relative h-6 w-full rounded bg-[#111317]/80">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStepId(step.id);
                    }}
                    className={`absolute top-0.5 bottom-0.5 flex items-center truncate rounded border px-2 text-left text-[11px] font-medium transition ${
                      STEP_BAR_STYLE[step.actionType]
                    } ${isSelected ? 'ring-1 ring-amber-400 brightness-125' : 'opacity-85 hover:opacity-100'}`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    title={`${step.name} (${step.startTime.toFixed(1)}s – ${(step.startTime + step.duration).toFixed(1)}s)`}
                  >
                    <span className="truncate">{step.name}</span>
                  </button>
                </div>
              );
            })
          )}

          {/* Live Playhead */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-amber-400"
            style={{ left: `${progressPercent}%` }}
          >
            <div className="h-2.5 w-2.5 -translate-x-[4px] rounded-full bg-amber-400 shadow" />
          </div>
        </div>
      </div>
    </div>
  );
}
