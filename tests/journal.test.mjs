import "./life.test.mjs";
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const html = readFileSync(new URL('../public/journal.html', import.meta.url),'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

async function open(storage = new Map(), hosted=false, model, Voice, search='',mockFetch) {
  const elements = {};
  class Element {
    value = '';
    children = [];
    dataset = {};
    set id(name) { elements[name]=this }
    append(node) { this.children.push(node) }
    replaceChildren() { this.children=[] }
    setAttribute() {}
    reportValidity() { return true }
    querySelectorAll() { return this.children.flatMap(node=>node.children) }
  }
  for(const [,id] of html.matchAll(/ id="(\w+)"/g)) elements[id]=new Element();
  await runInNewContext(script,{
    document:{getElementById:id=>elements[id],createElement:()=>new Element()},
    URLSearchParams,location:{search,protocol:hosted?'https:':'file:'},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    fetch:mockFetch||(async (_,options)=>options.method==='PUT'?{status:409}:{ok:true,json:async()=>({book:{},revision:1,user_id:'user'})}),
    window:{setTimeout,LanguageModel:model,SpeechRecognition:Voice||class {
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

test('goal score, habits and target snapshots persist by date',async()=>{
  const storage=new Map(),ui=await open(storage);
  ui.steps.value='8100';
  ui.custom.value='Read';
  ui.setGoals.onclick();
  assert.equal(ui.score.textContent,'20%');
  ui.habits.children[0].onclick();
  assert.equal(ui.score.textContent,'40%');
  assert.ok(await ui.save.onclick());
  await ui.next.onclick();
  assert.equal(ui.score.textContent,'0%');
  ui.goalsteps.value='9000';
  ui.setGoals.onclick();
  await ui.save.onclick();
  await ui.prev.onclick();
  assert.equal(ui.score.textContent,'40%');
  assert.equal(Number(ui.goalsteps.value),8000);
});

test('local AI previews validated suggestions and preserves manual corrections',async()=>{
  let closed=false;
  const ui=await open(new Map(),false,{
    availability:async()=>'available',
    create:async()=>({
      prompt:async()=>JSON.stringify({water:2.25,energy:12,mood:5,projects:[{index:0,text:'Draft completed'}]}),
      destroy:()=>{closed=true}
    })
  });
  ui.note.value='I finished the draft at work';
  ui.mood.value='7';
  await ui.ai.onclick();
  assert.equal(ui.water.value,'');
  ui.suggestions.children.at(-1).onclick();
  assert.equal(ui.water.value,'2.25');
  assert.equal(ui.energy.value,'');
  assert.equal(ui.mood.value,'7');
  assert.equal(ui.areas.querySelectorAll()[0].value,'Draft completed');
  assert.ok(closed);
});

test('interim speech survives early end, revisions replace words and retain the existing note',async()=>{
  const sessions=[];
  const ui=await open(new Map(),false,null,class {start(){sessions.push(this)}});
  ui.note.value='Morning.';
  ui.mic.onclick();
  const voice=sessions[0];
  assert.equal(voice.interimResults,true);
  for(const transcript of ['I ran','I ran outside']){
    voice.onresult({results:[{isFinal:false,0:{transcript}}]});
  }
  voice.onend();
  assert.equal(ui.note.value,'Morning. I ran outside');
  assert.equal(ui.note.readOnly,false);
  assert.equal(await ui.save.onclick(),true);
});
test('permission failure releases controls and explains keyboard fallback',async()=>{
  const ui=await open(new Map(),false,null,class {start(){this.onerror({error:'not-allowed'});this.onend()}});
  ui.mic.onclick();
  assert.match(ui.speech.textContent,/Allow microphone/);
  assert.equal(ui.save.disabled,false);
});
test('empty sessions retry only once and manual stop does not restart',async()=>{
  let starts=0;
  const ui=await open(new Map(),false,null,class {
    start(){if(++starts<=2)this.onend()}
    stop(){this.onend()}
  });
  ui.mic.onclick();
  await new Promise(resolve=>setTimeout(resolve,400));
  assert.equal(starts,2);
  assert.match(ui.speech.textContent,/No words/);
  ui.mic.onclick();ui.mic.onclick();
  assert.equal(ui.save.disabled,false);
  assert.equal(starts,3);
});

test('home day link respects local calendar date, skips missing days and counts zero',async()=>{
  const book={};
  for(const [d,minutes] of [[1,10],[3,20],[5,30],[9,0],[12,60],[14,30]]){
    book['2026-12-'+String(d).padStart(2,'0')]={minutes:String(minutes)};
  }
  const storage=new Map([['youmaxing.daybook.v1',JSON.stringify({book,revision:1})]]);
  const ui=await open(storage,false,null,null,'?day=2026-12-14');
  assert.equal(ui.date.value,'2026-12-14');
  assert.equal(ui.minutes.value,'30');
  assert.match(ui.trend.textContent,/Active min  \+10 \(3 vs 3 days\)/);
  await ui.prev.onclick();
  assert.match(ui.trend.textContent,/at least 3 days/);
});

test('voice fill separates deep work from active minutes and captures body weight',async()=>{
  const ui=await open();
  ui.note.value='90 minutes of deep work. Weight 184.5 lb. 40 minutes hockey.';
  ui.extract.onclick();
  assert.equal(ui.focusMinutes.value,'90');
  assert.equal(ui.weight.value,'184.5');
  assert.equal(ui.minutes.value,'40');
});
test('linked minutes are never copied into the journal when saving a note',async()=>{
  let saved;
  const ui=await open(new Map(),true,null,null,'?day=2026-12-02',async(url,options)=>{
    if(options.method==='PUT'){
      saved=JSON.parse(options.body).book;
      return {ok:true,json:async()=>({revision:2})};
    }
    return {ok:true,json:async()=>url.includes('/review')?
      {userId:'user',days:[{date:'2026-12-02',trainingMinutes:45,workouts:1}]}:
      {user_id:'user',revision:1,book:{}}};
  });
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.match(ui.minutes.placeholder,/45/);
  ui.note.value='45 minutes hockey.';
  ui.extract.onclick();
  assert.equal(ui.minutes.value,'');
  assert.equal(await ui.save.onclick(),true);
  assert.equal(saved['2026-12-02'].minutes,undefined);
});
