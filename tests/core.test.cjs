'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

const catalog = [
  {id:'squat',name:'Goblet squat',category:'kettlebell',mode:'reps',default:10},
  {id:'row',name:'Kettlebell row',category:'kettlebell',mode:'reps',default:10,perSide:true},
  {id:'deadlift',name:'Kettlebell deadlift',category:'kettlebell',mode:'reps',default:12},
  {id:'swing',name:'Kettlebell swings',category:'kettlebell',mode:'reps',default:12},
  {id:'pushup',name:'Armbøjninger',mode:'reps',default:8},
  {id:'deadbug',name:'Dead bug',mode:'reps',default:8,perSide:true},
  {id:'climber',name:'Mountain climbers',mode:'seconds',default:30},
  {id:'reversecrunch',name:'Reverse crunch',mode:'reps',default:10},
  {id:'hammercurl',name:'Hammer curl',mode:'reps',default:10,perSide:true}
];

function progress(session, milliseconds, increment=1000) {
  let time = session.updatedAt;
  const end = time + milliseconds;
  while (time < end) { time = Math.min(end,time+increment); session=Core.advance(session,time); }
  return session;
}

test('all fixed plans have exact declared totals and separate equal row sides', () => {
  for (const minutes of [10,15,20]) {
    const plan=Core.buildPlan(minutes);
    assert.equal(plan.steps.reduce((sum,s)=>sum+s.durationSeconds,0),minutes*60);
    assert.equal(plan.plannedSeconds,minutes*60);
    assert.equal(plan.exact,true);
    assert.equal(plan.steps.filter(s=>s.phase==='exercise').length,plan.rounds*6);
    assert.equal(plan.steps.filter(s=>s.phase==='rest').length,plan.rounds*6);
    for (let round=1;round<=plan.rounds;round++) {
      const rows=plan.steps.filter(s=>s.exerciseId==='row'&&s.round===round);
      assert.deepEqual(rows.map(s=>s.side),['right','left']);
      assert.equal(rows[0].durationSeconds,rows[1].durationSeconds);
      assert.notEqual(rows[0].id,rows[1].id);
    }
  }
  assert.throws(()=>Core.buildPlan(30));
});

test('core and hinge alternatives retain exact timing and do not mutate a previous plan',()=>{
  const normal=Core.buildPlan(15);
  const variant=Core.buildPlan('15',{coreExercise:'reversecrunch',hingeExercise:'swing'});
  assert.equal(variant.steps.reduce((sum,s)=>sum+s.durationSeconds,0),900);
  assert.equal(variant.stations[3].exerciseId,'swing');
  assert.equal(variant.stations[5].exerciseId,'reversecrunch');
  assert.equal(normal.stations[3].exerciseId,'deadlift');
});

test('a complete timed workout logs seconds, not invented repetitions',()=>{
  for(const minutes of [10,15,20]) {
    let s=Core.createSession(Core.buildPlan(minutes),0,{id:'time-'+minutes,catalog,weights:{squat:12,row:8}});
    s=progress(s,minutes*60000);
    assert.equal(s.status,'finished');
    assert.equal(s.elapsedMs,minutes*60000);
    assert.equal(s.finishedAt,minutes*60000);
    assert.equal(s.done.length,minutes===20?18:12);
    assert.ok(s.done.every(x=>x.unit==='seconds'&&x.reps===null&&!x.skipped));
    assert.equal(s.done[0].weightKg,12);
    assert.equal(s.done.find(x=>x.exerciseId==='row').weightKg,8);
    assert.equal(Core.totalSeconds(Core.toRecord(s)),minutes*60);
  }
});

test('manual pause excludes time and resume does not catch it up',()=>{
  let s=Core.createSession(Core.buildPlan(10),0,{id:'pause'});
  s=progress(s,5000);
  s=Core.pause(s,5000);
  s=Core.advance(s,65000);
  assert.equal(s.elapsedMs,5000);
  assert.equal(s.status,'paused');
  s=Core.resume(s,65000);
  s=Core.advance(s,70000);
  assert.equal(s.elapsedMs,10000);
  assert.equal(s.stepElapsedMs,10000);
});

test('long background gaps freeze progress and require explicit recovery',()=>{
  let s=Core.createSession(Core.buildPlan(10),0,{id:'gap'});
  s=progress(s,125000);
  const before=JSON.parse(JSON.stringify(s));
  s=Core.advance(s,200000);
  assert.equal(s.status,'recovery');
  assert.equal(s.paused,true);
  assert.equal(s.recoveryGapMs,75000);
  assert.equal(s.elapsedMs,before.elapsedMs);
  assert.equal(s.stepElapsedMs,before.stepElapsedMs);
  assert.equal(s.done.length,0);
  s=Core.advance(s,300000);
  assert.equal(s.elapsedMs,before.elapsedMs);
  s=Core.resume(s,300000);
  s=Core.advance(s,301000);
  assert.equal(s.elapsedMs,before.elapsedMs+1000);
});

test('finish freezes time while notes and extras are entered',()=>{
  let s=Core.createSession(Core.buildPlan(10),0,{id:'freeze'});
  s=progress(s,130000);
  s=Core.finish(s,130000,{partial:true});
  const record=Core.toRecord(s,{notes:'Første note'});
  const later=Core.advance(s,130000+3600000);
  assert.deepEqual(later,s);
  assert.equal(Core.toRecord(later,{notes:'Ny note'}).baseDurationSeconds,130);
  assert.equal(record.done[0].actual,10);
  assert.equal(record.done[0].partial,true);
  assert.equal(record.partial,true);
});

test('ten minutes plus five minutes plus two described exercises is one fifteen-minute session',()=>{
  const original=Core.normalizeRecord({id:'extra',schemaVersion:2,baseDurationSeconds:600,done:[],extras:[]});
  const extra={id:'extra-1',durationSeconds:300,exercises:[{exerciseId:'reversecrunch',sets:2,reps:10},{exerciseId:'hammercurl',sets:2,reps:10}]};
  let r=Core.upsertExtra(original,extra);
  assert.equal(Core.totalSeconds(r),900);
  assert.equal(r.minutes,15);
  r=Core.upsertExtra(r,extra);
  assert.equal(r.extras.length,1);
  assert.equal(Core.totalSeconds(r),900);
  r=Core.upsertExtra(r,{...extra,durationSeconds:420});
  assert.equal(Core.totalSeconds(r),1020);
  assert.equal(r.extras.length,1);
  let history=Core.saveHistoryRecord([],r);
  history=Core.saveHistoryRecord(history,r);
  assert.equal(history.length,1);
  assert.equal(Core.totalSeconds(history[0]),1020);
  assert.equal(original.extras.length,0);
  assert.equal(Core.totalSeconds(Core.removeExtra(r,'extra-1')),600);
});

test('unknown extra duration stays unknown, validates bad numbers, allows minutes only',()=>{
  let r=Core.normalizeRecord({id:'unknown',schemaVersion:2,baseDurationSeconds:600,done:[]});
  r=Core.upsertExtra(r,{id:'unknown-extra',durationSeconds:null,exercises:[{exerciseName:'En egen øvelse'}]});
  assert.equal(Core.totalSeconds(r),600);
  assert.equal(Core.hasUnknownExtraTime(r),true);
  assert.equal(r.extras[0].durationSeconds,null);
  r=Core.upsertExtra(r,{id:'minutes-only',durationSeconds:120,exercises:[]});
  assert.equal(Core.totalSeconds(r),720);
  assert.throws(()=>Core.upsertExtra(r,{id:'bad',durationSeconds:-60}),RangeError);
  assert.throws(()=>Core.upsertExtra(r,{id:'bad',durationSeconds:Infinity}),RangeError);
  assert.throws(()=>Core.upsertExtra(r,{id:'bad',durationSeconds:'nonsense'}),RangeError);
  assert.throws(()=>Core.upsertExtra(r,{durationSeconds:1}));
});

test('correcting total duration differs from adding extra duration',()=>{
  const r=Core.upsertExtra(Core.normalizeRecord({id:'correct',minutes:10,done:[]}),{id:'e',durationSeconds:300});
  const corrected=Core.correctTotalSeconds(r,900);
  assert.equal(corrected.baseDurationSeconds,600);
  assert.equal(Core.totalSeconds(corrected),900);
  assert.equal(corrected.durationSource,'manual-correction');
  assert.throws(()=>Core.correctTotalSeconds(corrected,100));
});

test('migration preserves v1 histories, original units, presets, active workout and measurements',()=>{
  const original={
    settings:{weight:14,level:'øvet',sound:false},
    presets:{10:{rounds:1,ids:['squat']},30:{rounds:5,ids:['row'],targets:{row:13}}},
    history:[{id:'old',date:'2026-12-01T10:00:00Z',mode:'30',minutes:24,weight:14,done:[{id:'row',actual:10,goal:10,round:1},{id:'climber',actual:30,round:1}]}],
    measurements:[{date:'2026-12-01',waist:92.5}],
    workout:{id:'old-active',mode:'30',elapsedMs:45000,phase:'exercise',idx:1,steps:[{id:'squat',round:1}],done:[{id:'row',actual:8}],weight:14}
  };
  const before=JSON.parse(JSON.stringify(original));
  const changedCatalog=catalog.map(e=>e.id==='row'?{...e,mode:'seconds'}:e);
  const migrated=Core.migrateState(original,changedCatalog);
  assert.deepEqual(original,before);
  assert.equal(migrated.schemaVersion,2);
  assert.deepEqual(migrated.legacyPresets,original.presets);
  assert.deepEqual(migrated.measurements,original.measurements);
  assert.deepEqual(migrated.legacyWorkout,original.workout);
  assert.equal(migrated.workout,null);
  assert.equal(migrated.history[0].baseDurationSeconds,24*60);
  assert.equal(migrated.history[0].durationSource,'legacy-rounded-minutes');
  assert.equal(migrated.history[0].done[0].unit,'reps');
  assert.equal(migrated.history[0].done[0].actual,10);
  assert.equal(migrated.history[0].done[0].perSide,true);
  assert.equal(migrated.history[0].done[1].unit,'seconds');
  assert.equal(migrated.settings.weight,14);
  assert.equal(migrated.settings.weights.hammercurl,null);
  assert.equal(migrated.settings.sound,false);
  assert.deepEqual(Core.migrateState(migrated,changedCatalog),migrated);
  const salvaged=Core.legacyWorkoutRecord(migrated.legacyWorkout,catalog,1760000000000);
  assert.equal(salvaged.baseDurationSeconds,45);
  assert.equal(salvaged.done[0].actual,8);
  assert.equal(salvaged.done[0].unit,'reps');
  assert.equal(salvaged.partial,true);
});

test('v2 serialization and repeated migration cannot count extra time twice',()=>{
  const record=Core.upsertExtra(Core.normalizeRecord({id:'persist',schemaVersion:2,baseDurationSeconds:600,done:[]}),{id:'e',durationSeconds:300});
  let state={schemaVersion:2,settings:{weights:{squat:12.5},defaultMinutes:20},history:[record],measurements:[],customPresets:[{id:'custom',ids:['row']}]};
  for(let i=0;i<5;i++) state=Core.migrateState(JSON.parse(JSON.stringify(state)),catalog);
  assert.equal(Core.totalSeconds(state.history[0]),900);
  assert.equal(state.history[0].baseDurationSeconds,600);
  assert.equal(state.settings.weights.squat,12.5);
  assert.equal(state.settings.weights.hammercurl,null);
  assert.equal(state.settings.defaultMinutes,20);
  assert.equal(state.customPresets[0].id,'custom');
});

test('manual custom exercises never automatically complete based on their estimate',()=>{
  const plan=Core.buildCustomPlan({rounds:1,ids:['row','climber'],targets:{row:10,climber:30},warmup:0,exerciseRest:10,roundRest:30},catalog,{id:'mine',name:'Mit pas'});
  assert.equal(plan.exact,false);
  assert.equal(plan.steps[0].manual,true);
  assert.equal(plan.steps[0].perSide,true);
  let s=Core.createSession(plan,0,{id:'custom',catalog,weights:{row:8}});
  s=progress(s,120000);
  assert.equal(s.stepIndex,0);
  assert.equal(s.done.length,0);
  assert.equal(s.elapsedMs,120000);
  s=Core.completeStep(s,120000,{actual:8,unit:'reps',weightKg:6});
  assert.equal(s.done[0].actual,8);
  assert.equal(s.done[0].unit,'reps');
  assert.equal(s.done[0].perSide,true);
  assert.equal(s.done[0].weightKg,6);
  assert.equal(s.done[0].durationSeconds,120);
  s=progress(s,40000);
  assert.equal(s.status,'finished');
  assert.equal(s.done[1].actual,30);
  assert.equal(s.done[1].unit,'seconds');
  assert.equal(Core.totalSeconds(Core.toRecord(s)),160);
});

test('unfinished manual set does not fabricate completed repetitions',()=>{
  let s=Core.createSession(Core.buildCustomPlan({rounds:1,ids:['squat'],targets:{squat:10}},catalog),0,{id:'partial-reps',catalog});
  s=progress(s,12000);
  assert.throws(()=>Core.completeStep(s,12000,{}));
  const finished=Core.finish(s,12000);
  assert.equal(finished.done[0].actual,null);
  assert.equal(finished.done[0].unit,'reps');
  assert.equal(finished.done[0].durationSeconds,12);
  assert.equal(finished.done[0].partial,true);
});

test('skipping an exercise retains partial status and does not invent repetitions',()=>{
  let s=Core.createSession(Core.buildPlan(10),0,{id:'skip',catalog});
  s=progress(s,125000);
  s=Core.skipStep(s,125000);
  assert.equal(s.done[0].skipped,true);
  assert.equal(s.done[0].actual,0);
  assert.equal(s.done[0].durationSeconds,5);
  s=progress(s,600000-125000-15000);
  assert.equal(s.status,'finished');
  assert.equal(s.partial,true);
  assert.equal(s.elapsedMs,585000);
});

test('a boundary click cannot skip the next interval by accident',()=>{
  let s=Core.createSession(Core.buildPlan(10),0,{id:'boundary',catalog});
  s=progress(s,139000);
  s=Core.completeStep(s,140000,{});
  assert.equal(Core.currentStep(s).phase,'rest');
  assert.equal(Core.remainingSeconds(s),15);
  assert.equal(s.done.length,1);
});

test('extending preparation adds real training time without changing the chosen program',()=>{
  let s=Core.createSession(Core.buildPlan(10),0,{id:'extended',catalog});
  s=Core.extendStep(s,30,0);
  assert.equal(s.plan.minutes,10);
  assert.equal(s.plan.plannedSeconds,600);
  assert.equal(Core.remainingProgramSeconds(s),630);
  s=progress(s,630000);
  assert.equal(Core.totalSeconds(Core.toRecord(s)),630);
});

test('data helpers preserve input objects and stable missing IDs across reloads',()=>{
  const raw={history:[{date:'2026-12-01T10:00:00Z',minutes:5,done:[]}],settings:{},measurements:[]};
  const before=JSON.parse(JSON.stringify(raw));
  const state=Core.migrateState(raw,catalog);
  assert.deepEqual(raw,before);
  assert.equal(Core.migrateState(raw,catalog).history[0].id,state.history[0].id);
  assert.equal(Core.normalizeRecord({id:'date',done:[]}).date,null);
});

test('state validation accepts real v1 and v2 structure without mutating unknown fields',()=>{
  const legacy={settings:{weight:14},history:[{id:'v1',date:'2026-12-01T10:00:00Z',minutes:10,done:[{id:'row',actual:8}]}],measurements:[{date:'2026-12-01',waist:92.5}],presets:{30:{rounds:3,warmup:3,ids:['row'],targets:{row:10}}},workout:{id:'active',phase:'exercise',idx:0,steps:[{id:'row',round:1}],done:[],elapsedMs:1000,remainingMs:0,draft:{rounds:1,ids:['row']}}};
  const before=JSON.parse(JSON.stringify(legacy));
  assert.equal(Core.validateStateShape(legacy),legacy);
  assert.deepEqual(legacy,before);
  const current=Core.migrateState(legacy,catalog);
  current.workout=Core.createSession(Core.buildPlan(10),0,{id:'valid',catalog});
  current.extraUserPreference='retained';
  assert.equal(Core.validateStateShape(current),current);
  assert.equal(Core.validateSession(current.workout),current.workout);
  assert.equal(Core.migrateState(current,catalog).extraUserPreference,'retained');
});

test('malformed state arrays and measurement dates are rejected before migration/persistence',()=>{
  for (const raw of [
    {history:'broken'}, {history:[null]}, {history:[{id:'bad',done:{}}]},
    {settings:[]}, {settings:{weights:[]}}, {measurements:{}},
    {measurements:[{date:42,waist:90}]}, {measurements:[{date:'2026-02-31',waist:90}]},
    {measurements:[{date:'2026-12-01',waist:'NaN'}]}, {customPresets:{}},
    {customPresets:[{ids:'squat'}]}, {presets:{30:{ids:[{}]}}},
    {reviewRecord:{id:'bad',done:[],extras:'broken'}},
    {history:[{id:'bad',done:[],extras:[{durationSeconds:300,exercises:[{sets:'\" autofocus onfocus=alert(1)'}]}]}]}
  ]) assert.throws(()=>Core.validateStateShape(raw),/ugyldigt felt/);
  assert.equal(Core.validateStateShape({}).schemaVersion,undefined);
});

test('malformed active session cannot pass plan-only validation',()=>{
  const original=Core.createSession(Core.buildPlan(10),0,{id:'valid',catalog});
  const mutations=[
    s=>{s.done={};},s=>{s.done=[null];},s=>{s.stepIndex=-1;},s=>{s.stepIndex=0.5;},
    s=>{s.stepIndex=s.plan.steps.length;},s=>{s.stepIndex=NaN;},s=>{s.elapsedMs='100';},
    s=>{s.stepElapsedMs=Infinity;},s=>{s.stepElapsedMs=121000;},s=>{s.status='mystery';},
    s=>{s.plan.steps=[];},s=>{s.plan.steps[0].durationSeconds=0;},
    s=>{s.plan.steps[0].phase='mystery';},s=>{s.plan.steps[1].exerciseId=null;},
    s=>{s.paused='true';}
  ];
  for(const mutate of mutations){const session=JSON.parse(JSON.stringify(original));mutate(session);assert.throws(()=>Core.validateSession(session),/ugyldigt felt/);}
  assert.equal(Core.validateSession(original).id,'valid');
});

test('validation accepts finished, partial, recovery, manual and split-interval sessions',()=>{
  let timed=Core.createSession(Core.buildPlan(10),0,{id:'finish-valid',catalog});
  timed=progress(timed,600000);
  assert.equal(Core.validateSession(timed).status,'finished');
  let partial=Core.createSession(Core.buildPlan(10),0,{id:'partial-valid',catalog});
  partial=Core.finish(progress(partial,130000),130000);
  assert.equal(Core.validateSession(partial).status,'finished');
  let manual=Core.createSession(Core.buildCustomPlan({rounds:1,ids:['row']},catalog),0,{id:'manual-valid',catalog});
  manual=progress(manual,200000);
  assert.equal(Core.validateSession(manual).stepElapsedMs,200000);
  const recovery=Core.advance(manual,300000);
  assert.equal(Core.validateSession(recovery).status,'recovery');
  let split=Core.createSession(Core.buildPlan(10),0,{id:'split-valid',catalog});
  split=progress(split,125000);
  split.plan.steps[split.stepIndex].durationSeconds-=5;
  split.stepElapsedMs=0;
  split.done.push({stepId:'old-squat-segment',exerciseId:'squat',unit:'seconds',actual:5,durationSeconds:5,partial:true});
  assert.equal(Core.validateSession(split).elapsedMs,125000);
  split=progress(split,475000);
  assert.equal(split.status,'finished');
  assert.equal(split.elapsedMs,600000);
  assert.equal(Core.validateSession(split).done[0].actual,5);
  const record=Core.toRecord(timed);
  assert.equal(Core.validateStateShape({schemaVersion:2,history:[record],reviewRecord:record,workout:timed}).reviewRecord.id,record.id);
});
