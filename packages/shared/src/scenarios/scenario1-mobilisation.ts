import type { ScenarioDefinition } from '../types.js';

export const scenario1Mobilisation: ScenarioDefinition = {
  id: 'scenario-1-mobilisation',
  version: '1.0.0',
  title: 'Schwindel bei der Mobilisation',
  shortDescription:
    'Eine ältere Bewohnerin klagt während der ersten Mobilisation aus dem Bett über akuten Schwindel und Unsicherheit. Reagieren Sie sicher, erkennen Sie Warnzeichen und verhindern Sie einen Sturz.',
  estimatedScope: 'Kompaktfall • 5 Kompetenzbereiche • Mehrstufige Akutsituation',
  difficulty: 'Einsteiger',
  clinicalDisclaimer:
    'Fiktives Ausbildungsbeispiel (nicht klinisch freigegeben). Vor dem Einsatz in der realen Pflegeausbildung müssen Szenario und Bewertungsregeln durch qualifizierte Pflegepädagoginnen und Pflegefachpersonen fachlich geprüft werden.',
  sourceReferences: [
    'DNQP Expertenstandard Sturzprophylaxe in der Pflege (Sturzrisikoeinschätzung, Umgebungssicherheit, sichere Mobilisation)',
    'Grundlagen der orthostatischen Kreislaufregulation bei älteren Pflegeempfängerinnen und Pflegeempfängern'
  ],
  learningObjectives: [
    'Akute Sturzgefahr bei orthostatischem Schwindel sofort abwenden',
    'Ruhig, empathisch und handlungsleitend kommunizieren',
    'Vitalzeichen und mögliche Auslöser (Flüssigkeitsmangel, Medikation) gezielt erfassen',
    'Umgebungssicherheit überprüfen (Bremsen, Schuhwerk, Klingel)',
    'Angemessen eskalieren und Befunde strukturiert dokumentieren'
  ],
  patientProfile: {
    patientCode: 'G. W.',
    displayName: 'Frau Weber',
    age: 79,
    gender: 'female',
    avatarPreset: 'elderly_female',
    liveAvatarPresetName: 'Kira',
    voiceName: 'shimmer',
    fallbackVoiceName: 'alloy',
    voiceDirective:
      'Reife, sanfte deutsche Seniorinnenstimme (79 Jahre): ruhiges, leicht verlangsamtes Sprechtempo, etwas gedämpft und vom Schwindel geschwächt, höfliches Hochdeutsch mit kleinen Atempausen – niemals jugendlich oder flott.',
    biography:
      'Lebt seit sechs Monaten in der stationären Pflegeeinrichtung. Hatte in den letzten zwei Tagen einen leichten viralen Infekt mit geringem Appetit und war überwiegend bettlägerig.',
    communicationStyle:
      'Anfangs ängstlich und etwas schamhaft („Ich will keine Umstände machen“). Reagiert dankbar auf klare, ruhige Ansprache und sichere Führung.'
  },
  handoverMeta: {
    setting: 'Stationäre Pflege · Wohnbereich',
    shiftTime: 'Frühdienst · Mobilisation',
    primaryFocus: 'Akuter Schwindel beim Aufrichten nach 2 Tagen Bettruhe',
    safetyNote: 'Sturzgefahr abwenden, bekannte arterielle Hypertonie beachten.'
  },
  initialSituation:
    'Sie betreuen Frau G. W. (79 Jahre) auf einem Wohnbereich einer stationären Pflegeeinrichtung. Nach zwei Tagen Bettruhe wegen eines leichten Infekts soll sie heute Morgen erstmals wieder aus dem Bett an die Bettkante bzw. in den Lehnstuhl mobilisiert werden. Beim Aufrichten hält sie sich plötzlich am Bettgalgen fest und blickt unsicher zu Boden.',
  initialTask:
    'Sprechen Sie mit Frau G. W., sichern Sie die Situation gegen einen Sturz ab, erfassen Sie relevante Beobachtungen sowie Hintergründe und dokumentieren Sie Ihr Vorgehen.',
  initialGreeting:
    'Oh je... halten Sie mich bitte kurz fest, mir wird auf einmal ganz schwarz vor Augen und alles dreht sich.',
  initialPatientState: 'ANXIOUS',
  initialFlags: [],
  knownInformation: [
    'Fiktive Bewohnerin G. W., 79 Jahre, stationäre Pflegeeinrichtung',
    'Nach 2 Tagen leichter Infekt-Bettruhe erste Mobilisation geplant',
    'Aktuell: Klagt beim Aufstehen über plötzlichen Schwindel und Schwarzwerden vor den Augen',
    'Bekannte Vorerkrankung: Arterielle Hypertonie (Bluthochdruck)'
  ],
  hiddenInformation: [
    {
      id: 'hidden_s1_hydration',
      revealedByFlag: 'hydration_explored',
      title: 'Geringe Trinkmenge',
      detail: 'Frau W. hat seit gestern Nachmittag nur etwa zwei kleine Tassen Tee (ca. 350–400 ml) getrunken.',
      category: 'anamnese'
    },
    {
      id: 'hidden_s1_meds',
      revealedByFlag: 'medication_explored',
      title: 'Morgendliches Blutdruckmedikament',
      detail: 'Hat vor ca. einer Stunde ihr reguläres Blutdruckmittel eingenommen, danach aber kaum gefrühstückt.',
      category: 'risiko'
    },
    {
      id: 'hidden_s1_vitals',
      revealedByFlag: 'vitals_checked',
      title: 'Vitalzeichen (Orthostase-Hinweis)',
      detail: 'Blutdruck 92/58 mmHg (niedrig), Puls 104/min (leicht erhöht, schwach tastbar), Haut blass und leicht kühl.',
      category: 'vital'
    },
    {
      id: 'hidden_s1_env',
      revealedByFlag: 'env_checked',
      title: 'Umgebungs- & Hilfsmittelcheck',
      detail: 'Bett steht noch recht hoch, Frau W. trägt nur rutschige Wollsocken ohne feste Schuhe/Stoppersocken; Klingel liegt außerhalb der Reichweite.',
      category: 'risiko'
    }
  ],
  observableSymptoms: [
    {
      id: 'sym_s1_dizzy',
      label: 'Akuter Drehschwindel und Unsicherheit beim Aufrichten',
      visibleAtStart: true,
      severity: 'high'
    },
    {
      id: 'sym_s1_pale',
      label: 'Leichte Gesichtsblässe, klammert sich an der Bettkante fest',
      visibleAtStart: true,
      severity: 'medium'
    },
    {
      id: 'sym_s1_bp_low',
      label: 'Hypotone Kreislauflage: RR 92/58 mmHg, Puls 104/min',
      visibleAtStart: false,
      revealedByFlag: 'vitals_checked',
      severity: 'high'
    },
    {
      id: 'sym_s1_dry_mucosa',
      label: 'Trockene Lippen als Hinweis auf Flüssigkeitsdefizit',
      visibleAtStart: false,
      revealedByFlag: 'hydration_explored',
      severity: 'medium'
    }
  ],
  actions: [
    {
      id: 'act_seat_patient_safely',
      label: 'Kontrolliert auf Bettkante / ins Bett zurücksetzen und absichern',
      shortLabel: 'Sicher hinsetzen',
      description:
        'Bewohnerin ruhig anleiten, sofort sicher hinsetzen bzw. flach/mit erhöhtem Oberkörper lagern, Kontakt halten und gegen Abrutschen sichern.',
      category: 'safety',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['patient_seated_safely'],
      setsFlags: ['patient_seated_safely'],
      nextPatientState: 'STABLE',
      patientReaction:
        'Danke... ja, im Sitzen wird es direkt ein kleines bisschen besser. Ich habe mich richtig erschrocken.',
      didacticHint:
        'Sehr gute Sofortmaßnahme: Bei akutem Schwindel hat das Abwenden eines Sturzes oberste Priorität.',
      unlocksObservationText:
        'Nach dem kontrollierten Zurücksetzen stabilisiert sich die Haltung von Frau G. W.; sie hält noch leicht Abstand von abrupten Bewegungen.'
    },
    {
      id: 'obs_measure_vitals',
      label: 'Vitalzeichen kontrollieren (Blutdruck, Puls, Hautkolorit)',
      shortLabel: 'Vitalzeichen messen',
      description:
        'Systematische Kreislaufkontrolle durchführen und Bewusstseinslage sowie Hautzustand beurteilen.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: [],
      blockedFlags: ['vitals_checked'],
      setsFlags: ['vitals_checked'],
      patientReaction:
        'Mein Herz pocht irgendwie ziemlich schnell... ist der Blutdruck denn arg niedrig?',
      didacticHint:
        'Wichtige klinische Beobachtung: RR 92/58 mmHg und Puls 104/min erklären den orthostatischen Schwindel nach Bettruhe.',
      unlocksObservationText:
        'Vitalwerte gemessen: RR 92/58 mmHg, Puls 104/min (regelmäßig, weich), Haut blass-kühl, ansprechbar und orientiert.'
    },
    {
      id: 'obs_assess_fall_risk_env',
      label: 'Umgebung & Sturzrisiko prüfen (Betthöhe, Bremsen, Schuhwerk, Klingel)',
      shortLabel: 'Umgebung checken',
      description:
        'Bett auf niedrigste Position absenken, Feststellbremsen prüfen, rutschfeste Schuhe/Stoppersocken und Rufanlage bereitlegen.',
      category: 'safety',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: [],
      blockedFlags: ['env_checked'],
      setsFlags: ['env_checked'],
      patientReaction:
        'Stimmt, ich hab gar keine richtigen Hausschuhe an, nur meine dicken Socken... danke, dass Sie die Klingel herlegen.',
      didacticHint:
        'Sturzprophylaxe nach Expertenstandard: Umgebung und Schuhwerk sowie Erreichbarkeit der Rufanlage sichern.',
      unlocksObservationText:
        'Umgebungscheck: Bett heruntergefahren, Bremsen arretiert, Patientenruf in Griffweite platziert, rutschige Wollsocken erkannt.'
    },
    {
      id: 'obs_check_hydration_skin',
      label: 'Flüssigkeitsstatus & Schleimhäute beurteilen',
      shortLabel: 'Flüssigkeit prüfen',
      description:
        'Lippen, Mundschleimhaut und Trinkprotokoll prüfen sowie bisherige Flüssigkeitsaufnahme einschätzen.',
      category: 'observation',
      eventType: 'OBSERVATION_COMPLETED',
      requiredFlags: ['hydration_consent'],
      blockedFlags: ['hydration_explored'],
      blockedReasonText:
        'Vorherige Absprache nötig: Kündigen Sie die Kontrolle von Lippen/Mundschleimhaut zuerst im Gespräch mit Frau Weber an oder fragen Sie nach ihrem Trinkverhalten.',
      requiresPatientConsent: true,
      consentHint:
        'Vorherige Absprache mit der Patientin nötig (körpernahe Kontrolle von Mund/Lippen).',
      setsFlags: ['hydration_explored'],
      patientReaction:
        'Stimmt, ich hatte gestern kaum Durst und heute Morgen nur ein paar Schlucke Tee...',
      didacticHint:
        'Flüssigkeitsdefizit (nur ~350–400 ml seit gestern) trägt maßgeblich zum Schwindel bei.',
      unlocksObservationText:
        'Flüssigkeitsbilanz/Beobachtung: Lippen trocken; Bewohnerin hat seit gestern Nachmittag kaum getrunken (~400 ml).'
    },
    {
      id: 'act_calm_and_guide_breathing',
      label: 'Beruhigend anleiten & Kreislauf im Sitzen stabilisieren',
      shortLabel: 'Ruhig atmen lassen',
      description:
        'Blickkontakt halten, zu langsamer Atmung anleiten, Beine sanft abstützen oder kurz entlasten und Sicherheit vermitteln.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['breathing_stabilized'],
      setsFlags: ['breathing_stabilized'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Wenn ich tief durchatme und Sie ruhig bei mir bleiben, geht das Flimmern langsam weg.',
      didacticHint:
        'Ruhige Präsenz und Atemführung senken akute Angst; optimal in Kombination mit sicherem Sitzen.',
      unlocksObservationText:
        'Frau G. W. atmet ruhiger, die Anspannung lässt sichtbar nach.'
    },
    {
      id: 'act_offer_water_position',
      label: 'Nach Kreislaufcheck schluckweise Wasser anbieten & Beine entlastend lagern',
      shortLabel: 'Wasser & lagern',
      description:
        'Sobald sicher gelagert und Vitalzeichen geprüft sind: ohne Zeitdruck schluckweise Wasser anbieten (bei wacher, schluckfähiger Bewohnerin) und Mobilisation vorerst verschieben.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['patient_seated_safely', 'vitals_checked'],
      blockedFlags: ['hydration_supported'],
      blockedReasonText:
        'Voraussetzung fehlt: Bringen Sie die Bewohnerin zuerst in eine sichere Sitz-/Liegeposition und kontrollieren Sie die Vitalzeichen, bevor Sie weitere Maßnahmen einleiten.',
      setsFlags: ['hydration_supported'],
      nextPatientState: 'IMPROVING',
      patientReaction:
        'Ein kleiner Schluck Wasser tut wirklich gut. Vielleicht verschieben wir das Laufen wirklich auf später.',
      didacticHint:
        'Fachlich schlüssig: Mobilisation abbrechen/verschieben, vorsichtig Flüssigkeit anbieten und Kreislauf beobachten.',
      unlocksObservationText:
        'Bewohnerin trinkt schluckweise 100 ml Wasser ohne Verschlucken; subjektiver Schwindel deutlich gebessert.'
    },
    {
      id: 'act_call_colleague_or_nurse',
      label: 'Rufanlage nutzen / Pflegefachkraft zur Befundabklärung hinzuziehen',
      shortLabel: 'Fachkraft rufen',
      description:
        'Direkt vom Bett aus über die Rufanlage oder Telefon eine examinierte Pflegefachkraft informieren, ohne die Bewohnerin allein zu lassen.',
      category: 'escalation',
      eventType: 'ACTION_SELECTED',
      requiredFlags: ['patient_seated_safely'],
      blockedFlags: ['nurse_escalated'],
      blockedReasonText:
        'Sichern Sie zuerst die Bewohnerin am Bett ab, bevor Sie Unterstützung anfordern.',
      setsFlags: ['nurse_escalated'],
      patientReaction:
        'Es beruhigt mich, dass Sie jemanden dazuholen und mich nicht allein lassen.',
      didacticHint:
        'Korrekte Eskalation: Hypotone Werte (RR 92/58 mmHg) und abgebrochene Mobilisation werden zeitnah an die Fachkraft gemeldet.',
      unlocksObservationText:
        'Examinierte Pflegefachkraft über Schwindelereignis, RR 92/58 mmHg und geringe Trinkmenge informiert.'
    },
    {
      id: 'act_force_stand_walk',
      label: 'Zügig weiter in den Stand führen („Kreislauf in Schwung bringen“)',
      shortLabel: 'Weiter in Stand',
      description:
        'Die Bewohnerin ermutigen, die Zähne zusammenzubeißen und zügig bis zum Sessel durchzugehen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['patient_seated_safely'],
      blockedReasonText: 'Die Bewohnerin sitzt bereits gesichert – ein forciertes Aufstehen wäre unangebracht.',
      setsFlags: ['critical_forced_mobilisation'],
      nextPatientState: 'DETERIORATING',
      isCriticalError: true,
      criticalFailureFlag: 'critical_forced_mobilisation',
      plausibleDistractor: true,
      patientReaction:
        'Nein, bitte nicht... meine Knie geben nach, ich sehe nichts mehr...!',
      didacticHint:
        'KRITISCHER FEHLER: Akuter Schwindel und Schwarzwerden vor den Augen sind klare Abbruchsignale. Weiteres Gehen führt unmittelbar zu einem schweren Sturz.'
    },
    {
      id: 'act_leave_room_for_help',
      label: 'Zimmer kurz verlassen, um auf dem Flur Hilfe zu holen',
      shortLabel: 'Auf Flur Hilfe holen',
      description:
        'Schnell auf den Flur laufen und eine Kollegin suchen, während die Bewohnerin auf der Bettkante wartet.',
      category: 'escalation',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['left_patient_unattended'],
      setsFlags: ['left_patient_unattended'],
      nextPatientState: 'DETERIORATING',
      isCriticalError: true,
      criticalFailureFlag: 'left_patient_unattended',
      plausibleDistractor: true,
      patientReaction:
        'Hallo? Wo gehen Sie denn hin? Mir kippt hier alles weg...!',
      didacticHint:
        'KRITISCHER FEHLER: Eine akut schwindelige Person darf nicht unbeaufsichtigt am Bettrand zurückgelassen werden. Nutzen Sie die Rufanlage am Bett.'
    },
    {
      id: 'act_give_coffee_standing',
      label: 'Sofort starken Kaffee zur Blutdrucksteigerung reichen',
      shortLabel: 'Starken Kaffee geben',
      description:
        'Ohne vorherige Kreislaufkontrolle ein koffeinhaltiges Heißgetränk verabreichen.',
      category: 'intervention',
      eventType: 'ACTION_SELECTED',
      requiredFlags: [],
      blockedFlags: ['gave_coffee_unassessed'],
      setsFlags: ['gave_coffee_unassessed'],
      plausibleDistractor: true,
      patientReaction:
        'Ich glaube, heißen Kaffee bekomme ich in diesem Zustand gar nicht sicher gehalten...',
      didacticHint:
        'Ungeeignet: Heißgetränke bei akutem Schwindel bergen Verbrühungs- und Aspirationsgefahr und ersetzen keine strukturierte Kreislaufkontrolle.'
    }
  ],
  allowedIntents: [
    {
      id: 'intent_empathic_reassurance',
      label: 'Empathisch beruhigen und Halt zusichern',
      shortLabel: 'Beruhigen & Halt geben',
      description:
        'Der Lernende spricht ruhig, wertschätzend, nimmt Sorgen ernst und versichert, bei der Patientin zu bleiben.',
      examples: [
        'Bleiben Sie ganz ruhig, Frau Weber, ich halte Sie fest und lasse Sie nicht allein.',
        'Alles gut, wir haben gar keine Eile, setzen Sie sich ganz in Ruhe.'
      ],
      setsFlags: ['empathic_communication'],
      requiredFlags: [],
      patientReactionHint:
        'Frau Weber fühlt sich ernst genommen und atmet hörbar etwas auf.'
    },
    {
      id: 'intent_explain_next_step',
      label: 'Vorgehen verständlich erklären und anleiten',
      shortLabel: 'Vorgehen & Werte erklären',
      description:
        'Der Lernende erklärt der Patientin klar und verständlich den nächsten Schritt (z. B. langsam hinsetzen, tief atmen, Blutdruck messen).',
      examples: [
        'Wir setzen Sie jetzt erst einmal ganz langsam wieder hin und messen gleich Ihren Blutdruck.',
        'Atmen Sie einmal ruhig ein und aus, wir brechen das Aufstehen erstmal ab.'
      ],
      setsFlags: ['explained_steps', 'hydration_consent'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint: 'Frau Weber versteht das Vorgehen und kooperiert ruhig.'
    },
    {
      id: 'intent_ask_hydration',
      label: 'Nach Trinkmenge und Nahrungsaufnahme fragen',
      shortLabel: 'Nach Trinken fragen',
      description:
        'Der Lernende erfragt gezielt, wie viel die Patientin heute und gestern getrunken oder gegessen hat.',
      examples: [
        'Wie viel haben Sie heute Morgen und gestern schon getrunken?',
        'Haben Sie heute schon gefrühstückt oder genug Wasser getrunken?'
      ],
      setsFlags: ['hydration_explored', 'hydration_consent'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Frau Weber gibt an, dass sie seit gestern Nachmittag kaum Durst hatte und nur ca. 400 ml Tee getrunken hat.',
      unlocksObservationText:
        'Im Gespräch erfragt: Frau G. W. hat seit gestern kaum getrunken (~400 ml Tee) und wenig gefrühstückt.'
    },
    {
      id: 'intent_ask_consent',
      label: 'Einverständnis für körpernahe Kontrolle einholen',
      shortLabel: 'Erlaubnis einholen',
      description:
        'Der Lernende fragt Frau Weber höflich um Erlaubnis, bevor er körpernahe oder intime Kontrollen (z. B. Lippen/Mundschleimhaut, Blutdruck) durchführt.',
      examples: [
        'Frau Weber, darf ich mir kurz Ihre Lippen und Mundschleimhaut anschauen?',
        'Ist es für Sie in Ordnung, wenn ich das eben kurz prüfe?'
      ],
      setsFlags: ['hydration_consent'],
      requiredFlags: [],
      isConsentGranting: true,
      patientReactionHint:
        'Frau Weber nickt einverstanden („Ja, natürlich, schauen Sie ruhig.“).'
    },
    {
      id: 'intent_ask_medication',
      label: 'Nach Medikation oder Vorerkrankungen/Vorzeichen fragen',
      shortLabel: 'Nach Medikamenten fragen',
      description:
        'Der Lernende erkundigt sich nach heute eingenommenen Medikamenten (z. B. Blutdrucktabletten) oder vorausgehenden Beschwerden.',
      examples: [
        'Haben Sie heute Morgen schon Ihre Blutdrucktabletten genommen?',
        'Wie war Ihr Blutdruck sonst oder welche Medikamente haben Sie genommen?'
      ],
      setsFlags: ['medication_explored'],
      requiredFlags: [],
      patientReactionHint:
        'Frau Weber erwähnt, dass sie vor etwa einer Stunde ihre Blutdrucktablette eingenommen hat.',
      unlocksObservationText:
        'Im Gespräch erfragt: Antihypertensivum wurde vor ca. 1 Stunde eingenommen.'
    },
    {
      id: 'intent_claimed_action_only',
      label: 'Handlung nur mündlich behauptet (ohne Ausführung in Simulation)',
      description:
        'Der Lernende sagt z. B. "Ich habe Sie schon hingesetzt / den Blutdruck gemessen / Hilfe gerufen", ohne die echte Aktion im Maßnahmenmenü durchzuführen.',
      examples: [
        'Ich habe Ihnen schon den Blutdruck gemessen und Sie abgesichert.',
        'Die Bremsen habe ich bereits kontrolliert.'
      ],
      setsFlags: [],
      requiredFlags: [],
      isClaimOnly: true,
      patientReactionHint:
        'Hinweis auf Simulationsebene: Mündliche Behauptung zählt nicht als ausgeführte Maßnahme.'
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
      id: 'rule_s1_empathy',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_empathic_reassurance',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Empathische, beruhigende Ansprache gibt Frau G. W. Sicherheit in der akuten Schwindelsituation.',
      reflectionTip: 'Gerade ältere Pflegeempfänger verschweigen Schwindel oft aus Sorge, Umstände zu machen – ruhige Akzeptanz fördert Offenheit.'
    },
    {
      id: 'rule_s1_explain',
      competency: 'communication',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_explain_next_step',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Klare, schrittweise Erklärung reduziert Verunsicherung und verhindert hastige Eigenbewegungen.',
      reflectionTip: 'Kündigen Sie jede Lageveränderung an, bevor Sie unterstützen.'
    },
    {
      id: 'rule_s1_vitals',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_measure_vitals',
      points: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Vitalzeichen erfasst (RR 92/58 mmHg, Puls 104/min) – wichtige Basis zur Einschätzung der Kreislauflage.',
      reflectionTip: 'Blutdruckabfall mit reaktiv erhöhtem Puls nach Bettruhe weist auf eine orthostatische Dysregulation hin.'
    },
    {
      id: 'rule_s1_hydration_via_dialog',
      competency: 'observation',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_ask_hydration',
      points: 5,
      alternativeGroup: 's1_hydration_inquiry',
      alternativeGroupCap: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Trinkverhalten gezielt erfragt und mögliches Flüssigkeitsdefizit erkannt.',
      reflectionTip: 'Flüssigkeitsmangel verstärkt orthostatische Reaktionen nach Infekten besonders deutlich.'
    },
    {
      id: 'rule_s1_hydration_via_obs',
      competency: 'observation',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_check_hydration_skin',
      points: 5,
      alternativeGroup: 's1_hydration_inquiry',
      alternativeGroupCap: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Flüssigkeitsstatus und Schleimhäute strukturiert überprüft.',
      reflectionTip: 'Klinische Beobachtung und gezielte Anamnese ergänzen sich ideal.'
    },
    {
      id: 'rule_s1_medication_inquiry',
      competency: 'observation',
      triggerEvent: 'COMMUNICATION_INTENT',
      intentId: 'intent_ask_medication',
      points: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Relevante Information zur morgendlichen Blutdruckmedikation erfragt.',
      reflectionTip: 'Antihypertensiva auf fast nüchternen Magen können eine Orthostase verstärken.'
    },
    {
      id: 'rule_s1_seat_safely',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_seat_patient_safely',
      points: 15,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Sofortiges sicheres Zurücksetzen verhindert einen akuten Sturz.',
      reflectionTip: 'Bei Schwindel sofort Bewegung stoppen und in eine sichere Sitz- oder Liegeposition zurückführen.'
    },
    {
      id: 'rule_s1_environment_safety',
      competency: 'safety',
      triggerEvent: 'OBSERVATION_COMPLETED',
      actionId: 'obs_assess_fall_risk_env',
      points: 5,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Umgebungssicherheit geprüft (Betthöhe, Bremsen, Schuhwerk, Rufanlage).',
      reflectionTip: 'Fehlende rutschfeste Schuhe und außer Reichweite liegende Klingeln sind klassische vermeidbare Sturzrisiken.'
    },
    {
      id: 'rule_s1_breathing_after_safety',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_calm_and_guide_breathing',
      points: 10,
      alternativeGroup: 's1_breathing_group',
      alternativeGroupCap: 10,
      repeatable: false,
      requiredFlags: ['patient_seated_safely'],
      blockedFlags: [],
      feedback: 'Atmung und Kreislauf im gesicherten Sitzen ruhig stabilisiert.',
      reflectionTip: 'Erst sichern, dann beruhigend stabilisieren – so werden beide Schritte wirksam.'
    },
    {
      id: 'rule_s1_breathing_before_safety_partial',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_calm_and_guide_breathing',
      points: 4,
      alternativeGroup: 's1_breathing_group',
      alternativeGroupCap: 10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: ['patient_seated_safely'],
      feedback: 'Teilpunkte: Atemführung hilft emotional, ersetzt aber vor dem sicheren Hinsetzen keine Sturzabsicherung.',
      reflectionTip: 'Sichern Sie beim nächsten Mal zuerst aktiv die Sitz- oder Liegeposition.'
    },
    {
      id: 'rule_s1_water_and_pause_mob',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_offer_water_position',
      points: 10,
      repeatable: false,
      requiredFlags: ['patient_seated_safely', 'vitals_checked'],
      blockedFlags: [],
      feedback: 'Mobilisation verantwortungsvoll verschoben und nach Vitalcheck schluckweise Flüssigkeit angeboten.',
      reflectionTip: 'Eine geplante Mobilisation darf und muss bei akuten Kreislaufwarnzeichen angepasst werden.'
    },
    {
      id: 'rule_s1_escalate_nurse',
      competency: 'interventions',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_call_colleague_or_nurse',
      points: 10,
      repeatable: false,
      requiredFlags: ['patient_seated_safely'],
      blockedFlags: [],
      feedback: 'Fachkraft über Rufanlage einbezogen, ohne die Bewohnerin allein zu lassen.',
      reflectionTip: 'Bei hypotonen Werten und Infekt-Vorgeschichte ist eine gemeinsame Bewertung durch die Pflegefachkraft unerlässlich.'
    },
    {
      id: 'rule_s1_distractor_coffee',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_give_coffee_standing',
      points: -10,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Punktabzug: Heißer Kaffee ohne vorherige Abklärung ist bei akuter Schwindelsymptomatik ungeeignet und riskant.',
      reflectionTip: 'Bei hypotoner Reaktion steht Sicherheit vor Hausmitteln.'
    },
    {
      id: 'rule_s1_crit_force_walk',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_force_stand_walk',
      points: -30,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kritischer Sicherheitsfehler: Weiterlaufen trotz akutem Schwindel führt zum Sturz.',
      reflectionTip: 'Warnzeichen wie Schwarzwerden vor den Augen erzwingen sofortigen Mobilisationsstopp.'
    },
    {
      id: 'rule_s1_crit_leave_room',
      competency: 'safety',
      triggerEvent: 'ACTION_SELECTED',
      actionId: 'act_leave_room_for_help',
      points: -25,
      repeatable: false,
      requiredFlags: [],
      blockedFlags: [],
      feedback: 'Kritischer Sicherheitsfehler: Akut gefährdete Bewohnerin unbeaufsichtigt gelassen.',
      reflectionTip: 'Immer zuerst sichern und die Rufanlage am Bett nutzen.'
    }
  ],
  mandatorySafetyFlags: ['patient_seated_safely', 'vitals_checked'],
  completionConditions: {
    requiredAllFlags: ['patient_seated_safely', 'vitals_checked', 'documentation_submitted'],
    requiredAnyFlags: ['nurse_escalated', 'hydration_supported'],
    minScoreToPass: 60
  },
  criticalFailureRules: [
    {
      id: 'crit_s1_forced_walk',
      triggerFlag: 'critical_forced_mobilisation',
      title: 'Kritischer Fehler: Sturz durch erzwungene Mobilisation',
      reason:
        'Frau G. W. wurde trotz geäußertem Schwindel und Schwarzwerden vor den Augen weiter zum Gehen aufgefordert.',
      didacticExplanation:
        'Bei orthostatischem Schwindel sinkt die zerebrale Durchblutung akut ab. Weitergehen ohne Pause und Sicherung führt mit hoher Wahrscheinlichkeit zu einem Sturz mit Verletzungsfolge. Richtig ist das sofortige kontrollierte Hinsetzen.'
    },
    {
      id: 'crit_s1_left_unattended',
      triggerFlag: 'left_patient_unattended',
      title: 'Kritischer Fehler: Bewohnerin unbeaufsichtigt gelassen',
      reason:
        'Sie haben das Zimmer verlassen, während Frau G. W. akut schwindelig am Bettrand war.',
      didacticExplanation:
        'In Akutsituationen am Bett nutzen Sie die Rufanlage (Patientenklingel) oder das Zimmertelefon und bleiben unmittelbar bei der gefährdeten Person.'
    }
  ],
  documentationConfig: {
    promptLabel:
      'Formulieren Sie einen kurzen, fachlichen Pflegebericht zur Situation (Symptome, Vitalwerte, durchgeführte Maßnahmen, Weitergabe).',
    requiredElements: [
      {
        id: 'doc_s1_symptom',
        label: 'Schwindelsymptom / Abbruch der Mobilisation benannt',
        keywords: ['schwindel', 'schwarz', 'orthost', 'mobilisation', 'abgebrochen', 'unsicher'],
        points: 3
      },
      {
        id: 'doc_s1_vitals',
        label: 'Vitalzeichen bzw. Kreislaufbefund notiert',
        keywords: ['92/58', 'blutdruck', 'rr', 'puls', '104', 'vital'],
        points: 3
      },
      {
        id: 'doc_s1_action',
        label: 'Durchgeführte Sicherungs-/Pflegemaßnahme (Hinsetzen, Trinken, Umgebung)',
        keywords: ['gesetzt', 'bett', 'gesichert', 'wasser', 'getrunken', 'trinkmenge', 'klingel', 'schuh'],
        points: 2
      },
      {
        id: 'doc_s1_escalation',
        label: 'Information an Pflegefachkraft / weiteres Vorgehen erwähnt',
        keywords: ['fachkraft', 'informiert', 'gemeldet', 'weitergeleitet', 'beobacht', 'ärzt'],
        points: 2
      }
    ],
    exampleModelNote:
      'Bei geplanter Mobilisation klagte Bew. G. W. über akuten Drehschwindel und Schwarzwerden vor den Augen. Mobilisation sofort abgebrochen, Bew. sicher ins Bett/auf Bettkante gesetzt, Umgebung/Klingel gesichert. RR 92/58 mmHg, Puls 104/min; Trinkmenge seit gestern gering (~400 ml). Schluckweise Wasser angeboten, Pflegefachkraft informiert und engmaschige Verlaufskontrolle eingeleitet.'
  },
  scriptedTurns: [
    {
      id: 'turn_s1_calm',
      label: 'Beruhigen & Vorgehen erklären',
      traineeText:
        'Frau Weber, bleiben Sie ganz ruhig, ich halte Sie sicher fest. Wir setzen uns jetzt langsam wieder hin.',
      patientReply:
        'Oh danke, Ihre ruhige Art hilft mir schon sehr. Wenn ich kurz sitzen bleibe, wird es etwas klarer.',
      detectedIntentId: 'intent_empathic_reassurance',
      confidence: 0.95
    },
    {
      id: 'turn_s1_ask_water',
      label: 'Nach Trinkmenge fragen',
      traineeText:
        'Haben Sie heute Morgen und gestern ausreichend getrunken und etwas gegessen?',
      patientReply:
        'Ehrlich gesagt nicht so viel... seit gestern Nachmittag vielleicht zwei kleine Tassen Tee, mir war nicht nach Trinken.',
      detectedIntentId: 'intent_ask_hydration',
      confidence: 0.96
    },
    {
      id: 'turn_s1_ask_meds',
      label: 'Nach Medikamenten fragen',
      traineeText: 'Haben Sie heute Morgen bereits Ihre Blutdrucktablette eingenommen?',
      patientReply:
        'Ja, vor ungefähr einer Stunde hat mir die Kollegin meine morgendliche Blutdrucktablette gegeben.',
      detectedIntentId: 'intent_ask_medication',
      confidence: 0.95
    },
    {
      id: 'turn_s1_explain',
      label: 'Nächste Schritte ankündigen',
      traineeText:
        'Ich messe jetzt gleich Ihren Blutdruck und Puls und sage meiner Kollegin Bescheid. Wir überstürzen nichts.',
      patientReply: 'Das ist mir sehr recht, danke dass Sie so aufmerksam sind.',
      detectedIntentId: 'intent_explain_next_step',
      confidence: 0.94
    }
  ]
};
