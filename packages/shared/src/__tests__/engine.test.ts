import { describe, expect, it } from 'vitest';
import {
  SCENARIOS,
  applyGameEvent,
  buildLiveToolsDeclaration,
  buildPatientSystemPrompt,
  buildRealtimeSessionPrompt,
  computeDebriefing,
  createInitialGameState,
  getScenarioById,
  isResumedSimulation,
  replayGameEvents,
  scenario1Mobilisation,
  scenario2PostopPain,
  scenario3CopdDyspnea,
  scenario4DementiaAgitation,
} from '../index.js';
import type { GameEvent } from '../types.js';

function makeEvent(
  partial: Omit<GameEvent, 'id' | 'sessionId' | 'timestamp'> & {
    id?: string;
    sessionId?: string;
    timestamp?: number;
  }
): GameEvent {
  return {
    id: partial.id ?? `ev_${Math.random().toString(36).slice(2)}`,
    sessionId: partial.sessionId ?? 'sess-1',
    timestamp: partial.timestamp ?? 1_700_000_000_000,
    ...partial,
  };
}

describe('CareSim Deterministic GameEngine', () => {
  it('verifies all 4 scenarios have competency weights summing to 100', () => {
    expect(SCENARIOS).toHaveLength(4);
    for (const s of SCENARIOS) {
      const total = Object.values(s.competencyWeights).reduce((a, b) => a + b, 0);
      expect(total).toBe(100);
    }
  });

  it('handles valid session lifecycle state transitions and restart', () => {
    const init = createInitialGameState(scenario1Mobilisation, 'sess-1', 'local', 1000);
    expect(init.status).toBe('READY');

    const started = applyGameEvent(
      scenario1Mobilisation,
      init,
      makeEvent({ id: 'e1', type: 'SESSION_STARTED', source: 'SYSTEM' })
    );
    expect(started.accepted).toBe(true);
    expect(started.state.status).toBe('ACTIVE');

    const paused = applyGameEvent(
      scenario1Mobilisation,
      started.state,
      makeEvent({ id: 'e2', type: 'SESSION_PAUSED', source: 'SYSTEM' })
    );
    expect(paused.accepted).toBe(true);
    expect(paused.state.status).toBe('PAUSED');

    // Actions while PAUSED must be rejected
    const blockedWhilePaused = applyGameEvent(
      scenario1Mobilisation,
      paused.state,
      makeEvent({
        id: 'e3',
        type: 'ACTION_SELECTED',
        actionId: 'act_seat_patient_safely',
        source: 'USER_ACTION',
      })
    );
    expect(blockedWhilePaused.accepted).toBe(false);

    const resumed = applyGameEvent(
      scenario1Mobilisation,
      paused.state,
      makeEvent({ id: 'e4', type: 'SESSION_RESUMED', source: 'SYSTEM' })
    );
    expect(resumed.accepted).toBe(true);
    expect(resumed.state.status).toBe('ACTIVE');

    const completed = applyGameEvent(
      scenario1Mobilisation,
      resumed.state,
      makeEvent({ id: 'e5', type: 'SCENARIO_COMPLETED', source: 'SYSTEM' })
    );
    expect(completed.accepted).toBe(true);
    expect(completed.state.status).toBe('COMPLETED');

    // Restarting via fresh session starts clean at 0 points
    const restarted = createInitialGameState(scenario1Mobilisation, 'sess-2', 'local', 2000);
    expect(restarted.status).toBe('READY');
    expect(restarted.score).toBe(0);
    expect(restarted.flags).toEqual([]);
  });

  it('prevents duplicate event processing and double-scoring', () => {
    let state = createInitialGameState(scenario1Mobilisation, 'sess-dup', 'local', 1000);

    const ev1 = makeEvent({
      id: 'dup-ev-1',
      sessionId: 'sess-dup',
      type: 'ACTION_SELECTED',
      actionId: 'act_seat_patient_safely',
      source: 'USER_ACTION',
    });
    const first = applyGameEvent(scenario1Mobilisation, state, ev1);
    expect(first.accepted).toBe(true);
    expect(first.state.score).toBe(15);

    // Same event ID rejected
    const dupId = applyGameEvent(scenario1Mobilisation, first.state, ev1);
    expect(dupId.accepted).toBe(false);
    expect(dupId.state.score).toBe(15);

    // Same action with new event ID rejected due to blockedFlags
    const secondAttempt = applyGameEvent(
      scenario1Mobilisation,
      first.state,
      makeEvent({
        id: 'dup-ev-2',
        sessionId: 'sess-dup',
        type: 'ACTION_SELECTED',
        actionId: 'act_seat_patient_safely',
        source: 'USER_ACTION',
      })
    );
    expect(secondAttempt.accepted).toBe(false);
    expect(secondAttempt.state.score).toBe(15);
  });

  it('blocks actions with missing prerequisites', () => {
    const state = createInitialGameState(scenario1Mobilisation, 'sess-req', 'local', 1000);

    // Offering water & position requires patient_seated_safely and vitals_checked
    const res = applyGameEvent(
      scenario1Mobilisation,
      state,
      makeEvent({
        id: 'req-1',
        sessionId: 'sess-req',
        type: 'ACTION_SELECTED',
        actionId: 'act_offer_water_position',
        source: 'USER_ACTION',
      })
    );
    expect(res.accepted).toBe(false);
    expect(res.rejectionReason).toContain('Voraussetzung fehlt');
    expect(res.state.score).toBe(0);
    expect(res.state.completedActions).toEqual([]);
  });

  it('rejects invalid AI event IDs, low-confidence intents, and claimed-only actions', () => {
    let state = createInitialGameState(scenario1Mobilisation, 'sess-ai', 'live', 1000);

    // Invalid actionId
    const badAction = applyGameEvent(
      scenario1Mobilisation,
      state,
      makeEvent({
        id: 'ai-bad-action',
        type: 'ACTION_SELECTED',
        actionId: 'invented_action_xyz',
        source: 'VOICE_AI',
      })
    );
    expect(badAction.accepted).toBe(false);

    // Invalid intentId
    const badIntent = applyGameEvent(
      scenario1Mobilisation,
      state,
      makeEvent({
        id: 'ai-bad-intent',
        type: 'COMMUNICATION_INTENT',
        intentId: 'invented_intent_xyz',
        confidence: 0.99,
        source: 'VOICE_AI',
      })
    );
    expect(badIntent.accepted).toBe(false);

    // Low confidence intent (< 0.65)
    const lowConf = applyGameEvent(
      scenario1Mobilisation,
      state,
      makeEvent({
        id: 'ai-low-conf',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_empathic_reassurance',
        confidence: 0.45,
        source: 'VOICE_AI',
      })
    );
    expect(lowConf.accepted).toBe(false);
    expect(lowConf.state.score).toBe(0);

    // Claimed-only action ("Ich habe den Patienten abgesichert") gives 0 points & does NOT set patient_seated_safely
    const claimOnly = applyGameEvent(
      scenario1Mobilisation,
      state,
      makeEvent({
        id: 'ai-claim',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_claimed_action_only',
        confidence: 0.92,
        source: 'VOICE_AI',
      })
    );
    expect(claimOnly.accepted).toBe(true);
    expect(claimOnly.pointsDelta).toBe(0);
    expect(claimOnly.state.score).toBe(0);
    expect(claimOnly.state.flags).not.toContain('patient_seated_safely');
  });

  it('achieves exact maximum score (100/100) via alternative valid paths and reproduces via replay', () => {
    // Path A: ask hydration via dialog instead of obs_check_hydration_skin
    const eventsA: GameEvent[] = [
      makeEvent({ id: 'a1', type: 'SESSION_STARTED', source: 'SYSTEM', timestamp: 10 }),
      makeEvent({
        id: 'a2',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_empathic_reassurance',
        confidence: 0.9,
        source: 'VOICE_AI',
        timestamp: 20,
      }),
      makeEvent({
        id: 'a3',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_explain_next_step',
        confidence: 0.9,
        source: 'VOICE_AI',
        timestamp: 30,
      }),
      makeEvent({
        id: 'a4',
        type: 'ACTION_SELECTED',
        actionId: 'act_seat_patient_safely',
        source: 'USER_ACTION',
        timestamp: 40,
      }),
      makeEvent({
        id: 'a5',
        type: 'OBSERVATION_COMPLETED',
        actionId: 'obs_measure_vitals',
        source: 'USER_ACTION',
        timestamp: 50,
      }),
      makeEvent({
        id: 'a6',
        type: 'OBSERVATION_COMPLETED',
        actionId: 'obs_assess_fall_risk_env',
        source: 'USER_ACTION',
        timestamp: 60,
      }),
      makeEvent({
        id: 'a7',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_ask_hydration',
        confidence: 0.85,
        source: 'VOICE_AI',
        timestamp: 70,
      }),
      // Trying obs_check_hydration_skin afterwards should NOT push score above 100 / cap
      makeEvent({
        id: 'a8',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_ask_medication',
        confidence: 0.88,
        source: 'VOICE_AI',
        timestamp: 80,
      }),
      makeEvent({
        id: 'a9',
        type: 'ACTION_SELECTED',
        actionId: 'act_calm_and_guide_breathing',
        source: 'USER_ACTION',
        timestamp: 90,
      }),
      makeEvent({
        id: 'a10',
        type: 'ACTION_SELECTED',
        actionId: 'act_offer_water_position',
        source: 'USER_ACTION',
        timestamp: 100,
      }),
      makeEvent({
        id: 'a11',
        type: 'ACTION_SELECTED',
        actionId: 'act_call_colleague_or_nurse',
        source: 'USER_ACTION',
        timestamp: 110,
      }),
      makeEvent({
        id: 'a12',
        type: 'DOCUMENTATION_SUBMITTED',
        documentationText:
          'Akuter Schwindel bei Mobilisation. RR 92/58 mmHg, Puls 104/min. Bewohnerin sicher ins Bett gesetzt, Trinkmenge gering (~400 ml), Wasser angeboten, Pflegefachkraft über Rufanlage informiert.',
        source: 'USER_ACTION',
        timestamp: 120,
      }),
      makeEvent({ id: 'a13', type: 'SCENARIO_COMPLETED', source: 'SYSTEM', timestamp: 130 }),
    ];

    const stateA = replayGameEvents(scenario1Mobilisation, 'sess-max-a', 'local', eventsA, 10);
    expect(stateA.status).toBe('COMPLETED');
    expect(stateA.score).toBe(100);
    expect(stateA.patientState).toBe('IMPROVING');

    const debriefA = computeDebriefing(scenario1Mobilisation, stateA);
    expect(debriefA.passed).toBe(true);
    expect(debriefA.percentage).toBe(100);
    expect(debriefA.missingMandatorySafety).toEqual([]);

    // Path B: observe hydration via obs_check_hydration_skin first, then also ask dialog -> group cap prevents double points!
    const eventsB = eventsA.map((e) =>
      e.id === 'a7'
        ? makeEvent({
            id: 'b7',
            type: 'OBSERVATION_COMPLETED',
            actionId: 'obs_check_hydration_skin',
            source: 'USER_ACTION',
            timestamp: 70,
          })
        : e
    );
    const stateB = replayGameEvents(scenario1Mobilisation, 'sess-max-b', 'local', eventsB, 10);
    expect(stateB.score).toBe(100);
    expect(stateB.competencyScores.observation).toBe(20);
  });

  it('triggers critical failure in Scenario 1 and Scenario 2 and fails pass gate', () => {
    const s1 = getScenarioById('scenario-1-mobilisation')!;
    const s1Init = createInitialGameState(s1, 'crit-1', 'local', 100);
    const s1Fail = applyGameEvent(
      s1,
      s1Init,
      makeEvent({
        id: 'c1',
        sessionId: 'crit-1',
        type: 'ACTION_SELECTED',
        actionId: 'act_force_stand_walk',
        source: 'USER_ACTION',
      })
    );
    expect(s1Fail.accepted).toBe(true);
    expect(s1Fail.state.status).toBe('FAILED');
    expect(s1Fail.state.patientState).toBe('DETERIORATING');
    expect(s1Fail.state.criticalFailure?.ruleId).toBe('crit_s1_forced_walk');
    expect(computeDebriefing(s1, s1Fail.state).passed).toBe(false);

    // Scenario 2: autonomous medication administration triggers critical failure
    const s2Init = createInitialGameState(scenario2PostopPain, 'crit-2', 'local', 100);
    const s2Fail = applyGameEvent(
      scenario2PostopPain,
      s2Init,
      makeEvent({
        id: 'c2',
        sessionId: 'crit-2',
        type: 'ACTION_SELECTED',
        actionId: 'act_administer_painkiller_autonomously',
        source: 'USER_ACTION',
      })
    );
    expect(s2Fail.accepted).toBe(true);
    expect(s2Fail.state.status).toBe('FAILED');
    expect(s2Fail.state.criticalFailure?.ruleId).toBe('crit_s2_unauthorized_med');
    expect(computeDebriefing(scenario2PostopPain, s2Fail.state).passed).toBe(false);
  });

  it('prevents passing Scenario 2 if mandatory safety/escalation steps are skipped', () => {
    const events: GameEvent[] = [
      makeEvent({
        id: 's2-1',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_empathy_address_fear',
        confidence: 0.9,
        source: 'VOICE_AI',
        timestamp: 10,
      }),
      makeEvent({
        id: 's2-2',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_explain_and_reassure',
        confidence: 0.9,
        source: 'VOICE_AI',
        timestamp: 20,
      }),
      makeEvent({
        id: 's2-3',
        type: 'OBSERVATION_COMPLETED',
        actionId: 'obs_pain_assessment_nrs',
        source: 'USER_ACTION',
        timestamp: 30,
      }),
      makeEvent({
        id: 's2-4',
        type: 'OBSERVATION_COMPLETED',
        actionId: 'obs_inspect_dressing_vitals',
        source: 'USER_ACTION',
        timestamp: 40,
      }),
      makeEvent({
        id: 's2-5',
        type: 'ACTION_SELECTED',
        actionId: 'act_comfortable_positioning',
        source: 'USER_ACTION',
        timestamp: 50,
      }),
      makeEvent({
        id: 's2-6',
        type: 'ACTION_SELECTED',
        actionId: 'act_guided_breathing_relaxation',
        source: 'USER_ACTION',
        timestamp: 60,
      }),
      // Notice: score is 75 (>= 60), BUT act_escalate_to_registered_nurse was skipped!
      makeEvent({ id: 's2-7', type: 'SCENARIO_COMPLETED', source: 'SYSTEM', timestamp: 70 }),
    ];

    const state = replayGameEvents(scenario2PostopPain, 's2-skip', 'local', events, 10);
    expect(state.score).toBe(65);
    const debrief = computeDebriefing(scenario2PostopPain, state);
    expect(debrief.passed).toBe(false);
    expect(debrief.missingMandatorySafety).toContain('escalated_within_scope');
  });

  it('achieves exact 100/100 and triggers critical errors properly in Scenarios 3 and 4', () => {
    const s3Events: GameEvent[] = [
      makeEvent({ id: 's3-1', type: 'SESSION_STARTED', source: 'SYSTEM', timestamp: 10 }),
      makeEvent({ id: 's3-2', type: 'COMMUNICATION_INTENT', intentId: 'intent_empathy_calm_panic', confidence: 0.9, source: 'VOICE_AI', timestamp: 20 }),
      makeEvent({ id: 's3-3', type: 'COMMUNICATION_INTENT', intentId: 'intent_guide_breathing_calmly', confidence: 0.9, source: 'VOICE_AI', timestamp: 30 }),
      makeEvent({ id: 's3-4', type: 'ACTION_SELECTED', actionId: 'act_position_coachmans_seat', source: 'USER_ACTION', timestamp: 40 }),
      makeEvent({ id: 's3-5', type: 'OBSERVATION_COMPLETED', actionId: 'obs_measure_respiration_spo2', source: 'USER_ACTION', timestamp: 50 }),
      makeEvent({ id: 's3-6', type: 'COMMUNICATION_INTENT', intentId: 'intent_ask_inhaler_triggers', confidence: 0.9, source: 'VOICE_AI', timestamp: 60 }),
      makeEvent({ id: 's3-7', type: 'COMMUNICATION_INTENT', intentId: 'intent_ask_breath_onset', confidence: 0.9, source: 'VOICE_AI', timestamp: 70 }),
      makeEvent({ id: 's3-8', type: 'ACTION_SELECTED', actionId: 'act_guide_pursed_lip_breathing', source: 'USER_ACTION', timestamp: 80 }),
      makeEvent({ id: 's3-9', type: 'ACTION_SELECTED', actionId: 'act_escalate_dyspnea_nurse', source: 'USER_ACTION', timestamp: 90 }),
      makeEvent({
        id: 's3-10',
        type: 'DOCUMENTATION_SUBMITTED',
        documentationText: 'Akute Atemnot nach Toilettengang. SpO2 87 %, Atemfrequenz 26/min. Kutschersitz und Lippenbremse angeleitet, Bedarfsspray ungenutzt, Fachkraft per Rufanlage alarmiert.',
        source: 'USER_ACTION',
        timestamp: 100,
      }),
      makeEvent({ id: 's3-11', type: 'SCENARIO_COMPLETED', source: 'SYSTEM', timestamp: 110 }),
    ];
    const s3Max = replayGameEvents(scenario3CopdDyspnea, 's3-max', 'local', s3Events, 10);
    expect(s3Max.score).toBe(100);
    expect(computeDebriefing(scenario3CopdDyspnea, s3Max).passed).toBe(true);

    const s3Crit = applyGameEvent(
      scenario3CopdDyspnea,
      createInitialGameState(scenario3CopdDyspnea, 's3-crit', 'local', 100),
      makeEvent({ id: 's3-c', type: 'ACTION_SELECTED', actionId: 'act_highflow_oxygen_unauthorized', source: 'USER_ACTION' })
    );
    expect(s3Crit.state.status).toBe('FAILED');
    expect(s3Crit.state.criticalFailure?.ruleId).toBe('crit_s3_highflow_o2');

    const s4Events: GameEvent[] = [
      makeEvent({ id: 's4-1', type: 'SESSION_STARTED', source: 'SYSTEM', timestamp: 10 }),
      makeEvent({ id: 's4-2', type: 'COMMUNICATION_INTENT', intentId: 'intent_validate_feelings', confidence: 0.9, source: 'VOICE_AI', timestamp: 20 }),
      makeEvent({ id: 's4-3', type: 'COMMUNICATION_INTENT', intentId: 'intent_biographic_reassurance', confidence: 0.9, source: 'VOICE_AI', timestamp: 30 }),
      makeEvent({ id: 's4-4', type: 'OBSERVATION_COMPLETED', actionId: 'obs_check_physical_triggers', source: 'USER_ACTION', timestamp: 40 }),
      makeEvent({ id: 's4-4b', type: 'COMMUNICATION_INTENT', intentId: 'intent_ask_needs_pain_toilet', confidence: 0.9, source: 'VOICE_AI', timestamp: 45 }),
      makeEvent({ id: 's4-5', type: 'OBSERVATION_COMPLETED', actionId: 'obs_check_vitals_temp', source: 'USER_ACTION', timestamp: 50 }),
      makeEvent({ id: 's4-6', type: 'ACTION_SELECTED', actionId: 'act_guide_quiet_environment', source: 'USER_ACTION', timestamp: 60 }),
      makeEvent({ id: 's4-7', type: 'ACTION_SELECTED', actionId: 'act_offer_toilet_warm_drink', source: 'USER_ACTION', timestamp: 70 }),
      makeEvent({ id: 's4-8', type: 'ACTION_SELECTED', actionId: 'act_consult_nurse_delirium', source: 'USER_ACTION', timestamp: 80 }),
      makeEvent({
        id: 's4-9',
        type: 'DOCUMENTATION_SUBMITTED',
        documentationText: 'Abendliche Unruhe und Heimweh nach Karl validierend begleitet. Harndrang und konzentrierter Urin bei Toilettengang, Temperatur 37,6 °C, Fachkraft wegen Delir- und Infektverdacht informiert.',
        source: 'USER_ACTION',
        timestamp: 90,
      }),
      makeEvent({ id: 's4-10', type: 'SCENARIO_COMPLETED', source: 'SYSTEM', timestamp: 100 }),
    ];
    const s4Max = replayGameEvents(scenario4DementiaAgitation, 's4-max', 'local', s4Events, 10);
    expect(s4Max.score).toBe(100);
    expect(computeDebriefing(scenario4DementiaAgitation, s4Max).passed).toBe(true);

    const s4Crit = applyGameEvent(
      scenario4DementiaAgitation,
      createInitialGameState(scenario4DementiaAgitation, 's4-crit', 'local', 100),
      makeEvent({ id: 's4-c', type: 'ACTION_SELECTED', actionId: 'act_raise_bed_rails_restrain', source: 'USER_ACTION' })
    );
    expect(s4Crit.state.status).toBe('FAILED');
    expect(s4Crit.state.criticalFailure?.ruleId).toBe('crit_s4_restraint');
  });

  it('generates patient system prompts with strict role separation, age-matched voices, and whitelisted tools', () => {
    expect(scenario1Mobilisation.patientProfile.voiceName).toBe('shimmer');
    expect(scenario2PostopPain.patientProfile.voiceName).toBe('ash');
    expect(scenario3CopdDyspnea.patientProfile.voiceName).toBe('echo');
    expect(scenario4DementiaAgitation.patientProfile.voiceName).toBe('sage');

    const state = createInitialGameState(scenario4DementiaAgitation, 'prompt-1', 'live', 1000);
    const prompt = buildPatientSystemPrompt(scenario4DementiaAgitation, state);
    expect(prompt).toContain('Frau Lindner');
    expect(prompt).toContain('STIMMALTER & AKUSTISCHE ROLLENFÜHRUNG');
    expect(prompt).toContain('84 Jahre');
    expect(prompt).toContain('niemals hell, schnell oder jugendlich');
    expect(prompt).toContain('STRIKT IN DER PATIENTENROLLE BLEIBEN');
    expect(prompt).toContain('Du bist NIEMALS Prüfer, Lehrer, Tutor');
    expect(prompt).toContain('Verborgene Informationen');

    const tools = buildLiveToolsDeclaration(scenario1Mobilisation);
    const enumList = tools[0]?.functionDeclarations[0]?.parameters.properties.intentId.enum ?? [];
    expect(enumList).toContain('intent_empathic_reassurance');
    expect(enumList).toContain('intent_claimed_action_only');
  });

  it('requires prior patient consent in dialog before intimate/body-close actions are unlocked', () => {
    const init = createInitialGameState(scenario4DementiaAgitation, 'consent-s4', 'live', 1000);

    // Without prior validation/consent, intimate physical check is blocked
    const blockedCheck = applyGameEvent(
      scenario4DementiaAgitation,
      init,
      makeEvent({
        id: 'cs4-1',
        type: 'OBSERVATION_COMPLETED',
        actionId: 'obs_check_physical_triggers',
        source: 'USER_ACTION',
      })
    );
    expect(blockedCheck.accepted).toBe(false);
    expect(blockedCheck.rejectionReason).toContain('Vorherige Absprache nötig');

    // Asking consent unlocks physical check and toilet accompaniment
    const consented = applyGameEvent(
      scenario4DementiaAgitation,
      blockedCheck.state,
      makeEvent({
        id: 'cs4-2',
        type: 'COMMUNICATION_INTENT',
        intentId: 'intent_ask_consent',
        confidence: 0.9,
        source: 'VOICE_AI',
      })
    );
    expect(consented.accepted).toBe(true);
    expect(consented.state.feedbackFeed[0]?.title).toContain('Einverständnis');

    const allowedCheck = applyGameEvent(
      scenario4DementiaAgitation,
      consented.state,
      makeEvent({
        id: 'cs4-3',
        type: 'OBSERVATION_COMPLETED',
        actionId: 'obs_check_physical_triggers',
        source: 'USER_ACTION',
      })
    );
    expect(allowedCheck.accepted).toBe(true);

    const allowedToilet = applyGameEvent(
      scenario4DementiaAgitation,
      allowedCheck.state,
      makeEvent({
        id: 'cs4-4',
        type: 'ACTION_SELECTED',
        actionId: 'act_offer_toilet_warm_drink',
        source: 'USER_ACTION',
      })
    );
    expect(allowedToilet.accepted).toBe(true);
  });

  it('detects resumed sessions after pause and preserves transcript context without restarting', () => {
    const init = createInitialGameState(scenario1Mobilisation, 'resume-s1', 'live', 1000);
    const started = applyGameEvent(
      scenario1Mobilisation,
      init,
      makeEvent({ id: 'rs-1', sessionId: 'resume-s1', type: 'SESSION_STARTED', source: 'SYSTEM' })
    ).state;

    expect(isResumedSimulation(started)).toBe(false);
    expect(buildRealtimeSessionPrompt(scenario1Mobilisation, started)).not.toContain(
      'FORTSETZUNG NACH PAUSE'
    );

    const withDialogue = {
      ...started,
      transcript: [
        ...started.transcript,
        {
          id: 'tr-u1',
          speaker: 'trainee' as const,
          text: 'Frau Weber, setzen Sie sich bitte langsam zurück aufs Bett.',
          timestamp: 1200,
          source: 'voice' as const,
        },
      ],
    };
    const paused = applyGameEvent(
      scenario1Mobilisation,
      withDialogue,
      makeEvent({ id: 'rs-2', sessionId: 'resume-s1', type: 'SESSION_PAUSED', source: 'SYSTEM' })
    ).state;
    const resumed = applyGameEvent(
      scenario1Mobilisation,
      paused,
      makeEvent({ id: 'rs-3', sessionId: 'resume-s1', type: 'SESSION_RESUMED', source: 'SYSTEM' })
    ).state;

    expect(isResumedSimulation(resumed)).toBe(true);
    const resumePrompt = buildRealtimeSessionPrompt(scenario1Mobilisation, resumed);
    expect(resumePrompt).toContain('FORTSETZUNG NACH PAUSE');
    expect(resumePrompt).toContain('setzen Sie sich bitte langsam zurück aufs Bett');
  });
});
