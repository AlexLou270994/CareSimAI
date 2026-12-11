import React, { useEffect, useState } from 'react';
import { translatePatientState } from '@caresim/shared';
import type { AvatarRendererProps } from './types';

/**
 * Alternativer, klar getrennter 2D-Patientenavatar.
 * Mundöffnung wird durch reale Audioaktivität (Web Audio RMS bzw. Browser-Sprachsynthese) gesteuert.
 * Hinweis: Vereinfachte Audio-Reaktiv-Animation (keine präzise Phonem-Synchronisation).
 */
interface SimplifiedAvatarExtraProps extends AvatarRendererProps {
  compact?: boolean;
}

export const SimplifiedPatientAvatarRenderer: React.FC<SimplifiedAvatarExtraProps> = ({
  patientProfile,
  patientState,
  speechState,
  audioLevel,
  compact = false,
}) => {
  const [isBlinking, setIsBlinking] = useState(false);

  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 2600;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, delay);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, []);

  const isFemale =
    patientProfile.avatarPreset === 'elderly_female' ||
    patientProfile.avatarPreset === 'adult_female';
  const isElderly =
    patientProfile.avatarPreset === 'elderly_female' ||
    patientProfile.avatarPreset === 'elderly_male';
  const isSpeaking = speechState === 'speaking';
  const isListening = speechState === 'listening';

  // Mundöffnung basierend auf realem Audiopegel [0..1]
  const mouthOpen = isSpeaking ? Math.max(0.18, Math.min(1, audioLevel)) : 0;

  // Emotionale Anpassung an den fachlichen Patientenzustand
  const browTilt =
    patientState === 'ANXIOUS' || patientState === 'DETERIORATING' || patientState === 'NEEDS_ASSISTANCE'
      ? -6
      : patientState === 'IMPROVING'
      ? 2
      : 0;

  const skinColor =
    patientState === 'DETERIORATING'
      ? '#ead9cf'
      : isFemale
      ? '#f3d8c7'
      : '#edc9b4';

  const hairBackColor =
    patientProfile.avatarPreset === 'elderly_female'
      ? '#cbd5e1'
      : patientProfile.avatarPreset === 'adult_female'
      ? '#7c2d12'
      : patientProfile.avatarPreset === 'elderly_male'
      ? '#94a3b8'
      : '#475569';

  const hairFrontColor =
    patientProfile.avatarPreset === 'elderly_female'
      ? '#e2e8f0'
      : patientProfile.avatarPreset === 'adult_female'
      ? '#9a3412'
      : patientProfile.avatarPreset === 'elderly_male'
      ? '#cbd5e1'
      : '#334155';

  const ringClass = isSpeaking
    ? 'border-teal-500 shadow-[0_0_24px_rgba(20,184,166,0.22)]'
    : isListening
    ? 'border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
    : patientState === 'DETERIORATING'
    ? 'border-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.2)]'
    : patientState === 'ANXIOUS'
    ? 'border-amber-300'
    : 'border-stone-300';

  const mouthPath =
    mouthOpen > 0.08
      ? undefined
      : patientState === 'ANXIOUS' || patientState === 'DETERIORATING'
      ? 'M 86 135 Q 100 130 114 135'
      : patientState === 'IMPROVING'
      ? 'M 86 132 Q 100 139 114 132'
      : 'M 87 134 Q 100 135 113 134';

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        {/* Puls-Ring bei Sprechen oder Zuhören */}
        {(isSpeaking || isListening) && (
          <span
            aria-hidden="true"
            className={`absolute -inset-2 rounded-[2rem] border-2 animate-pulse-ring pointer-events-none ${
              isSpeaking ? 'border-teal-400' : 'border-emerald-400'
            }`}
          />
        )}

        <div
          className={`relative ${
            compact ? 'h-24 w-24 rounded-2xl' : 'cs-avatar-svg-box h-40 w-40 sm:h-44 sm:w-44 rounded-[1.5rem]'
          } border-2 bg-gradient-to-b from-[#f4ede2] via-[#fbf8f2] to-[#e4eee9] flex items-center justify-center overflow-hidden transition-all duration-300 ${ringClass}`}
        >
          <svg
            viewBox="0 0 200 210"
            className="h-full w-full animate-breathe"
            role="img"
            aria-label={`Patientenavatar ${patientProfile.displayName}, Zustand: ${translatePatientState(patientState)}`}
          >
            {/* Warmer Tageslicht-Halo hinter dem Patienten */}
            <defs>
              <radialGradient id="avatarHalo" cx="50%" cy="40%" r="55%">
                <stop
                  offset="0%"
                  stopColor={
                    patientState === 'DETERIORATING'
                      ? '#fda4af'
                      : patientState === 'IMPROVING'
                      ? '#86efac'
                      : '#99f6e4'
                  }
                  stopOpacity="0.45"
                />
                <stop offset="100%" stopColor="#f8f5ef" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="200" height="210" fill="url(#avatarHalo)" />

            {/* Kleidung / Patientenhemd */}
            <path
              d="M 32 210 C 34 166, 60 154, 100 154 C 140 154, 166 166, 168 210 Z"
              fill={isFemale ? '#6b8ea3' : '#4e758d'}
            />
            <path
              d="M 80 154 L 100 174 L 120 154"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="3"
              strokeLinecap="round"
            />

            {/* Hals */}
            <rect x="85" y="132" width="30" height="28" rx="10" fill={skinColor} />

            {/* Haare (hinten) */}
            {isFemale ? (
              <path
                d="M 48 92 C 44 50, 70 30, 100 30 C 130 30, 156 50, 152 92 C 152 114, 144 126, 138 130 L 62 130 C 56 126, 48 114, 48 92 Z"
                fill={hairBackColor}
              />
            ) : (
              <path
                d="M 55 82 C 55 46, 75 34, 100 34 C 125 34, 145 46, 145 82 Z"
                fill={hairBackColor}
              />
            )}

            {/* Ohren */}
            <ellipse cx="56" cy="98" rx="6" ry="11" fill={skinColor} />
            <ellipse cx="144" cy="98" rx="6" ry="11" fill={skinColor} />

            {/* Kopf */}
            <rect x="58" y="46" width="84" height="100" rx="40" fill={skinColor} />

            {/* Haare (vorne) */}
            {isFemale ? (
              <path
                d="M 58 76 C 64 48, 86 40, 100 42 C 118 40, 136 48, 142 76 C 128 60, 114 58, 100 62 C 86 58, 72 60, 58 76 Z"
                fill={hairFrontColor}
              />
            ) : (
              <path
                d="M 58 74 C 60 44, 84 38, 104 40 C 128 42, 140 52, 142 74 C 126 58, 110 55, 96 56 C 80 56, 68 62, 58 74 Z"
                fill={hairFrontColor}
              />
            )}

            {/* Augenbrauen (reagieren auf Angst/Schmerz) */}
            <g
              stroke={isElderly ? '#94a3b8' : '#334155'}
              strokeWidth="3.2"
              strokeLinecap="round"
            >
              <line
                x1="72"
                y1={81 - browTilt * 0.4}
                x2="90"
                y2={80 + browTilt * 0.4}
              />
              <line
                x1="110"
                y1={80 + browTilt * 0.4}
                x2="128"
                y2={81 - browTilt * 0.4}
              />
            </g>

            {/* Augen + natürliches Blinzeln */}
            {isBlinking ? (
              <g stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round">
                <line x1="74" y1="95" x2="88" y2="95" />
                <line x1="112" y1="95" x2="126" y2="95" />
              </g>
            ) : (
              <g>
                <ellipse cx="81" cy="95" rx="6.5" ry="5.5" fill="#ffffff" />
                <circle cx="81" cy="95" r="3.4" fill="#1e293b" />
                <circle cx="82.3" cy="93.8" r="1.1" fill="#ffffff" />

                <ellipse cx="119" cy="95" rx="6.5" ry="5.5" fill="#ffffff" />
                <circle cx="119" cy="95" r="3.4" fill="#1e293b" />
                <circle cx="120.3" cy="93.8" r="1.1" fill="#ffffff" />
              </g>
            )}

            {/* Dezente Brille bei älteren Patientinnen und Patienten */}
            {isElderly && (
              <g stroke="#64748b" strokeWidth="1.7" fill="none" opacity="0.85">
                <rect x="69" y="86" width="24" height="17" rx="6" />
                <rect x="107" y="86" width="24" height="17" rx="6" />
                <line x1="93" y1="94" x2="107" y2="94" />
              </g>
            )}

            {/* Nase */}
            <path
              d="M 100 96 L 97 113 Q 100 116 104 114"
              fill="none"
              stroke="#c99e86"
              strokeWidth="2.3"
              strokeLinecap="round"
            />

            {/* Mund: Audio-reaktive Öffnung beim Sprechen */}
            {mouthOpen > 0.08 ? (
              <ellipse
                cx="100"
                cy="133"
                rx={11 - mouthOpen * 2}
                ry={2.5 + mouthOpen * 8.5}
                fill="#7f1d1d"
                stroke="#991b1b"
                strokeWidth="1.5"
              />
            ) : (
              <path
                d={mouthPath}
                fill="none"
                stroke="#9f5a52"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            )}
          </svg>

          {/* Zustand-Pill unten im Portrait */}
          {!compact && (
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/95 border border-stone-200 px-3 py-1 text-[11px] font-semibold text-stone-700 shadow-xs">
              {isSpeaking
                ? 'Patient spricht…'
                : isListening
                ? 'Patient hört zu…'
                : speechState === 'thinking'
                ? 'Patient reagiert…'
                : translatePatientState(patientState)}
            </div>
          )}
        </div>
      </div>

      {/* Transparente Kennzeichnung gemäß Anforderung Abschnitt 5 */}
      {!compact && (
        <p className="mt-1.5 text-center text-[10px] text-stone-500">
          Audio-reaktiver 2D-Avatar (Lautstärke-gesteuert)
        </p>
      )}
    </div>
  );
};
