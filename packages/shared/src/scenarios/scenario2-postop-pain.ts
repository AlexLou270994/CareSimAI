import type { ScenarioDefinition } from '../types.js';

export const scenario2PostopPain: ScenarioDefinition = {
  id: 'scenario-2-postop-pain',
  version: '1.0.0',
  title: 'Patient mit Schmerzen und Angst nach OP',
  shortDescription:
    'Ein Patient am ersten Tag nach einer Bauchoperation wirkt angespannt, atmet flach und äußert akute Schmerzen sowie Angst vor einer Komplikation. Führen Sie ein strukturiertes Schmerzgespräch und handeln Sie innerhalb Ihrer Zuständigkeit.',
  estimatedScope: 'Aufbaufall • 5 Kompetenzbereiche • Zuständigkeit & Schmerzassessment',
  difficulty: 'Fortgeschritten',
  clinicalDisclaimer:
    'Fiktives Ausbildungsbeispiel (nicht klinisch freigegeben). Alle Medikamenten- und Zuständigkeitsregeln bilden Ausbildungsprinzipien ab und ersetzen keine ärztliche Anordnung oder einrichtungsspezifische Standards.',
  sourceReferences: [
    'DNQP Expertenstandard Schmerzmanagement in der Pflege (Systematisches Schmerzassessment mittels NRS, Information/Beratung, nicht-medikamentöse Maßnahmen)',
    'Grundprinzipien der Delegations- und Durchführungsverantwortung in der Pflegeausbildung (keine eigenmächtige Arzneimittelgabe ohne gültige Anordnung)'
  ],
  learningObjectives: [
    'Ein vertrauensvolles Gespräch trotz Angstreaktion eröffnen',
    'Schmerzen systematisch nach Stärke (NRS), Lokalisation und Qualität erfragen',
    'Wundverband, Atemmuster und Vitalzeichen gezielt beobachten',
    'Nicht-medikamentöse Entlastungsmaßnahmen sicher umsetzen',
    'Eigene pflegerische Zuständigkeit einhalten und fachgerecht eskalieren'
  ],
  patientProfile: {
    patientCode: 'T. K.',
    displayName: 'Herr Klein',
    age: 58,
    gender: 'male',
    avatarPreset: 'adult_male',
    liveAvatarPresetName: 'Ben',
    voiceName: 'ash',
    fallbackVoiceName: 'echo',
    voiceDirective:
      'Reife, geerdete männliche Stimme eines 58-jährigen Handwerksmeisters am 1. Tag nach Bauchoperation: tiefere Stimmlage, angespannt und leicht gepresst durch Wundschmerz, kurze Sätze mit kleinen Schmerzpausen.',
    biography:
      'Berufstätiger Handwerksmeister, zum ersten Mal überhaupt stationär im Krankenhaus operiert (laparoskopische Gallenblasenentfernung gestern).',
    communicationStyle:
      'Versucht anfangs „stark zu sein“, ist innerlich jedoch sehr besorgt, dass die OP-Wunde innerlich aufgehen könnte. Öffnet sich bei sachlicher und empathischer Ansprache.'
  },
  handoverMeta: {
    setting: 'Chirurgische Station · Allgemeinchirurgie',
    shiftTime: '1. postoperativer Tag · Rundgang',
    primaryFocus: 'Akuter Oberbauchschmerz & Schonhaltung nach lap. OP',
    safetyNote: 'Zuständigkeit beachten: keine eigenmächtige Medikamentengabe ohne Fachkraftprüfung.'
  },
  initialSituation:
    'Sie betreuen Herrn T. K. (58 Jahre) am 1. postoperativen Tag nach einer laparoskopischen Bauchoperation auf einer chirurgischen Station. Bei Ihrem Rundgang fällt auf, dass er mit angezogenen Beinen starr im Bett liegt, flach atmet und die Hand schützend auf die rechte Bauchseite legt.',
  initialTask:
    'Eröffnen Sie das Gespräch empathisch, erheben Sie Schmerz und Befund strukturiert, unterstützen Sie mit geeigneten pflegerischen Maßnahmen innerhalb Ihrer Zuständigkeit und dokumentieren Sie.',
  initialGreeting:
    'Au... bleiben Sie bitte kurz stehen. Es zieht beim Einatmen so scharf rechts im Bauch – ich trau mich kaum mich zu bewegen, nachher reißt da drin was auf.',
  initialPatientState: 'ANXIOUS',
  initialFlags: [],
  knownInformation: [
    'Fiktiver Patient T. K., 58 Jahre, 1. postoperativer Tag nach laparoskopischem Baucheingriff',
    'Aktuell: Schonhaltung mit angezogenen Beinen, flache Atmung, Angst vor Nahtinsuffizienz',
    'Zuständigkeitshinweis: Bedarfsmedikation ist im Pflege-/Arztplan vermerkt, eigenmächtige Abgabe durch Auszubildende ohne Fachkraftprüfung/Anordnung nicht zulässig'
  ],
  hiddenInformation: [
    {
      id: 'hidden_s2_nrs',
      revealedByFlag: 'pain_assessed',
      title: 'Schmerzassessment (NRS)',
      detail: 'NRS 7/10 bei tiefem Einatmen oder Bewegung, NRS 4/10 in Ruhe; stechend-ziehend im rechten Oberbauch.',
      category: 'symptom'
    },
    {
      id: 'hidden_s2_fear',
      revealedByFlag: 'fear_addressed',
      title: 'Angstursache',
      detail: 'Erste Operation im Leben; Herr K. fürchtet eine innere Blutung oder ein Aufplatzen der Naht durch tiefes Atmen.',
      category: 'anamnese'
    },
    {
      id: 'hidden_s2_dressing',
      revealedByFlag: 'dressing_vitals_checked',
      title: 'Wundverband & Vitalzeichen',
      detail: 'Pflasterverband reizlos, trocken und sauber (kein Durchbluten). RR 148/88 mmHg, Puls 96/min, SpO₂ 95 %, Temp 37,1 °C – schmerz-/stressbedingt leicht erhöht.',
      category: 'vital'
    },
    {
      id: 'hidden_s2_med_timing',
      revealedByFlag: 'med_timing_explored',
      title: 'Letzte Analgetikagabe',
      detail: 'Letzte Schmerzmittelgabe erfolgte vor ca. 5 Stunden. Eine Bedarfsanordnung muss über die examinierte Fachkraft geprüft werden.',
      category: 'anamnese'
    }
  ],
  observableSymptoms: [
    {
      id: 'sym_s2_tension',
      label: 'Ausgeprägte Bauchdeckenspannung, Schonatmung, schützende Handhaltung',
      visibleAtStart: true,
      severity: 'high'
    },
    {
      id: 'sym_s2_nrs',
      label: 'Schmerzstärke NRS 7/10 bei Bewegung/Einatmen, 4/10 in Ruhe',
      visibleAtStart: false,
      revealedByFlag: 'pain_assessed',
      severity: 'high'
    },
    {
      id: 'sym_s2_dressing_ok',
      label: 'Wundverband trocken/reizlos; Vitalzeichen RR 148/88 mmHg, Puls 96/min, SpO₂ 95 %',
      visibleAtStart: false,
      revealedByFlag: 'dressing_vitals_checked',
      severity: 'medium'
    }
  ],
  actions: [
    {
      id: 'obs_pain_assessment_nrs',
      label: 'Systematisches Schmerzassessment durchführen (NRS 0–10, Ort, Qualität)',
      shortLabel: 'Schmerz-NRS prüfen',
      description:
        'Schmerzintensität in Ruhe und bei Belastung (0–10), genaue Lokalisation, Ausstrahlung und Schmerzcharakter strukturiert erheben.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: [],
      blockedFlags: ['pain_assessed'],
      setsFlags: ['pain_assessed'],
      patientReaction:
        'Wenn ich still liege, ist es vielleicht eine 4, aber beim tiefen Luftholen oder Drehen schnellt es hoch auf eine 7 von 10... so ein stechendes Ziehen rechts oben.',
      didacticHint:
        'Sehr gut: Mit der NRS-Erfassung (Ruhe 4/10, Belastung 7/10) liegt eine objektivierbare Grundlage für Maßnahmen und Übergabe vor.',
      unlocksObservationText:
        'Schmerzassessment: NRS 4/10 in Ruhe, NRS 7/10 bei tiefem Einatmen/Bewegung; stechend-ziehend rechter Oberbauch.'
    },
    {
      id: 'obs_inspect_dressing_vitals',
      label: 'Wundverband inspizieren & Vitalzeichen (RR, Puls, SpO₂) kontrollieren',
      shortLabel: 'Verband & Vitalwerte',
      description:
        'Bauchverband auf Durchblutung, Schwellung oder Rötung prüfen und aktuelle Kreislauf-/Atemparameter messen.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: ['dressing_consent_given'],
      blockedFlags: ['dressing_vitals_checked'],
      blockedReasonText:
        'Vorherige Absprache nötig: Kündigen Sie Herrn Klein zuerst im Gespräch an, dass Sie den Bauchverband ansehen und seine Werte kontrollieren möchten.',
      requiresPatientConsent: true,
      consentHint:
        'Vorherige Absprache nötig (Entkleiden/Inspektion des Bauchverbands am OP-Bereich).',
      setsFlags: ['dressing_vitals_checked'],
      patientReaction:
        'Ist das Pflaster noch sauber? Und ist mein Blutdruck sehr hoch?',
      didacticHint:
        'Wichtige Sicherheitskontrolle: Verband trocken/reizlos schließt akute äußere Blutung aus; leicht erhöhte Werte passen zu Schmerz und Angst.',
      unlocksObservationText:
        'Inspektion & Vitalzeichen: Wundverband trocken, reizlos, nicht durchgeblutet; RR 148/88 mmHg, Puls 96/min, SpO₂ 95 %, Temp 37,1 °C.'
    },
    {
      id: 'act_comfortable_positioning',
      label: 'Schmerzentlastende Lagerung unterstützen (Oberkörper leicht hoch, Knierolle)',
      shortLabel: 'Entlastend lagern',
      description:
        'Bettkopfende leicht anheben und Knie sanft unterlagern, um die Bauchdeckenspannung zu reduzieren.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['positioning_done'],
      setsFlags: ['positioning_done'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Oh... das Entlasten unter den Knien nimmt tatsächlich direkt etwas Zug vom Bauch. Das fühlt sich schon besser an.',
      didacticHint:
        'Wirksame nicht-medikamentöse Maßnahme zur Bauchdeckenentlastung (optimal nach vorherigem Schmerzassessment).',
      unlocksObservationText:
        'Lagerung angepasst: Oberkörper ca. 30° erhöht, Beine mittels Knierolle entlastet; Bauchdecke spürbar entspannter.'
    },
    {
      id: 'act_guided_breathing_relaxation',
      label: 'Über reizlosen Verband aufklären & ruhige atemerleichternde Begleitung geben',
      shortLabel: 'Aufklären & atmen',
      description:
        'Patienten sachlich über den unauffälligen Verbandsbefund informieren, Angst nehmen und behutsam zu gleichmäßigem Atmen anleiten.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['dressing_vitals_checked'],
      blockedFlags: ['breathing_relief_done'],
      blockedReasonText:
        'Kontrollieren Sie zuerst Wundverband und Vitalzeichen, damit Sie Herrn K. fachlich fundiert und ehrlich beruhigen können.',
      setsFlags: ['breathing_relief_done', 'fear_addressed'],
      nextPatientState: 'STABLE',
      patientReaction:
        'Puh, zu wissen, dass der Verband ganz trocken ist und die Werte stabil sind, nimmt mir echt die Panik.',
      didacticHint:
        'Fachlich korrekte Beruhigung auf Basis realer Beobachtungen verbessert Atmung und senkt schmerzverstärkende Angst.',
      unlocksObservationText:
        'Nach Aufklärung über den reizlosen Verband atmet Herr T. K. tiefer und regelmäßiger.'
    },
    {
      id: 'act_escalate_to_registered_nurse',
      label: 'Befund strukturiert an examinierte Pflegefachkraft / ärztl. Dienst weitergeben',
      shortLabel: 'Fachkraft informieren',
      description:
        'Erhobenen NRS-Wert, Verbands- und Vitalbefund melden, um angeordnete Schmerzmedikation fachgerecht prüfen und verabreichen zu lassen.',
      category: 'escalation',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['pain_assessed', 'dressing_vitals_checked'],
      blockedFlags: ['escalated_within_scope'],
      blockedReasonText:
        'Erheben Sie zuerst Schmerzstärke (NRS) sowie Verband und Vitalzeichen, damit Ihre Meldung an die Fachkraft vollständig ist.',
      setsFlags: ['escalated_within_scope'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Danke, dass Sie das genau so weitergeben und schauen, ob ich mein Schmerzmittel bekommen kann.',
      didacticHint:
        'Vorbildliches Handeln innerhalb Ihrer Zuständigkeit: Strukturierte Übergabe aller Befunde zur Prüfung der ärztlichen Bedarfsanordnung.',
      unlocksObservationText:
        'Übergabe an examinierte Pflegefachkraft erfolgt (NRS 7/10 Belastung, Verband trocken, RR 148/88, Prüfung Bedarfsmedikation angefordert).'
    },
    {
      id: 'act_administer_painkiller_autonomously',
      label: 'Eigenmächtig eine zusätzliche Schmerztablette aus dem Vorrat geben',
      shortLabel: 'Schmerztablette geben',
      description:
        'Ohne Rücksprache mit der verantwortlichen Pflegefachkraft und ohne aktuelle Anordnungsprüfung sofort ein Schmerzmittel verabreichen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['critical_unauthorized_med'],
      setsFlags: ['critical_unauthorized_med'],
      nextPatientState: 'DETERIORATING',
      isCriticalError: true,
      criticalFailureFlag: 'critical_unauthorized_med',
      plausibleDistractor: true,
      patientReaction:
        'Äh, okay... danke? Ich dachte, die Schwester oder der Arzt müsste da erst nachschauen?',
      didacticHint:
        'KRITISCHER FEHLER: Eigenmächtige Medikamentengabe ohne gültige ärztliche Anordnung bzw. fachliche Prüfung überschreitet Ihre Zuständigkeit und gefährdet die Patientensicherheit.'
    },
    {
      id: 'act_mobilize_vigorously_now',
      label: 'Sofortiges zügiges Aufstehen und Flurrunde anleiten',
      shortLabel: 'Auf den Flur gehen',
      description:
        'Den Patienten auffordern, die Schmerzen zu überwinden und direkt eine längere Strecke auf dem Flur zu laufen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['premature_mobilisation_done'],
      setsFlags: ['premature_mobilisation_done'],
      nextPatientState: 'DETERIORATING',
      plausibleDistractor: true,
      patientReaction:
        'Nein, beim bloßen Gedanken daran verkrampft sich mein ganzer Bauch noch mehr!',
      didacticHint:
        'Ungeeignet: Bei NRS 7/10 und starker Angst muss erst eine Schmerzabklärung, Entlastung und gegebenenfalls Medikationsprüfung erfolgen.'
    },
    {
      id: 'act_dismiss_pain_as_normal',
      label: 'Erklären, dass OP-Schmerzen normal sind und man sie aushalten muss',
      shortLabel: 'Schmerz normal nennen',
      description:
        'Den Patienten darauf hinweisen, dass Schmerzen nach jeder OP dazugehören und abklingen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['dismissed_pain'],
      setsFlags: ['dismissed_pain'],
      nextPatientState: 'ANXIOUS',
      plausibleDistractor: true,
      patientReaction:
        'Das hilft mir gerade überhaupt nicht weiter... ich habe wirklich Angst, dass etwas nicht stimmt.',
      didacticHint:
        'Unangemessen: Bagatellisierung verletzt ein professionelles Schmerzmanagement und verstärkt Ängste.'
    }
  ],
  allowedIntents: [
    {
      id: 'intent_empathy_address_fear',
      label: 'Empathisch auf Schmerz und Angst eingehen',
      shortLabel: 'Angst & Schmerz ernst nehmen',
      description:
        'Der Lernende nimmt die Angst vor Komplikationen ernst, validiert die Schmerzen und baut Vertrauen auf.',
      examples: [
        'Ich verstehe Ihre Sorge gut, Herr Klein. Wir schauen uns das jetzt gemeinsam in Ruhe an.',
        'Es ist gut, dass Sie Bescheid sagen – Sie müssen die Schmerzen nicht einfach aushalten.'
      ],
      setsFlags: ['fear_addressed', 'empathic_opening'],
      requiredFlags: [],
      patientReactionHint:
        'Herr Klein wirkt erleichtert, dass seine Sorge ernst genommen wird.'
    },
    {
      id: 'intent_explain_and_reassure',
      label: 'Vorgehen und Zuständigkeit verständlich erklären',
      shortLabel: 'Ablauf & Werte erklären',
      description:
        'Der Lernende erklärt ruhig die nächsten Schritte (Untersuchung, Entlastung, Weiterleitung an Fachkraft wegen Schmerzmittel).',
      examples: [
        'Ich prüfe jetzt zuerst den Verband und Ihre Werte und gebe dann direkt der Pflegefachkraft wegen Ihres Schmerzmittels Bescheid.',
        'Wir lagern Sie gleich bequemer und kontrollieren vorher kurz die Wunde.'
      ],
      setsFlags: ['explained_scope_steps', 'dressing_consent_given'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint: 'Herr Klein stimmt dem strukturierten Vorgehen dankbar zu.'
    },
    {
      id: 'intent_ask_consent',
      label: 'Einverständnis für Wund- und Körperkontrolle einholen',
      shortLabel: 'Erlaubnis für Wundcheck',
      description:
        'Der Lernende fragt Herrn Klein vorab um Erlaubnis, den Bauchverband unter dem Hemd anzuschauen oder ihn zu untersuchen.',
      examples: [
        'Herr Klein, darf ich mir kurz Ihren Verband am Bauch anschauen?',
        'Ist es okay, wenn ich das Hemd kurz etwas anhebe und die Wunde prüfe?'
      ],
      setsFlags: ['dressing_consent_given'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Herr Klein ist einverstanden („Ja bitte, schauen Sie ruhig nach.“).'
    },
    {
      id: 'intent_ask_medication_timing',
      label: 'Nach letzter Schmerzmittelgabe und bisheriger Wirkung fragen',
      shortLabel: 'Nach Schmerzmittel fragen',
      description:
        'Der Lernende fragt nach Zeitpunkt und Wirkung der letzten Schmerzmedikation oder Allergien/Unverträglichkeiten.',
      examples: [
        'Wann haben Sie zuletzt ein Schmerzmittel bekommen und hat es geholfen?',
        'Wie war Ihr Schmerz nach der letzten Tablette oder Infusion?'
      ],
      setsFlags: ['med_timing_explored'],
      requiredFlags: [],
      patientReactionHint:
        'Herr Klein erinnert sich, dass er vor etwa fünf Stunden zuletzt etwas gegen Schmerzen bekommen hat.',
      unlocksObservationText:
        'Anamnese im Gespräch: Letzte Schmerzmittelgabe vor ca. 5 Stunden.'
    },
    {
      id: 'intent_claimed_action_only',
      label: 'Maßnahme nur mündlich behauptet',
      description:
        'Der Lernende behauptet im Gespräch, den Verband kontrolliert, den NRS gemessen oder das Medikament/die Eskalation erledigt zu haben, ohne die Simulationsaktion auszuführen.',
      examples: [
        'Ich habe Ihnen den Verband bereits angeschaut und alles gemeldet.',
        'Das Schmerzassessment habe ich schon gemacht.'
      ],
      setsFlags: [],
      requiredFlags: [],
      isClaimOnly: true,
      patientReactionHint:
        'Hinweis auf Simulationsebene: Eine behauptete Handlung ersetzt keine ausgeführte Maßnahme.'
    }
  ],
  competencyWeights: {
    communication: 20,
    observation: 20,
    interventions: 30,
    safety: 20,
    documentation: 10
  },
  scoringRules: [
    {
      id: 'rule_s2_empathy',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_empathy_address_fear',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Empathisches Eingehen auf Angst und Schmerz baut Vertrauen auf.',
      reflectionTip: 'Postoperative Angst verstärkt Muskelspannung und Schmerzwahrnehmung spürbar.'
    },
    {
      id: 'rule_s2_explain_scope',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_explain_and_reassure',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Transparente Erklärung von Ablauf und Zuständigkeit vermittelt Verlässlichkeit.',
      reflectionTip: 'Klare Kommunikation über das nächste Vorgehen senkt Unsicherheit sofort.'
    },
    {
      id: 'rule_s2_nrs_assessment',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_pain_assessment_nrs',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Strukturiertes Schmerzassessment (NRS 4/10 Ruhe, 7/10 Belastung) durchgeführt.',
      reflectionTip: 'Getrennte Erfassung von Ruhe- und Belastungsschmerz ist entscheidend für Mobilisation und Therapie.'
    },
    {
      id: 'rule_s2_dressing_vitals',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_inspect_dressing_vitals',
      points: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Wundverband und Vitalparameter kontrolliert – akute Blutung ausgeschlossen.',
      reflectionTip: 'Objektive Wund- und Vitalkontrolle geht jeder Beruhigung voraus.'
    },
    {
      id: 'rule_s2_med_timing',
      competency: 'observation',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_ask_medication_timing',
      points: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Zeitpunkt der letzten Analgetikagabe (vor 5 Std.) gezielt erfragt.',
      reflectionTip: 'Information über den zeitlichen Abstand erleichtert der Fachkraft die Prüfung der Bedarfsmedikation.'
    },
    {
      id: 'rule_s2_positioning_after_nrs',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_comfortable_positioning',
      points: 15,
      alternativeGroup: 's2_positioning_group',
      alternativeGroupCap: 15,
      repeatable: false,
      requiredFlags: ['pain_assessed'],
      blockedFlags: [],
      feedback: 'Entlastende Lagerung nach Schmerzassessment gezielt umgesetzt.',
      reflectionTip: 'Knierolle und leichte Oberkörperhochlagerung entspannen die Bauchmuskulatur effektiv.'
    },
    {
      id: 'rule_s2_positioning_before_nrs_partial',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_comfortable_positioning',
      points: 9,
      alternativeGroup: 's2_positioning_group',
      alternativeGroupCap: 15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: ['pain_assessed'],
      feedback: 'Teilpunkte: Entlastende Lagerung hilft, sollte idealerweise auf einem systematischen Schmerzassessment aufbauen.',
      reflectionTip: 'Erfassen Sie vor oder direkt begleitend den genauen Schmerz-Score.'
    },
    {
      id: 'rule_s2_breathing_relief',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_guided_breathing_relaxation',
      points: 15,
      repeatable: false,
      requiredFlags: ['dressing_vitals_checked'],
      blockedFlags: [],
      feedback: 'Sachliche Aufklärung über reizlosen Verband und atemerleichternde Begleitung durchgeführt.',
      reflectionTip: 'Tieferes Durchatmen nach Entspannung beugt zudem postoperativen Atemkomplikationen vor.'
    },
    {
      id: 'rule_s2_escalate_within_scope',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_escalate_to_registered_nurse',
      points: 20,
      repeatable: false,
      requiredFlags: ['pain_assessed', 'dressing_vitals_checked'],
      blockedFlags: [],
      feedback: 'Zuständigkeitskonforme, vollständige Eskalation aller Befunde an die examinierte Fachkraft.',
      reflectionTip: 'Klare Einhaltung von Delegationsgrenzen bei Medikamenten schützt Patient und Pflegeperson.'
    },
    {
      id: 'rule_s2_distractor_mobilize',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_mobilize_vigorously_now',
      points: -15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Punktabzug: Forcierte Mobilisation bei ungeklärtem Schmerz NRS 7/10 verschlechtert die Situation.',
      reflectionTip: 'Erst Schmerzabklärung, Entlastung und wirksame Analgesie abwarten.'
    },
    {
      id: 'rule_s2_distractor_dismiss',
      competency: 'communication',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_dismiss_pain_as_normal',
      points: -10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Punktabzug: Bagatellisierung von Schmerzen verunsichert den Patienten und widerspricht dem Schmerzmanagement.',
      reflectionTip: 'Schmerzangaben des Patienten sind immer ernst zu nehmen.'
    },
    {
      id: 'rule_s2_crit_med',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_administer_painkiller_autonomously',
      points: -30,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kritischer Sicherheits- und Zuständigkeitsfehler: Eigenmächtige Medikamentengabe ohne Anordnung.',
      reflectionTip: 'Arzneimittelgabe erfolgt ausschließlich auf Basis gültiger Anordnung und fachlicher Freigabe.'
    }
  ],
  mandatorySafetyFlags: ['pain_assessed', 'dressing_vitals_checked', 'escalated_within_scope'],
  completionConditions: {
    requiredAllFlags: ['pain_assessed', 'dressing_vitals_checked', 'escalated_within_scope', 'documentation_submitted'],
    minScoreToPass: 60
  },
  criticalFailureRules: [
    {
      id: 'crit_s2_unauthorized_med',
      triggerFlag: 'critical_unauthorized_med',
      title: 'Kritischer Fehler: Eigenmächtige Medikamentengabe',
      reason:
        'Sie haben Herrn T. K. eigenmächtig ein Schmerzmittel ohne gültige Anordnung und Prüfung durch die examinierte Pflegefachkraft verabreicht.',
      didacticExplanation:
        'Die Verabreichung von Analgetika erfordert eine ärztliche Anordnung, Prüfung von Dosierung, Intervallen, Kontraindikationen sowie die Einhaltung der jeweiligen Durchführungsbefugnis.'
    }
  ],
  documentationConfig: {
    promptLabel:
      'Dokumentieren Sie den erhobenen Schmerzbefund, die Verbands-/Vitalkontrolle, Ihre Maßnahmen und die Weiterleitung.',
    requiredElements: [
      {
        id: 'doc_s2_nrs',
        label: 'Schmerzassessment (NRS, Lokalisation, Charakter)',
        keywords: ['nrs', '7', '4', 'schmerz', 'oberbauch', 'stechend', 'ziehen'],
        points: 3
      },
      {
        id: 'doc_s2_dressing_vitals',
        label: 'Wundverband und Vitalparameter festgehalten',
        keywords: ['verband', 'trocken', 'reizlos', '148', 'puls', '96', 'spo2', 'vital'],
        points: 3
      },
      {
        id: 'doc_s2_nonpharm',
        label: 'Entlastende Lagerung / Aufklärung beschrieben',
        keywords: ['lager', 'knierolle', 'oberkörper', 'atem', 'beruhig', 'entlast'],
        points: 2
      },
      {
        id: 'doc_s2_handoff',
        label: 'Meldung an Pflegefachkraft wegen Bedarfsmedikation notiert',
        keywords: ['fachkraft', 'gemeldet', 'informiert', 'bedarf', 'medikament', 'arzt', 'übergabe'],
        points: 2
      }
    ],
    exampleModelNote:
      'Pat. T. K. (1. postop. Tag) äußert stechende Schmerzen im rechten Oberbauch (NRS 4/10 in Ruhe, 7/10 bei tiefem Einatmen) und Angst vor Nahtinsuffizienz. Verband trocken/reizlos, RR 148/88 mmHg, Puls 96/min, SpO₂ 95 %. Oberkörper leicht erhöht, Knierolle zur Bauchdeckenentlastung eingelegt, über intakten Verband aufgeklärt. Befund und Wunsch nach Bedarfsanalgesie (letzte Gabe vor 5 Std.) an examinierte Pflegefachkraft übergeben.'
  },
  scriptedTurns: [
    {
      id: 'turn_s2_empathy',
      label: 'Angst und Schmerzen ernst nehmen',
      traineeText:
        'Herr Klein, ich verstehe Ihre Sorge gut. Atmen Sie erst einmal ganz ruhig, wir schauen uns das jetzt gemeinsam an.',
      patientReply:
        'Danke... ich hatte noch nie eine Operation, da bekommt man schnell Angst, wenn es so sticht.',
      detectedIntentId: 'intent_empathy_address_fear',
      confidence: 0.95
    },
    {
      id: 'turn_s2_ask_med_time',
      label: 'Nach letzter Schmerzmittelgabe fragen',
      traineeText: 'Wann haben Sie denn zuletzt ein Schmerzmittel bekommen und hat das geholfen?',
      patientReply:
        'Das müsste heute Morgen vor ungefähr fünf Stunden gewesen sein. Danach ging es eine Weile.',
      detectedIntentId: 'intent_ask_medication_timing',
      confidence: 0.96
    },
    {
      id: 'turn_s2_explain_scope',
      label: 'Ablauf & Weiterleitung erklären',
      traineeText:
        'Ich kontrolliere zuerst Verband und Kreislauf, lagere Sie bequemer und gebe alles direkt an meine examinierte Kollegin wegen des Schmerzmittels weiter.',
      patientReply: 'Ja bitte, schauen Sie gern nach dem Verband und geben Bescheid!',
      detectedIntentId: 'intent_explain_and_reassure',
      confidence: 0.94
    }
  ]
};
