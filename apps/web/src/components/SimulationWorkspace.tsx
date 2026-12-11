import React, { useEffect, useState } from 'react';
import { AvatarDialogPanel } from './AvatarDialogPanel';
import { PatientHandoverModal, PatientHandoverSheet } from './PatientHandoverSheet';
import { SimulationStatusBar } from './SimulationStatusBar';
import { WorkspaceActionPanel, type WorkspaceRightTab } from './WorkspaceActionPanel';
import { useGameStore } from '../store/useGameStore';

export const SimulationWorkspace: React.FC = () => {
  const sessionId = useGameStore((s) => s.gameState?.sessionId);
  const status = useGameStore((s) => s.gameState?.status);
  const [rightTab, setRightTab] = useState<WorkspaceRightTab>('actions');
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);

  useEffect(() => {
    setRightTab('actions');
    setHandoverModalOpen(false);
  }, [sessionId]);

  const isHandoverPhase = status === 'READY';

  return (
    <main className="mx-auto max-w-[1440px] space-y-3 px-4 py-3 lg:px-6">
      <SimulationStatusBar
        onSelectTab={setRightTab}
        onOpenHandover={() => setHandoverModalOpen(true)}
      />

      {isHandoverPhase ? (
        <PatientHandoverSheet />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5">
            <AvatarDialogPanel />
          </div>
          <div className="lg:col-span-7">
            <WorkspaceActionPanel activeTab={rightTab} onTabChange={setRightTab} />
          </div>
        </div>
      )}

      <PatientHandoverModal
        open={handoverModalOpen}
        onClose={() => setHandoverModalOpen(false)}
      />
    </main>
  );
};
