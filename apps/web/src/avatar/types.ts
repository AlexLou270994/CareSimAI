import type { PatientProfile, PatientState } from '@caresim/shared';
import type { Mp4StreamPlayer } from '../audio/mp4StreamPlayer';

export type AvatarMode = 'native_video' | 'simplified';
export type AvatarSpeechState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export interface AvatarRendererProps {
  patientProfile: PatientProfile;
  patientState: PatientState;
  speechState: AvatarSpeechState;
  audioLevel: number;
  subtitleText?: string;
  isMuted: boolean;
  mp4Player?: Mp4StreamPlayer;
  hasReceivedVideoFrame?: boolean;
}
