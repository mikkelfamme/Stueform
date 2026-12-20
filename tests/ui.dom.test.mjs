/* Functional UI tests with a DOM runtime. This does not test graphical layout,
   image rendering, native service workers, or a physical mobile browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { Window } = await import(process.env.STUEFORM_DOM_MODULE || 'happy-dom');

const parentDirectory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const APP = path.resolve(process.env.STUEFORM_APP_DIR || (fs.existsSync(path.join(parentDirectory,'app.js'))?parentDirectory:path.join(parentDirectory,'stueform-v1.3')));
const KEY = 'stueform-app-v1';
const results = [];
const legacy = {
  settings: { weight: 14, level: 'begynder', sound: false, vibrate: false, keepAwake: false },
  presets: {
    '10': { rounds: 1, exerciseRest: 20, roundRest: 45, warmup: 2, ids: ['squat','row'], targets: { squat: 10, row: 8 } },
    '30': { rounds: 3, exerciseRest: 35, roundRest: 70, warmup: 3, ids: ['squat','climber'], targets: { squat: 12, climber: 30 } }
  },
  history: [{ id: 'legacy-completed-ten', date: '2026-12-20T15:00:00.000Z', mode: '10', rounds: 1, minutes: 10,
    done: [{ id: 'squat', round: 1, goal: 10, actual: 10, skipped: false }, { id: 'climber', round: 1, goal: 30, actual: 30, skipped: false }],
    effort: 'normal', notes: 'Tidligere pas', weight: 14, partial: false }],
  measurements: [{ date: '2026-12-20', waist: 90 }], workout: null
};

function makeApp(seed) {
  const window = new Window({ url: 'http://localhost:8765/Stueform/', width: 390, height: 844,
    settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true } });
  let now = Date.parse('2026-12-21T10:00:00Z');
  const NativeDate = window.Date;
  window.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  };
  const intervals = new Map(); let nextTimer = 1;
  window.setInterval = (callback, delay = 1000) => { const id=nextTimer++; intervals.set(id,{callback,delay:Math.max(1,delay),next:now+Math.max(1,delay)}); return id; };
  window.clearInterval = id => intervals.delete(id);
  window.confirm = () => true;
  window.scrollTo = () => {};
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const errors = [];
  window.addEventListener('error', event => errors.push(String(event.error || event.message)));
  window.addEventListener('unhandledrejection', event => errors.push(String(event.reason)));
  if (seed) window.localStorage.setItem(KEY, JSON.stringify(seed));
  const rawHtml = fs.readFileSync(path.join(APP,'index.html'),'utf8');
  const scripts = [...rawHtml.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)].map(match=>match[1].split('?')[0]);
  const html = rawHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
  window.document.write(html);
  for (const file of scripts) window.eval(fs.readFileSync(path.join(APP,file),'utf8'));
  const $ = selector => {
    const element = window.document.querySelector(selector);
    assert.ok(element, `Missing selector: ${selector}\n${window.document.body.textContent.slice(0,1200)}`);
    return element;
  };
  return {
    window, errors, $, document: window.document,
    click(selector) { $(selector).click(); },
    set(selector,value) { const field=$(selector); field.value=String(value); field.dispatchEvent(new window.Event('input',{bubbles:true})); field.dispatchEvent(new window.Event('change',{bubbles:true})); },
    state() { return JSON.parse(window.localStorage.getItem(KEY)); },
    advance(milliseconds) {
      const end=now+milliseconds;
      while (true) {
        const due=[...intervals.entries()].filter(([,v])=>v.next<=end).sort((a,b)=>a[1].next-b[1].next)[0];
        if(!due)break;
        const [id,timer]=due; now=timer.next;timer.next+=timer.delay;
        if(intervals.has(id)) timer.callback();
      }
      now=end;
    },
    async dispose() { await window.happyDOM.abort(); window.close(); }
  };
}

function pass(name) { results.push({name,status:'passed'}); console.log('PASS',name); }
function record(app,id='legacy-completed-ten') { return app.state().history.find(x=>x.id===id); }
async function flush() { await new Promise(resolve=>setImmediate(resolve)); }

async function run() {
  const app=makeApp(legacy);
  assert.equal(app.window.STUEFORM_EXERCISES.length,14);
  assert.equal(new Set(app.window.STUEFORM_EXERCISES.map(e=>e.id)).size,14);
  app.click('[data-nav="build"]');
  app.set('[data-weight="squat"]','12');
  assert.equal(app.state().schemaVersion,2);
  assert.equal(record(app).done[0].unit,'reps');
  assert.equal(record(app).done[1].unit,'seconds');
  assert.ok(app.state().legacyPresets['30']);
  assert.equal(app.state().measurements[0].waist,90);
  pass('Legacy v1 data migrates without changing units, waist data or saved 30-minute program');
  assert.equal(app.state().settings.weights.squat,12);
  assert.equal(app.state().settings.weights.row,null);
  assert.equal(app.state().settings.weights.hammercurl,null);
  pass('Weight is stored per exercise, and new exercises do not inherit the legacy 14 kg');

  for (const minutes of ['10','15','20']) {
    app.click(`[data-action="select-mode"][data-mode="${minutes}"]`);
    const plan=app.window.StueFormCore.buildPlan(Number(minutes));
    assert.equal(plan.plannedSeconds,Number(minutes)*60);
  }
  pass('All three program buttons are present and selectable');

  app.click('[data-nav="library"]');
  assert.equal(app.document.querySelectorAll('[data-action="detail"]').length,14);
  for(const exercise of app.window.STUEFORM_EXERCISES) {
    assert.ok(exercise.image && exercise.guide,`${exercise.id} illustration paths`);
    assert.ok(exercise.instructions.length>=4,`${exercise.id} technique steps`);
  }
  pass('Library presents fourteen exercise cards with technique and illustration paths');

  app.click('[data-nav="history"]');
  app.click('[data-action="expand-history"][data-id="legacy-completed-ten"]');
  app.click('[data-action="add-extra"][data-record="legacy-completed-ten"]');
  app.set('#extra-minutes','5');
  app.set('#extra-add-exercise','reversecrunch');
  app.click('#extra-add-selected');
  app.set('#extra-add-exercise','hammercurl');
  app.click('#extra-add-selected');
  assert.equal(app.document.querySelectorAll('.extra-exercise-row').length,2);
  app.click('[data-action="save-extra"]');
  await flush();
  if(app.window.StueFormCore.totalSeconds(record(app))!==900) console.log('EXTRA DIAGNOSTIC',JSON.stringify({toast:app.document.querySelector('#toast')?.textContent,error:app.document.querySelector('#extra-error')?.textContent,fields:[...app.document.querySelectorAll('#extra-form input')].map(e=>({id:e.id,field:e.dataset.field,value:e.value,valid:e.checkValidity(),validation:e.validationMessage})),errors:app.errors}));
  assert.equal(app.state().history.length,1);
  assert.equal(app.window.StueFormCore.totalSeconds(record(app)),900);
  assert.equal(record(app).extras.length,1);
  assert.equal(record(app).extras[0].exercises.length,2);
  assert.equal(record(app).mode,'10');
  pass('Adding five minutes and two exercises creates one 15-minute session without double counting');

  const extraId=record(app).extras[0].id;
  app.click(`[data-action="edit-extra"][data-record="legacy-completed-ten"][data-extra="${extraId}"]`);
  app.set('#extra-minutes','7');
  app.click('[data-action="save-extra"]');
  await flush();
  assert.equal(app.window.StueFormCore.totalSeconds(record(app)),1020);
  assert.equal(record(app).extras.length,1);
  assert.equal(record(app).extras[0].id,extraId);
  pass('Editing five extra minutes to seven replaces the entry and produces 17 minutes');

  const saved=app.state();
  await app.dispose();
  const reloaded=makeApp(saved);
  assert.equal(reloaded.window.StueFormCore.totalSeconds(record(reloaded)),1020);
  assert.equal(reloaded.state().history.length,1);
  pass('Reload preserves the edited total and a single workout');
  assert.deepEqual(reloaded.errors,[]);
  await reloaded.dispose();

  const timer=makeApp();
  timer.click('[data-action="select-mode"][data-mode="10"]');
  timer.click('[data-action="start-timed"]');
  timer.advance(5000);
  timer.click('[data-action="toggle-pause"]');
  const pausedElapsed=timer.state().workout.elapsedMs;
  timer.advance(10000);
  timer.click('[data-action="toggle-pause"]');
  assert.equal(timer.state().workout.elapsedMs,pausedElapsed);
  timer.advance(595000);
  assert.ok(timer.document.querySelector('[data-action="save-workout"]'));
  timer.advance(30000);
  timer.click('[data-action="save-workout"]');
  const timedRecord=timer.state().history[0];
  assert.equal(timedRecord.baseDurationSeconds,600);
  assert.equal(timedRecord.partial,false);
  assert.equal(timer.state().history.length,1);
  pass('Ten-minute timer excludes manual pause and finish-form time');
  assert.deepEqual(timer.errors,[]);
  await timer.dispose();

  const failure=makeApp(saved);
  failure.click('[data-nav="history"]');
  failure.click('[data-action="expand-history"][data-id="legacy-completed-ten"]');
  failure.click('[data-action="add-extra"][data-record="legacy-completed-ten"]');
  failure.set('#extra-minutes','3');
  failure.set('#extra-note','Bevar denne indtastning ved lagringsfejl');
  const failingStorage=failure.window.localStorage;
  const nativeSetItem=failingStorage.setItem.bind(failingStorage);
  Object.defineProperty(failingStorage,'setItem',{configurable:true,value:function(key,value){if(key===KEY)throw new Error('Simulated quota failure');return nativeSetItem(key,value);}});
  try {
    failure.click('[data-action="save-extra"]');
    await flush();
    assert.equal(failure.$('#extra-minutes').value,'3');
    assert.equal(failure.$('#extra-note').value,'Bevar denne indtastning ved lagringsfejl');
    assert.equal(failure.$('#exercise-dialog').open,true);
    assert.match(failure.$('#storage-status').textContent,/ikke gemmes/);
    assert.equal(failure.window.StueFormCore.totalSeconds(record(failure)),1020);
    assert.equal(record(failure).extras.length,1);
  } finally { Object.defineProperty(failingStorage,'setItem',{configurable:true,value:nativeSetItem}); }
  failure.click('[data-action="save-extra"]');
  await flush();
  assert.equal(failure.window.StueFormCore.totalSeconds(record(failure)),1200);
  assert.equal(record(failure).extras.length,2);
  pass('Failed storage keeps entered extra minutes and notes open, and retry saves once');
  await failure.dispose();

  const unknown=makeApp(saved);
  unknown.click('[data-nav="history"]');
  unknown.click('[data-action="expand-history"][data-id="legacy-completed-ten"]');
  unknown.click('[data-action="add-extra"][data-record="legacy-completed-ten"]');
  unknown.set('#extra-minutes','-1');
  unknown.click('[data-action="save-extra"]');
  assert.equal(record(unknown).extras.length,1);
  assert.equal(unknown.$('#extra-minutes').checkValidity(),false);
  unknown.set('#extra-minutes','');
  unknown.set('#extra-add-exercise','climber');
  unknown.click('#extra-add-selected');
  unknown.click('[data-action="save-extra"]');
  await flush();
  assert.equal(unknown.window.StueFormCore.totalSeconds(record(unknown)),1020);
  assert.equal(record(unknown).extras.length,2);
  assert.equal(record(unknown).extras[1].durationSeconds,null);
  assert.match(unknown.document.body.textContent,/Tid med kendt varighed/);
  pass('Negative extra time is rejected; exercise-only extras preserve unknown time without inventing minutes');
  await unknown.dispose();

  const imported=makeApp(saved);
  imported.click('[data-nav="settings"]');
  const transfer=new imported.window.DataTransfer();
  transfer.items.add(new imported.window.File([JSON.stringify({app:'StueForm',version:1,data:legacy})],'old-backup.json',{type:'application/json'}));
  const input=imported.$('#import-file');input.files=transfer.files;
  input.dispatchEvent(new imported.window.Event('change',{bubbles:true}));
  await flush();await flush();
  assert.equal(imported.state().schemaVersion,2);
  assert.equal(imported.state().history.length,1);
  assert.equal(imported.window.StueFormCore.totalSeconds(record(imported)),600);
  assert.equal(record(imported).extras.length,0);
  assert.equal(imported.state().legacyPresets['30'].targets.squat,12);
  assert.equal(imported.state().measurements[0].waist,90);
  pass('Version1 JSON backup imports through the file-input UI with history, measurements and custom30 preset');
  await imported.dispose();

  const swapped=makeApp();
  swapped.click('[data-action="select-mode"][data-mode="10"]');
  swapped.click('[data-action="start-timed"]');
  swapped.advance(125000);
  swapped.click('[data-action="open-swap"]');
  swapped.click('[data-action="swap-to"][data-id="deadlift"]');
  assert.equal(swapped.window.StueFormCore.remainingSeconds(swapped.state().workout),15);
  assert.ok(swapped.state().workout.done.some(d=>d.exerciseId==='squat'&&d.actual===5));
  swapped.advance(475000);
  swapped.click('[data-action="save-workout"]');
  assert.equal(swapped.state().history[0].baseDurationSeconds,600);
  pass('Changing an exercise after five seconds retains elapsed work and does not lengthen the10-minute plan');
  await swapped.dispose();

  const manual=makeApp(legacy);
  manual.click('[data-nav="build"]');
  manual.click('[data-action="build-tab"][data-tab="custom"]');
  manual.set('#saved-preset','legacy:10');
  manual.click('[data-action="start-custom"]');
  manual.advance(120000);
  manual.set('#manual-actual','6');
  manual.click('[data-action="toggle-pause"]');
  manual.click('[data-action="toggle-pause"]');
  assert.equal(manual.$('#manual-actual').value,'6');
  manual.click('[data-action="complete-manual"]');
  assert.equal(manual.state().workout.done[0].actual,6);
  assert.equal(manual.state().workout.done[0].unit,'reps');
  pass('Legacy custom program remains runnable, with a typed repetition count preserved through pause');
  await manual.dispose();

  const decimals=makeApp(saved);
  decimals.click('[data-nav="history"]');
  decimals.click('[data-action="expand-history"][data-id="legacy-completed-ten"]');
  decimals.click('[data-action="add-extra"][data-record="legacy-completed-ten"]');
  decimals.set('#extra-minutes','5.25');
  decimals.click('[data-action="save-extra"]');
  const fractionalId=record(decimals).extras.at(-1).id;
  assert.equal(record(decimals).extras.at(-1).durationSeconds,315);
  decimals.click(`[data-action="edit-extra"][data-record="legacy-completed-ten"][data-extra="${fractionalId}"]`);
  assert.equal(decimals.$('#extra-minutes').value,'5.25');
  decimals.set('#extra-note','Kun noten ændres');
  decimals.click('[data-action="save-extra"]');
  assert.equal(record(decimals).extras.at(-1).durationSeconds,315);
  pass('Editing a note preserves a fractional5.25-minute duration without rounding to5.3');
  await decimals.dispose();

  const malformed=makeApp(saved);
  malformed.click('[data-nav="settings"]');
  const badTransfer=new malformed.window.DataTransfer();
  badTransfer.items.add(new malformed.window.File([JSON.stringify({app:'StueForm',version:2,data:{history:'broken',measurements:[],settings:{}}})],'malformed-backup.json',{type:'application/json'}));
  const badInput=malformed.$('#import-file');badInput.files=badTransfer.files;
  badInput.dispatchEvent(new malformed.window.Event('change',{bubbles:true}));
  await flush();await flush();
  assert.equal(malformed.state().history.length,1);
  assert.equal(malformed.window.StueFormCore.totalSeconds(record(malformed)),1020);
  assert.equal(record(malformed).extras.length,1);
  assert.match(malformed.$('#toast').textContent,/ugyldig|gyldig|format|historik|struktur|understøttet/i);
  pass('Malformed backup is rejected without replacing the existing workout and extras');
  await malformed.dispose();
}

try {
  await run();
  fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),'ui-dom-results.json'),JSON.stringify({environment:'happy-dom functional UI; no graphical rendering or service worker browser execution',results},null,2));
  console.log(JSON.stringify({passed:results.length,failed:0}));
} catch (error) {
  console.error(error.stack || error);
  fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),'ui-dom-results.json'),JSON.stringify({environment:'happy-dom functional UI',results,error:String(error.stack||error)},null,2));
  process.exitCode=1;
}
