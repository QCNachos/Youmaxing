import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {protectExisting} from '../scripts/home/backup.mjs';

function setup(t,fault){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'ym-test-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  fs.mkdirSync(path.join(home,'docker'));
  for(const name of ['docker/home.json','docker/.env','app.json'])fs.writeFileSync(path.join(home,name),'sample');
  const volume='youmaxing-home_home-data';
  function run(cmd,args,options){
    assert.equal(cmd,'docker');
    if(args[0]==='volume')return fault==='missing'?'':volume;
    if(args[0]==='inspect')return fault==='wrong'?'wrong':volume;
    if(args.includes('up'))return '';
    if(args.includes('ps'))return 'id';
    if(args.includes('pg_dump')){
      fs.writeSync(options.stdio[1],Buffer.from([0,1,255]));
      if(fault==='disk')throw Error('No space');
      return;
    }
    assert.ok(args.includes('pg_restore'));
    assert.deepEqual(fs.readFileSync(options.stdio[0]),Buffer.from([0,1,255]));
    if(args.includes('--list'))return fault==='incomplete'?'':' TABLE DATA auth users owner\n TABLE DATA public journals owner\n TABLE DATA public training_logs owner';
    assert.ok(args.includes('--file=/dev/null'));
    if(fault==='corrupt')throw Error('archive failed');
  }
  const sql=q=>q.includes('auth.users')&&fault==='empty'?'f':'t';
  const root=path.join(home,'backups');
  return {home,run,sql,dirs:()=>fs.existsSync(root)?fs.readdirSync(root).map(d=>path.join(root,d)):[]};
}
for(const fault of ['missing','wrong','disk','incomplete','corrupt','empty']){
  test('stop on '+fault+' without publishing an invalid backup',t=>{
    const ctx=setup(t,fault);
    assert.throws(()=>protectExisting(ctx),/missing|Unexpected|No space|Incomplete|archive failed/);
    for(const dir of ctx.dirs())assert.ok(!fs.existsSync(path.join(dir,'database.dump')));
  });
}
test('each restart creates a separate restricted backup',t=>{
  const ctx=setup(t);
  for(let i=0;i<2;i++)assert.equal(protectExisting(ctx),true);
  assert.equal(ctx.dirs().length,2);
  for(const dir of ctx.dirs()){
    for(const name of ['.env','home.json','database.dump'])assert.equal(fs.statSync(path.join(dir,name)).mode&0o777,0o600);
  }
});
test('upgrade refuses to bootstrap even without an app config',t=>{
  const ctx=setup(t,'missing');
  fs.unlinkSync(path.join(ctx.home,'app.json'));
  assert.throws(()=>protectExisting({...ctx,required:true}),/missing/);
  assert.equal(protectExisting(ctx),false);
});
