import { checkedPatch } from './upgrade.mjs';
import { protectExisting } from './backup.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline/promises';

process.umask(0o077);
const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
const revision = 'f526656890a0f4dc2d9d42cc3bc07010ace9551c';
const home = path.join(os.homedir(), '.youmaxing-home');
const base = path.join(home, 'docker');
const test = process.argv.includes('--test');
if (test && process.env.GITHUB_ACTIONS !== 'true') throw Error('Test mode is restricted to CI');
const api = 'http://127.0.0.1:58421';
const site = process.env.YOUMAXING_SITE || 'http://localhost:3321';
if (site !== 'http://localhost:3321' && !/^https:\/\/[a-z0-9.-]+\.ts\.net:8443$/.test(site)) throw Error('Unexpected private site name');
fs.mkdirSync(home,{recursive:true,mode:0o700});
function run(cmd,args,options={}) {
  return execFileSync(cmd,args,{encoding:'utf8',cwd:base,stdio:['pipe','pipe','inherit'],...options});
}
function compose(...args) {
  return run('docker',['compose','-p','youmaxing-home','-f','home.json',...args],{stdio:'inherit'});
}
function sql(input) {
  return run('docker',['compose','-p','youmaxing-home','-f','home.json','exec','-T','db','psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{input}).trim();
}
if (process.argv.includes('--stop')) {
  compose('stop');
  process.exit(0);
}
const context=run('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{cwd:home}).trim();
if(!context.startsWith('unix://') || process.env.DOCKER_HOST) throw Error('Select a local Docker context and unset DOCKER_HOST first');
const existing=protectExisting({home,run,sql,required:process.argv.includes('--upgrade')});
if(!fs.existsSync(base)){
  const stage=fs.mkdtempSync(path.join(home,'setup-'));
  run('curl',['-fsSL','--retry','3','https://codeload.github.com/supabase/supabase/tar.gz/'+revision,'-o','source.tgz'],{cwd:stage});
  run('tar',['-xzpf','source.tgz','--strip-components=1','supabase-'+revision+'/docker'],{cwd:stage});
  const cwd=path.join(stage,'docker');
  fs.copyFileSync(path.join(cwd,'.env.example'),path.join(cwd,'.env'));
  run('sh',['utils/generate-keys.sh','--update-env'],{cwd,stdio:'ignore'});
  fs.chmodSync(path.join(cwd,'.env'),0o600);
  fs.renameSync(cwd,base);
  fs.rmSync(stage,{recursive:true});
}
const envFile=path.join(base,'.env');
let env=fs.readFileSync(envFile,'utf8');
for(const [key,value] of Object.entries({DISABLE_SIGNUP:'true',ENABLE_PHONE_SIGNUP:'false',ENABLE_ANONYMOUS_USERS:'false',SITE_URL:site,SUPABASE_PUBLIC_URL:site,API_EXTERNAL_URL:site+'/auth/v1'})){
  env=env.replace(new RegExp('^'+key+'=.*$','m'),key+'='+value);
}
fs.writeFileSync(envFile,env);
const settings=Object.fromEntries(env.split('\n').filter(l=>/^[A-Z_]+=/.test(l)).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const example=fs.readFileSync(path.join(base,'.env.example'),'utf8');
for(const key of ['JWT_SECRET','POSTGRES_PASSWORD','SERVICE_ROLE_KEY','ANON_KEY']){
  if(!settings[key]||example.includes(key+'='+settings[key]))throw Error('Private key initialization failed');
}
// Normalize the upstream stack and publish just the loopback API gateway.
const cfg=JSON.parse(run('docker',['compose','-f','docker-compose.yml','config','--format','json']));
const services={};
for(const name of ['db','auth','rest','realtime','api-gw']){
  const svc=cfg.services[name];
  delete svc.ports;
  delete svc.container_name;
  svc.restart='unless-stopped';
  services[name]=svc;
}
services['api-gw'].ports=['127.0.0.1:58421:8000'];
services.realtime.hostname='realtime-dev.supabase-realtime';
services.auth.environment.GOTRUE_DISABLE_SIGNUP='true';
services.auth.environment.GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED='false';
services.auth.environment.GOTRUE_EXTERNAL_PHONE_ENABLED='false';
services.auth.environment.GOTRUE_PASSWORD_MIN_LENGTH='12';
services.db.volumes=services.db.volumes.map(v=>v.target==='/var/lib/postgresql/data'?{type:'volume',source:'home-data',target:v.target}:v);
const manifest={services,volumes:{'home-data':{},'db-config':{}},networks:{default:{}}};
fs.writeFileSync(path.join(base,'home.json'),JSON.stringify(manifest,null,2).replaceAll('$','$$$$'),{mode:0o600});
compose('up','-d','--wait','--wait-timeout','240','db','auth','rest','api-gw');
const marker=sql("select to_regclass('youmaxing_private.bootstrap') is not null;");
if(existing && marker!=='t')throw Error('Original database unavailable after startup. Upgrade stopped.');
if(marker==='f'){
  const folder=path.join(root,'supabase','migrations');
  const files=fs.readdirSync(folder).filter(x=>x.endsWith('.sql')).sort();
  const migrations=files.flatMap(name=>{
    // The initial complete schema already contains the older recommendation engine.
    if(name==='20250102_recommendation_engine.sql')return [];
    let query=fs.readFileSync(path.join(folder,name),'utf8');
    if(name==='00013_fix_life_aspects.sql'){
      // Keep existing template references. Never run the historic destructive reset.
      query=query.slice(query.indexOf('INSERT INTO life_aspects')).trim().replace(/;\s*-- Note:[\s\S]*$/,' ON CONFLICT (id) DO UPDATE SET name=excluded.name, icon=excluded.icon, color=excluded.color, display_order=excluded.display_order;');
    }
    if(name==='00021_conversation_persistence.sql')query=query.slice(query.indexOf('ALTER TABLE conversations'));
    if(/^\s*(TRUNCATE\b|BEGIN;|COMMIT;|DROP TABLE\b)/im.test(query))throw Error('Review unsafe migration '+name);
    return ['\\echo '+name,query];
  });
  sql([`begin;
    select pg_advisory_xact_lock(810226);
    do $$ begin
      if exists(select 1 from auth.users) or exists(select 1 from pg_tables where schemaname='public')
      then raise exception 'Refusing to initialize a nonempty database'; end if;
    end $$;
    create schema youmaxing_private;
    create table youmaxing_private.bootstrap (installed_at timestamptz default now());`,
    ...migrations,
    `alter function public.initialize_user_points() set search_path = public, pg_temp;
    alter function public.handle_new_user_subscription() set search_path = public, pg_temp;
    revoke all on all tables in schema public from anon;
    grant usage on schema public to authenticated;
    grant select,insert,update,delete on all tables in schema public to authenticated;
    grant usage,select on all sequences in schema public to authenticated;
    revoke execute on all functions in schema public from public,anon;
    grant execute on all functions in schema public to authenticated;
    insert into youmaxing_private.bootstrap default values;
    notify pgrst, 'reload schema';
    commit;`].join('\n'));
} else {
  // Existing private installations skip the original bootstrap. Only apply the additive patch.
  const patch=fs.readFileSync(path.join(root,'supabase','migrations','20261230_training_session.sql'),'utf8');
  sql(checkedPatch(patch));
  console.log('Account IDs, journal entries and training records verified unchanged.');
}
compose('up','-d','realtime');
const anon=settings.ANON_KEY;
async function request(endpoint,body,token=anon,method='POST'){
  const response=await fetch(api+endpoint,{method,headers:{apikey:token===settings.SERVICE_ROLE_KEY?token:anon,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error(endpoint.split('?')[0]+' returned '+response.status);
  const text=await response.text();
  return text?JSON.parse(text):null;
}
const count=sql('select count(*) from auth.users;');
if(count==='0' && existing && fs.existsSync(path.join(home,'app.json')))throw Error('Existing login missing. Stopping.');
if(count==='0'){
  const email=test?'owner@example.invalid':await (async()=>{
    if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Run in an interactive terminal');
    const rl=createInterface({input:process.stdin,output:process.stdout});
    try{return (await rl.question('Private login email: ')).trim()}finally{rl.close()}
  })();
  if(!/^\S+@\S+\.\S+$/.test(email))throw Error('Invalid email');
  const password=randomBytes(18).toString('base64url');
  const user=await request('/auth/v1/admin/users',{email,password,email_confirm:true},settings.SERVICE_ROLE_KEY);
  if(!test)console.log('Save this password in your password manager now. It appears once only.\n'+password);
  const {access_token}=await request('/auth/v1/token?grant_type=password',{email,password});
  assert.ok(access_token);
  const prefs=await request('/rest/v1/user_preferences?select=user_id',undefined,access_token,'GET');
  assert.equal(prefs[0]?.user_id,user.id);
  if(test){
    fs.writeFileSync(path.join(home,'ci-login.json'),JSON.stringify({email,password}),{mode:0o600});
    const book={sample:'test'};
    await request('/rest/v1/journals',{user_id:user.id,book},access_token);
    const second=await request('/auth/v1/token?grant_type=password',{email,password});
    const rows=await request('/rest/v1/journals?select=book',undefined,second.access_token,'GET');
    assert.deepEqual(rows,[{book}]);
    const res=await fetch(api+'/rest/v1/journals',{headers:{apikey:anon}});
    assert.ok(!res.ok||(await res.json()).length===0);
    console.log('Two sessions, private journal and profile verified');
  }
}
const appEnv=path.join(home,'app.json');
fs.writeFileSync(appEnv,JSON.stringify({NEXT_PUBLIC_SUPABASE_URL:site,NEXT_PUBLIC_SUPABASE_ANON_KEY:anon,NEXT_PUBLIC_DEMO_MODE:'false',YOUMAXING_HOME:'1'}),{mode:0o600});
console.log('Private database ready');
