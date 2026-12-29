import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const html = readFileSync(new URL('../public/journal.html', import.meta.url),'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

async function open(storage = new Map(), hosted=false) {
  const elements = {};
  class Element {
    value = '';
    children = [];
    dataset = {};
    set id(name) { elements[name]=this }
    append(node) { this.children.push(node) }
    replaceChildren() { this.children=[] }
    reportValidity() { return true }
    querySelectorAll() { return this.children.flatMap(node=>node.children) }
  }
  for(const [,id] of html.matchAll(/ id="(\w+)"/g)) elements[id]=new Element();
  await runInNewContext(script,{
    document:{getElementById:id=>elements[id],createElement:()=>new Element()},
    location:{protocol:hosted?'https:':'file:'},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    fetch:async (_,options)=>options.method==='PUT'?{status:409}:{ok:true,json:async()=>({book:{},revision:1,user_id:'user'})},
    window:{SpeechRecognition:class {
      start(){
        this.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:'500 ml water'}}]});
        this.onend();
      }
    }}
  });
  return elements;
}

test('capture, persist, carry priorities and preserve corrections',async()=>{
  const storage=new Map();
  const ui=await open(storage);
  ui.note.value='2.5 L water, 8,200 steps, 45 min hockey. Work: done. Tomorrow: call. Mood 8/10';
  ui.mood.value='6';
  ui.extract.onclick();
  assert.equal(ui.steps.value,'8200');
  assert.equal(ui.mood.value,'6');
  assert.equal(ui.minutes.value,'45');
  assert.equal(ui.areas.querySelectorAll()[0].value,'done');
  assert.ok(await ui.save.onclick());
  const fresh=await open(storage);
  assert.equal(fresh.water.value,'2.5');
  await fresh.next.onclick();
  assert.equal(fresh.carry.textContent,'call');
  fresh.note.value='2,5 litres 9 200 pas. Demain: test. Énergie 7';
  fresh.extract.onclick();
  assert.equal(fresh.energy.value,'7');
  assert.equal(fresh.steps.value,'9200');
  assert.equal(fresh.tomorrow.value,'test');
  assert.ok(await fresh.save.onclick());
  assert.equal(fresh.count.textContent,'2 of 7 days logged');
  assert.equal(await ui.save.onclick(),false);
});

test('mock recognition and remote conflict preserve draft',async()=>{
  const ui=await open(new Map(),true);
  ui.mic.onclick();
  assert.equal(ui.water.value,'0.5');
  assert.equal(await ui.save.onclick(),false);
  assert.match(ui.status.textContent,/Changed elsewhere/);
  assert.equal(ui.note.value,'500 ml water');
});
