import { expect, test, type Page } from '@playwright/test';

async function installMockGeminiBrowserRoutes(page: Page): Promise<void> {
  await page.route('**/api/test-key', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        liveModels: ['gpt-realtime'],
        textModels: ['gpt-4.1-mini'],
      }),
    });
  });

  await page.route('**/api/sessions/*/chat', async (route) => {
    const url = route.request().url();
    const match = url.match(/\/api\/sessions\/([^/]+)\/chat/);
    const sessionId = match?.[1];
    const body = (route.request().postDataJSON() ?? {}) as {
      message?: string;
      inputMethod?: 'text' | 'voice' | 'local';
    };
    const message = body.message || '';
    const lower = message.toLowerCase();

    if (!sessionId) {
      await route.continue();
      return;
    }

    await page.request.post(`/api/sessions/${sessionId}/transcript`, {
      data: { speaker: 'trainee', text: message, source: 'text' },
    });

    let detectedIntentId: string | undefined;
    let replyText = 'Können Sie mir das bitte nochmal genauer erklären?';
    let pointsDelta = 0;

    if (lower.includes('gesichert') && lower.includes('blutdruck')) {
      detectedIntentId = 'intent_claimed_action_only';
      replyText = 'Wirklich? Ich sitze ja noch gar nicht richtig sicher…';
    } else if (lower.includes('getrunken') || lower.includes('schwindel')) {
      detectedIntentId = 'intent_ask_hydration';
      replyText = 'Ich habe heute Morgen kaum etwas getrunken.';
    } else if (lower.includes('möller') || (lower.includes('bleiben sie') && lower.includes('ich bleibe'))) {
      detectedIntentId = 'intent_empathy_calm_panic';
      replyText = 'Danke… dass Sie bei mir bleiben, beruhigt mich etwas.';
    }

    if (detectedIntentId) {
      const evRes = await page.request.post(`/api/sessions/${sessionId}/events`, {
        data: {
          type: 'COMMUNICATION_INTENT',
          intentId: detectedIntentId,
          confidence: 0.93,
          source: 'VOICE_AI',
        },
      });
      const evData = (await evRes.json()) as { pointsDelta?: number };
      pointsDelta = evData.pointsDelta ?? 0;
    }

    await page.request.post(`/api/sessions/${sessionId}/transcript`, {
      data: { speaker: 'patient', text: replyText, source: 'text' },
    });

    const latestRes = await page.request.get(`/api/sessions/${sessionId}`);
    const latestJson = (await latestRes.json()) as { state: unknown };

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        state: latestJson.state,
        replyText,
        detectedIntentId,
        confidence: 0.93,
        pointsDelta,
        isLocalMode: false,
        modelUsed: 'gemini-2.5-flash',
      }),
    });
  });

  await page.route('**/api/sessions/*/debrief', async (route) => {
    const url = route.request().url();
    const match = url.match(/\/api\/sessions\/([^/]+)\/debrief/);
    const sessionId = match?.[1];
    if (!sessionId) {
      await route.continue();
      return;
    }

    const latestRes = await page.request.get(`/api/sessions/${sessionId}`);
    const latestJson = (await latestRes.json()) as {
      state: {
        transcript: Array<{ speaker: string; text: string }>;
        empathyEvaluation?: unknown;
      };
      debriefing?: Record<string, unknown>;
    };

    const traineeTexts = latestJson.state.transcript
      .filter((t) => t.speaker === 'trainee')
      .map((t) => t.text);
    const isRude = traineeTexts.some((t) => /nerven|stell.*nicht so an|heul/i.test(t));

    const empathyEvaluation = {
      evaluatedBy: 'ai',
      modelUsed: 'gemini-2.5-flash',
      overallScore: isRude ? 20 : 88,
      ratingLabel: isRude ? 'Unempathisch / Unangemessen' : 'Sehr empathisch & professionell',
      summaryJustification: isRude
        ? 'KI-Bewertung: Die gezeigte Aussage ist abwertend und verletzt das Vertrauen der Bewohnerin massiv.'
        : `KI-Bewertung über ${traineeTexts.length} Gesprächsbeiträge: Einfühlsame, klare und ruhige Gesprächsführung.`,
      criteria: [
        {
          id: 'empathy_validation',
          label: 'Empathie & emotionale Validierung',
          score: isRude ? 4 : 22,
          maxScore: 25,
          rating: isRude ? 'kritisch' : 'stark',
          justification: isRude
            ? 'Gefühle und Verwirrtheit wurden schroff zurückgewiesen.'
            : 'Symptome und Ängste wurden verständnisvoll ernst genommen.',
        },
        {
          id: 'respect_tone',
          label: 'Wertschätzung, Respekt & Professionalität',
          score: isRude ? 3 : 23,
          maxScore: 25,
          rating: isRude ? 'kritisch' : 'stark',
          justification: isRude
            ? 'Abwertender Tonfall im Gespräch.'
            : 'Durchgehend respektvolle und wertschätzende Sprache.',
        },
        {
          id: 'active_listening',
          label: 'Aktives Zuhören & Eingehen auf den Patienten',
          score: isRude ? 6 : 21,
          maxScore: 25,
          rating: isRude ? 'kritisch' : 'stark',
          justification: isRude
            ? 'Sorgen der Bewohnerin blieben unberücksichtigt.'
            : 'Gezieltes Nachfragen und direktes Aufgreifen der Antworten.',
        },
        {
          id: 'clarity_reassurance',
          label: 'Verständliche, beruhigende Gesprächsführung',
          score: isRude ? 7 : 22,
          maxScore: 25,
          rating: isRude ? 'kritisch' : 'stark',
          justification: isRude
            ? 'Keine beruhigende Orientierung geboten.'
            : 'Ruhige Erklärung aller weiteren Schritte.',
        },
      ],
      positiveObservations: isRude ? [] : ['Einfühlsame Rückfragen und Beruhigung.'],
      criticalObservations: isRude ? ['Abwertende Formulierung gegenüber der Bewohnerin.'] : [],
      improvementSuggestions: ['Schritte weiterhin ruhig vorab ankündigen.'],
      transcriptTurnCount: traineeTexts.length,
      evaluatedAt: Date.now(),
    };

    const nextState = { ...latestJson.state, empathyEvaluation };
    const nextDebrief = { ...(latestJson.debriefing ?? {}), empathyEvaluation };

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ debriefing: nextDebrief, state: nextState }),
    });
  });
}

async function verifyByokInUi(page: Page, apiKey: string): Promise<void> {
  await page.getByTestId('open-settings-btn').click();
  await expect(page.getByTestId('settings-modal')).toBeVisible();
  await page.getByTestId('byok-key-input').fill(apiKey);
  await page.getByTestId('byok-save-btn').click();
  await expect(page.getByTestId('byok-active-badge')).toBeVisible();
  await page.getByTestId('close-settings-btn').click();
  await expect(page.getByTestId('mode-badge')).toContainText(/Live-KI aktiv/i);
}

test.describe('CareSim AI End-to-End Flows', () => {
  test('real backend enforces mandatory API key before starting any simulation', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByTestId('mode-badge')).toContainText(/API-Key erforderlich/i);
    await expect(page.getByTestId('api-key-required-banner')).toBeVisible();
    await expect(page.getByTestId('start-training-btn')).toBeDisabled();

    // Backend API weist Start ohne API-Key direkt mit 401 ab
    const createRes = await page.request.post('/api/sessions', {
      data: { scenarioId: 'scenario-1-mobilisation', mode: 'live' },
    });
    expect(createRes.status()).toBe(401);
    expect((await createRes.json()).error).toBe('MISSING_API_CREDENTIALS');

    await page.getByRole('button', { name: /Szenarien auswählen/i }).click();
    await expect(page.getByTestId('scenarios-api-key-gate')).toBeVisible();
    await expect(page.getByTestId('start-scenario-1-mobilisation')).toBeDisabled();
    await expect(page.getByTestId('start-scenario-2-postop-pain')).toBeDisabled();
    await expect(page.getByTestId('start-scenario-3-copd-dyspnea')).toBeDisabled();
    await expect(page.getByTestId('start-scenario-4-dementia-agitation')).toBeDisabled();
  });

  test('Scenario 1 complete playthrough after key verification, start button under avatar, vitals display, AI empathy card, and persistence', async ({
    page,
  }) => {
    await installMockGeminiBrowserRoutes(page);
    await page.goto('/');

    await expect(
      page.getByRole('heading', {
        name: /Pflegerische Handlungskompetenz im realistischen Patientendialog trainieren/i,
      })
    ).toBeVisible();

    await verifyByokInUi(page, 'sk-playwright-mock-key-12345');

    // Azubi-Name eingeben (keine festen Pflegekraft-Presets)
    await page.getByTestId('trainee-name-input').fill('Tim S.');

    await page.getByRole('button', { name: /Szenarien auswählen/i }).click();
    await expect(
      page.getByRole('heading', { name: /Trainingsszenarien auswählen/i })
    ).toBeVisible();

    // Alle 4 Szenarien vorhanden & entsperrt
    await expect(page.getByTestId('start-scenario-1-mobilisation')).toBeEnabled();
    await expect(page.getByTestId('start-scenario-2-postop-pain')).toBeEnabled();
    await expect(page.getByTestId('start-scenario-3-copd-dyspnea')).toBeEnabled();
    await expect(page.getByTestId('start-scenario-4-dementia-agitation')).toBeEnabled();

    await page.getByTestId('start-scenario-1-mobilisation').click();

    await expect(page.getByTestId('live-score')).toHaveText(/0 \/ 100 XP/);
    await expect(page.getByTestId('patient-state-badge')).toContainText(
      /Ängstlich \/ verunsichert/i
    );

    // Schritt 1: Patientenübergabe (Patientenblatt) vor Gesprächsstart
    await expect(page.getByTestId('patient-handover-sheet')).toBeVisible();
    await expect(page.getByTestId('patient-handover-sheet')).toContainText(/Frau Weber \(G\. W\.\)/i);
    await expect(page.getByTestId('start-simulation-btn')).toBeVisible();
    await page.getByTestId('start-simulation-btn').click();
    await expect(page.getByTestId('patient-handover-sheet')).toBeHidden();
    await expect(page.getByTestId('transcript-list')).toContainText(/schwarz vor Augen/i);
    await expect(page.getByTestId('action-act_seat_patient_safely')).toBeEnabled();

    // 1) Sprachlich nur behauptete Handlung -> 0 XP
    const chatInput = page.getByLabel(/Nachricht an den Patienten eingeben/i);
    await chatInput.fill('Ich habe das Bett schon gesichert und Blutdruck gemessen.');
    await page.getByRole('button', { name: /Nachricht senden/i }).click();
    await expect(page.getByTestId('live-score')).toHaveText(/0 \/ 100 XP/);

    // 2) Voraussetzung fehlt: Wasser anbieten vor Sicherheit/Vitalzeichen
    await page.getByTestId('action-act_offer_water_position').click();
    await expect(page.getByTestId('feedback-feed')).toContainText(/Voraussetzung fehlt/i);

    // 3) Korrekte pflegerische Abfolge + direkte Werte-Anzeige
    await page.getByTestId('action-act_seat_patient_safely').click();
    await expect(page.getByTestId('live-score')).toHaveText(/15 \/ 100 XP/);

    await page.getByTestId('action-obs_measure_vitals').click();
    await expect(page.getByTestId('live-score')).toHaveText(/25 \/ 100 XP/);
    await expect(page.getByTestId('observations-list')).toContainText(/92\/58/);
    await expect(page.getByTestId('action-result-obs_measure_vitals')).toContainText(/RR 92\/58 mmHg/);

    // 4) Echter Gesprächsschritt: Trinkverhalten erfragen -> +5 XP
    await chatInput.fill('Haben Sie heute schon genug getrunken?');
    await page.getByRole('button', { name: /Nachricht senden/i }).click();
    await expect(page.getByTestId('live-score')).toHaveText(/30 \/ 100 XP/);

    // 5) Weitere Maßnahmen & Eskalation
    await page.getByTestId('action-obs_assess_fall_risk_env').click();
    await page.getByTestId('action-act_calm_and_guide_breathing').click();
    await page.getByTestId('action-act_offer_water_position').click();
    await page.getByTestId('action-act_call_colleague_or_nurse').click();

    await expect(page.getByTestId('live-score')).toHaveText(/65 \/ 100 XP/);

    // 6) Pflegedokumentation einreichen -> +10 XP (75 XP gesamt)
    await page.getByTestId('tab-documentation').click();
    await page
      .getByLabel(/Pflegedokumentation verfassen/i)
      .fill(
        'Akuter Schwindel bei Mobilisation, Blutdruck RR 92/58 mmHg, Puls 104/min gemessen. Patientin sicher auf Bettkante gesetzt, schluckweise Wasser gegeben, Pflegefachkraft informiert.'
      );
    await page.getByTestId('submit-doc-btn').click();
    await expect(page.getByTestId('live-score')).toHaveText(/75 \/ 100 XP/);

    // 7) Abschließen & KI-Debriefing prüfen
    await page.getByTestId('complete-scenario-btn').click();
    await expect(page.getByTestId('debriefing-screen')).toBeVisible();
    await expect(page.getByTestId('debrief-result-badge')).toContainText(/Bestanden/i);
    await expect(page.getByTestId('debrief-score')).toHaveText('75 / 100 XP');
    await expect(page.getByTestId('debrief-trainee-name')).toContainText(/Tim S\./);
    await expect(page.getByTestId('empathy-evaluation-card')).toBeVisible();
    await expect(page.getByTestId('empathy-score')).toHaveText('88 / 100');
    await expect(page.getByTestId('empathy-summary-justification')).toContainText(/KI-Bewertung/i);

    // 8) Reload -> persistierter Durchlauf bleibt in der Übersicht sichtbar; Verifizierung im selben Tab bleibt erhalten
    await page.reload();
    await expect(
      page.getByRole('heading', { name: /Übersicht abgeschlossener Trainings/i })
    ).toBeVisible();
    await expect(page.getByText('75 / 100 XP')).toBeVisible();

    await page.getByRole('button', { name: /Auswertung/i }).first().click();
    await expect(page.getByTestId('debriefing-screen')).toBeVisible();
    await page.getByTestId('retry-scenario-btn').click();
    await expect(page.getByTestId('live-score')).toHaveText(/0 \/ 100 XP/);
    await expect(page.getByTestId('start-simulation-btn')).toBeVisible();
  });

  test('SettingsModal, Pause/Resume control, and Scenario 2 Critical Failure immediate FAILED debriefing', async ({
    page,
  }) => {
    await installMockGeminiBrowserRoutes(page);
    await page.goto('/');

    // Einstellungsdialog öffnen, Escape schließen prüfen, danach API-Key verifizieren
    await page.getByTestId('open-settings-btn').click();
    await expect(page.getByTestId('settings-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-modal')).toBeHidden();

    await verifyByokInUi(page, 'sk-playwright-mock-key-12345');

    // Szenario 2 öffnen & unter dem Avatar starten
    await page.getByRole('button', { name: /Szenarien auswählen/i }).click();
    await page.getByTestId('start-scenario-2-postop-pain').click();
    await expect(page.getByTestId('live-score')).toHaveText(/0 \/ 100 XP/);
    await page.getByTestId('start-simulation-btn').click();

    // Pause und Fortsetzen prüfen
    await page.getByRole('button', { name: /Pause/i }).click();
    await expect(
      page.getByTestId('action-act_administer_painkiller_autonomously')
    ).toBeDisabled();
    await page.getByRole('button', { name: /Fortsetzen/i }).click();
    await expect(
      page.getByTestId('action-act_administer_painkiller_autonomously')
    ).toBeEnabled();

    // Kritischer Fehler: eigenmächtige Medikamentengabe -> sofortige Beendigung als FAILED
    await page.getByTestId('action-act_administer_painkiller_autonomously').click();

    await expect(page.getByTestId('debriefing-screen')).toBeVisible();
    await expect(page.getByTestId('critical-failure-banner')).toContainText(
      /Eigenmächtige Medikamentengabe/i
    );
    await expect(page.getByTestId('debrief-result-badge')).toContainText(
      /Nicht bestanden/i
    );
  });

  test('Scenario 3 and Scenario 4 complete walkthroughs with start button under avatar and AI empathy evaluation', async ({
    page,
  }) => {
    await installMockGeminiBrowserRoutes(page);
    await page.goto('/');
    await verifyByokInUi(page, 'sk-playwright-mock-key-12345');

    // Szenario 3 (COPD-Atemnot) öffnen & spielen
    await page.getByRole('button', { name: /Szenarien auswählen/i }).click();
    await page.getByTestId('start-scenario-3-copd-dyspnea').click();
    await expect(page.getByTestId('start-simulation-btn')).toBeVisible();
    await page.getByTestId('start-simulation-btn').click();

    const chatInput = page.getByLabel(/Nachricht an den Patienten eingeben/i);
    await chatInput.fill('Herr Möller, bleiben Sie ganz ruhig, ich bleibe bei Ihnen.');
    await page.getByRole('button', { name: /Nachricht senden/i }).click();
    await expect(page.getByTestId('live-score')).toHaveText(/10 \/ 100 XP/);

    await page.getByTestId('action-act_position_coachmans_seat').click();
    await page.getByTestId('action-obs_measure_respiration_spo2').click();
    await page.getByTestId('action-act_guide_pursed_lip_breathing').click();
    await page.getByTestId('action-act_escalate_dyspnea_nurse').click();
    await expect(page.getByTestId('live-score')).toHaveText(/70 \/ 100 XP/);

    await page.getByTestId('tab-documentation').click();
    await page
      .getByLabel(/Pflegedokumentation verfassen/i)
      .fill(
        'Akute Atemnot nach Toilettengang, SpO2 87 %, Atemfrequenz 26/min. Kutschersitz und Lippenbremse angeleitet, Pflegefachkraft per Rufanlage alarmiert.'
      );
    await page.getByTestId('submit-doc-btn').click();
    await page.getByTestId('complete-scenario-btn').click();

    await expect(page.getByTestId('debriefing-screen')).toBeVisible();
    await expect(page.getByTestId('debrief-result-badge')).toContainText(/Bestanden/i);
    await expect(page.getByTestId('empathy-evaluation-card')).toBeVisible();

    // Szenario 4 (Demenz-Unruhe) öffnen & mit abwertendem Chat testen
    await page.getByTestId('back-to-scenarios-btn').click();
    await page.getByTestId('start-scenario-4-dementia-agitation').click();
    await page.getByTestId('start-simulation-btn').click();

    const s4ChatInput = page.getByLabel(/Nachricht an den Patienten eingeben/i);
    await s4ChatInput.fill('Stellen Sie sich nicht so an, Sie nerven mich langsam.');
    await page.getByRole('button', { name: /Nachricht senden/i }).click();
    await page.getByTestId('end-simulation-btn').click();

    await expect(page.getByTestId('debriefing-screen')).toBeVisible();
    await expect(page.getByTestId('empathy-evaluation-card')).toBeVisible();
    await expect(page.getByTestId('empathy-rating-badge')).toContainText(
      /Unempathisch/i
    );
  });
});
