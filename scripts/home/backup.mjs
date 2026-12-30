import fs from 'node:fs';
import path from 'node:path';

export function protectExisting({home,run,sql,required=false}){
  const base=path.join(home,'docker');
  const volume='youmaxing-home_home-data';
  const installed=fs.existsSync(path.join(home,'app.json'));
  const volumes=run('docker',['volume','ls','--format','{{.Name}}'],{cwd:home}).trim().split(/\r?\n/);
  const found=volumes.includes(volume);
  if(!installed&&!required&&!found)return false;
  if(!found||!fs.existsSync(path.join(base,'home.json'))||!fs.existsSync(path.join(base,'.env'))){
    throw Error('Existing Youmaxing volume or configuration missing. Check Docker Desktop and the original Mac account. No new database will be initialized.');
  }
  const compose=['compose','-p','youmaxing-home','-f','home.json'];
  run('docker',[...compose,'up','-d','--no-recreate','--no-deps','--wait','--wait-timeout','240','db']);
  const id=run('docker',[...compose,'ps','-q','db']).trim();
  const mounted=run('docker',['inspect','--format','{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',id]).trim();
  if(mounted!==volume)throw Error('Unexpected database volume. Upgrade stopped.');
  if(sql("select to_regclass('youmaxing_private.bootstrap') is not null;")!=='t' ||
    ((installed||required)&&sql('select exists(select 1 from auth.users);')!=='t')){
    throw Error('Existing database or login missing. Upgrade stopped.');
  }
  const root=path.join(home,'backups');
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const dir=fs.mkdtempSync(path.join(root,new Date().toISOString().replaceAll(':','-')+'-'));
  const temp=path.join(dir,'database.partial');
  const exec=[...compose,'exec','-T','db'];
  const fd=fs.openSync(temp,'wx',0o600);
  try{
    run('docker',[...exec,'pg_dump','-U','supabase_admin','-d','postgres','-Fc'],{stdio:['ignore',fd,'inherit']});
    fs.fsyncSync(fd);
  }finally{fs.closeSync(fd)}
  function check(args){
    const input=fs.openSync(temp,'r');
    try{
      return run('docker',[...exec,'pg_restore',...args],{stdio:[input,'pipe','inherit'],maxBuffer:16777216});
    }finally{fs.closeSync(input)}
  }
  const toc=check(['--list']);
  for(const table of ['auth users','public journals','public training_logs']){
    if(!toc.includes(' TABLE DATA '+table+' '))throw Error('Incomplete database backup. Upgrade stopped.');
  }
  // Read and decompress the archive without executing SQL against the live database.
  check(['--file=/dev/null','--exit-on-error']);
  for(const file of ['.env','home.json']){
    const dest=path.join(dir,file);
    fs.copyFileSync(path.join(base,file),dest);
    fs.chmodSync(dest,0o600);
  }
  fs.renameSync(temp,path.join(dir,'database.dump'));
  console.log('Database backup verified: '+dir);
  return true;
}
