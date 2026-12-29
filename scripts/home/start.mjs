import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root=fileURLToPath(new URL('../../',import.meta.url));
process.chdir(root);
const run=(command,args,env=process.env)=>execFileSync(command,args,{stdio:'inherit',env});
if(Number(process.versions.node.split('.')[0])<22)throw Error('Install Node 22 or 24 LTS');
if(process.argv.includes('--stop')){
  run(process.execPath,['scripts/home/database.mjs','--stop']);
  process.exit(0);
}
const phone=process.argv.includes('--phone');
const ts=existsSync('/Applications/Tailscale.app/Contents/MacOS/Tailscale')?'/Applications/Tailscale.app/Contents/MacOS/Tailscale':'tailscale';
let site='http://localhost:3321';
if(phone){
  const status=JSON.parse(execFileSync(ts,['status','--json'],{encoding:'utf8'}));
  if(!status.Self?.DNSName||status.BackendState!=='Running')throw Error('Connect Tailscale on your Mac first');
  site='https://'+status.Self.DNSName.replace(/\.$/,'')+':8443';
}
run(process.execPath,['scripts/home/database.mjs'],{...process.env,YOUMAXING_SITE:site});
const config=readFileSync(join(homedir(),'.youmaxing-home','app.json'),'utf8');
const env={...process.env,...JSON.parse(config),NEXT_TELEMETRY_DISABLED:'1'};
const stamp='.next/youmaxing-home';
const checksum=createHash('sha256').update(config).update(execFileSync('git',['rev-parse','HEAD'])).update(process.versions.node).digest('hex');
if(!existsSync(stamp)||!existsSync('node_modules/.bin/next')||readFileSync(stamp,'utf8')!==checksum){
  run('npm',['ci'],env);
  run('npm',['run','build'],env);
  writeFileSync(stamp,checksum);
}
if(phone)run(ts,['serve','--bg','--https=8443','http://127.0.0.1:3321']);
const app=spawn('node_modules/.bin/next',['start','-H','127.0.0.1','-p','3321'],{env,stdio:'inherit'});
app.on('exit',code=>{process.exitCode=code??0});
console.log('Full app: '+site+'/login\nAccount journal: '+site+'/journal.html');
