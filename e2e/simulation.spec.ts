import { expect, test } from '@playwright/test';

test.describe('CareSim AI End-to-End Flows', () => {
  test('real backend enforces mandatory API key before starting any simulation', async ({
    page,
  }) => {
    const noKey = `http://127.0.0.1:${Number(process.env.CARESIM_BROWSER_TEST_PORT || 3199) + 1}`;
    await page.addInitScript(() => {
      sessionStorage.setItem('CARESIM_BYOK_ENABLED', '1');
      sessionStorage.setItem('CARESIM_BYOK_KEY', 'synthetic-browser-key');
      sessionStorage.setItem('CARESIM_BYOK_VERIFIED', '1');
    });
    await page.goto(noKey);
    await expect(page.getByTestId('mode-badge')).toContainText(/KI nicht verfügbar/i);
    await page.getByTestId('open-settings-btn').click();
    await expect(page.getByTestId('byok-key-input')).toHaveCount(0);
    await page.getByTestId('close-settings-btn').click();
    await expect(page.getByTestId('api-key-required-banner')).toBeVisible();
    await expect(page.getByTestId('start-training-btn')).toBeDisabled();

    // Backend API weist Start ohne API-Key direkt mit 401 ab
    const createRes = await page.request.post(`${noKey}/api/sessions`, {
      data: { scenarioId: 'scenario-1-mobilisation', mode: 'live', localByokApiKey: 'synthetic-browser-key' },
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

  test('Scenario 1 complete playthrough in server mode, start button under avatar, vitals display, AI empathy card, and persistence', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', {
        name: /Pflegerische Handlungskompetenz im realistischen Patientendialog trainieren/i,
      })
    ).toBeVisible();


    // Azubi-Name eingeben (keine festen Pflegekraft-Presets)
    await page.getByTestId('trainee-name-input').fill('Testperson A');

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
    await expect(page.getByTestId('debrief-trainee-name')).toContainText(/Testperson A/);
    await expect(page.getByTestId('empathy-evaluation-card')).toBeVisible();
    await expect(page.getByTestId('empathy-score')).toHaveText('88 / 100');
    await expect(page.getByTestId('empathy-summary-justification')).toContainText(/KI-Bewertung/i);

    // 8) Reload -> persistierter Durchlauf bleibt in der Übersicht sichtbar; Ergebnisse bleiben dem Browser zugeordnet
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
    await page.goto('/');

    // Einstellungsdialog öffnen und Escape prüfen
    await page.getByTestId('open-settings-btn').click();
    await expect(page.getByTestId('settings-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-modal')).toBeHidden();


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

  test('Scenario 2 passes through consent, pain assessment, vitals, escalation and documentation', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Szenarien auswählen/i }).click();
    await page.getByTestId('start-scenario-2-postop-pain').click();
    await expect(page.getByTestId('patient-handover-sheet')).toContainText('Herr Klein');
    await page.getByTestId('start-simulation-btn').click();
    await page.getByTestId('action-obs_pain_assessment_nrs').click();
    const chat = page.getByLabel(/Nachricht an den Patienten eingeben/i);
    await chat.fill('Darf ich Ihren Verband ansehen?');
    await page.getByRole('button', { name: /Nachricht senden/i }).click();
    await expect(page.getByTestId('transcript-list')).toContainText('Antwort auf: Darf ich Ihren Verband ansehen?');
    await page.getByTestId('action-obs_inspect_dressing_vitals').click();
    await expect(page.getByTestId('observations-list')).toContainText('148/88');
    await page.getByTestId('action-act_comfortable_positioning').click();
    await page.getByTestId('action-act_guided_breathing_relaxation').click();
    await page.getByTestId('action-act_escalate_to_registered_nurse').click();
    await page.getByTestId('tab-documentation').click();
    await page.getByLabel(/Pflegedokumentation verfassen/i).fill(
      'Postoperativ NRS 4/10 in Ruhe und 7/10 unter Belastung. Verband trocken. RR 148/88, Puls 96/min. Entlastend gelagert und Pflegefachkraft informiert.'
    );
    await page.getByTestId('submit-doc-btn').click();
    await page.getByTestId('complete-scenario-btn').click();
    await expect(page.getByTestId('debrief-result-badge')).toHaveText(/Bestanden/i);
    await expect(page.getByTestId('empathy-evaluation-card')).toBeVisible();
  });

  test('Scenario 3 and Scenario 4 complete walkthroughs with start button under avatar and AI empathy evaluation', async ({
    page,
  }) => {
    await page.goto('/');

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
    await expect(page.getByTestId('transcript-list')).toContainText(/Antwort auf: Stellen Sie sich/i);
    await page.getByTestId('action-obs_check_vitals_temp').click();
    await expect(page.getByTestId('observations-list')).toContainText('37,6');
    await page.getByTestId('action-act_guide_quiet_environment').click();
    await page.getByTestId('end-simulation-btn').click();

    await expect(page.getByTestId('debriefing-screen')).toBeVisible();
    await expect(page.getByTestId('empathy-evaluation-card')).toBeVisible();
    await expect(page.getByTestId('empathy-rating-badge')).toContainText(
      /Unempathisch/i
    );
  });
});

test('mobile microphone, audio transcript, avatar, reconnect and context isolation', async ({ browser, baseURL }) => {
  const voice = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true,
    hasTouch: true, deviceScaleFactor: 2, permissions: ['microphone'] });
  const visitor = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await voice.newPage();
    const other = await visitor.newPage();
    const outsideRequests: string[] = [];
    await voice.route('**/*', route => {
      if (new URL(route.request().url()).origin === baseURL) return route.continue();
      outsideRequests.push(route.request().url());
      return route.abort();
    });
    let sessionId = '';
    page.on('response', async response => {
      if (response.status() === 201 && response.url().endsWith('/api/sessions')) {
        sessionId = (await response.json()).state.sessionId;
      }
    });
    await Promise.all([page.goto('/'), other.goto('/')]);
    await expect(page.getByAltText('KI.Werkstatt Ausbildung NRW')).toBeVisible();
    await page.getByTestId('open-legal-btn').click();
    await expect(page.getByTestId('legal-modal')).toBeVisible();
    await page.getByTestId('close-legal-btn').click();
    await page.getByTestId('open-settings-btn').click();
    await page.getByTestId('settings-tab-avatar').click();
    await page.getByTestId('settings-tab-audio').click();
    await expect(page.getByText(/Barrierefreiheit & Sprachausgabe/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('start-training-btn').click();
    await expect(page.getByTestId('patient-handover-sheet')).toBeVisible();
    await page.getByTestId('start-simulation-btn').click();
    const avatar = page.getByRole('img', { name: /Patientenavatar Frau Weber/i });
    await expect(avatar).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await page.getByRole('button', { name: /Live-Sprache verbinden/ }).click();
    await expect(page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ })).toBeVisible();
    await expect(page.getByTestId('transcript-list')).toContainText('Fiktiver Sprachbeitrag');
    await expect(page.getByTestId('transcript-list')).toContainText('Simulierte Sprachantwort.');
    await expect.poll(() => sessionId).toBeTruthy();
    expect((await other.request.get(`/api/sessions/${sessionId}`)).status()).toBe(404);
    expect((await (await other.request.get('/api/sessions')).json()).sessions).toHaveLength(0);
    await page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ }).click();
    await expect(page.getByRole('button', { name: /Mikrofon aktivieren/ })).toBeVisible();
    await page.getByRole('button', { name: 'Trennen', exact: true }).click();
    await page.getByRole('button', { name: /Live-Sprache verbinden/ }).click();
    await expect(page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ })).toBeVisible();
    expect(outsideRequests).toEqual([]);
  } finally {
    await Promise.all([voice.close(), visitor.close()]);
  }
});

test('stale response on scenario switch, rejected microphone, upstream recovery', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => Promise.reject(new DOMException('Test: Mikrofon nicht freigegeben', 'NotAllowedError')),
    });
  });
  await page.goto('/');
  await page.getByTestId('start-training-btn').click();
  await page.getByTestId('start-simulation-btn').click();
  await page.getByRole('button', { name: /Live-Sprache verbinden/ }).click();
  await expect(page.getByRole('alert')).toContainText(/Mikrofon nicht freigegeben/);
  const input = page.getByLabel(/Nachricht an den Patienten eingeben/i);
  await input.fill('MOCK_HTTP_503');
  await page.getByRole('button', { name: /Nachricht senden/i }).click();
  await expect(page.getByRole('alert')).toContainText(/KI-Anfrage konnte gerade nicht abgeschlossen werden/);
  await input.fill('Nachricht nach dem Fehler');
  await page.getByRole('button', { name: /Nachricht senden/i }).click();
  await expect(page.getByTestId('transcript-list')).toContainText('Antwort auf: Nachricht nach dem Fehler');
  const sent = page.waitForRequest(request => request.url().endsWith('/chat') && request.postData()?.includes('MOCK_SLOW'));
  await input.fill('MOCK_SLOW');
  await page.getByRole('button', { name: /Nachricht senden/i }).click();
  await sent;
  await page.getByRole('button', { name: 'Szenarien', exact: true }).click();
  await page.getByTestId('start-scenario-2-postop-pain').click();
  await expect(page.getByTestId('patient-handover-sheet')).toContainText(/Herr Klein/);
  await expect(page.getByTestId('live-score')).toHaveText(/0 \/ 100 XP/);
  await expect(page.getByText('Antwort auf: MOCK_SLOW')).toHaveCount(0);
});

test('strict Realtime tool and finish drain preserve voice history through debriefing and restart', async ({ browser }) => {
  const voice = await browser.newContext({ permissions: ['microphone'] });
  const neighbor = await browser.newContext();
  try {
    const page = await voice.newPage();
    const other = await neighbor.newPage();
    const created = page.waitForResponse(response => response.status() === 201 && response.url().endsWith('/api/sessions'));
    await page.goto('/');
    await page.getByRole('button', { name: /Szenarien auswählen/ }).click();
    await page.getByTestId('start-scenario-1-mobilisation').click();
    const { state: initial } = await (await created).json();
    await expect(page.getByTestId('patient-handover-sheet')).toBeVisible();
    await page.getByTestId('start-simulation-btn').click();
    await page.getByTestId('action-act_seat_patient_safely').click();
    await expect(page.getByTestId('live-score')).toHaveText(/15 \/ 100/);
    await page.getByRole('button', { name: 'Live-Sprache verbinden' }).click();
    await expect(page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ })).toBeVisible();
    // A real Chromium media track feeds the mock, which repeats the Tool event before response.done.
    await expect(page.getByTestId('transcript-list')).toContainText('Fiktiver Sprachbeitrag');
    await expect(page.getByTestId('transcript-list')).toContainText('Simulierte Sprachantwort.');
    await expect(page.getByTestId('live-score')).toHaveText(/20 \/ 100/);
    await page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ }).click();
    const input = page.getByLabel(/Nachricht an den Patienten eingeben/i);
    await input.fill('FIKTIVE_ABSCHLUSSFRAGE');
    await page.getByRole('button', { name: /Nachricht senden/i }).click();
    await expect(page.getByText('„Vollständig gespeicherte“')).toBeVisible();
    await page.getByTestId('end-simulation-btn').click();
    await expect(page.getByTestId('debriefing-screen')).toBeVisible();
    await expect(page.getByTestId('empathy-score')).toHaveText('92 / 100');
    const stored = await (await page.request.get(`/api/sessions/${initial.sessionId}`)).json();
    expect(stored.state.transcript.filter((turn: { text: string }) =>
      turn.text === 'Vollständig gespeicherte Sprachantwort.')).toHaveLength(1);
    expect(stored.state.transcript.filter((turn: { text: string }) =>
      turn.text === 'FIKTIVE_ABSCHLUSSFRAGE')).toHaveLength(1);
    expect(stored.state.auditLog.filter((entry: { ruleId: string }) =>
      entry.ruleId === 'rule_s1_hydration_via_dialog')).toHaveLength(1);
    await other.goto('/');
    expect((await other.request.get(`/api/sessions/${initial.sessionId}`)).status()).toBe(404);
    await page.getByTestId('retry-scenario-btn').click();
    await expect(page.getByTestId('patient-handover-sheet')).toBeVisible();
    await expect(page.getByTestId('live-score')).toHaveText(/0 \/ 100/);
    await expect(page.getByText('Vollständig gespeicherte Sprachantwort.')).toHaveCount(0);
  } finally {
    await Promise.all([voice.close(), neighbor.close()]);
  }
});

test('terminal Realtime quota closes the channel and a manual reconnect works', async ({ context, page }) => {
  await context.grantPermissions(['microphone']);
  await page.goto('/');
  await page.getByTestId('start-training-btn').click();
  await page.getByTestId('start-simulation-btn').click();
  const websocket = page.waitForEvent('websocket', { predicate: socket => socket.url().includes('/ws/live/') });
  await page.getByRole('button', { name: 'Live-Sprache verbinden' }).click();
  const socket = await websocket;
  await expect(page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ })).toBeVisible();
  await page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ }).click();
  const closed = socket.waitForEvent('close');
  await page.getByLabel(/Nachricht an den Patienten eingeben/i).fill('FIKTIVE_KONTINGENTPROBE');
  await page.getByRole('button', { name: /Nachricht senden/i }).click();
  await expect(page.getByRole('alert')).toContainText('OpenAI-Kontingent ist erschöpft');
  await closed;
  await page.getByRole('button', { name: 'Live-Sprache verbinden' }).click();
  await expect(page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ })).toBeVisible();
});

test('incomplete spoken finish is labeled after timeout and after reopening the result', async ({ context, page }) => {
  await context.grantPermissions(['microphone']);
  await page.goto('/');
  await page.getByTestId('start-training-btn').click();
  await page.getByTestId('start-simulation-btn').click();
  await page.getByRole('button', { name: 'Live-Sprache verbinden' }).click();
  await expect(page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ })).toBeVisible();
  await page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ }).click();
  await page.getByLabel(/Nachricht an den Patienten eingeben/i).fill('FIKTIVE_ABSCHLUSS_TIMEOUT');
  await page.getByRole('button', { name: /Nachricht senden/i }).click();
  await expect(page.getByText('„Unbestätigter Teilbeitrag“')).toBeVisible();
  const assessment = page.waitForRequest(request => request.url().endsWith('/debrief'));
  await page.getByTestId('end-simulation-btn').click();
  expect((await assessment).postDataJSON().includeEmpathyEvaluation).toBe(false);
  await expect(page.getByTestId('incomplete-transcript')).toBeVisible();
  await expect(page.getByTestId('empathy-score')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: /Auswertung/i }).first().click();
  await expect(page.getByTestId('incomplete-transcript')).toBeVisible();
  await expect(page.getByTestId('retry-scenario-btn')).toBeEnabled();
});

test('scenario switch while closing a live turn keeps the next session independent', async ({ context, page }) => {
  await context.grantPermissions(['microphone']);
  await page.goto('/');
  const created = page.waitForResponse(response => response.status() === 201 && response.url().endsWith('/api/sessions'));
  await page.getByTestId('start-training-btn').click();
  const { state: previous } = await (await created).json();
  await page.getByTestId('start-simulation-btn').click();
  await page.getByRole('button', { name: 'Live-Sprache verbinden' }).click();
  await expect(page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ })).toBeVisible();
  await page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ }).click();
  await page.getByLabel(/Nachricht an den Patienten eingeben/i).fill('FIKTIVE_ABSCHLUSSFRAGE');
  await page.getByRole('button', { name: /Nachricht senden/i }).click();
  await expect(page.getByText('„Vollständig gespeicherte“')).toBeVisible();
  const closing = page.waitForResponse(response =>
    response.url().includes(`/sessions/${previous.sessionId}/events`) &&
    response.request().postDataJSON().type === 'SCENARIO_COMPLETED');
  await page.getByTestId('end-simulation-btn').click();
  await page.getByRole('button', { name: 'Szenarien', exact: true }).click();
  await page.getByTestId('start-scenario-2-postop-pain').click();
  await closing;
  await expect(page.getByTestId('patient-handover-sheet')).toContainText('Herr Klein');
  await expect(page.getByTestId('live-score')).toHaveText(/0 \/ 100/);
  await expect(page.getByText('Vollständig gespeicherte Sprachantwort.')).toHaveCount(0);
});

test('a complete spoken finish can retry a failed assessment without completing the session twice', async ({ context, page }) => {
  await context.grantPermissions(['microphone']);
  await page.route('**/api/sessions/*/debrief', route => route.fulfill({
    status: 502,
    json: { error: 'AI_UNAVAILABLE', message: 'Simulierter Ausfall der Auswertung' },
  }), { times: 1 });
  let completions = 0;
  page.on('request', request => {
    if (request.url().endsWith('/events') && request.postDataJSON()?.type === 'SCENARIO_COMPLETED') completions++;
  });
  await page.goto('/');
  await page.getByTestId('start-training-btn').click();
  await page.getByTestId('start-simulation-btn').click();
  await page.getByRole('button', { name: 'Live-Sprache verbinden' }).click();
  await page.getByRole('button', { name: /Mikrofon aktiv \(Stoppen\)/ }).click();
  await page.getByLabel(/Nachricht an den Patienten eingeben/i).fill('FIKTIVE_ABSCHLUSSFRAGE');
  await page.getByRole('button', { name: /Nachricht senden/i }).click();
  await expect(page.getByText('„Vollständig gespeicherte“')).toBeVisible();
  await page.getByTestId('end-simulation-btn').click();
  await expect(page.getByTestId('empathy-error-card')).toContainText('Simulierter Ausfall der Auswertung');
  await page.getByTestId('retry-empathy-btn').click();
  await expect(page.getByTestId('empathy-score')).toContainText('92');
  expect(completions).toBe(1);
});
