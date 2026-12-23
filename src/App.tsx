import { useEffect } from 'react';
import { LeftSidebar } from './components/ui/LeftSidebar';
import { ProjectModal } from './components/ui/ProjectModal';
import { RightInspector } from './components/ui/RightInspector';
import { SimulationDock } from './components/ui/SimulationDock';
import { SpecsDashboard } from './components/ui/SpecsDashboard';
import { TopBar } from './components/ui/TopBar';
import { StageViewport } from './components/viewport/StageViewport';
import { useProjectStore } from './store/useProjectStore';

export function App() {
  const appMode = useProjectStore((s) => s.appMode);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const togglePlay = useProjectStore((s) => s.togglePlay);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if (e.code === 'Space' && appMode === 'simulate') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appMode, undo, redo, togglePlay]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#111317] text-[#f1f5f9]">
      <TopBar />

      {appMode === 'specs' ? (
        <main className="min-h-0 flex-1 overflow-hidden">
          <SpecsDashboard />
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 overflow-hidden">
          <LeftSidebar />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="min-h-0 flex-1">
              <StageViewport />
            </div>
            {appMode === 'simulate' && <SimulationDock />}
          </div>
          <RightInspector />
        </main>
      )}

      <ProjectModal />
    </div>
  );
}
