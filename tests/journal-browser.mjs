import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const html = readFileSync('public/journal.html','utf8');
const dir = mkdtempSync(join(tmpdir(),'daybook-'));
try {
  for (const width of [320, 360, 390, 1280]) {
    const path = join(dir,'test.html');
    const probe = `<script>
      (async()=>{
        const frame=document.querySelector('iframe');
        const doc=frame.contentDocument;
        doc.open();doc.write(${JSON.stringify(html).replaceAll('<','\\u003c')});doc.close();
        const el=id=>doc.getElementById(id);
        const ok=(test,msg)=>{if(!test)throw Error(msg)};
        ok(!el('body').hidden,'initialization');
        ok(doc.documentElement.scrollWidth<=frame.clientWidth,'overflow');
        el('keyboard').click();
        ok(doc.activeElement===el('note'),'keyboard focus');
        ok(el('speech').textContent.includes('microphone'),'keyboard hint');
        el('note').value='2.5 litres water. 8,200 steps. Tomorrow: read.';
        el('extract').click();
        ok(el('steps').value==='8200','steps');
        el('save').click();
        await Promise.resolve();
        ok(el('status').textContent.includes('Saved'),'save');
        el('next').click();
        ok(el('carry').textContent==='read','priorities');
        document.title='passed';
      })().catch(e=>document.title='failed '+e.message)
    </script>`;
    writeFileSync(path,'<!doctype html><iframe width="'+width+'" height="820"></iframe>'+probe);
    const result = execFileSync(process.env.CHROME_BIN || 'google-chrome',[
      '--headless','--disable-gpu','--disable-dev-shm-usage','--no-sandbox',
      '--user-data-dir='+join(dir,String(width)), '--dump-dom', pathToFileURL(path).href
    ],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']});
    assert.equal(result.match(/<title>(.*?)<\/title>/)?.[1],'passed');
    console.log('Daybook passed at '+width+'px');
  }
} finally {
  rmSync(dir,{recursive:true,force:true});
}
