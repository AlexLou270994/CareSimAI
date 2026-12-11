import React from 'react';
import { UserRound } from 'lucide-react';

interface NurseAvatarBadgeProps {
  traineeName: string;
  onChangeName?: (name: string) => void;
  compact?: boolean;
}

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'PK';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export const NurseAvatarBadge: React.FC<NurseAvatarBadgeProps> = ({
  traineeName,
  onChangeName,
  compact = false,
}) => {
  const displayName = traineeName.trim() || 'Pflegekraft';
  const initials = getInitials(traineeName);

  if (compact || !onChangeName) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-xs">
        <span
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-xs font-bold text-white"
          aria-hidden="true"
        >
          {initials}
        </span>
        <div className="text-left leading-tight">
          <div className="text-xs font-semibold text-slate-900">{displayName}</div>
          <div className="text-[10px] text-slate-500">Pflegekraft (Azubi)</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-[11px] font-bold text-white"
        aria-hidden="true"
      >
        {traineeName.trim() ? initials : <UserRound className="h-3.5 w-3.5" />}
      </span>
      <input
        type="text"
        value={traineeName}
        onChange={(e) => onChangeName(e.target.value)}
        maxLength={60}
        placeholder="Ihr Name (Azubi)…"
        aria-label="Name der Pflegekraft / Auszubildenden eingeben"
        data-testid="trainee-name-input"
        className="w-40 sm:w-44 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
      />
    </div>
  );
};
