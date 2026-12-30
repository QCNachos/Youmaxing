'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, ArrowUpRight, ChartScatter, NotebookPen, Target } from 'lucide-react';
import { average, goalKinds, labels, relationship, shift, threshold, type Day, type Goal, type Metric } from '@/lib/life';

type Report={userId:string;revision:number;days:Day[];goals:Goal[];results:{percent:number;value:number|null}[]};
const fmt=(n:number)=>n.toLocaleString('en-CA',{maximumFractionDigits:2});
const stamp=(s:string)=>format(parseISO(s),'MMM d');
const panel='rounded-3xl border border-border bg-card/85 p-4 sm:p-6 space-y-4 min-w-0';
const field='w-full min-w-0 rounded-xl border border-border bg-background p-3 text-base text-foreground';
const action='inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground';
const hint='text-sm text-muted-foreground';
const today=()=>format(new Date(),'yyyy-MM-dd');
const url=(day:string)=>'/api/review?day='+day+'&zone='+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
const options=(Object.keys(labels) as Metric[]).map(k=><option key={k} value={k}>{labels[k]}</option>);

function Patterns({days}:{days:Day[]}){
  const [x,setX]=useState<Metric>('sleep');
  const [y,setY]=useState<Metric>('energy');
  const [lag,setLag]=useState(0);
  const [windowDays,setWindow]=useState(90);
  const presets:[Metric,Metric,number,string][]=[
    ['sleep','energy',0,'Sleep & energy'],['minutes','sleep',1,'Training & next sleep'],
    ['sleep','focusMinutes',0,'Sleep & focus'],['stress','mood',0,'Stress & mood'],
    ['steps','energy',1,'Steps & next energy']
  ];
  const {pairs,r,unstable}=relationship(days.slice(-windowDays),x,y,lag);
  const xs=pairs.map(p=>p.x),ys=pairs.map(p=>p.y);
  const sorted=xs.slice().sort((a,b)=>a-b);
  const split=sorted[Math.floor((sorted.length-1)/2)];
  const lower=pairs.filter(p=>p.x<=split),upper=pairs.filter(p=>p.x>split);
  const mean=(group:typeof pairs)=>fmt(group.reduce((sum,p)=>sum+p.y,0)/group.length);
  const scale=(n:number,values:number[])=> (n-Math.min(...values))/(Math.max(...values)-Math.min(...values)||1);
  const same=x===y&&!lag;
  const available=r!==null&&!same;
  const caption=labels[x]+' × '+(lag?'next day’s ':'')+labels[y];
  return <section className={panel} id="patterns">
    <h2 className="text-xl font-semibold flex gap-2 items-center"><ChartScatter className="text-primary"/>Personal correlations</h2>
    <div className="flex flex-wrap gap-2">{presets.map(([a,b,n,title])=>
      <button key={title} className="rounded-full border px-3 py-2 text-sm aria-pressed:bg-primary/20" aria-pressed={a===x&&b===y&&lag===n}
        onClick={()=>{setX(a);setY(b);setLag(n)}}>{title}</button>)}</div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label>First measure<select className={field} value={x} onChange={e=>setX(e.target.value as Metric)}>{options}</select></label>
      <label>Compare with<select className={field} value={y} onChange={e=>setY(e.target.value as Metric)}>{options}</select></label>
      <select aria-label="Timing" className={field} value={lag} onChange={e=>setLag(+e.target.value)}>
        <option value="0">Same day</option><option value="1">Following day</option></select>
      <select aria-label="History" className={field} value={windowDays} onChange={e=>setWindow(+e.target.value)}>
        {[30,60,90].map(n=><option value={n} key={n}>Last {n} days</option>)}</select>
    </div>
    <div className="rounded-2xl bg-primary/10 p-4 space-y-2" aria-live="polite">
      <div className="text-sm">{caption}</div>
      <strong className="block text-xl">{same?'Choose two different measures':available?'Pearson r = '+r.toFixed(2):
        pairs.length<threshold?(threshold-pairs.length)+' more paired days needed':'No variation in one measure'}</strong>
      <p className={hint}>{pairs.length} paired days · {windowDays-lag-pairs.length} missing pairs skipped</p>
      {!available && !same && pairs.length<threshold && <progress className="w-full accent-violet-500" max={threshold} value={pairs.length}/>}
      {available && <>
        <p>{unstable?'One day can change this result substantially. Keep collecting data.':
          Math.abs(r)<0.2?'Little linear association in these entries.':
          'Higher '+labels[x].split(' ·')[0].toLowerCase()+' tended to accompany '+(r>0?'higher ':'lower ')+(lag?'next-day ':'')+labels[y].split(' ·')[0].toLowerCase()+'.'}</p>
        {!unstable&&lower.length>=4&&upper.length>=4&&<div className="text-sm space-y-1">
          <p>Average {lag?'next-day ':''}{labels[y].toLowerCase()} grouped by {labels[x].toLowerCase()}</p>
          <p>Above {fmt(split)} · <strong>{mean(upper)}</strong> ({upper.length} days)</p>
          <p>{fmt(split)} or less · <strong>{mean(lower)}</strong> ({lower.length} days)</p>
        </div>}
        <svg className="w-full max-h-64" viewBox="0 0 330 194" role="img" aria-label={caption+' scatterplot'}>
          {[18,53,88,123,158].map(j=><path key={j} d={'M48 '+j+'H315'} stroke="currentColor" opacity=".12"/>)}
          {pairs.map(p=><circle key={p.date} cx={48+267*scale(p.x,xs)} cy={158-140*scale(p.y,ys)} r="4.3" fill="currentColor" className="text-primary" opacity=".7"><title>{p.date+' · '+fmt(p.x)+' / '+fmt(p.y)}</title></circle>)}
          <g fill="currentColor" fontSize="11"><text x="43" y="20" textAnchor="end">{fmt(Math.max(...ys))}</text>
            <text x="43" y="160" textAnchor="end">{fmt(Math.min(...ys))}</text><text x="48" y="178">{fmt(Math.min(...xs))}</text>
            <text x="315" y="178" textAnchor="end">{fmt(Math.max(...xs))}</text></g>
        </svg>
        <p className={hint}>Horizontal · {labels[x]} &nbsp; Vertical · {labels[y]}</p>
      </>}
    </div>
    <p className={hint}>Sleep belongs to the day you wake up. Each point pairs actual calendar dates. A measured zero counts. An empty field stays unknown. These are exploratory associations, not evidence of cause. Routines, partial logs and outliers can affect them.</p>
    {!!pairs.length&&<details><summary className="cursor-pointer py-2">Inspect paired dates</summary>
      <div className="max-h-64 overflow-auto">{pairs.slice().reverse().map(p=><a className="flex justify-between border-b py-2" key={p.date} href={'/journal.html?day='+p.date}>
        <span>{stamp(p.date)}{lag?' → '+stamp(shift(p.date,1)):''}</span><span>{fmt(p.x)} / {fmt(p.y)}</span></a>)}</div></details>}
  </section>
}

function Week({days}:{days:Day[]}){
  const [back,setBack]=useState(0);
  const end=days.length-back*7;
  const week=days.slice(end-7,end),previous=days.slice(end-14,end-7);
  const total=(key:'workouts'|'meals'|'done'|'tasks'|'scheduled')=>week.reduce((s,d)=>s+(d[key]??0),0);
  const logged=week.filter(d=>d.logged).length;
  const top=(Object.keys(labels) as Metric[]).flatMap(k=>{
    const a=average(week,k),b=average(previous,k);
    if(a.count<3||b.count<3||a.value===null||b.value===null||!b.value)return [];
    return [{k,change:(a.value-b.value)/b.value}];
  }).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))[0];
  const next=week.slice().reverse().find(d=>!d.logged);
  return <section className={panel}>
    <div className="flex flex-wrap gap-3 justify-between items-center"><h2 className="font-semibold text-xl">{stamp(week[0].date)} – {stamp(week[6].date)}</h2>
      <select aria-label="Report week" className="rounded-xl px-3 py-2 bg-background border" value={back} onChange={e=>setBack(+e.target.value)}>
        {Array.from({length:11},(_,i)=><option value={i} key={i}>{i?i+' week'+(i===1?'':'s')+' ago':'Last 7 days'}</option>)}</select></div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[['Check-ins',logged+'/7'],['Workouts',total('workouts')],['Meals logged',total('meals')],['Tasks done',total('done')+'/'+total('tasks')]].map(([title,value])=>
      <div key={title} className="bg-muted/60 rounded-2xl p-3"><p className={hint}>{title}</p><strong className="text-2xl">{value}</strong></div>)}</div>
    <div className="rounded-xl bg-primary/10 p-4">
      <p className="font-semibold">{top&&Math.abs(top.change)>.005?labels[top.k]+' averaged '+fmt(Math.abs(top.change)*100)+'% '+(top.change>0?'above':'below')+' the previous week.':logged?'Keep recording the same measures to compare weeks.':'Start with sleep and energy today.'}</p>
      <p className={'mt-1 '+hint}>{total('scheduled')} calendar events · {total('tasks')-total('done')} tasks still open. Scheduled events never count as finished workouts.</p>
      <a className="mt-3 inline-flex items-center text-primary" href={'/journal.html?day='+(next?.date||week[6].date)+'#note'}>{next?'Check in for '+stamp(next.date):'Review your last entry'}<ArrowUpRight size={16}/></a>
    </div>
    <div className="grid grid-cols-[1.45fr_1fr_1fr] gap-1 text-xs text-muted-foreground"><span>Daily average</span><span>This week</span><span>Change</span></div>
    {(Object.keys(labels) as Metric[]).map(k=>{
      const a=average(week,k),b=average(previous,k);
      if(a.value===null)return null;
      const diff=a.count>=3&&b.count>=3&&b.value!==null?a.value-b.value:null;
      return <div className="grid grid-cols-[1.45fr_1fr_1fr] gap-1 text-sm border-t pt-2" key={k}><span>{labels[k]}</span>
        <span>{fmt(a.value)} <small className="text-muted-foreground">{a.count}d</small></span>
        <span>{diff===null?'—':(diff>0?'+':'')+fmt(diff)+' ('+b.count+'d)'}</span></div>;
    })}
    <p className={hint}>Compared with {stamp(previous[0].date)} – {stamp(previous[6].date)}. Averages use recorded days only. Change needs three days in each week. Meal totals reflect only what you logged.</p>
  </section>
}

function Goals({report,refresh}:{report:Report;refresh:()=>void}){
  const [edit,setEdit]=useState<number|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const day=report.days[report.days.length-1].date;
  const [draft,setDraft]=useState<Goal>({kind:'weight',name:'',target:170,completed:false,start:day,due:shift(day,90)});
  const goals=report.goals;
  function begin(index:number){
    setEdit(index);setError('');
    setDraft(goals[index]??{kind:'weight',name:'',target:170,completed:false,start:day,due:shift(day,90)});
  }
  async function save(items:Goal[]){
    if(busy)return;
    setBusy(true);setError('');
    try{
      const res=await fetch('/api/review',{method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({goals:items,revision:report.revision,userId:report.userId})});
      if(res.status===409)return setError('Your journal or goals changed elsewhere. Reload before retrying.');
      if(!res.ok)return setError('Could not save. Check the dates, target and connection.');
      setEdit(null);refresh();
    }catch{setError('Connection lost. Check your goals before retrying.')}
    finally{setBusy(false)}
  }
  return <section className={panel} id="goals">
    <h2 className="text-xl font-semibold flex items-center gap-2"><Target className="text-primary"/>Long-term goals</h2>
    <p className={hint}>Choose a measure you already log or set a milestone to check off yourself. Totals run from the start through the due date.</p>
    {goals.map((g,i)=>{
      const {value,percent}=report.results[i];
      return <article key={i} className="border border-border rounded-2xl p-4 space-y-2">
        <div className="flex gap-2 justify-between"><strong className="break-words min-w-0">{g.name}</strong>
          <button className="text-sm text-primary" disabled={busy} onClick={()=>begin(i)}>Edit</button></div>
        <p className={hint}>{goalKinds[g.kind]} · Due {g.due}</p>
        {g.kind==='milestone'?<button disabled={busy} className="text-primary py-2" onClick={()=>save(goals.map((v,j)=>j===i?{...v,completed:!v.completed}:v))}>
          {g.completed?'✓ Complete · Undo':'Mark complete'}</button>:<>
          <progress className="accent-violet-500 w-full" value={Math.max(0,Math.min(percent,100))} max={100}/>
          <p>{value===null?'Waiting for first entry':fmt(value)} / {fmt(g.target)} · {percent>=100?'Reached':day<g.start?'Upcoming':day>g.due?'Ended':fmt(Math.max(0,percent))+'%'}</p>
          {g.kind==='weight'&&<p className={hint}>Progress starts at your first weigh-in within the goal dates.</p>}
        </>}
      </article>
    })}
    {edit===null&&goals.length<20&&<button className={action} onClick={()=>begin(goals.length)}>+ Add goal</button>}
    {edit!==null&&<form className="space-y-3" onSubmit={e=>{
      e.preventDefault();
      const updated=goals.slice();updated[edit]={...draft,name:draft.name.trim()};save(updated);
    }}>
      <label className="block">Goal name<input className={field} required maxLength={100} placeholder="e.g. Prepare for HYROX" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      <label className="block">Measure<select className={field} value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as Goal['kind'],target:1,completed:false})}>
        {Object.entries(goalKinds).map(([k,title])=><option key={k} value={k}>{title}</option>)}</select></label>
      {draft.kind!=='milestone'&&<label className="block">Target<input type="number" className={field} value={draft.target||''} step="any" min=".01" required onChange={e=>setDraft({...draft,target:+e.target.value})}/></label>}
      <label className="block">Start<input type="date" required className={field} min={shift(day,-3650)} value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/></label>
      <label className="block">Due<input type="date" required className={field} min={draft.start} max={draft.start?shift(draft.start,1826):undefined} value={draft.due} onChange={e=>setDraft({...draft,due:e.target.value})}/></label>
      <div className="flex gap-3 items-center flex-wrap">
        <button className={action} disabled={busy}>Save goal</button>
        <button type="button" onClick={()=>setEdit(null)}>Cancel</button>
        {edit<goals.length&&<button type="button" disabled={busy} className="text-destructive" onClick={()=>{if(confirm('Remove this goal? Your logs stay intact.'))save(goals.filter((_,i)=>edit!==i))}}>Remove</button>}
      </div>
    </form>}
    {error&&<p role="alert">{error}</p>}
  </section>
}

export default function Review(){
  const [report,setReport]=useState<Report>();
  const [status,setStatus]=useState('Loading your week…');
  const [revision,reload]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(url(today()),{signal:controller.signal,cache:'no-store'}).then(async res=>{
      if(res.status===401){setStatus('Sign in to review your account.');return}
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!controller.signal.aborted){setReport(data);setStatus('')}
    }).catch(()=>{if(!controller.signal.aborted)setStatus('Review unavailable. Check your connection and refresh.')});
    return ()=>controller.abort();
  },[revision]);
  useEffect(()=>{
    if(report&&location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },[report]);
  return <main className="min-h-dvh bg-gradient-to-b from-violet-500/10 to-background pb-20">
    <div className="max-w-5xl mx-auto px-3 sm:px-6 space-y-5">
      <header className="flex justify-between items-center py-4">
        <Link href="/dashboard" className="inline-flex items-center gap-2"><ArrowLeft size={18}/>Home</Link>
        <a href="/journal.html#note" className={action}><NotebookPen size={16}/>Journal</a>
      </header>
      <div className="flex justify-between items-center"><h1 className="text-3xl font-bold tracking-tight">Weekly review</h1>
        <button className="rounded-xl border px-3 py-2" onClick={()=>reload(n=>n+1)}>Refresh</button></div>
      {status&&<p role="status">{status} {status.startsWith('Sign')&&<Link className="underline" href="/login">Sign in</Link>}</p>}
      {report&&<>
        <nav className="flex gap-4 text-sm text-primary py-2"><a href="#week">Week</a><a href="#patterns">Correlations</a><a href="#goals">Goals ({report.goals.length})</a></nav>
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr] items-start" id="week">
          <div className="min-w-0 space-y-4"><Week days={report.days}/><Patterns days={report.days}/></div>
          <Goals key={report.userId+":"+report.revision} report={report} refresh={()=>reload(n=>n+1)}/>
        </div>
      </>}
    </div>
  </main>
}
