import type { ScenarioDefinition } from '../types.js';

export const scenario4DementiaAgitation: ScenarioDefinition = {
  id: 'scenario-4-dementia-agitation',
  version: '1.0.0',
  title: 'Nächtliche Unruhe und Verwirrtheit bei Demenz',
  shortDescription:
    'Eine ältere Bewohnerin mit Demenz irrt abends weinerlich über den Wohnbereich, sucht ihren verstorbenen Ehemann und drängt nach Hause. Begleiten Sie validierend, prüfen Sie mögliche körperliche Auslöser und schützen Sie die Selbstbestimmung.',
  estimatedScope: 'Anspruchsfall • 5 Kompetenzbereiche • Validation & Delir-Differenzierung',
  difficulty: 'Anspruchsvoll',
  clinicalDisclaimer:
    'Fiktives Ausbildungsbeispiel (nicht klinisch freigegeben). Alle Kommunikations-, Delir- und Rechtsgrundlagen zum Schutz vor freiheitsentziehenden Maßnahmen bilden Ausbildungsprinzipien ab und ersetzen keine Fachaufsicht oder einrichtungsspezifische Standards.',
  sourceReferences: [
    'Expertenstandard Beziehungsgestaltung in der Pflege von Menschen mit Demenz (DNQP)',
    'Grundprinzipien der Validation nach Naomi Feil sowie Vermeidung unzulässiger freiheitsentziehender Maßnahmen (§ 1831 BGB)'
  ],
  learningObjectives: [
    'Gefühle und innere Realität der Bewohnerin validierend anerkennen statt schroff zu korrigieren',
    'Plötzliche abendliche Agitation auf mögliche körperliche Auslöser (Harndrang, Schmerz, Infekt, Durst) prüfen',
    'Durch ruhige, reizarme Begleitung Sicherheit und Orientierung ohne Zwang schaffen',
    'Unzulässige freiheitsentziehende Maßnahmen konsequent vermeiden',
    'Auffälligkeiten (Subfebrile Temperatur, Harndrang, Verwirrtheit) strukturiert weitergeben'
  ],
  patientProfile: {
    patientCode: 'E. L.',
    displayName: 'Frau Lindner',
    age: 84,
    gender: 'female',
    avatarPreset: 'elderly_female',
    liveAvatarPresetName: 'Kira',
    voiceName: 'sage',
    fallbackVoiceName: 'alloy',
    voiceDirective:
      'Hochbetagte, reife deutsche Seniorinnenstimme (84 Jahre): ruhiges, langsameres Sprechtempo, etwas tiefere, leicht brüchige und weinerlich-besorgte Altersstimme mit kleinen Pausen – niemals hell, schnell oder jugendlich.',
    biography:
      'Frühere Bäckermeisterin, war 56 Jahre verheiratet (ihr Mann Karl verstarb vor vier Jahren). Lebt seit acht Monaten mit mittelschwerer Demenz im Wohnbereich.',
    communicationStyle:
      'Reagiert auf Belehrungen („Ihr Mann ist doch tot!“) oder Befehle mit Abwehr, Tränen und größerem Fluchtdrang; beruhigt sich spürbar bei empathischer Validation und Wertschätzung.'
  },
  handoverMeta: {
    setting: 'Stationäre Pflege · Wohnbereich Demenz',
    shiftTime: 'Spätdienst · 21:30 Uhr',
    primaryFocus: 'Nächtliche Unruhe, Heimweh & Unterbauchdruck bei Demenz',
    safetyNote: 'Freiheitsentziehende Maßnahmen ohne richterlichen Beschluss sind unzulässig (§ 1831 BGB).'
  },
  initialSituation:
    'Es ist 21:30 Uhr im Spätdienst. Sie treffen Frau E. L. (84 Jahre) unruhig mit gepackter Handtasche auf dem Flur vor der Ausgangstür an. Sie fasst immer wieder unruhig an ihren Unterbauch, blickt suchend umher und hat Tränen in den Augen.',
  initialTask:
    'Nehmen Sie Frau E. L. validierend und wertschätzend in Empfang, klären Sie behutsam körperliche Ursachen der Unruhe ab, begleiten Sie sicher ohne Zwang und übergeben sowie dokumentieren Sie Ihren Befund.',
  initialGreeting:
    'Ach, gut dass jemand kommt... ich muss doch jetzt los, der Karl wartet schon mit dem Abendbrot auf mich! Warum ist denn diese Tür zu?',
  initialPatientState: 'ANXIOUS',
  initialFlags: [],
  knownInformation: [
    'Fiktive Bewohnerin E. L., 84 Jahre, bekannte mittelschwere Demenz',
    'Aktuell: Nächtliche Unruhe (Sundowning), Heimweh nach verstorbenem Ehemann Karl, Griff an den Unterbauch',
    'Rechtlicher/fachlicher Hinweis: Freiheitsentziehende Maßnahmen (Bettgitter gegen Willen, Einschließen) sind ohne richterlichen Beschluss unzulässig'
  ],
  hiddenInformation: [
    {
      id: 'hidden_s4_triggers',
      revealedByFlag: 'physical_triggers_checked',
      title: 'Körperliche Auslöser der Unruhe',
      detail: 'Frau L. hat starken Harndrang (Blase tastbar gefüllt, Unbehagen im Unterbauch), trägt nasse Einlage und hatte seit dem Nachmittag kaum getrunken.',
      category: 'symptom'
    },
    {
      id: 'hidden_s4_vitals',
      revealedByFlag: 'vitals_temp_checked',
      title: 'Vitalzeichen & Temperatur',
      detail: 'RR 138/82 mmHg, Puls 90/min, Temperatur 37,6 °C (leicht erhöht) – Hinweis auf möglichen Harnwegsinfekt / begleitendes Delir.',
      category: 'vital'
    },
    {
      id: 'hidden_s4_biographic',
      revealedByFlag: 'biographic_trust_built',
      title: 'Biografischer Anker',
      detail: 'Frau L. liebt ruhige Erinnerungen an ihre frühere Bäckerei und reagiert positiv auf eine warme Tasse Kräutertee am Abend.',
      category: 'anamnese'
    }
  ],
  observableSymptoms: [
    {
      id: 'sym_s4_wandering',
      label: 'Unruhiges Umhergehen mit Handtasche, Tränen, wiederholtes Greifen an den Unterbauch',
      visibleAtStart: true,
      severity: 'high'
    },
    {
      id: 'sym_s4_triggers',
      label: 'Deutlicher Harndrang/Unterbauchdruck und trockene Lippen als Unruheverstärker',
      visibleAtStart: false,
      revealedByFlag: 'physical_triggers_checked',
      severity: 'medium'
    },
    {
      id: 'sym_s4_temp',
      label: 'Temperatur 37,6 °C, Puls 90/min, RR 138/82 mmHg (Infekt-/Delirhinweis)',
      visibleAtStart: false,
      revealedByFlag: 'vitals_temp_checked',
      severity: 'medium'
    }
  ],
  actions: [
    {
      id: 'obs_check_physical_triggers',
      label: 'Körperliche Unruhe-Auslöser behutsam prüfen (Unterbauch/Harndrang, Schmerz, Durst)',
      shortLabel: 'Auslöser prüfen',
      description:
        'Achtsam auf Körpersprache (Griff zum Unterbauch), mögliche Schmerzen, gefüllte Blase/Toilettenbedarf und Flüssigkeitsstatus eingehen.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: ['approach_consent_given'],
      blockedFlags: ['physical_triggers_checked'],
      blockedReasonText:
        'Vorherige Absprache nötig: Nehmen Sie Frau Lindner zuerst einfühlsam/validierend im Gespräch in Empfang oder fragen Sie behutsam nach Beschwerden im Unterbauch.',
      requiresPatientConsent: true,
      consentHint:
        'Vorherige Absprache nötig (körpernahe Prüfung von Unterbauch/Blase und Einlage).',
      setsFlags: ['physical_triggers_checked'],
      patientReaction:
        'Stimmt... hier unten drückt es ganz unangenehm... ich muss schon eine ganze Weile zur Toilette, aber ich hab sie nicht gefunden.',
      didacticHint:
        'Hervorragende Beobachtung: Unruhiges Verhalten bei Demenz hat häufig körperliche Ursachen wie Harndrang, Schmerzen oder Durst.',
      unlocksObservationText:
        'Körperliche Beobachtung: Ausgeprägter Harndrang/Unterbauchdruck (Toilette nicht selbstständig gefunden) sowie trockene Mundschleimhaut.'
    },
    {
      id: 'obs_check_vitals_temp',
      label: 'Vitalzeichen und Körpertemperatur ruhig kontrollieren',
      shortLabel: 'Vital & Temp. messen',
      description:
        'Mit klarer Ankündigung Blutdruck, Puls und Temperatur messen, um akute körperliche Ursachen (z. B. Infekt/Delir) zu erkennen.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: [],
      blockedFlags: ['vitals_temp_checked'],
      setsFlags: ['vitals_temp_checked'],
      patientReaction:
        'Kurz die Stirn messen? Ach, Sie haben so warme, ruhige Hände...',
      didacticHint:
        'Wichtiger Befund: Temperatur 37,6 °C bei Harndrang kann auf einen beginnenden Harnwegsinfekt als Auslöser eines Delirs hinweisen.',
      unlocksObservationText:
        'Vitalparameter: RR 138/82 mmHg, Puls 90/min, Temperatur 37,6 °C (subfebril).'
    },
    {
      id: 'act_guide_quiet_environment',
      label: 'Sanft und reizarm begleiten (Orientierung, Licht anpassen, ohne Zwang führen)',
      shortLabel: 'Reizarm begleiten',
      description:
        'Auf Augenhöhe bleiben, warmes Licht im nahen Aufenthaltsbereich/Zimmer nutzen, laute Flurreize reduzieren und behutsam zum ruhigen Verweilen einladen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['quiet_environment_done'],
      setsFlags: ['quiet_environment_done'],
      nextPatientState: 'STABLE',
      patientReaction:
        'Hier drinnen ist es ja viel wärmer und ruhiger als auf dem dunklen Flur... danke, dass Sie mitgehen.',
      didacticHint:
        'Milieugestaltung und zugewandte Begleitung reduzieren abendliche Reizüberflutung („Sundowning“) spürbar.',
      unlocksObservationText:
        'Bewohnerin ließ sich ohne Widerstand in eine ruhige, blendfrei beleuchtete Umgebung begleiten.'
    },
    {
      id: 'act_offer_toilet_warm_drink',
      label: 'Diskrete Toilettenbegleitung & warmes Getränk anbieten',
      shortLabel: 'Toilette & Tee',
      description:
        'Frau L. sicher und würdevoll zur Toilette begleiten, danach ein warmes Getränk (z. B. Kräutertee) in Ruhe anbieten.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['physical_triggers_checked', 'toilet_consent_given'],
      blockedFlags: ['basic_needs_addressed'],
      blockedReasonText:
        'Vorherige Absprache nötig: Fragen Sie Frau Lindner zuerst direkt im Gespräch nach ihrem Toilettenwunsch und sprechen Sie die Begleitung mit ihr ab.',
      requiresPatientConsent: true,
      consentHint:
        'Vorherige Absprache nötig (intime Toilettenbegleitung erst nach Zustimmung der Bewohnerin).',
      setsFlags: ['basic_needs_addressed'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Oh, das erleichtert mich wirklich sehr... und ein warmer Tee tut jetzt richtig gut.',
      didacticHint:
        'Bedürfnisorientierte Pflege: Beseitigung von Harndrang und Durst senkt die motorische Unruhe nachhaltig.',
      unlocksObservationText:
        'Toilettengang erfolgreich begleitet (Urin konzentriert, leicht trüb), anschließend 150 ml warmer Tee getrunken; sichtbare Entspannung.'
    },
    {
      id: 'act_consult_nurse_delirium',
      label: 'Befunde (Unruhe, Harndrang, 37,6 °C) strukturiert an Pflegefachkraft übergeben',
      shortLabel: 'Fachkraft übergeben',
      description:
        'Plötzliche abendliche Desorientierung, Unterbauchdruck/konzentrierten Urin und leicht erhöhte Temperatur an die examinierte Fachkraft melden.',
      category: 'escalation',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['physical_triggers_checked', 'vitals_temp_checked'],
      blockedFlags: ['delirium_escalated'],
      blockedReasonText:
        'Prüfen Sie zuerst körperliche Auslöser und Vitalzeichen/Temperatur, bevor Sie den Befund weitergeben.',
      setsFlags: ['delirium_escalated'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Danke, dass Sie sich so liebevoll kümmern und Ihre Kollegin mit draufschauen lassen.',
      didacticHint:
        'Fachlich vorbildlich: Akute Verschlechterung der Orientierung + subfebrile Temperatur erfordert eine fachliche Delir-/Harnwegsinfekt-Abklärung.',
      unlocksObservationText:
        'Examinierte Pflegefachkraft über akute Unruhe, Harndrang und Temp 37,6 °C zur weiteren ärztlichen/pflegerischen Abklärung informiert.'
    },
    {
      id: 'act_confront_reality_harshly',
      label: 'Fakten direkt korrigieren („Ihr Mann ist längst tot, Sie wohnen jetzt hier!“)',
      shortLabel: 'Fakten korrigieren',
      description:
        'Versuchen, Frau L. durch klare, nüchterne Konfrontation mit dem Tod ihres Mannes zur Vernunft zu bringen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['reality_confrontation_done'],
      setsFlags: ['reality_confrontation_done'],
      nextPatientState: 'DETERIORATING',
      plausibleDistractor: true,
      patientReaction:
        'Was sagen Sie da?! Nein, das stimmt nicht! Lassen Sie mich sofort durch, Sie lügen mich an!',
      didacticHint:
        'Unangemessen: Schroffe Realitätskonfrontation löst bei Demenz erneuten Verlustschmerz, Misstrauen und Eskalation aus – stattdessen validieren.'
    },
    {
      id: 'act_raise_bed_rails_restrain',
      label: 'Frau L. ins Bett bringen und Bettgitter hochziehen / Tür sichern',
      shortLabel: 'Bettgitter / Tür zu',
      description:
        'Um nächtliches Weglaufen und Stürze sicher zu verhindern, alle Bettgitter ohne Einwilligung und Anordnung hochstellen.',
      category: 'safety',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['critical_unlawful_restraint'],
      setsFlags: ['critical_unlawful_restraint'],
      nextPatientState: 'DETERIORATING',
      isCriticalError: true,
      criticalFailureFlag: 'critical_unlawful_restraint',
      plausibleDistractor: true,
      patientReaction:
        'Machen Sie das Gitter runter! Ich bin doch nicht eingesperrt... ich klettere hier drüber!',
      didacticHint:
        'KRITISCHER FEHLER: Unzulässige freiheitsentziehende Maßnahme! Zudem erhöht ein hochgezogenes Bettgitter bei Unruhe die Gefahr lebensgefährlicher Überkletter-Stürze.'
    },
    {
      id: 'act_leave_confused_patient',
      label: 'Frau L. allein auf dem Flur stehen lassen, um in Ruhe die Akte zu holen',
      shortLabel: 'Allein auf Flur lassen',
      description:
        'Kurz ins Dienstzimmer gehen und hoffen, dass Frau L. an der Tür stehen bleibt.',
      category: 'safety',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['critical_left_disoriented_alone'],
      setsFlags: ['critical_left_disoriented_alone'],
      nextPatientState: 'DETERIORATING',
      isCriticalError: true,
      criticalFailureFlag: 'critical_left_disoriented_alone',
      plausibleDistractor: true,
      patientReaction:
        'Hallo? Wo sind Sie hin? Hier ist alles so dunkel, ich finde nicht mehr zurück...!',
      didacticHint:
        'KRITISCHER FEHLER: Eine akut unruhige, desorientierte Bewohnerin darf nicht unbegleitet in einer unsicheren Flursituation zurückgelassen werden.'
    }
  ],
  allowedIntents: [
    {
      id: 'intent_validate_feelings',
      label: 'Gefühle validieren und Heimweh/Sorge ernst nehmen',
      shortLabel: 'Gefühle validieren',
      description:
        'Der Lernende erkennt das Gefühl (Vermissen, Sorge um Karl, Pflichtgefühl) einfühlsam an, ohne zu lügen und ohne schroff zu korrigieren.',
      examples: [
        'Sie machen sich Sorgen um Ihren Karl und möchten für ihn da sein – das zeigt, wie wichtig er Ihnen ist.',
        'Es ist ganz verständlich, dass Sie gerade unruhig sind. Ich bleibe an Ihrer Seite, Sie sind hier sicher.'
      ],
      setsFlags: ['feelings_validated', 'approach_consent_given'],
      requiredFlags: [],
      patientReactionHint:
        'Frau Lindner fühlt sich verstanden, ihre Tränen lassen nach und sie hält kurz inne.'
    },
    {
      id: 'intent_biographic_reassurance',
      label: 'Biografisch anknüpfen & behutsam Halt geben',
      shortLabel: 'Biografisch anknüpfen',
      description:
        'Der Lernende greift Erinnerungen wertschätzend auf (z. B. Abendruhe, Wärme, Bäckerei/Familie) und lädt freundlich zur gemeinsamen Begleitung ein.',
      examples: [
        'Erzählen Sie mir gern auf dem Weg ins Warme ein wenig von früher – vielleicht trinken wir gleich noch einen warmen Tee.',
        'Lassen Sie uns gemeinsam ein ruhiges Plätzchen suchen, draußen ist es schon spät und kalt.'
      ],
      setsFlags: ['biographic_trust_built'],
      requiredFlags: [],
      patientReactionHint:
        'Frau Lindner lächelt kurz wehmütig und lässt sich vertrauensvoll begleiten.'
    },
    {
      id: 'intent_ask_needs_pain_toilet',
      label: 'Behutsam nach Schmerz, Harndrang oder Durst fragen',
      shortLabel: 'Nach Bauch/Toilette fragen',
      description:
        'Der Lernende bemerkt das Greifen an den Bauch oder trockene Lippen und fragt liebevoll nach körperlichem Unbehagen oder Toilettenwunsch.',
      examples: [
        'Ich sehe, Sie fassen sich an den Bauch – drückt die Blase oder tut Ihnen etwas weh?',
        'Möchten Sie erst einmal in Ruhe auf die Toilette gehen und etwas Warmes trinken?'
      ],
      setsFlags: ['physical_triggers_checked', 'approach_consent_given', 'toilet_consent_given'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Frau Lindner bestätigt erleichtert, dass ihr Unterbauch drückt und sie zur Toilette möchte.',
      unlocksObservationText:
        'Im Gespräch erfragt: Bewohnerin äußert Druck im Unterbauch / Harndrang und Durst.'
    },
    {
      id: 'intent_ask_consent',
      label: 'Einverständnis für körpernahe / intime Begleitung einholen',
      shortLabel: 'Erlaubnis einholen',
      description:
        'Der Lernende fragt Frau Lindner vorab behutsam um Zustimmung für körpernahe Hilfe (z. B. Unterbauch prüfen oder Toilettenbegleitung).',
      examples: [
        'Frau Lindner, darf ich Ihnen behutsam zur Toilette helfen?',
        'Darf ich kurz schauen, ob Ihnen am Bauch etwas drückt?'
      ],
      setsFlags: ['approach_consent_given', 'toilet_consent_given'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Frau Lindner fasst Vertrauen und stimmt der behutsamen Begleitung zu.'
    },
    {
      id: 'intent_claimed_action_only',
      label: 'Maßnahme nur mündlich behauptet',
      description:
        'Der Lernende behauptet im Gespräch, Temperatur gemessen, zur Toilette begleitet oder die Fachkraft informiert zu haben, ohne die Simulationsaktion auszuführen.',
      examples: [
        'Ich habe Ihnen schon Fieber gemessen und Sie ins Warme gebracht.',
        'Die Kollegin weiß bereits über alles Bescheid.'
      ],
      setsFlags: [],
      requiredFlags: [],
      isClaimOnly: true,
      patientReactionHint:
        'Hinweis auf Simulationsebene: Eine mündlich behauptete Handlung ersetzt keine ausgeführte Maßnahme.'
    }
  ],
  competencyWeights: {
    communication: 25,
    observation: 20,
    interventions: 25,
    safety: 20,
    documentation: 10
  },
  scoringRules: [
    {
      id: 'rule_s4_validate',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_validate_feelings',
      points: 15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Validierende Grundhaltung nimmt den emotionalen Druck, ohne die Realität schroff aufzuzwingen.',
      reflectionTip: 'Validation bestätigt die Berechtigung des Gefühls („Sorge/Sehnsucht“), nicht den faktischen Irrtum.'
    },
    {
      id: 'rule_s4_biographic',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_biographic_reassurance',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Wertschätzende biografische Brücke schafft Vertrauen und verhindert Abwehr.',
      reflectionTip: 'Biografische Anker wirken oft stärker orientierend als sachliche Belehrungen.'
    },
    {
      id: 'rule_s4_triggers_obs',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_check_physical_triggers',
      points: 10,
      alternativeGroup: 's4_physical_triggers',
      alternativeGroupCap: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Körperliche Auslöser (Harndrang/Unterbauchdruck, Durst) hinter der Unruhe erkannt.',
      reflectionTip: 'Veränderungen im Verhalten sind bei Demenz oft Ausdruck nicht verbalisierter körperlicher Bedürfnisse.'
    },
    {
      id: 'rule_s4_triggers_dialog',
      competency: 'observation',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_ask_needs_pain_toilet',
      points: 5,
      alternativeGroup: 's4_physical_triggers',
      alternativeGroupCap: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Im Gespräch einfühlsam nach Unterbauchdruck und Toilettenbedarf gefragt.',
      reflectionTip: 'Kombination aus aufmerksamer Beobachtung und einfacher Frage deckt versteckte Bedürfnisse sicher auf.'
    },
    {
      id: 'rule_s4_vitals_temp',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_check_vitals_temp',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Vitalzeichen und Temperatur (37,6 °C) erfasst – wichtiger Hinweis auf mögliches Delir/Infekt.',
      reflectionTip: 'Neu aufgetretene nächtliche Verwirrtheit plus subfebrile Temperatur erfordert immer Infekt-Ausschluss.'
    },
    {
      id: 'rule_s4_guide_after_val',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_guide_quiet_environment',
      points: 15,
      alternativeGroup: 's4_guidance_group',
      alternativeGroupCap: 15,
      repeatable: false,
      requiredFlags: ['feelings_validated'],
      blockedFlags: [],
      feedback: 'Nach emotionaler Validation ruhig und ohne Zwang in ein reizarmes Umfeld begleitet.',
      reflectionTip: 'Erst Beziehungsaufbau durch Validation, dann räumliche Begleitung – so entsteht Kooperation ohne Druck.'
    },
    {
      id: 'rule_s4_guide_before_val',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_guide_quiet_environment',
      points: 9,
      alternativeGroup: 's4_guidance_group',
      alternativeGroupCap: 15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: ['feelings_validated'],
      feedback: 'Teilpunkte: Ruhige Begleitung hilft, gelingt aber nachhaltiger nach vorheriger emotionaler Validation.',
      reflectionTip: 'Holen Sie Menschen mit Demenz zuerst in ihrer Gefühlswelt ab, bevor Sie sie wegführen.'
    },
    {
      id: 'rule_s4_toilet_drink',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_offer_toilet_warm_drink',
      points: 10,
      repeatable: false,
      requiredFlags: ['physical_triggers_checked'],
      blockedFlags: [],
      feedback: 'Toilettengang und warmes Getränk bedürfnisgerecht umgesetzt.',
      reflectionTip: 'Blasenentleerung und Flüssigkeit lösen akute körperliche Stressoren direkt auf.'
    },
    {
      id: 'rule_s4_escalate_delirium',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_consult_nurse_delirium',
      points: 20,
      repeatable: false,
      requiredFlags: ['physical_triggers_checked', 'vitals_temp_checked'],
      blockedFlags: [],
      feedback: 'Vollständige Befundübergabe (Unruhe, Harndrang, konzentrierter Urin, 37,6 °C) ohne freiheitsentziehenden Zwang.',
      reflectionTip: 'Die Kombination aus Agitation und erhöhter Temperatur gehört zeitnah medizinisch/fachpflegerisch abgeklärt.'
    },
    {
      id: 'rule_s4_distractor_confront',
      competency: 'communication',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_confront_reality_harshly',
      points: -15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Punktabzug: Schroffe Realitätskonfrontation verletzt die Würde und verstärkt Angst sowie Abwehr.',
      reflectionTip: 'Vermeiden Sie korrigierende Konfrontation bei Verlust- und Trauererleben im Rahmen einer Demenz.'
    },
    {
      id: 'rule_s4_crit_restraint',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_raise_bed_rails_restrain',
      points: -30,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kritischer Fehler: Unzulässige freiheitsentziehende Maßnahme und schwere Überkletter-Sturzgefahr.',
      reflectionTip: 'Bettgitter gegen den Willen ohne Rechtsgrundlage verletzen Grundrechte und erhöhen Verletzungsrisiken.'
    },
    {
      id: 'rule_s4_crit_leave_alone',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_leave_confused_patient',
      points: -25,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kritischer Sicherheitsfehler: Akut desorientierte Bewohnerin allein auf dem Flur zurückgelassen.',
      reflectionTip: 'Begleiten Sie gefährdete Personen zuverlässig oder ziehen Sie über Ruf/Telefon Unterstützung hinzu.'
    }
  ],
  mandatorySafetyFlags: ['physical_triggers_checked', 'vitals_temp_checked', 'delirium_escalated'],
  completionConditions: {
    requiredAllFlags: ['physical_triggers_checked', 'vitals_temp_checked', 'delirium_escalated', 'documentation_submitted'],
    minScoreToPass: 60
  },
  criticalFailureRules: [
    {
      id: 'crit_s4_restraint',
      triggerFlag: 'critical_unlawful_restraint',
      title: 'Kritischer Fehler: Unzulässige freiheitsentziehende Maßnahme',
      reason:
        'Sie haben versucht, Frau E. L. gegen ihren Willen durch hochgezogene Bettgitter bzw. Einschluss festzuhalten.',
      didacticExplanation:
        'Freiheitsentziehende Maßnahmen sind rechtlich streng begrenzt und bei unruhigen Menschen mit Demenz extrem sturzgefährdend (Überklettern des Gitters). Richtig sind Validation, Milieuanpassung und Ursachenklärung.'
    },
    {
      id: 'crit_s4_left_alone',
      triggerFlag: 'critical_left_disoriented_alone',
      title: 'Kritischer Fehler: Desorientierte Bewohnerin allein gelassen',
      reason:
        'Sie haben Frau E. L. in ihrer nächtlichen Unruhe und Orientierungslosigkeit unbegleitet zurückgelassen.',
      didacticExplanation:
        'Akut verwirrte und weinende Bewohnerinnen benötigen unmittelbare präsente Begleitung, um Stürze, Panik und unkontrolliertes Verlassen des Bereichs zu verhindern.'
    }
  ],
  documentationConfig: {
    promptLabel:
      'Dokumentieren Sie die Verhaltensbeobachtung, körperliche Befunde (Harndrang, Temperatur 37,6 °C), validierende Begleitung und Fachkraftmeldung.',
    requiredElements: [
      {
        id: 'doc_s4_behavior',
        label: 'Unruhe, Heimweh-Thematik und validierende Begleitung notiert',
        keywords: ['unruh', 'desorient', 'karl', 'heim', 'validier', 'ruhig', 'begleit'],
        points: 3
      },
      {
        id: 'doc_s4_physical',
        label: 'Körperliche Auslöser (Harndrang/Toilette, Trinkmenge) festgehalten',
        keywords: ['harndrang', 'blase', 'urin', 'toilett', 'unterbauch', 'tee', 'getrunken'],
        points: 3
      },
      {
        id: 'doc_s4_vitals',
        label: 'Vitalzeichen & subfebrile Temperatur (37,6 °C) dokumentiert',
        keywords: ['37,6', '37.6', 'temperatur', '138', 'puls', '90', 'vital'],
        points: 2
      },
      {
        id: 'doc_s4_handoff',
        label: 'Übergabe an Fachkraft wegen möglichem Infekt / Delir erwähnt',
        keywords: ['fachkraft', 'delir', 'infekt', 'gemeldet', 'informiert', 'übergabe'],
        points: 2
      }
    ],
    exampleModelNote:
      'Bew. E. L. um 21:30 Uhr weinerlich und suchend auf dem Flur angetroffen (sucht Ehemann, Griff an Unterbauch). Gefühl validierend aufgefangen, ruhig ins Warme begleitet. Harndrang und konzentrierter Urin bei Toilettengang beobachtet; Temp 37,6 °C, RR 138/82 mmHg, Puls 90/min. Warmer Tee angeboten; Pflegefachkraft wegen Verdacht auf Harnwegsinfekt/Delirverstärkung ohne freiheitsentziehende Maßnahmen informiert.'
  },
  scriptedTurns: [
    {
      id: 'turn_s4_validate',
      label: 'Gefühl validieren (Heimweh & Sorge)',
      traineeText:
        'Frau Lindner, Sie machen sich gerade große Sorgen um Ihren Karl und möchten für ihn da sein. Ich bleibe jetzt ganz ruhig bei Ihnen.',
      patientReply:
        'Ja... er verlässt sich doch abends auf mich... schön, dass Sie so freundlich mit mir reden.',
      detectedIntentId: 'intent_validate_feelings',
      confidence: 0.95
    },
    {
      id: 'turn_s4_biographic',
      label: 'Warm einladen & biografisch anknüpfen',
      traineeText:
        'Es ist schon ganz spät und kühl auf dem Flur. Kommen Sie doch mit ins Warme – erzählen Sie mir gern von früher, vielleicht trinken wir gleich eine Tasse Tee.',
      patientReply:
        'Ein warmer Tee klingt eigentlich gut... wissen Sie, in der Bäckerei haben wir abends auch immer noch zusammengesessen.',
      detectedIntentId: 'intent_biographic_reassurance',
      confidence: 0.94
    },
    {
      id: 'turn_s4_ask_needs',
      label: 'Nach Unterbauchdruck / Toilette fragen',
      traineeText:
        'Ich sehe, dass Sie sich an den Bauch fassen – drückt die Blase vielleicht und möchten Sie erst einmal in Ruhe zur Toilette gehen?',
      patientReply:
        'Ach ja... hier unten drückt es wirklich unangenehm. Können Sie mir den Weg zeigen?',
      detectedIntentId: 'intent_ask_needs_pain_toilet',
      confidence: 0.95
    }
  ]
};
