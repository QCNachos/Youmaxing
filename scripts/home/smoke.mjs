// CI only. Exercise the same-origin proxy and the Next journal handlers.
import { createServerClient } from '@supabase/ssr';
import { readFileSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

assert.equal(process.env.GITHUB_ACTIONS,'true');
const dir=join(homedir(),'.youmaxing-home');
const file=join(dir,'ci-login.json');
const login=JSON.parse(readFileSync(file,'utf8'));
unlinkSync(file);
const config=JSON.parse(readFileSync(join(dir,'app.json'),'utf8'));
const origin=config.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(origin,'http://localhost:3321');
const server=spawn('node_modules/.bin/next',['dev','-H','127.0.0.1','-p','3321'],{
  env:{...process.env,...config,NEXT_TELEMETRY_DISABLED:'1'},stdio:'inherit',detached:true
});
async function session(){
  const jar=new Map();
  const client=createServerClient(origin,config.NEXT_PUBLIC_SUPABASE_ANON_KEY,{
    cookies:{
      getAll:()=>Array.from(jar,([name,value])=>({name,value})),
      setAll:items=>items.forEach(({name,value})=>jar.set(name,value))
    }
  });
  const {error}=await client.auth.signInWithPassword(login);
  if(error)throw Error('Local sign-in failed: '+error.status);
  return {cookie:Array.from(jar,([name,value])=>name+'='+value).join('; ')};
}
try{
  for(let i=0;i<60;i++){
    const ready=await fetch(origin+'/journal.html').catch(()=>null);
    if(ready?.ok)break;
    await delay(1000);
  }
  const endpoint=origin+'/api/journal';
  assert.equal((await fetch(endpoint)).status,401);
  const first=await session();
  assert.equal((await fetch(origin+'/dashboard',{headers:first,redirect:'manual'})).status,200);
  const entry=await (await fetch(endpoint,{headers:first})).json();
  assert.deepEqual(entry.book,{sample:'test'},'Existing journal must survive the upgrade');
  const payload={...entry,book:{'2026-01-02':{note:'Synthetic check'}}};
  const put=()=>fetch(endpoint,{method:'PUT',headers:{...first,'content-type':'application/json'},body:JSON.stringify(payload)});
  assert.equal((await put()).status,200);
  const second=await session();
  const read=await (await fetch(endpoint,{headers:second})).json();
  assert.deepEqual(read.book,payload.book);
  assert.equal((await put()).status,409);
  const summary=await (await fetch(endpoint+'?overview=2026-01-02',{headers:second})).json();
  assert.equal(summary.logged[0],true);
  assert.equal(summary.logged[1],false);
  assert.ok(!JSON.stringify(summary).includes('Synthetic check'));
  assert.equal((await fetch(endpoint+'?overview=2026-02-30',{headers:first})).status,400);
  const training=origin+'/api/training/logs';
  const sessionData={title:'Test session',type:'cardio',workout_date:'2026-01-02',duration_seconds:1845,distance_km:5};
  const added=await fetch(training,{method:'POST',headers:{...first,'content-type':'application/json'},body:JSON.stringify(sessionData)});
  assert.equal(added.status,200);
  const trainingDay=await (await fetch(training+'?startDate=2026-01-02&endDate=2026-01-02',{headers:second})).json();
  assert.equal(trainingDay.logs[0].duration_seconds,1845);
  assert.equal(trainingDay.logs[0].distance_km,5);
  const otherDay=await (await fetch(training+'?startDate=2026-01-03&endDate=2026-01-03',{headers:second})).json();
  assert.equal(otherDay.logs.length,0);
  const review=origin+'/api/review?day=2026-01-02&zone=America%2FToronto';
  assert.equal((await fetch(review)).status,401);
  const getReport=async()=>{
    const response=await fetch(review,{headers:second});
    assert.equal(response.status,200);
    return response.json();
  };
  const report=await getReport();
  assert.equal(report.days.at(-1).minutes,31);
  const goal={name:'Movement',kind:'minutes',target:100,start:'2026-01-01',due:'2026-02-01',completed:false};
  const saveGoal=()=>fetch(review,{method:'PUT',headers:{...first,'content-type':'application/json'},
    body:JSON.stringify({revision:report.revision,userId:report.userId,goals:[goal]})});
  assert.equal((await saveGoal()).status,200);
  assert.equal((await saveGoal()).status,409);
  assert.equal((await getReport()).results[0].value,31);
  const updated=await (await fetch(endpoint,{headers:second})).json();
  assert.deepEqual(updated.book.longGoals,[goal]);
  assert.deepEqual(updated.book['2026-01-02'],payload.book['2026-01-02']);
  console.log('Full dashboard, two account sessions and stale write protection passed');
}finally{
  process.kill(-server.pid,'SIGTERM');
}
