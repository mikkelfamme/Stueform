/* StueForm 1.3: pure program, timer and data helpers. No network or browser storage. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StueFormCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = 2;
  const STORAGE_KEY = 'stueform-app-v1';
  const DEFAULT_MAX_GAP_MS = 15000;
  const ORIGINAL_KETTLEBELL_IDS = ['deadlift', 'swing', 'squat', 'row'];
  const ORIGINAL_SIDE_IDS = ['row', 'deadbug', 'planktap'];
  const PLAN_RULES = Object.freeze({
    10: { rounds: 2, work: 20, rest: 15, cooldown: 60 },
    15: { rounds: 2, work: 35, rest: 20, cooldown: 120 },
    20: { rounds: 3, work: 35, rest: 20, cooldown: 90 }
  });
  const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const finite = value => value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value));
  const nonnegative = (value, fallback = 0) => finite(value) && Number(value) >= 0 ? Number(value) : fallback;
  const text = (value, length = 500) => String(value == null ? '' : value).slice(0, length);
  const iso = value => {
    if (!finite(value)) return null;
    const date = new Date(Number(value));
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  };

  function catalogMap(catalog) {
    if (Array.isArray(catalog)) return Object.fromEntries(catalog.filter(x => x && x.id).map(x => [x.id, x]));
    return object(catalog);
  }

  function stableId(prefix, value) {
    const source = JSON.stringify(value);
    let number = 0;
    for (let i = 0; i < source.length; i++) number = (Math.imul(number, 31) + source.charCodeAt(i)) | 0;
    return prefix + '-' + (number >>> 0).toString(36);
  }

  function weightValue(value) {
    return finite(value) && Number(value) > 0 && Number(value) <= 500 ? Number(value) : null;
  }

  function invalid(path) { throw new Error('Backupdata har et ugyldigt felt: ' + path + '.'); }
  function requireObject(value, path) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path);
  }
  function requireArray(value, path) { if (!Array.isArray(value)) invalid(path); }
  function optionalNumber(value, path) {
    if (value !== undefined && value !== null && (!finite(value) || Number(value) < 0)) invalid(path);
  }
  function timerNumber(value, path) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) invalid(path);
  }
  function validateDone(done, path) {
    requireArray(done, path);
    done.forEach((entry, index) => {
      const field = `${path}[${index}]`;
      requireObject(entry, field);
      for (const key of ['actual', 'goal', 'durationSeconds', 'weightKg', 'reps']) optionalNumber(entry[key], field + '.' + key);
      if (entry.unit !== undefined && !['reps', 'seconds'].includes(entry.unit)) invalid(field + '.unit');
    });
  }
  function validateExtras(extras, path) {
    requireArray(extras, path);
    extras.forEach((extra, index) => {
      const field = `${path}[${index}]`;
      requireObject(extra, field);
      optionalNumber(extra.durationSeconds, field + '.durationSeconds');
      if (extra.exercises !== undefined) {
        requireArray(extra.exercises, field + '.exercises');
        extra.exercises.forEach((exercise, i) => {
          requireObject(exercise, `${field}.exercises[${i}]`);
          for (const key of ['sets', 'actual', 'reps', 'weightKg']) optionalNumber(exercise[key], `${field}.exercises[${i}].${key}`);
          if (exercise.unit !== undefined && !['reps', 'seconds'].includes(exercise.unit)) invalid(`${field}.exercises[${i}].unit`);
        });
      }
    });
  }
  function validateRecord(record, path) {
    requireObject(record, path);
    validateDone(record.done, path + '.done');
    optionalNumber(record.minutes, path + '.minutes');
    optionalNumber(record.baseDurationSeconds, path + '.baseDurationSeconds');
    if (record.date !== undefined && record.date !== null && (typeof record.date !== 'string' || !Number.isFinite(new Date(record.date).getTime()))) invalid(path + '.date');
    if (record.extras !== undefined) validateExtras(record.extras, path + '.extras');
  }
  function validatePreset(preset, path) {
    requireObject(preset, path);
    if (preset.ids !== undefined) {
      requireArray(preset.ids, path + '.ids');
      if (preset.ids.some(id => typeof id !== 'string')) invalid(path + '.ids');
    }
    for (const key of ['rounds', 'warmup', 'exerciseRest', 'roundRest']) optionalNumber(preset[key], path + '.' + key);
    if (preset.targets !== undefined) {
      requireObject(preset.targets, path + '.targets');
      Object.entries(preset.targets).forEach(([id, value]) => optionalNumber(value, path + '.targets.' + id));
    }
  }
  function validateLegacyWorkout(session, path) {
    requireObject(session, path);
    requireArray(session.steps, path + '.steps');
    session.steps.forEach((step, index) => { requireObject(step, `${path}.steps[${index}]`); if (typeof step.id !== 'string') invalid(`${path}.steps[${index}].id`); });
    validateDone(session.done, path + '.done');
    if (!['warmup', 'exercise', 'rest', 'ready', 'finish'].includes(session.phase)) invalid(path + '.phase');
    for (const key of ['idx', 'elapsedMs', 'remainingMs']) optionalNumber(session[key], path + '.' + key);
    if (session.draft !== undefined) validatePreset(session.draft, path + '.draft');
  }

  function validateSession(session) {
    requireObject(session, 'workout');
    if (session.kind !== 'timed') invalid('workout.kind');
    requireObject(session.plan, 'workout.plan');
    requireArray(session.plan.steps, 'workout.plan.steps');
    if (!session.plan.steps.length) invalid('workout.plan.steps');
    session.plan.steps.forEach((step, index) => {
      const field = `workout.plan.steps[${index}]`;
      requireObject(step, field);
      if (typeof step.id !== 'string' || !step.id) invalid(field + '.id');
      if (!['warmup', 'exercise', 'rest', 'cooldown'].includes(step.phase)) invalid(field + '.phase');
      timerNumber(step.durationSeconds, field + '.durationSeconds');
      if (step.durationSeconds <= 0) invalid(field + '.durationSeconds');
      if (step.phase === 'exercise' && (typeof step.exerciseId !== 'string' || !step.exerciseId)) invalid(field + '.exerciseId');
      if (step.manual !== undefined && typeof step.manual !== 'boolean') invalid(field + '.manual');
      if (step.manual && (step.unit !== 'reps' || !finite(step.target) || Number(step.target) <= 0)) invalid(field + '.target');
    });
    if (!['running', 'paused', 'recovery', 'finished'].includes(session.status)) invalid('workout.status');
    if (!Number.isInteger(session.stepIndex) || session.stepIndex < 0 || session.stepIndex > session.plan.steps.length) invalid('workout.stepIndex');
    if (session.status !== 'finished' && session.stepIndex >= session.plan.steps.length) invalid('workout.stepIndex');
    for (const key of ['elapsedMs', 'stepElapsedMs', 'startedAt', 'updatedAt']) timerNumber(session[key], 'workout.' + key);
    if (typeof session.paused !== 'boolean') invalid('workout.paused');
    if (session.status === 'finished') timerNumber(session.finishedAt, 'workout.finishedAt');
    else if (session.finishedAt !== null && session.finishedAt !== undefined) timerNumber(session.finishedAt, 'workout.finishedAt');
    const current = session.plan.steps[session.stepIndex];
    if (current && !current.manual && session.stepElapsedMs > current.durationSeconds * 1000) invalid('workout.stepElapsedMs');
    validateDone(session.done, 'workout.done');
    if (session.extras !== undefined) validateExtras(session.extras, 'workout.extras');
    return session;
  }

  function validateStateShape(raw) {
    requireObject(raw, 'data');
    if (raw.schemaVersion !== undefined && ![1, 2].includes(raw.schemaVersion)) invalid('schemaVersion');
    if (raw.settings !== undefined) {
      requireObject(raw.settings, 'settings');
      if (raw.settings.weights !== undefined) {
        requireObject(raw.settings.weights, 'settings.weights');
        Object.entries(raw.settings.weights).forEach(([id, weight]) => optionalNumber(weight, 'settings.weights.' + id));
      }
    }
    if (raw.history !== undefined) {
      requireArray(raw.history, 'history');
      raw.history.forEach((record, index) => validateRecord(record, `history[${index}]`));
    }
    if (raw.measurements !== undefined) {
      requireArray(raw.measurements, 'measurements');
      raw.measurements.forEach((measurement, index) => {
        const path = `measurements[${index}]`;
        requireObject(measurement, path);
        if (typeof measurement.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(measurement.date)) invalid(path + '.date');
        const date = new Date(measurement.date + 'T12:00:00Z');
        if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== measurement.date) invalid(path + '.date');
        if (!finite(measurement.waist)) invalid(path + '.waist');
      });
    }
    for (const key of ['presets', 'legacyPresets']) {
      if (raw[key] === undefined) continue;
      requireObject(raw[key], key);
      Object.entries(raw[key]).forEach(([id, preset]) => validatePreset(preset, key + '.' + id));
    }
    if (raw.customPresets !== undefined) {
      requireArray(raw.customPresets, 'customPresets');
      raw.customPresets.forEach((preset, index) => validatePreset(preset, `customPresets[${index}]`));
    }
    if (raw.workout !== undefined && raw.workout !== null) {
      if (raw.workout.kind === 'timed') validateSession(raw.workout);
      else validateLegacyWorkout(raw.workout, 'workout');
    }
    if (raw.legacyWorkout !== undefined && raw.legacyWorkout !== null) validateLegacyWorkout(raw.legacyWorkout, 'legacyWorkout');
    if (raw.reviewRecord !== undefined && raw.reviewRecord !== null) validateRecord(raw.reviewRecord, 'reviewRecord');
    return raw;
  }

  function buildPlan(minutes, options = {}) {
    const duration = Number(minutes);
    const rule = PLAN_RULES[duration];
    if (!rule) throw new RangeError('Vælg et program på 10, 15 eller 20 minutter.');
    const coreExercise = options.coreExercise === 'reversecrunch' ? 'reversecrunch' : 'deadbug';
    const hingeExercise = options.hingeExercise === 'swing' ? 'swing' : 'deadlift';
    const stations = [
      { exerciseId: 'squat', side: 'both' },
      { exerciseId: 'row', side: 'right' },
      { exerciseId: 'row', side: 'left' },
      { exerciseId: hingeExercise, side: 'both' },
      { exerciseId: 'pushup', side: 'both' },
      { exerciseId: coreExercise, side: coreExercise === 'deadbug' ? 'alternating' : 'both' }
    ];
    const steps = [{ id: 'warmup', phase: 'warmup', durationSeconds: 120 }];
    for (let round = 1; round <= rule.rounds; round++) {
      stations.forEach((station, index) => {
        const id = `r${round}-s${index + 1}`;
        steps.push({ ...station, id, phase: 'exercise', round, station: index + 1, durationSeconds: rule.work });
        steps.push({ id: id + '-rest', phase: 'rest', round, afterExerciseId: station.exerciseId, durationSeconds: rule.rest });
      });
    }
    steps.push({ id: 'cooldown', phase: 'cooldown', durationSeconds: rule.cooldown });
    return {
      id: `full-body-${duration}`, version: 1, name: `${duration}-minutters program`, minutes: duration, exact: true,
      rounds: rule.rounds, stations, steps, warmupSeconds: 120, workSeconds: rule.work,
      restSeconds: rule.rest, cooldownSeconds: rule.cooldown, plannedSeconds: duration * 60,
      options: { coreExercise, hingeExercise }
    };
  }

  function buildCustomPlan(preset, catalog, options = {}) {
    const source = object(preset);
    const definitions = catalogMap(catalog);
    const ids = (Array.isArray(source.ids) ? source.ids : []).filter(id => definitions[id]);
    if (!ids.length) throw new Error('Vælg mindst én øvelse til dit eget pas.');
    const rounds = Math.min(20, Math.max(1, Math.round(nonnegative(source.rounds, 1))));
    const warmupSeconds = nonnegative(source.warmup) * 60;
    const exerciseRest = nonnegative(source.exerciseRest);
    const roundRest = nonnegative(source.roundRest);
    const steps = [];
    if (warmupSeconds > 0) steps.push({ id: 'warmup', phase: 'warmup', durationSeconds: warmupSeconds });
    for (let round = 1; round <= rounds; round++) {
      ids.forEach((id, index) => {
        const exercise = definitions[id];
        const unit = exercise.mode === 'seconds' ? 'seconds' : 'reps';
        const target = Math.max(1, nonnegative(object(source.targets)[id], nonnegative(exercise.default, 10)));
        const manual = unit === 'reps';
        const durationSeconds = manual ? Math.max(20, target * (exercise.perSide ? 2 : 1) * 2.6) : target;
        const stepId = `r${round}-s${index + 1}`;
        steps.push({ id: stepId, phase: 'exercise', exerciseId: id, exerciseName: exercise.name || id,
          round, station: index + 1, side: exercise.perSide ? 'both' : 'both', perSide: !!exercise.perSide,
          manual, unit, target, durationSeconds });
        const rest = index < ids.length - 1 ? exerciseRest : (round < rounds ? roundRest : 0);
        if (rest > 0) steps.push({ id: stepId + '-rest', phase: 'rest', round,
          afterExerciseId: id, durationSeconds: rest });
      });
    }
    return { id: text(options.id || source.id || 'custom', 150), version: 1,
      name: text(options.name || source.name || 'Mit eget pas', 150), exact: false, minutes: null,
      rounds, stations: ids.map(id => ({ exerciseId: id, side: 'both' })), steps,
      plannedSeconds: steps.reduce((sum, step) => sum + step.durationSeconds, 0),
      warmupSeconds, restSeconds: exerciseRest, roundRestSeconds: roundRest, preset: clone(source) };
  }

  function normalizedDone(item, catalog, legacy, globalWeight) {
    const source = object(item);
    const id = text(source.exerciseId || source.id, 100);
    const exercise = catalog[id] || {};
    const unit = source.unit || (legacy ? (id === 'climber' ? 'seconds' : 'reps') : exercise.mode || 'reps');
    return {
      ...clone(source), id: source.id || id, exerciseId: id,
      exerciseName: text(source.exerciseName || exercise.name || id, 150), unit,
      perSide: source.perSide !== undefined ? !!source.perSide : (legacy && ORIGINAL_SIDE_IDS.includes(id)),
      weightKg: source.weightKg !== undefined ? weightValue(source.weightKg) : (legacy && ORIGINAL_KETTLEBELL_IDS.includes(id) ? weightValue(globalWeight) : null)
    };
  }

  function normalizeExtra(extra, fallbackId) {
    const source = object(extra);
    const durationSeconds = source.durationSeconds === null || source.durationSeconds === undefined || source.durationSeconds === ''
      ? null : nonnegative(source.durationSeconds, null);
    return {
      ...clone(source),
      id: text(source.id || fallbackId || stableId('extra', source), 150),
      source: ['manual', 'timer'].includes(source.source) ? source.source : 'manual',
      durationSeconds,
      exercises: Array.isArray(source.exercises) ? source.exercises.map(entry => {
        const e = object(entry);
        return { ...clone(e), exerciseId: text(e.exerciseId || e.id, 100) || null,
          exerciseName: text(e.exerciseName || e.name || e.exerciseId || e.id, 150),
          weightKg: weightValue(e.weightKg), side: ['right', 'left', 'both', 'alternating'].includes(e.side) ? e.side : null };
      }) : [],
      note: text(source.note, 1000)
    };
  }

  function totalSeconds(record) {
    const r = object(record);
    const base = finite(r.baseDurationSeconds) ? nonnegative(r.baseDurationSeconds) : nonnegative(r.minutes) * 60;
    return base + (Array.isArray(r.extras) ? r.extras.reduce((sum, extra) => sum + nonnegative(extra && extra.durationSeconds), 0) : 0);
  }

  function hasUnknownExtraTime(record) {
    const extras = object(record).extras;
    return Array.isArray(extras) && extras.some(extra => extra.durationSeconds === null || extra.durationSeconds === undefined);
  }

  function normalizeRecord(record, catalog, fallbackId) {
    const source = object(record);
    const definitions = catalogMap(catalog);
    const legacy = source.schemaVersion !== VERSION && source.baseDurationSeconds === undefined;
    const done = (Array.isArray(source.done) ? source.done : []).map(x => normalizedDone(x, definitions, legacy, source.weight));
    const base = finite(source.baseDurationSeconds) ? nonnegative(source.baseDurationSeconds) : nonnegative(source.minutes) * 60;
    const result = {
      ...clone(source), schemaVersion: VERSION,
      id: text(source.id || fallbackId || stableId('session', source), 150),
      date: source.date || iso(source.finishedAt) || iso(source.startedAt),
      mode: text(source.mode || source.program && source.program.minutes || 'custom', 30),
      program: source.program ? clone(source.program) : {
        id: 'legacy-' + text(source.mode || 'custom', 30), name: `${text(source.mode || 'Tidligere', 30)}-minutters tidligere pas`,
        plannedSeconds: finite(source.mode) ? Number(source.mode) * 60 : null, legacy: true
      },
      baseDurationSeconds: base,
      durationSource: source.durationSource || (legacy ? 'legacy-rounded-minutes' : 'timer'),
      done,
      extras: (Array.isArray(source.extras) ? source.extras : []).map((extra, index) => normalizeExtra(extra, `${source.id || fallbackId || 'record'}-extra-${index}`)),
      partial: !!source.partial, notes: text(source.notes, 2000), effort: source.effort || 'normal'
    };
    // Compatibility mirror only. The canonical total is always baseDurationSeconds + extras.
    result.minutes = totalSeconds(result) / 60;
    return result;
  }

  function migrateState(raw, catalog) {
    const source = object(raw);
    const definitions = catalogMap(catalog);
    const oldSettings = object(source.settings);
    const weights = {};
    Object.entries(object(oldSettings.weights)).forEach(([id, weight]) => { weights[id] = weightValue(weight); });
    // Existing global weight is kept as a legacy preference, never automatically assigned to a new exercise.
    Object.keys(definitions).forEach(id => { if (!(id in weights)) weights[id] = null; });
    const settings = { sound: true, vibrate: true, keepAwake: true, level: 'begynder', defaultMode: '15',
      coreExercise: 'deadbug', hingeExercise: 'deadlift', ...clone(oldSettings), weights };
    if (!['10', '15', '20'].includes(String(settings.defaultMode))) settings.defaultMode = '15';
    const oldWorkout = source.workout && source.workout.kind !== 'timed' ? clone(source.workout) : null;
    return {
      ...clone(source), schemaVersion: VERSION, settings,
      history: (Array.isArray(source.history) ? source.history : []).filter(x => x && typeof x === 'object').map((record, index) => normalizeRecord(record, definitions, `legacy-session-${index}`)),
      measurements: clone(Array.isArray(source.measurements) ? source.measurements : []),
      legacyPresets: clone(source.legacyPresets || (source.schemaVersion !== VERSION ? source.presets : {}) || {}),
      legacyWorkout: clone(source.legacyWorkout || oldWorkout),
      workout: source.workout && source.workout.kind === 'timed' ? clone(source.workout) : null,
      customPresets: clone(Array.isArray(source.customPresets) ? source.customPresets : [])
    };
  }

  function upsertExtra(record, extra) {
    const source = object(extra);
    if (!source.id) throw new Error('Tillægget skal have et fast id.');
    if (source.durationSeconds !== null && source.durationSeconds !== undefined && source.durationSeconds !== '' && (!finite(source.durationSeconds) || Number(source.durationSeconds) < 0)) {
      throw new RangeError('Ekstra tid skal være et positivt tal eller stå tomt.');
    }
    const r = normalizeRecord(record);
    const normalized = normalizeExtra(source);
    const index = r.extras.findIndex(x => x.id === normalized.id);
    if (index < 0) r.extras.push(normalized); else r.extras[index] = normalized;
    r.minutes = totalSeconds(r) / 60;
    return r;
  }

  function removeExtra(record, id) {
    const r = normalizeRecord(record);
    r.extras = r.extras.filter(x => x.id !== id);
    r.minutes = totalSeconds(r) / 60;
    return r;
  }

  function saveHistoryRecord(history, record) {
    if (!record || !record.id) throw new Error('Træningspasset skal have et fast id.');
    const result = clone(Array.isArray(history) ? history : []);
    const normalized = normalizeRecord(record);
    const index = result.findIndex(x => x.id === record.id);
    if (index < 0) result.push(normalized); else result[index] = normalized;
    return result;
  }

  function correctTotalSeconds(record, total) {
    if (!finite(total) || Number(total) < 0) throw new RangeError('Samlet tid skal være nul eller et positivt tal.');
    const r = normalizeRecord(record);
    const extraSeconds = r.extras.reduce((sum, extra) => sum + nonnegative(extra.durationSeconds), 0);
    if (Number(total) < extraSeconds) throw new RangeError('Samlet tid kan ikke være kortere end de registrerede tillæg. Ret tillæggene først.');
    r.baseDurationSeconds = Number(total) - extraSeconds;
    r.durationSource = 'manual-correction';
    r.minutes = totalSeconds(r) / 60;
    return r;
  }

  function createSession(plan, now = Date.now(), options = {}) {
    if (!plan || !Array.isArray(plan.steps) || !plan.steps.length) throw new Error('Programmet mangler trin.');
    const snapshot = clone(plan);
    const definitions = catalogMap(options.catalog);
    snapshot.steps = snapshot.steps.map(step => {
      if (!finite(step.durationSeconds) || Number(step.durationSeconds) <= 0) throw new Error('Hvert programtrin skal have en positiv varighed.');
      const e = definitions[step.exerciseId] || {};
      return { ...step, durationSeconds: Number(step.durationSeconds),
        ...(step.exerciseId ? { exerciseName: step.exerciseName || e.name || step.exerciseId,
          weightKg: step.weightKg !== undefined ? weightValue(step.weightKg) : weightValue(object(options.weights)[step.exerciseId]) } : {}) };
    });
    snapshot.plannedSeconds = snapshot.steps.reduce((sum, step) => sum + step.durationSeconds, 0);
    return {
      id: text(options.id || `workout-${now}`, 150), schemaVersion: VERSION, kind: 'timed', plan: snapshot,
      stepIndex: 0, stepElapsedMs: 0, elapsedMs: 0, status: 'running', paused: false,
      startedAt: now, updatedAt: now, finishedAt: null, done: [], extras: [], partial: false,
      recoveryGapMs: 0, maxGapMs: nonnegative(options.maxGapMs, DEFAULT_MAX_GAP_MS)
    };
  }

  function currentStep(session) {
    return session && session.plan && session.plan.steps ? session.plan.steps[session.stepIndex] || null : null;
  }

  function remainingSeconds(session) {
    const step = currentStep(session);
    return step ? Math.max(0, Math.ceil(step.durationSeconds - nonnegative(session.stepElapsedMs) / 1000)) : 0;
  }

  function remainingProgramSeconds(session) {
    const step = currentStep(session);
    if (!step) return 0;
    return Math.max(0, Math.ceil(step.durationSeconds - nonnegative(session.stepElapsedMs) / 1000 + session.plan.steps.slice(session.stepIndex + 1).reduce((sum, item) => sum + item.durationSeconds, 0)));
  }

  function logStep(s, step, flags = {}) {
    if (!step || step.phase !== 'exercise' || s.done.some(item => item.stepId === step.id)) return;
    const elapsed = step.manual ? nonnegative(s.stepElapsedMs) / 1000 : Math.min(step.durationSeconds, nonnegative(s.stepElapsedMs) / 1000);
    s.done.push({
      id: step.exerciseId, exerciseId: step.exerciseId, exerciseName: step.exerciseName || step.exerciseId,
      stepId: step.id, round: step.round || 1, side: step.side || 'both', unit: step.manual ? step.unit : 'seconds', perSide: !!step.perSide,
      goal: step.manual ? step.target : step.durationSeconds, actual: flags.skipped ? 0 : (step.manual ? null : elapsed),
      durationSeconds: elapsed, weightKg: step.weightKg == null ? null : step.weightKg,
      skipped: !!flags.skipped, partial: !!flags.partial, completionSource: step.manual ? 'unrecorded' : 'timer',
      reps: null
    });
  }

  function advance(session, now = Date.now(), options = {}) {
    const s = clone(session);
    if (!s || s.status === 'finished') return s;
    const last = finite(s.updatedAt) ? Number(s.updatedAt) : now;
    const delta = Math.max(0, now - last);
    s.updatedAt = now;
    if (s.paused || s.status === 'paused' || s.status === 'recovery') return s;
    const gapLimit = nonnegative(options.maxGapMs, nonnegative(s.maxGapMs, DEFAULT_MAX_GAP_MS));
    if (delta > gapLimit) {
      s.paused = true;
      s.status = 'recovery';
      s.recoveryGapMs = delta;
      return s;
    }
    let remaining = delta;
    while (remaining > 0 && s.stepIndex < s.plan.steps.length) {
      const step = currentStep(s);
      if (step.manual) {
        s.stepElapsedMs += remaining;
        s.elapsedMs += remaining;
        remaining = 0;
        break;
      }
      const untilBoundary = Math.max(0, step.durationSeconds * 1000 - s.stepElapsedMs);
      const consumed = Math.min(remaining, untilBoundary);
      s.stepElapsedMs += consumed;
      s.elapsedMs += consumed;
      remaining -= consumed;
      if (s.stepElapsedMs >= step.durationSeconds * 1000) {
        logStep(s, step);
        s.stepIndex++;
        s.stepElapsedMs = 0;
      } else break;
    }
    if (s.stepIndex >= s.plan.steps.length) {
      s.status = 'finished'; s.paused = false; s.finishedAt = now - remaining;
      s.partial = s.done.some(item => item.skipped || item.partial);
    }
    return s;
  }

  function pause(session, now = Date.now()) {
    const s = advance(session, now);
    if (!s || s.status === 'finished') return s;
    s.paused = true;
    if (s.status !== 'recovery') s.status = 'paused';
    s.updatedAt = now;
    return s;
  }

  function resume(session, now = Date.now()) {
    const s = clone(session);
    if (!s || s.status === 'finished') return s;
    s.paused = false; s.status = 'running'; s.updatedAt = now;
    s.recoveryGapMs = 0;
    return s;
  }

  function skipStep(session, now = Date.now()) {
    const previousStepId = currentStep(session) && currentStep(session).id;
    const s = advance(session, now);
    if (!s || s.status === 'finished' || s.status === 'recovery') return s;
    const step = currentStep(s);
    if (!step || step.id !== previousStepId) return s;
    logStep(s, step, { skipped: true });
    if (step.phase === 'exercise') s.partial = true;
    s.stepIndex++;
    s.stepElapsedMs = 0;
    if (s.stepIndex >= s.plan.steps.length) {
      s.status = 'finished'; s.paused = false; s.finishedAt = now;
    }
    return s;
  }

  function completeStep(session, now = Date.now(), options = {}) {
    const previousStepId = currentStep(session) && currentStep(session).id;
    const s = advance(session, now);
    if (!s || s.status === 'finished' || s.status === 'recovery') return s;
    const step = currentStep(s);
    if (!step || step.id !== previousStepId) return s;
    if (!step || step.phase !== 'exercise') return skipStep(s, now);
    const unit = options.unit || (step.manual ? step.unit : 'seconds');
    let actual;
    if (options.skipped) actual = 0;
    else if (options.actual === null || options.actual === undefined || options.actual === '') {
      if (step.manual) throw new Error('Registrer det udførte antal, eller vælg Spring over.');
      actual = nonnegative(s.stepElapsedMs) / 1000;
    } else {
      if (!finite(options.actual) || Number(options.actual) < 0) throw new RangeError('Det udførte antal skal være nul eller et positivt tal.');
      actual = unit === 'reps' ? Math.round(Number(options.actual)) : Number(options.actual);
    }
    const partial = !!options.partial || (!step.manual && s.stepElapsedMs < step.durationSeconds * 1000);
    const skipped = !!options.skipped || actual === 0;
    const entry = {
      id: step.exerciseId, exerciseId: step.exerciseId, exerciseName: step.exerciseName || step.exerciseId,
      stepId: step.id, round: step.round || 1, side: step.side || 'both', perSide: !!step.perSide,
      unit, goal: step.manual ? step.target : step.durationSeconds, actual,
      durationSeconds: nonnegative(s.stepElapsedMs) / 1000,
      weightKg: options.weightKg !== undefined ? weightValue(options.weightKg) : step.weightKg,
      skipped, partial, completionSource: step.manual ? 'manual' : 'timer',
      reps: unit === 'reps' ? actual : null
    };
    const index = s.done.findIndex(item => item.stepId === step.id);
    if (index < 0) s.done.push(entry); else s.done[index] = entry;
    s.partial = s.partial || partial || skipped;
    s.stepIndex++;
    s.stepElapsedMs = 0;
    if (s.stepIndex >= s.plan.steps.length) {
      s.status = 'finished'; s.paused = false; s.finishedAt = now;
    }
    return s;
  }

  function extendStep(session, seconds, now = Date.now()) {
    if (!finite(seconds) || Number(seconds) <= 0 || Number(seconds) > 3600) throw new RangeError('Forlængelsen skal være mellem 0 og 3.600 sekunder.');
    const previousStepId = currentStep(session) && currentStep(session).id;
    const s = advance(session, now);
    const step = currentStep(s);
    if (!s || s.status === 'finished' || !step) return s;
    if (step.id !== previousStepId) return s;
    step.durationSeconds += Number(seconds);
    s.extendedSeconds = nonnegative(s.extendedSeconds) + Number(seconds);
    // The chosen program identity and original plannedSeconds stay fixed.
    return s;
  }

  function finish(session, now = Date.now(), options = {}) {
    let s = advance(session, now);
    if (!s || s.status === 'finished') return s;
    if (s.stepElapsedMs > 0) logStep(s, currentStep(s), { partial: true });
    s.status = 'finished'; s.paused = false; s.finishedAt = now;
    s.partial = options.partial !== false || s.stepIndex < s.plan.steps.length;
    return s;
  }

  function toRecord(session, options = {}) {
    if (!session) throw new Error('Træningspasset mangler.');
    const s = session.status === 'finished' ? clone(session) : finish(session, options.now === undefined ? Date.now() : options.now, { partial: true });
    return normalizeRecord({
      schemaVersion: VERSION, id: s.id, date: iso(s.finishedAt), startedAt: iso(s.startedAt), finishedAt: iso(s.finishedAt),
      mode: String(s.plan.minutes || 'custom'), rounds: s.plan.rounds,
      program: { id: s.plan.id, version: s.plan.version || 1, name: s.plan.name, minutes: s.plan.minutes, plannedSeconds: s.plan.plannedSeconds },
      baseDurationSeconds: Math.round(s.elapsedMs / 1000), durationSource: 'timer',
      done: s.done, extras: s.extras || [], partial: !!s.partial,
      notes: options.notes === undefined ? s.notes || '' : options.notes,
      effort: options.effort || s.effort || 'normal', extendedSeconds: s.extendedSeconds || 0
    });
  }

  function legacyWorkoutRecord(workout, catalog, now = Date.now()) {
    const s = object(workout);
    return normalizeRecord({ ...clone(s), id: s.id || `legacy-active-${s.startedAt || now}`,
      date: iso(now), mode: s.mode || 'custom', rounds: s.draft && s.draft.rounds,
      baseDurationSeconds: nonnegative(s.elapsedMs) / 1000,
      durationSource: 'legacy-active-estimate', partial: true,
      done: (Array.isArray(s.done) ? s.done : []).map(x => normalizedDone(x, catalogMap(catalog), true, s.weight)),
      notes: 'Gemt fra et igangværende pas i den tidligere appversion. Tiden er et tidligere registreret estimat.'
    }, catalog);
  }

  return Object.freeze({
    VERSION, STORAGE_KEY, DEFAULT_MAX_GAP_MS, buildPlan, buildCustomPlan, catalogMap, weightValue, validateSession, validateStateShape,
    normalizeRecord, migrateState, normalizeExtra, totalSeconds, hasUnknownExtraTime,
    upsertExtra, removeExtra, saveHistoryRecord, correctTotalSeconds,
    createSession, currentStep, remainingSeconds, remainingProgramSeconds,
    advance, pause, resume, skipStep, completeStep, extendStep, finish, toRecord, legacyWorkoutRecord
  });
});
