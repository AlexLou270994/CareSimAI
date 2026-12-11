import React from 'react';
import { NativeVideoAvatarRenderer } from './NativeVideoAvatarRenderer';
import { SimplifiedPatientAvatarRenderer } from './SimplifiedPatientAvatarRenderer';
import type { AvatarMode, AvatarRendererProps } from './types';

interface AvatarStageProps extends AvatarRendererProps {
  mode: AvatarMode;
}

/**
 * Austauschbarer Container für die visuelle Avatar-Darstellung.
 * Trennt die Rendering-Technologie (Native Gemini Live Video vs. vereinfachtes 2D-Modell)
 * vollständig von Dialoglogik und Spiel-Engine.
 */
export const AvatarStage: React.FC<AvatarStageProps> = ({ mode, ...rendererProps }) => {
  if (mode === 'native_video') {
    return <NativeVideoAvatarRenderer {...rendererProps} />;
  }
  return <SimplifiedPatientAvatarRenderer {...rendererProps} />;
};
