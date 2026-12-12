import React from 'react';
import {
  ChevronRight,
  Home,
  KeyRound,
  Radio,
  SlidersHorizontal,
} from 'lucide-react';
import { NurseAvatarBadge } from '../avatar/NurseAvatarBadge';
import { hasReadyApiCredentials, isStandalone, useGameStore } from '../store/useGameStore';
import { Badge, Button } from './ui/primitives';

export const HeaderBar: React.FC = () => {
  const {
    view,
    capabilities,
    byokEnabled,
    byokApiKey,
    byokVerified,
    traineeName,
    setTraineeName,
    setSettingsOpen,
    exitToOverview,
  } = useGameStore();

  const hasReadyCreds = hasReadyApiCredentials({
    capabilities,
    byokEnabled,
    byokApiKey,
    byokVerified,
  });

  const viewLabel =
    view === 'start'
      ? 'Übersicht'
      : view === 'scenarios'
      ? 'Szenarien'
      : view === 'simulation'
      ? 'Aktive Simulation'
      : 'Auswertung';

  return (
    <header
      data-view={view}
      className="cs-header sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md"
    >
      <div className="ki-gradient-bar h-1 w-full" aria-hidden="true" />
      <div className="cs-header-inner mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        <div className="cs-header-brand flex items-center gap-3">
          <button
            type="button"
            onClick={() => exitToOverview('start')}
            className="flex items-center gap-2.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
          >
            <img
              src="./logos/ki-werkstatt.png"
              alt="KI.Werkstatt Ausbildung NRW"
              className="cs-ki-logo h-9 w-auto object-contain shrink-0"
            />
            <div
              className="hidden sm:block h-6 w-px bg-slate-200 shrink-0"
              aria-hidden="true"
            />
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                CareSim AI
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500">
                Pflegesimulation &amp; Patientendialog
              </span>
            </div>
          </button>

          {view !== 'start' && (
            <nav
              aria-label="Aktuelle Ansicht"
              className="hidden md:flex items-center gap-1.5 border-l border-slate-200 pl-3 text-xs text-slate-500"
            >
              <button
                type="button"
                onClick={() => exitToOverview('start')}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Übersicht</span>
              </button>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {view !== 'scenarios' && (
                <>
                  <button
                    type="button"
                    onClick={() => exitToOverview('scenarios')}
                    className="rounded-md px-1.5 py-1 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    Szenarien
                  </button>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </>
              )}
              <span className="rounded-md bg-teal-50 px-2 py-0.5 font-semibold text-teal-800">
                {viewLabel}
              </span>
            </nav>
          )}
        </div>

        <div className="cs-header-actions flex flex-wrap items-center gap-2 sm:gap-2.5">
          {view !== 'start' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => exitToOverview('start')}
              aria-label="Zur Startseite"
              className="md:hidden"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}

          {hasReadyCreds ? (
            <Badge
              tone="emerald"
              title="Live-KI-Modus mit gültigem OpenAI API-Zugang aktiv"
              data-testid="mode-badge"
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Live-KI aktiv</span>
            </Badge>
          ) : (
            <Badge
              tone="rose"
              title="Für Simulationen ist ein funktionierender OpenAI API-Schlüssel erforderlich"
              data-testid="mode-badge"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isStandalone ? 'API-Key erforderlich' : 'KI nicht verfügbar'}</span>
            </Badge>
          )}

          <div className="cs-header-trainee">
            <NurseAvatarBadge
              traineeName={traineeName}
              onChangeName={setTraineeName}
            />
          </div>

          <Button
            variant={hasReadyCreds ? 'outline' : 'secondary'}
            size="sm"
            onClick={() => setSettingsOpen(true)}
            aria-label="API- und Audio-Einstellungen öffnen"
            data-testid="open-settings-btn"
          >
            {hasReadyCreds ? (
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            ) : (
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {hasReadyCreds ? 'Einstellungen' : 'API-Key eingeben'}
            </span>
          </Button>
        </div>
      </div>
    </header>
  );
};
