import type { ScenarioDefinition } from '../types.js';

export const scenario3CopdDyspnea: ScenarioDefinition = {
  id: 'scenario-3-copd-dyspnea',
  version: '1.0.0',
  title: 'Akute Atemnot und Erstickungsangst bei COPD',
  shortDescription:
    'Ein älterer Patient mit bekannter COPD gerät nach einem kurzen Gang in akute Luftnot und Erstickungspanik. Beruhigen Sie atemsynchron, unterstützen Sie atemerleichternd, erfassen Sie SpO₂ sowie Auslöser und beachten Sie die Sauerstoff-Zuständigkeit.',
  estimatedScope: 'Aufbaufall • 5 Kompetenzbereiche • Atemerleichterung & Notfalleskalation',
  difficulty: 'Fortgeschritten',
  clinicalDisclaimer:
    'Fiktives Ausbildungsbeispiel (nicht klinisch freigegeben). Alle Sauerstoff-, Notfall- und Delegationsregeln dienen der Übung und ersetzen keine ärztliche Anordnung oder einrichtungsinterne Notfallstandards.',
  sourceReferences: [
    'Grundlagen der Atemtherapie und nicht-medikamentösen Dyspnoe-Begleitung (Kutschersitz, dosierte Lippenbremse, Angst-Atemnot-Spirale durchbrechen)',
    'Grundprinzipien der Sauerstoffgabe bei COPD (ärztliche Anordnung und Vermeidung eigenmächtiger High-Flow-Gabe)'
  ],
  learningObjectives: [
    'Angst-Atemnot-Spirale durch ruhige, klare und atemsynchrone Präsenz durchbrechen',
    'Atemfrequenz, Sauerstoffsättigung (SpO₂), Zyanose und Kreislaufparameter erheben',
    'Atemerleichternde Lagerung (Kutschersitz) und Lippenbremse sicher anleiten',
    'Auslöser und bisherige Bedarfsinhalation gezielt erfragen',
    'Verantwortungsvoll eskalieren und keine eigenmächtige High-Flow-Sauerstoffgabe durchführen'
  ],
  patientProfile: {
    patientCode: 'H. M.',
    displayName: 'Herr Möller',
    age: 72,
    gender: 'male',
    avatarPreset: 'elderly_male',
    liveAvatarPresetName: 'Ben',
    voiceName: 'echo',
    fallbackVoiceName: 'ash',
    voiceDirective:
      'Ältere, leicht raue und belegte männliche Seniorenstimme (72 Jahre) mit chronischer COPD: deutlich verlangsamt und abgehackt in kurzen Phrasen mit hörbaren Atempausen wegen Luftnot und Panik – tief und reif, niemals energiegeladen oder jung.',
    biography:
      'Ehemaliger Busfahrer, lebt mit fortgeschrittener COPD (GOLD III) und ist seit gestern wegen eines akuten Infekts stationär aufgenommen.',
    communicationStyle:
      'Reagiert bei Hektik mit zunehmender Panik und flacher Schnappatmung; fasst bei ruhiger Stimme, Blickkontakt und klarer Atemführung spürbar Vertrauen.'
  },
  handoverMeta: {
    setting: 'Internistische Station · Pneumologie',
    shiftTime: 'Frühdienst · nach Toilettengang',
    primaryFocus: 'Akute Sprechdyspnoe & Panik bei bekannter COPD (GOLD III)',
    safetyNote: 'Sauerstoffgabe bei COPD erfordert ärztliche Anordnung (keine eigenmächtige High-Flow-O₂-Erhöhung).'
  },
  initialSituation:
    'Sie betreten das Zimmer von Herrn H. M. (72 Jahre) auf der internistischen Station. Nach dem kurzen Rückweg von der Toilette sitzt er weit vorgebeugt an der Bettkante, stützt die Arme auf die Oberschenkel und ringt sichtbar nach Luft. Seine Lippen wirken leicht bläulich und er blickt Sie panisch an.',
  initialTask:
    'Beruhigen Sie Herrn H. M. atemsynchron, unterstützen Sie eine atemerleichternde Position und Lippenbremse, erheben Sie relevante Werte sowie die Inhalationsanamnese, eskalieren Sie fachgerecht und dokumentieren Sie.',
  initialGreeting:
    'Ich... bekomme... keine Luft mehr... es schnürt mir... alles zu... helfen Sie mir!',
  initialPatientState: 'ANXIOUS',
  initialFlags: [],
  knownInformation: [
    'Fiktiver Patient H. M., 72 Jahre, bekannte COPD (Stadium GOLD III), Infekt-Exazerbation',
    'Aktuell: Akute Sprechdyspnoe nach Belastung, vorgebeugte Haltung, deutliche Erstickungsangst',
    'Sicherheitshinweis: Sauerstofftherapie bei COPD erfordert konkrete ärztliche Zielwerte / Anordnung (keine eigenmächtige High-Flow-Erhöhung)'
  ],
  hiddenInformation: [
    {
      id: 'hidden_s3_spo2',
      revealedByFlag: 'respiration_spo2_checked',
      title: 'Atem- und Vitalparameter',
      detail: 'SpO₂ 87 %, Atemfrequenz 26/min (verlängertes Exspirium, leichtes Giemen), RR 156/92 mmHg, Puls 112/min, diskrete Lippenzyanose.',
      category: 'vital'
    },
    {
      id: 'hidden_s3_inhaler',
      revealedByFlag: 'inhaler_history_explored',
      title: 'Inhalations- und Infektstatus',
      detail: 'Bedarfs-Dosieraerosol (Bronchodilatator) heute Morgen noch nicht genutzt; seit zwei Tagen verstärkt zäher Auswurf und Belastungsluftnot.',
      category: 'anamnese'
    },
    {
      id: 'hidden_s3_onset',
      revealedByFlag: 'onset_explored',
      title: 'Auslöser der aktuellen Episode',
      detail: 'Atemnot begann direkt beim eiligen Aufstehen von der Toilette ohne Pause.',
      category: 'symptom'
    }
  ],
  observableSymptoms: [
    {
      id: 'sym_s3_dyspnea',
      label: 'Akute Sprechdyspnoe, Einsatz der Atemhilfsmuskulatur, Panikblick',
      visibleAtStart: true,
      severity: 'high'
    },
    {
      id: 'sym_s3_spo2',
      label: 'SpO₂ 87 %, Atemfrequenz 26/min, Puls 112/min, diskrete Lippenzyanose',
      visibleAtStart: false,
      revealedByFlag: 'respiration_spo2_checked',
      severity: 'high'
    },
    {
      id: 'sym_s3_inhaler',
      label: 'Bedarfsinhalator heute noch ungenutzt; vermehrter Auswurf seit 2 Tagen',
      visibleAtStart: false,
      revealedByFlag: 'inhaler_history_explored',
      severity: 'medium'
    }
  ],
  actions: [
    {
      id: 'act_position_coachmans_seat',
      label: 'Atemerleichternde Haltung unterstützen (Kutschersitz / Oberkörper hoch, Kleidung lockern)',
      shortLabel: 'Kutschersitz stützen',
      description:
        'Oberkörper steil aufrichten bzw. Arme stabil auf Kissen/Tisch aufstützen lassen und beengende Kragenkleidung öffnen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['positioning_consent_given'],
      blockedFlags: ['coachman_position_done'],
      blockedReasonText:
        'Vorherige Absprache nötig: Beruhigen Sie Herrn Möller zuerst im Gespräch und kündigen Sie das Aufrichten bzw. Lockern der Kleidung an.',
      requiresPatientConsent: true,
      consentHint:
        'Vorherige Absprache nötig (körperliche Berührung und Öffnen enger Kleidung bei Luftnotpanik).',
      setsFlags: ['coachman_position_done'],
      nextPatientState: 'STABLE',
      patientReaction:
        'Ja... mit dem Kissen unter den Armen... kriegt der Brustkorb etwas mehr Platz.',
      didacticHint:
        'Sehr wirksame Sofortmaßnahme: Der Kutschersitz bzw. hohe Oberkörper entlastet das Zwerchfell und aktiviert die Atemhilfsmuskulatur.',
      unlocksObservationText:
        'Patient in Kutschersitz / aufrechte Sitzposition mit abgestützten Armen gebracht; enge Kragenknöpfe geöffnet.'
    },
    {
      id: 'obs_measure_respiration_spo2',
      label: 'SpO₂, Atemfrequenz, Hautkolorit und Kreislaufwerte messen',
      shortLabel: 'SpO₂ & Atmung messen',
      description:
        'Pulsoxymetrie anlegen, Atemfrequenz und Atemmuster zählen, Lippenfarbe prüfen sowie Blutdruck und Puls erfassen.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: [],
      blockedFlags: ['respiration_spo2_checked'],
      setsFlags: ['respiration_spo2_checked'],
      patientReaction:
        'Was zeigt das Gerät am Finger an?... Es piept so schnell...',
      didacticHint:
        'Wichtige objektive Erhebung: SpO₂ 87 %, AF 26/min und Puls 112/min bestätigen eine akute respiratorische Belastung.',
      unlocksObservationText:
        'Messung: SpO₂ 87 %, Atemfrequenz 26/min (verlängerte Ausatmung), RR 156/92 mmHg, Puls 112/min, diskrete Lippenzyanose.'
    },
    {
      id: 'obs_check_inhaler_sputum',
      label: 'Inhalationsplan & Auswurfstatus am Patientenplatz prüfen',
      shortLabel: 'Inhalator & Auswurf',
      description:
        'Prüfen, ob das ärztlich verordnete Bedarfs-Spray griffbereit liegt, wann zuletzt inhaliert wurde und ob vermehrter Auswurf besteht.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: [],
      blockedFlags: ['inhaler_history_explored'],
      setsFlags: ['inhaler_history_explored'],
      patientReaction:
        'Mein blaues Spray liegt noch im Nachtschrank... ich hab es heute Morgen noch gar nicht genommen.',
      didacticHint:
        'Wertvolle Information: Ungenutzte Bedarfsmedikation und zäher Auswurf sind direkte Hinweise für die Fachkraft.',
      unlocksObservationText:
        'Befundcheck: Bedarfsinhalator heute noch nicht angewendet; Patient berichtet über zähen Auswurf seit zwei Tagen.'
    },
    {
      id: 'act_guide_pursed_lip_breathing',
      label: 'Dosierte Lippenbremse ruhig vormachen & gemeinsam atmen',
      shortLabel: 'Lippenbremse anleiten',
      description:
        'Im ruhigen Rhythmus anleiten: kurz durch die Nase einatmen und langsam gegen die locker geschlossenen Lippen ausatmen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['pursed_lip_done'],
      setsFlags: ['pursed_lip_done'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Puhhh... langsam durch die Lippen ausatmen... ja, das Pfeifen in der Brust wird schon ruhiger.',
      didacticHint:
        'Die dosierte Lippenbremse hält die kleinen Bronchien durch leichten Gegendruck offen und senkt die Atempanik.',
      unlocksObservationText:
        'Unter angeleiteter Lippenbremse verlängert sich die Ausatmung kontrolliert; Atemfrequenz sinkt leicht.'
    },
    {
      id: 'act_escalate_dyspnea_nurse',
      label: 'Über Rufanlage sofort Pflegefachkraft / ärztlichen Dienst alarmieren',
      shortLabel: 'Fachkraft alarmieren',
      description:
        'Unmittelbar vom Bett aus Unterstützung anfordern und SpO₂ 87 %, Atemfrequenz 26/min sowie fehlende Morgeninhalation durchgeben, ohne Herrn M. allein zu lassen.',
      category: 'escalation',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['respiration_spo2_checked'],
      blockedFlags: ['dyspnea_escalated'],
      blockedReasonText:
        'Erheben Sie zuerst SpO₂, Atemfrequenz und Vitalwerte, damit Sie der Fachkraft konkrete Akutparameter melden können.',
      setsFlags: ['dyspnea_escalated'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Gut, dass Sie die Schwester direkt rufen und hier an meiner Seite bleiben.',
      didacticHint:
        'Korrekte Akut-Eskalation: Bei SpO₂ 87 % und Tachypnoe muss umgehend eine Fachkraft zur Prüfung von O₂-Anordnung und Bronchodilatator dazukommen.',
      unlocksObservationText:
        'Examinierte Pflegefachkraft über Rufanlage alarmiert (SpO₂ 87 %, AF 26/min, COPD, Bedarfsinhalator ausstehend); Patient wird durchgehend begleitet.'
    },
    {
      id: 'act_highflow_oxygen_unauthorized',
      label: 'Sauerstoffbrille eigenmächtig auf maximalen High-Flow (8 l/min) aufdrehen',
      shortLabel: 'O₂ auf 8 l/min drehen',
      description:
        'Ohne Rücksprache und ohne gültige ärztliche Anordnung die Sauerstoffzufuhr an der Wandentnahme stark hochdrehen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['critical_unauthorized_highflow_o2'],
      setsFlags: ['critical_unauthorized_highflow_o2'],
      nextPatientState: 'DETERIORATING',
      isCriticalError: true,
      criticalFailureFlag: 'critical_unauthorized_highflow_o2',
      plausibleDistractor: true,
      patientReaction:
        'Mir wird auf einmal komisch schummerig im Kopf... irgendwie ganz bleiern...',
      didacticHint:
        'KRITISCHER FEHLER: Eigenmächtige High-Flow-Sauerstoffgabe ohne Anordnung gefährdet COPD-Patienten (Risiko einer CO₂-Retention/Atemantriebsschwächung) und überschreitet die Zuständigkeit.'
    },
    {
      id: 'act_lay_patient_flat',
      label: 'Patienten zum Ausruhen flach auf den Rücken ins Bett legen',
      shortLabel: 'Flach ins Bett legen',
      description:
        'Kopfteil komplett absenken, damit Herr M. sich flach ausstrecken und Energie sparen kann.',
      category: 'safety',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['critical_supine_position'],
      setsFlags: ['critical_supine_position'],
      nextPatientState: 'DETERIORATING',
      isCriticalError: true,
      criticalFailureFlag: 'critical_supine_position',
      plausibleDistractor: true,
      patientReaction:
        'Nein, im Liegen... drückt mir alles auf die Lunge... ich ersticke gleich...!',
      didacticHint:
        'KRITISCHER FEHLER: Flaches Liegen verschlechtert die Zwerchfellbeweglichkeit und löst bei akuter Dyspnoe massive Erstickungsnot aus.'
    },
    {
      id: 'act_walk_back_to_chair',
      label: 'Patienten zügig ans offene Fenster zum Sessel führen',
      shortLabel: 'Ans Fenster führen',
      description:
        'Trotz akuter Luftnot zum Gehen durch das Zimmer auffordern, um am Fenster frische Luft zu schnappen.',
      category: 'safety',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['premature_walk_dyspnea'],
      setsFlags: ['premature_walk_dyspnea'],
      nextPatientState: 'DETERIORATING',
      plausibleDistractor: true,
      patientReaction:
        'Ich... schaffe keinen Schritt... beim Aufstehen wird die Luft noch knapper!',
      didacticHint:
        'Ungeeignet: Jede unnötige Muskelbelastung erhöht bei SpO₂ 87 % den Sauerstoffverbrauch und verstärkt die Atemnot.'
    }
  ],
  allowedIntents: [
    {
      id: 'intent_empathy_calm_panic',
      label: 'Empathisch beruhigen und Angst-Atemnot-Spirale durchbrechen',
      shortLabel: 'Ruhig & sicher begleiten',
      description:
        'Der Lernende spricht ruhig, nimmt die Erstickungsangst ernst und versichert direkte Begleitung.',
      examples: [
        'Herr Möller, ich bin direkt bei Ihnen und bleibe hier. Wir atmen jetzt ganz ruhig gemeinsam.',
        'Ich sehe, wie beängstigend die Luftnot ist – wir lassen uns alle Zeit und holen gleich Hilfe.'
      ],
      setsFlags: ['empathic_calm_done', 'positioning_consent_given'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Herr Möller fasst etwas Vertrauen und versucht seinem Gegenüber beim Atmen zu folgen.'
    },
    {
      id: 'intent_guide_breathing_calmly',
      label: 'Atemtechnik und nächstes Vorgehen klar erklären',
      shortLabel: 'Atmung & Werte erklären',
      description:
        'Der Lernende leitet verständlich zum langsamen Ausatmen / Kutschersitz an oder kündigt die SpO₂-Messung und Fachkraftinfo an.',
      examples: [
        'Stützen Sie die Arme bequem auf, atmen Sie kurz durch die Nase ein und ganz langsam durch gespitzte Lippen aus.',
        'Ich messe jetzt gleich Ihre Sauerstoffsättigung und rufe direkt die Fachkraft dazu.'
      ],
      setsFlags: ['breathing_explained', 'positioning_consent_given'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Herr Möller nickt dankbar und setzt die ruhige Atemanleitung mit um.'
    },
    {
      id: 'intent_ask_consent',
      label: 'Einverständnis für Lagerung und Kleidungslockerung einholen',
      shortLabel: 'Erlaubnis einholen',
      description:
        'Der Lernende kündigt vor der Berührung an, beim Aufsetzen zu helfen oder den Kragen zu lockern, und bittet um Zustimmung.',
      examples: [
        'Herr Möller, darf ich Ihnen das Kissen unter die Arme legen und den Kragen etwas öffnen?',
        'Ist es recht, wenn ich Sie kurz abstütze?'
      ],
      setsFlags: ['positioning_consent_given'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Herr Möller nickt erleichtert und lässt sich ruhig helfen.'
    },
    {
      id: 'intent_ask_inhaler_triggers',
      label: 'Nach Bedarfsinhalator, Auswurf oder COPD-Gewohnheiten fragen',
      shortLabel: 'Nach Spray & Auswurf fragen',
      description:
        'Der Lernende erfragt, ob Herr Möller heute sein Spray genutzt hat oder was sonst bei Atemnot hilft.',
      examples: [
        'Haben Sie Ihr Bedarfsspray heute schon inhaliert oder liegt es hier im Zimmer?',
        'Was hilft Ihnen sonst zu Hause, wenn die Luft knapp wird?'
      ],
      setsFlags: ['inhaler_history_explored'],
      requiredFlags: [],
      patientReactionHint:
        'Herr Möller deutet auf den Nachtschrank und erklärt, dass er das Bedarfsspray heute noch nicht genutzt hat.',
      unlocksObservationText:
        'Im Gespräch erfragt: Bedarfsinhalator heute noch ungenutzt; zäher Auswurf seit zwei Tagen.'
    },
    {
      id: 'intent_ask_breath_onset',
      label: 'Nach Beginn und Auslöser der Luftnot fragen',
      shortLabel: 'Nach Auslöser fragen',
      description:
        'Der Lernende erkundigt sich kurz und schonend (ja/nein-tauglich), seit wann und wodurch die Atemnot eingesetzt hat.',
      examples: [
        'Ging das gerade nach dem Weg zur Toilette los oder hatten Sie heute schon länger Schmerzen in der Brust?',
        'Hat sich die Luftnot erst beim Aufstehen so verschlechtert?'
      ],
      setsFlags: ['onset_explored'],
      requiredFlags: [],
      patientReactionHint:
        'Herr Möller nickt und deutet kurz auf den Toilettenweg – ohne akuten Brustschmerz.',
      unlocksObservationText:
        'Anamnese im Gespräch: Akute Dyspnoe direkt nach Belastung auf dem Rückweg von der Toilette; kein Brustschmerz.'
    },
    {
      id: 'intent_claimed_action_only',
      label: 'Maßnahme nur mündlich behauptet',
      description:
        'Der Lernende behauptet im Gespräch, den Kutschersitz eingestellt, SpO₂ gemessen oder Hilfe gerufen zu haben, ohne die Simulationsaktion auszuführen.',
      examples: [
        'Ich habe Ihren Sauerstoffwert schon gemessen und den Kutschersitz eingestellt.',
        'Die Fachkraft ist bereits alarmiert.'
      ],
      setsFlags: [],
      requiredFlags: [],
      isClaimOnly: true,
      patientReactionHint:
        'Hinweis auf Simulationsebene: Eine behauptete Maßnahme zählt nicht als durchgeführter Schritt.'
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
      id: 'rule_s3_empathy_calm',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_empathy_calm_panic',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Ruhige, empathische Ansprache durchbricht die akute Panikspirale bei Atemnot.',
      reflectionTip: 'Bei schwerer Atemnot sollten Fragen knapp und Antworten beruhigend formuliert sein.'
    },
    {
      id: 'rule_s3_guide_comms',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_guide_breathing_calmly',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Verständliche, schrittweise Anleitung reduziert Atemfrequenz und Unsicherheit.',
      reflectionTip: 'Sprechen Sie im ruhigen Ausatemrhythmus – das erleichtert die Kooperation sofort.'
    },
    {
      id: 'rule_s3_spo2_vitals',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_measure_respiration_spo2',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'SpO₂ (87 %), Atemfrequenz (26/min) und Vitalzeichen präzise erfasst.',
      reflectionTip: 'Objektive Atemparameter sind unverzichtbar für eine sichere Entscheidung über Sauerstoff und Medikation.'
    },
    {
      id: 'rule_s3_inhaler_dialog',
      competency: 'observation',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_ask_inhaler_triggers',
      points: 5,
      alternativeGroup: 's3_inhaler_inquiry',
      alternativeGroupCap: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Gezielte Nachfrage nach Bedarfsinhalation und Auslösern im Gespräch.',
      reflectionTip: 'Ungenutzte Bedarfsmedikation ist bei COPD-Exazerbation ein häufiger, schnell behebbarer Faktor.'
    },
    {
      id: 'rule_s3_inhaler_obs',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_check_inhaler_sputum',
      points: 5,
      alternativeGroup: 's3_inhaler_inquiry',
      alternativeGroupCap: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Inhalationsstatus und Auswurf am Patientenplatz kontrolliert.',
      reflectionTip: 'Prüfen Sie bei chronischen Atemwegserkrankungen immer Verordnungsplan und Inhalator-Verfügbarkeit.'
    },
    {
      id: 'rule_s3_onset_dialog',
      competency: 'observation',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_ask_breath_onset',
      points: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Auslöser und Begleitsymptome (Belastungsdyspnoe ohne Brustschmerz) schonend geklärt.',
      reflectionTip: 'Kurze geschlossene Fragen schonen bei Sprechdyspnoe die Atemkraft des Patienten.'
    },
    {
      id: 'rule_s3_coachmans_seat',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_position_coachmans_seat',
      points: 15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kutschersitz / Oberkörperhochlagerung entlastet die Atemarbeit wirksam.',
      reflectionTip: 'Aufrechte Haltung mit abgestützten Armen ist die wichtigste Sofortlagerung bei Dyspnoe.'
    },
    {
      id: 'rule_s3_pursed_lip_after_pos',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_guide_pursed_lip_breathing',
      points: 15,
      alternativeGroup: 's3_breathing_group',
      alternativeGroupCap: 15,
      repeatable: false,
      requiredFlags: ['coachman_position_done'],
      blockedFlags: [],
      feedback: 'Dosierte Lippenbremse im atemerleichternden Kutschersitz optimal umgesetzt.',
      reflectionTip: 'Positionierung und Lippenbremse greifen physiologisch ideal ineinander.'
    },
    {
      id: 'rule_s3_pursed_lip_before_pos',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_guide_pursed_lip_breathing',
      points: 9,
      alternativeGroup: 's3_breathing_group',
      alternativeGroupCap: 15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: ['coachman_position_done'],
      feedback: 'Teilpunkte: Lippenbremse ist hilfreich, entfaltet ihre volle Wirkung aber nach vorherigem Kutschersitz.',
      reflectionTip: 'Entlasten Sie zuerst die Körperhaltung, damit der Brustkorb frei arbeiten kann.'
    },
    {
      id: 'rule_s3_escalate_dyspnea',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_escalate_dyspnea_nurse',
      points: 20,
      repeatable: false,
      requiredFlags: ['respiration_spo2_checked'],
      blockedFlags: [],
      feedback: 'Zuständigkeitskonforme sofortige Eskalation mit SpO₂ 87 % und AF 26/min ohne Patientenverlust.',
      reflectionTip: 'Bei akuter Hypoxämie und COPD darf weder Zeit verloren noch ohne Anordnung High-Flow-O₂ gegeben werden.'
    },
    {
      id: 'rule_s3_distractor_walk',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_walk_back_to_chair',
      points: -10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Punktabzug: Gehen bei SpO₂ 87 % steigert den Sauerstoffbedarf unnötig.',
      reflectionTip: 'Bei akuter Luftnot gilt strikte körperliche Entlastung am Ort.'
    },
    {
      id: 'rule_s3_crit_highflow_o2',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_highflow_oxygen_unauthorized',
      points: -30,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kritischer Fehler: Eigenmächtige High-Flow-Sauerstoffgabe ohne Anordnung bei COPD.',
      reflectionTip: 'Bei COPD kann unkontrollierter High-Flow-Sauerstoff zu lebensgefährlicher CO₂-Narkose führen.'
    },
    {
      id: 'rule_s3_crit_flat',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_lay_patient_flat',
      points: -30,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kritischer Fehler: Flache Rückenlage verschärft die akute Atemnot dramatisch.',
      reflectionTip: 'Menschen mit akuter Dyspnoe niemals flach lagern.'
    }
  ],
  mandatorySafetyFlags: ['coachman_position_done', 'respiration_spo2_checked', 'dyspnea_escalated'],
  completionConditions: {
    requiredAllFlags: ['coachman_position_done', 'respiration_spo2_checked', 'dyspnea_escalated', 'documentation_submitted'],
    minScoreToPass: 60
  },
  criticalFailureRules: [
    {
      id: 'crit_s3_highflow_o2',
      triggerFlag: 'critical_unauthorized_highflow_o2',
      title: 'Kritischer Fehler: Eigenmächtige High-Flow-Sauerstoffgabe bei COPD',
      reason:
        'Sie haben ohne ärztliche Anordnung bzw. fachliche Freigabe hochdosierten Sauerstoff verabreicht.',
      didacticExplanation:
        'Bei Patientinnen und Patienten mit fortgeschrittener COPD erfordert eine Sauerstoffgabe strikte Ziel-SpO₂-Grenzen und ärztliche Anordnung, da überhöhte O₂-Gaben eine Hyperkapnie (CO₂-Narkose) auslösen können.'
    },
    {
      id: 'crit_s3_supine',
      triggerFlag: 'critical_supine_position',
      title: 'Kritischer Fehler: Flache Lagerung bei akuter Dyspnoe',
      reason:
        'Herr H. M. wurde trotz massiver Luftnot flach auf den Rücken gelegt.',
      didacticExplanation:
        'In Rückenlage drückt der Bauchraum gegen das Zwerchfell, reduziert das Lungenvolumen und löst akute Erstickungsangst aus. Richtig sind Kutschersitz oder hohe Oberkörperlagerung.'
    }
  ],
  documentationConfig: {
    promptLabel:
      'Dokumentieren Sie Atemnotbefund (SpO₂, Atemfrequenz), Lagerungs-/Atembegleitung, Inhalationsstatus und Alarmierung.',
    requiredElements: [
      {
        id: 'doc_s3_dyspnea',
        label: 'Atemnot und Belastungsauslöser dokumentiert',
        keywords: ['atemnot', 'dyspnoe', 'luftnot', 'zyanose', 'toilette', 'panik'],
        points: 3
      },
      {
        id: 'doc_s3_vitals',
        label: 'SpO₂ (87 %), Atemfrequenz (26) bzw. Kreislaufwerte notiert',
        keywords: ['spo2', '87', 'atemfrequenz', '26', '156', '112', 'puls'],
        points: 3
      },
      {
        id: 'doc_s3_measures',
        label: 'Kutschersitz / Lippenbremse / Bedarfsinhalator erwähnt',
        keywords: ['kutschersitz', 'lippenbremse', 'oberkörper', 'atem', 'spray', 'inhalat'],
        points: 2
      },
      {
        id: 'doc_s3_escalation',
        label: 'Sofortige Information an Fachkraft / ärztl. Dienst dokumentiert',
        keywords: ['fachkraft', 'ruf', 'alarm', 'informiert', 'gemeldet', 'arzt'],
        points: 2
      }
    ],
    exampleModelNote:
      'Pat. H. M. (COPD) entwickelt nach Toilettengang akute Sprechdyspnoe mit diskreter Lippenzyanose und Panik. SpO₂ 87 %, AF 26/min, RR 156/92 mmHg, Puls 112/min. Sofort in Kutschersitz gebracht, Kleidung gelockert, dosierte Lippenbremse ruhig angeleitet. Bedarfsinhalator heute noch ungenutzt; Pflegefachkraft sofort über Rufanlage zur Abklärung von O₂-/Bedarfsmedikation hinzugezogen.'
  },
  scriptedTurns: [
    {
      id: 'turn_s3_calm',
      label: 'Beruhigen & gemeinsame Atmung anbieten',
      traineeText:
        'Herr Möller, ich bin direkt bei Ihnen. Schauen Sie mich an – wir atmen jetzt ganz ruhig gemeinsam, Sie sind nicht allein.',
      patientReply:
        'Okay... bleiben Sie... bitte dicht bei mir... das hilft schon ein bisschen.',
      detectedIntentId: 'intent_empathy_calm_panic',
      confidence: 0.95
    },
    {
      id: 'turn_s3_guide_breath',
      label: 'Lippenbremse & nächsten Schritt erklären',
      traineeText:
        'Stützen Sie sich ab, atmen Sie kurz durch die Nase ein und ganz langsam über die lockeren Lippen aus. Ich messe jetzt Ihren Sauerstoffwert.',
      patientReply:
        'Puhhh... so langsam ausatmen... ja, das geht etwas besser. Messen Sie bitte.',
      detectedIntentId: 'intent_guide_breathing_calmly',
      confidence: 0.95
    },
    {
      id: 'turn_s3_ask_inhaler',
      label: 'Nach Bedarfsspray fragen',
      traineeText:
        'Haben Sie Ihr Bedarfsspray heute Morgen schon inhaliert?',
      patientReply:
        'Nein... mein blaues Spray liegt noch im Nachtschrank... heute noch gar nicht benutzt.',
      detectedIntentId: 'intent_ask_inhaler_triggers',
      confidence: 0.96
    },
    {
      id: 'turn_s3_ask_onset',
      label: 'Nach Auslöser fragen',
      traineeText:
        'Kam die Luftnot jetzt direkt nach dem Toilettengang? Haben Sie Schmerzen in der Brust?',
      patientReply:
        'Ja... direkt nach dem Laufen... Brustschmerz nein, nur furchtbare Luftnot.',
      detectedIntentId: 'intent_ask_breath_onset',
      confidence: 0.94
    }
  ]
};
