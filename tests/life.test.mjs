import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const code=readFileSync(new URL('../src/lib/life.ts',import.meta.url),'utf8');
const core={};
const compiled=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
new Function('require','exports',compiled.outputText)(createRequire(import.meta.url),core);
const {shift,combine,average,progress,relationship}=core;
const start='2026-12-01', dates=Array.from({length:30},(_,i)=>shift(start,i));
const sources={sessions:[],tasks:[],meals:[],events:[]};
const make=(book={},overrides={})=>combine(book,dates,{...sources,...overrides},'America/Toronto');

test('manual totals replace sessions, zero is intentional, clearing restores live data',()=>{
  const sessions=[{session_day:start,duration_minutes:99,session_details:{duration_seconds:1200,distance_km:3}},
    {session_day:start,duration_minutes:40},{session_day:dates[1],duration_minutes:15}];
  const day=make({[start]:{minutes:'75'},[dates[1]]:{minutes:'0'}},{sessions});
  assert.equal(day[0].minutes,75);
  assert.equal(day[0].workouts,2);
  assert.equal(day[0].trainingMinutes,60);
  assert.equal(day[1].minutes,0);
  assert.equal(make({},{sessions})[0].minutes,60);
  assert.equal(make()[0].minutes,undefined);
  assert.equal(average(day,'minutes').value,37.5);
});
test('timestamp grouping, calendar plans and meal sources stay independent',()=>{
  const stamp='2026-12-02T03:00:00Z';
  const [day,next]=make({},{
    meals:[{logged_at:stamp,protein:24,calories:400},{logged_at:stamp,protein:6,calories:null}],
    tasks:[{target_date:start,status:'completed'},{target_date:start,status:'cancelled'}],
    events:[{start_date:stamp,status:'scheduled'}]
  });
  assert.equal(day.meals,2);assert.equal(day.protein,30);assert.equal(day.calories,400);
  assert.equal(day.done,1);assert.equal(day.tasks,1);assert.equal(day.scheduled,1);
  assert.equal(day.minutes,undefined);assert.equal(day.workouts,undefined);assert.equal(next.protein,undefined);
});
test('goal windows include both dates and exclude earlier and later logs',()=>{
  const days=make(Object.fromEntries(dates.map((date,i)=>[date,{minutes:'10',weight:String(190-i)}])));
  const g={start:dates[1],due:dates[3],target:20,kind:'minutes'};
  assert.equal(progress(g,days).value,30);
  assert.equal(progress({...g,kind:'weight',target:185},days).percent,50);
  assert.equal(progress({...g,kind:'weight',target:185},make()).value,null);
  assert.equal(progress({...g,kind:'logged'},days).value,3);
  assert.equal(progress({...g,kind:'milestone',completed:true},days).percent,100);
});
test('correlation requires 14 observed pairs, handles negatives, zeros, flat data',()=>{
  const days=dates.map((date,i)=>({date,minutes:i,energy:10-i/3}));
  assert.equal(relationship(days.slice(0,13),'minutes','energy',0).r,null);
  assert.ok(relationship(days,'minutes','energy',0).r<-.99);
  assert.equal(relationship(days.map(d=>({...d,energy:2})),'minutes','energy',0).r,null);
  assert.equal(relationship(days,'minutes','energy',0).pairs.length,30);
});
test('lag means the next calendar day even with a gap',()=>{
  const days=dates.map((date,i)=>({date,minutes:i,sleep:i-1})).filter((_,i)=>i!==10);
  const result=relationship(days,'minutes','sleep',1);
  assert.equal(result.pairs.length,27);assert.equal(result.r,1);
  assert.ok(!result.pairs.some(p=>p.date===dates[9]));
});
test('a single influential observation triggers the stability warning',()=>{
  const days=dates.map((date,i)=>({date,steps:i===29?50000:2000,energy:i===29?10:i%3}));
  assert.equal(relationship(days,'steps','energy',0).unstable,true);
});
