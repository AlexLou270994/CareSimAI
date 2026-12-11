import React, { useEffect } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { DebriefingScreen } from './components/DebriefingScreen';
import { HeaderBar } from './components/HeaderBar';
import { AppFooter, LegalModal } from './components/LegalModal';
import { ScenarioSelection } from './components/ScenarioSelection';
import { SettingsModal } from './components/SettingsModal';
import { SimulationWorkspace } from './components/SimulationWorkspace';
import { StartScreen } from './components/StartScreen';
import { Button, Card } from './components/ui/primitives';
import { useGameStore } from './store/useGameStore';

export const App: React.FC = () => {
  const view = useGameStore((s) => s.view);
  const loading = useGameStore((s) => s.loading);
  const scenarios = useGameStore((s) => s.scenarios);
  const globalError = useGameStore((s) => s.globalError);
  const bootstrap = useGameStore((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <div className="min-h-screen bg-[#f8f5ef] text-stone-800 flex flex-col">
      <HeaderBar />

      {globalError && (
        <div className="mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900"
            role="alert"
            data-testid="global-error-banner"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{globalError}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void bootstrap()}
              className="border-rose-300 text-rose-800 hover:bg-rose-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Erneut verbinden
            </Button>
          </div>
        </div>
      )}

      {loading && scenarios.length > 0 && (
        <div className="mx-auto mt-2 w-full max-w-6xl px-4 sm:px-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Aktualisiere Simulationsdaten...
          </div>
        </div>
      )}

      <main className="flex-1">
        {loading && scenarios.length === 0 ? (
          <div className="mx-auto max-w-xl px-4 py-16">
            <Card className="p-8 text-center space-y-3">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">
                CareSim AI wird initialisiert...
              </h2>
              <p className="text-xs text-slate-500">
                Lade Pflegeszenarien und prüfe Backend-Konfiguration.
              </p>
            </Card>
          </div>
        ) : view === 'start' ? (
          <StartScreen />
        ) : view === 'scenarios' ? (
          <ScenarioSelection />
        ) : view === 'simulation' ? (
          <SimulationWorkspace />
        ) : (
          <DebriefingScreen />
        )}
      </main>

      <AppFooter />
      <SettingsModal />
      <LegalModal />
    </div>
  );
};

export default App;
