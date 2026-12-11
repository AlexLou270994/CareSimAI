import React, { useEffect, useRef } from 'react';
import { Mp4StreamPlayer } from '../audio/mp4StreamPlayer';
import { SimplifiedPatientAvatarRenderer } from './SimplifiedPatientAvatarRenderer';
import type { AvatarRendererProps } from './types';

/**
 * Primärer Live-Videoavatar-Renderer für Gemini 3.8 Live (24 FPS MP4 Stream).
 * Fällt automatisch auf den vereinfachten Renderer zurück, solange noch keine Videoframes
 * empfangen wurden oder der Browser MediaSource Extensions nicht unterstützt.
 */
export const NativeVideoAvatarRenderer: React.FC<AvatarRendererProps> = (props) => {
  const { mp4Player, hasReceivedVideoFrame, isMuted, patientProfile } = props;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mseSupported = Mp4StreamPlayer.isSupported();

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !mp4Player || !mseSupported) return;
    mp4Player.attach(el);
    return () => {
      mp4Player.detach();
    };
  }, [mp4Player, mseSupported]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  if (!mseSupported || !hasReceivedVideoFrame) {
    return (
      <div className="relative h-full w-full">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isMuted}
          className="hidden"
          aria-hidden="true"
        />
        <SimplifiedPatientAvatarRenderer {...props} />
        <div className="mt-2 text-center text-[11px] text-sky-300">
          {mseSupported
            ? `Warte auf Videoavatar-Frames (${patientProfile.liveAvatarPresetName ?? 'Standard'})…`
            : 'Browser unterstützt kein MSE-MP4-Streaming – vereinfachte Darstellung aktiv.'}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-center">
      <div className="cs-avatar-video-box relative h-64 w-64 overflow-hidden rounded-3xl border-2 border-teal-400/50 bg-slate-950 shadow-2xl sm:h-72 sm:w-72">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isMuted}
          aria-label={`Live-Videoavatar von ${patientProfile.displayName}`}
          className="h-full w-full object-cover"
        />
        <div className="absolute top-3 left-3 rounded-full bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold text-emerald-300 border border-emerald-400/30">
          Nativer Live-Videoavatar (24 fps)
        </div>
      </div>
    </div>
  );
};
