import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

import { cliEnv, phoneStatus } from './phone.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
process.chdir(root);
const run=(command,args,env=process.env)=>execFileSync(command,args,{stdio:'inherit',env});
function stop(message){
  console.error('Youmaxing: '+message);
  process.exit(1);
}

// npm installs the runtime in a private prefix, outside the app's npm ci tree.
if(Number(process.versions.node.split('.')[0])<22){
  const prefix=join(homedir(),'.youmaxing-home','runtime');
  const node=join(prefix,'node_modules','.bin','node');
  if(!existsSync(node)){
    mkdirSync(prefix,{recursive:true,mode:0o700});
    console.log('Preparing Node 24 for Youmaxing only. Your system Node is unchanged.');
    try{
      run('npm',['install','--prefix',prefix,'--no-save','--no-package-lock','--no-audit','--no-fund','node@24']);
    }catch{
      stop('Could not download Node 24 with npm. Check your connection or install Node 24 from https://nodejs.org/en/download');
    }
  }
  if(!existsSync(node)||!execFileSync(node,['--version'],{encoding:'utf8'}).startsWith('v24.')){
    stop('Private Node runtime unavailable. Install Node 24 from https://nodejs.org/en/download');
  }
  const child=spawnSync(node,process.argv.slice(1),{
    stdio:'inherit',env:{...process.env,PATH:dirname(node)+':'+process.env.PATH}
  });
  if(child.error)stop(child.error.message);
  process.exit(child.status??1);
}
if(process.platform==='darwin'){
  const tools=['/Applications/Docker.app/Contents/Resources/bin',join(homedir(),'.docker','bin')];
  process.env.PATH=[process.env.PATH,...tools].join(':');
}
if(process.argv.includes('--runtime-check')){
  const version=execFileSync('node',['--version'],{encoding:'utf8'}).trim();
  if(version!==process.version)stop('Child commands use a different Node version.');
  console.log('Youmaxing Node '+version+' is ready.');
  process.exit(0);
}
if(process.argv.includes('--phone-check')){
  const check=phoneStatus();
  if(check.reason)stop(check.reason);
  console.log('Tailscale is connected and has a private hostname.');
  process.exit(0);
}
if(process.argv.includes('--stop')){
  run(process.execPath,['scripts/home/database.mjs','--stop']);
  process.exit(0);
}
try{
  execFileSync('docker',['info'],{stdio:'ignore'});
  execFileSync('docker',['compose','version'],{stdio:'ignore'});
}catch{
  stop('Open Docker Desktop, wait until it says the engine is running, then retry. Download: https://www.docker.com/products/docker-desktop/');
}
const phone=process.argv.includes('--phone') ? phoneStatus() : {};
const site=phone.site || 'http://localhost:3321';
if(phone.reason){
  console.warn('Phone access unavailable: '+phone.reason);
  const configFile=join(homedir(),'.youmaxing-home','app.json');
  if(existsSync(configFile) && JSON.parse(readFileSync(configFile,'utf8')).NEXT_PUBLIC_SUPABASE_URL!==site){
    stop('Keeping your existing phone setup. Reconnect Tailscale or explicitly run without --phone for Mac only.');
  }
  console.warn('Continuing on your Mac at '+site+'/login. After connecting Tailscale, stop with Ctrl+C and restart with --phone.');
}
const upgrade=process.argv.includes('--upgrade');
const database=()=>run(process.execPath,['scripts/home/database.mjs',...(upgrade?['--upgrade']:[])],{...process.env,YOUMAXING_SITE:site});
const configFile=join(homedir(),'.youmaxing-home','app.json');
if(!upgrade)database();
if(!existsSync(configFile))stop('No original app configuration. Upgrade stopped.');
const config=readFileSync(configFile,'utf8');
if(upgrade&&JSON.parse(config).NEXT_PUBLIC_SUPABASE_URL!==site)stop('Use the original Mac/phone mode and hostname for this upgrade.');
const env={...process.env,...JSON.parse(config),NEXT_TELEMETRY_DISABLED:'1'};
const stamp='.next/youmaxing-home';
const checksum=createHash('sha256').update(config).update(execFileSync('git',['rev-parse','HEAD'])).update(process.versions.node).digest('hex');
if(upgrade||!existsSync(stamp)||!existsSync('node_modules/.bin/next')||readFileSync(stamp,'utf8')!==checksum){
  run('npm',['ci'],env);
  if(upgrade){
    run(process.execPath,['--test','tests/journal.test.mjs','tests/home-phone.test.mjs','tests/home-backup.test.mjs'],env);
    run('npm',['run','typecheck'],env);
    run('npm',['run','lint'],env);
  }
  run('npm',['run','build'],env);
  writeFileSync(stamp,checksum);
}
if(upgrade){
  console.log('App checks passed. Checking the original database and creating a backup.');
  database();
  if(readFileSync(configFile,'utf8')!==config)stop('Configuration changed. Restart to rebuild for the current configuration.');
}
if(phone.command){
  try{
    run(phone.command,['serve','--bg','--https=8443','http://127.0.0.1:3321'],cliEnv);
  }catch{
    stop('Tailscale Serve did not start. Follow any HTTPS instructions above and retry, or run without --phone for Mac only.');
  }
}
const app=spawn('node_modules/.bin/next',['start','-H','127.0.0.1','-p','3321'],{env,stdio:'inherit'});
app.on('exit',code=>{process.exitCode=code??0});
console.log('Full app: '+site+'/login\nAccount journal: '+site+'/journal.html');
