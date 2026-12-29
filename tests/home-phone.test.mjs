import test from 'node:test';
import assert from 'node:assert/strict';
import { phoneStatus } from '../scripts/home/phone.mjs';

const absent=()=>({error:{code:'ENOENT'}});
const reply=(state,name)=>({status:0,stdout:JSON.stringify({BackendState:state,Self:{DNSName:name}})});
test('missing, signed out and disconnected are distinct',()=>{
  assert.match(phoneStatus(absent).reason,/not found/);
  assert.match(phoneStatus(()=>reply('NeedsLogin')).reason,/Sign in/);
  assert.match(phoneStatus(()=>reply('Stopped')).reason,/not connected/);
});
test('use CLI mode and recover through PATH if the app produces no JSON',()=>{
  const phone=phoneStatus((command,args,opts)=>{
    assert.equal(opts.env.TAILSCALE_BE_CLI,'1');
    assert.deepEqual(args,['status','--json']);
    return command==='tailscale'?reply('Running','Mac.Example.ts.net.'):{status:0,stdout:''};
  });
  assert.equal(phone.site,'https://mac.example.ts.net:8443');
});
test('reject missing or unexpected private hostnames and keep diagnostics private',()=>{
  for(const name of ['', 'mac.example.com','mac.example.ts.net/other']){
    assert.equal(phoneStatus(()=>reply('Running',name)).site,undefined);
  }
  const failed=phoneStatus(()=>({status:1,stdout:'',stderr:'private details'}));
  assert.match(failed.reason,/exit 1/);
  assert.doesNotMatch(failed.reason,/private details/);
});
