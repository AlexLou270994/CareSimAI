import type { HiddenInfoItem } from '@caresim/shared';

export interface CompactFindingBadge {
  id: string;
  label: string;
  value: string;
  detail: string;
  interpretation?: string;
  tone: 'teal' | 'emerald' | 'amber' | 'rose' | 'sky' | 'neutral';
  kind: 'vital' | 'finding';
}

export interface VitalCheckPrompt {
  scenarioId: string;
  summaryTitle: string;
  question: string;
  options: Array<{ id: string; label: string }>;
  correctOptionId: string;
  explanation: string;
  dialogueCue: string;
  relatedIntentIds: string[];
}

/**
 * Extrahiert prägnante Vitalparameter (RR, Puls, SpO₂, AF, Temp, NRS) samt
 * fachlicher Einordnung und kurze Befund-Tags aus den freigeschalteten Beobachtungen.
 */
export function extractCompactFindings(
  unlockedObservations: string[],
  visibleHiddenInfo: HiddenInfoItem[]
): CompactFindingBadge[] {
  const combined = [
    ...unlockedObservations,
    ...visibleHiddenInfo.map((h) => `${h.title}: ${h.detail}`),
  ].join(' | ');

  const vitals: CompactFindingBadge[] = [];
  const seenKeys = new Set<string>();

  const addVital = (
    key: string,
    label: string,
    value: string,
    tone: CompactFindingBadge['tone'],
    detail: string,
    interpretation: string
  ) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    vitals.push({
      id: `vital-${key}`,
      label,
      value,
      tone,
      detail,
      interpretation,
      kind: 'vital',
    });
  };

  // Blutdruck (z. B. RR 92/58 mmHg oder Blutdruck 92/58 mmHg)
  const bpMatch = combined.match(/(?:RR|Blutdruck)\s*(\d{2,3}\s*\/\s*\d{2,3})\s*(?:mmHg)?/i);
  if (bpMatch?.[1]) {
    const bpClean = bpMatch[1].replace(/\s+/g, '');
    const sys = Number(bpClean.split('/')[0]);
    const tone: CompactFindingBadge['tone'] =
      sys < 100 || sys >= 160 ? 'rose' : sys >= 140 ? 'amber' : 'emerald';
    const interpretation =
      sys < 100
        ? 'Niedrig (Hypotonie / Kreislaufabfall)'
        : sys >= 140
        ? 'Leicht erhöht (Schmerz-/Stressreaktion)'
        : 'Im Normbereich';
    addVital('bp', 'RR', `${bpClean} mmHg`, tone, `Blutdruck ${bpClean} mmHg`, interpretation);
  }

  // Puls (z. B. Puls 104/min)
  const pulseMatch = combined.match(/Puls\s*(\d{2,3})\s*\/?\s*min/i);
  if (pulseMatch?.[1]) {
    const bpm = Number(pulseMatch[1]);
    const tone: CompactFindingBadge['tone'] = bpm >= 100 || bpm < 55 ? 'amber' : 'emerald';
    const interpretation =
      bpm >= 100
        ? 'Beschleunigt (Tachykardie / Belastung)'
        : bpm >= 88
        ? 'Leicht erhöht (Aufregung / Belastung)'
        : 'Regelmäßig im Normbereich';
    addVital('pulse', 'Puls', `${bpm}/min`, tone, `Herzfrequenz ${bpm}/min`, interpretation);
  }

  // SpO₂ (z. B. SpO₂ 87 %)
  const spo2Match = combined.match(/SpO[₂2]\s*(\d{2,3})\s*%/i);
  if (spo2Match?.[1]) {
    const spo2 = Number(spo2Match[1]);
    const tone: CompactFindingBadge['tone'] =
      spo2 < 90 ? 'rose' : spo2 < 94 ? 'amber' : 'emerald';
    const interpretation =
      spo2 < 90
        ? 'Deutlich erniedrigt (akute Atemnot)'
        : spo2 < 94
        ? 'Grenzwertig (engmaschig beobachten)'
        : 'Ausreichend gesättigt';
    addVital('spo2', 'SpO₂', `${spo2} %`, tone, `Sauerstoffsättigung ${spo2} %`, interpretation);
  }

  // Atemfrequenz (z. B. Atemfrequenz 26/min)
  const afMatch = combined.match(/(?:Atemfrequenz|AF)\s*(\d{1,2})\s*\/?\s*min/i);
  if (afMatch?.[1]) {
    const af = Number(afMatch[1]);
    const tone: CompactFindingBadge['tone'] = af >= 22 ? 'amber' : 'emerald';
    const interpretation =
      af >= 22 ? 'Erhöht (Tachypnoe / Atemarbeit)' : 'Ruhig im Normbereich';
    addVital('af', 'AF', `${af}/min`, tone, `Atemfrequenz ${af}/min`, interpretation);
  }

  // Temperatur (z. B. Temp 37,6 °C oder Temperatur 37,6 °C)
  const tempMatch = combined.match(/(?:Temperatur|Temp\.?)\s*(\d{2}[.,]\d)\s*°?C/i);
  if (tempMatch?.[1]) {
    const num = Number(tempMatch[1].replace(',', '.'));
    const tone: CompactFindingBadge['tone'] =
      num >= 38.0 ? 'rose' : num >= 37.5 ? 'amber' : 'emerald';
    const interpretation =
      num >= 38.0
        ? 'Fieber (Infektabklärung nötig)'
        : num >= 37.5
        ? 'Leicht erhöht (Infekt-/Delirhinweis)'
        : 'Normtemperatur';
    addVital(
      'temp',
      'Temp',
      `${tempMatch[1]} °C`,
      tone,
      `Körpertemperatur ${tempMatch[1]} °C`,
      interpretation
    );
  }

  // Schmerzskala (NRS)
  const nrsMatches = [...combined.matchAll(/NRS\s*(\d{1,2}\s*\/\s*10)/gi)];
  if (nrsMatches.length > 0) {
    const vals = Array.from(new Set(nrsMatches.map((m) => m[1]!.replace(/\s+/g, ''))));
    const maxNrs = Math.max(...vals.map((v) => Number(v.split('/')[0])));
    const tone: CompactFindingBadge['tone'] =
      maxNrs >= 7 ? 'rose' : maxNrs >= 4 ? 'amber' : 'emerald';
    const interpretation =
      maxNrs >= 7
        ? 'Starker Schmerz (Handlungsbedarf)'
        : maxNrs >= 4
        ? 'Mäßiger Schmerz (Entlastung & Meldung)'
        : 'Leichter Schmerz';
    addVital(
      'nrs',
      'NRS',
      vals.join(' · '),
      tone,
      `Schmerzstärke NRS ${vals.join(' / ')}`,
      interpretation
    );
  }

  // Kompakte Kurz-Tags für nicht-numerische Befunde
  const findings: CompactFindingBadge[] = [];
  unlockedObservations.forEach((obs, idx) => {
    const lower = obs.toLowerCase();
    // Reine Vital-Texte nicht doppelt anzeigen, falls bereits extrahiert
    const isPureVitals =
      (lower.startsWith('vitalwerte') ||
        lower.startsWith('vitalparameter') ||
        lower.startsWith('messung:') ||
        lower.startsWith('schmerzassessment:')) &&
      vitals.length > 0;
    if (isPureVitals) return;

    let shortLabel = obs.split(/[:;]/)[0]?.trim() || obs;
    if (shortLabel.length > 44) {
      shortLabel = `${shortLabel.slice(0, 42)}…`;
    }

    if (lower.includes('verband') && lower.includes('trocken')) {
      shortLabel = 'Verband: trocken & reizlos';
    } else if (lower.includes('harndrang') || lower.includes('unterbauch')) {
      shortLabel = 'Harndrang / Unterbauchdruck';
    } else if (lower.includes('umgebungscheck')) {
      shortLabel = 'Umgebung & Klingel gesichert';
    } else if (lower.includes('flüssigkeit') || lower.includes('400 ml')) {
      shortLabel = 'Trinkmenge gering (~400 ml)';
    } else if (lower.includes('pflegefachkraft') || lower.includes('übergabe')) {
      shortLabel = 'Fachkraft informiert';
    }

    findings.push({
      id: `finding-${idx}`,
      label: 'Befund',
      value: shortLabel,
      detail: obs,
      tone: 'sky',
      kind: 'finding',
    });
  });

  return [...vitals, ...findings];
}

/**
 * Liefert eine kurze, fallbezogene Einordnungsfrage samt Gesprächsimpuls,
 * sobald Vitalwerte oder Schmerzscores gemessen wurden.
 */
export function getVitalCheckForScenario(
  scenarioId: string,
  compactFindings: CompactFindingBadge[]
): VitalCheckPrompt | null {
  const hasVitals = compactFindings.some((c) => c.kind === 'vital');
  if (!hasVitals) return null;

  if (scenarioId === 'scenario-1-mobilisation') {
    return {
      scenarioId,
      summaryTitle: 'Vitalzeichen einordnen (RR 92/58 mmHg · Puls 104/min)',
      question: 'Was bedeuten diese gemessenen Werte für Frau Weber?',
      options: [
        { id: 'orthostasis', label: 'Kreislaufabfall / Orthostase (Sturzgefahr)' },
        { id: 'normal', label: 'Unauffällige Ruhewerte ohne Einschränkung' },
        { id: 'hypertension', label: 'Akute Blutdruckkrise (zu hoch)' },
      ],
      correctOptionId: 'orthostasis',
      explanation:
        'Der niedrige Blutdruck (92/58 mmHg) mit erhöhtem Puls (104/min) erklärt den Schwindel – der Kreislauf sackt beim Aufstehen ab.',
      dialogueCue:
        'Greifen Sie das Ergebnis direkt im Gespräch auf: Erklären Sie Frau Weber ruhig, dass ihr Blutdruck etwas niedrig ist und ihr Puls daher schneller schlägt – und dass Sie deshalb erst einmal sitzen bleiben.',
      relatedIntentIds: ['intent_explain_next_step', 'intent_empathic_reassurance'],
    };
  }

  if (scenarioId === 'scenario-2-postop-pain') {
    return {
      scenarioId,
      summaryTitle: 'Befund & Werte einordnen',
      question: 'Wie ordnen Sie die gemessenen Werte von Herrn Klein ein?',
      options: [
        { id: 'pain_stress', label: 'Schmerz- und Angst-bedingte Belastung (kein äußeres Bluten)' },
        { id: 'shock', label: 'Akuter Volumenmangelschock durch starke Blutung' },
        { id: 'none', label: 'Werte zeigen vollständige Schmerzfreiheit' },
      ],
      correctOptionId: 'pain_stress',
      explanation:
        'Leicht erhöhter Blutdruck/Puls passen typisch zu Schmerzen (NRS bis 7/10) und OP-Angst, während der trockene Verband eine äußere Blutung ausschließt.',
      dialogueCue:
        'Nehmen Sie diese Entwarnung mit ins Gespräch: Beruhigen Sie Herrn Klein, dass der Verband sauber und die Werte stabil sind, und besprechen Sie die Meldung wegen des Schmerzmittels.',
      relatedIntentIds: ['intent_explain_and_reassure', 'intent_empathy_address_fear'],
    };
  }

  if (scenarioId === 'scenario-3-copd-dyspnea') {
    return {
      scenarioId,
      summaryTitle: 'Atem- & Kreislaufwerte einordnen (SpO₂ 87 % · AF 26/min)',
      question: 'Was zeigen Sättigung, Atemfrequenz und Puls bei Herrn Möller?',
      options: [
        { id: 'hypoxia', label: 'Akute Atemnot / Sauerstoffmangel – ruhige Begleitung & Fachkraft nötig' },
        { id: 'normal', label: 'Normale Erholungsreaktion nach kurzem Gang' },
        { id: 'highflow', label: 'Sofort eigenmächtig 8 l/min Sauerstoff aufdrehen' },
      ],
      correctOptionId: 'hypoxia',
      explanation:
        'SpO₂ 87 %, AF 26/min und Puls 112/min zeigen eine akute respiratorische Erschöpfung; High-Flow-O₂ ohne ärztliche Anordnung ist bei COPD gefährlich.',
      dialogueCue:
        'Sprechen Sie das Ergebnis im Dialog ruhig an: Geben Sie Herrn Möller Sicherheit, leiten Sie die langsame Ausatmung an und kündigen Sie an, dass sofort Hilfe dazukommt.',
      relatedIntentIds: ['intent_guide_breathing_calmly', 'intent_empathy_calm_panic'],
    };
  }

  if (scenarioId === 'scenario-4-dementia-agitation') {
    return {
      scenarioId,
      summaryTitle: 'Vitalzeichen & Temperatur einordnen (37,6 °C · Puls 90/min)',
      question: 'Worauf deutet die leicht erhöhte Temperatur zusammen mit der Unruhe hin?',
      options: [
        { id: 'delir_uti', label: 'Möglicher körperlicher Auslöser (z. B. Harnwegsinfekt / Delir)' },
        { id: 'stubborn', label: 'Reines Fehlverhalten ohne körperliche Ursache' },
        { id: 'restraint', label: 'Grund für Bettgitter und Fixierung über Nacht' },
      ],
      correctOptionId: 'delir_uti',
      explanation:
        'Subfebrile Temperatur (37,6 °C) plus Unterbauchdruck und abendliche Unruhe sind klassische Hinweise auf einen beginnenden Infekt oder ein Delir.',
      dialogueCue:
        'Gehen Sie im Gespräch einfühlsam darauf ein: Erklären Sie Frau Lindner ruhig, dass sich ihr Bauch und die Wärme besser anfühlen werden, wenn sie auf Toilette war und etwas Warmes trinkt.',
      relatedIntentIds: ['intent_ask_needs_pain_toilet', 'intent_validate_feelings'],
    };
  }

  return null;
}
