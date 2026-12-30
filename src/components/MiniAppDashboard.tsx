'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { format, subDays } from 'date-fns';
import { ArrowUpRight, BookOpen, CalendarDays } from 'lucide-react';
import { useAppStore } from '@/lib/store';

interface Overview {
  day: string;
  logged: boolean[];
  priority: string;
  trainingMinutes:number|null;
  metrics: (string|null)[];
  habits: [number, number];
  tasks: {remaining:number; first?:string}|null;
  demo?: boolean;
}

export function MiniAppDashboard({onCalendar}: {onCalendar:()=>void}) {
  const theme = useAppStore(s=>s.theme);
  const [overview,setOverview] = useState<Overview|null>(null);
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    let controller: AbortController | undefined;
    let day = '';
    async function refresh() {
      if (document.hidden) return;
      day = format(new Date(),'yyyy-MM-dd');
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const res=await fetch('/api/journal?overview='+day+'&zone='+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone),{cache:'no-store',signal:request.signal});
        if(!res.ok) throw Error();
        const data=await res.json();
        if(!request.signal.aborted){setOverview(data);setFailed(false)}
      } catch {
        if(!request.signal.aborted) setFailed(true);
      }
    }
    refresh();
    const timer=window.setInterval(()=>{if(day!==format(new Date(),'yyyy-MM-dd')) refresh()},30000);
    const restore=(event:PageTransitionEvent)=>{if(event.persisted)refresh()};
    window.addEventListener('pageshow',restore);
    window.addEventListener('youmaxing:tasks',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener('pageshow',restore);
      window.removeEventListener('youmaxing:tasks',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[retry]);
  const href='/journal.html?theme='+theme;
  const data=overview && !overview.demo && !failed ? overview : null;
  const date=data && new Date(data.day+'T12:00:00');
  return <section className="h-full overflow-y-auto p-4 sm:p-5 space-y-4" aria-label="Today">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-bold text-lg">{date?format(date,'EEE, MMM d'):'Today'}</h2>
      <a href={href+'#note'} className="flex items-center gap-2 bg-primary text-primary-foreground text-sm font-semibold rounded-xl px-3 py-3">
        <BookOpen size={16}/>{data?.logged[0]?'Continue journal':'Check in'}
      </a>
    </div>
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-primary">
      <Link href="/review">Weekly review ↗</Link>
      <Link href="/review#patterns">Correlations</Link>
      <Link href="/review#goals">Goals</Link>
    </div>
    {failed ? <button onClick={()=>setRetry(n=>n+1)}>Couldn’t load today. Try again</button> :
      overview?.demo ? <p>Open your journal for this browser’s entries.</p> :
      !data ? <p role="status">Loading your day…</p> : <>
      <div className="rounded-2xl bg-primary/10 p-4">
        <p className="text-xs font-semibold text-primary">{data.priority?'Planned last night':'Next up'}</p>
        <p className="mt-1 font-medium whitespace-pre-wrap break-words">{data.priority || data.tasks?.first || 'What would make today a good day?'}</p>
        <button onClick={onCalendar} className="w-full text-left text-sm flex items-center gap-2 mt-3 pt-3 border-t border-primary/20">
          <CalendarDays size={16} className="shrink-0"/>
          <span className="truncate">{!data.tasks?'Check calendar availability':data.tasks.remaining?
            data.tasks.remaining+' open · '+(data.priority?data.tasks.first:'View tasks'):'Plan today in Calendar'}</span>
          <ArrowUpRight className="ml-auto shrink-0" size={16}/>
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {['Sleep','Active min','Steps','Water','Weight','Deep work'].map((label,i)=>
          <a href={href+'#'+['sleep','minutes','steps','water','weight','focusMinutes'][i]} key={label} className="rounded-xl border border-border p-3 flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs text-muted-foreground">{label}</span>
            <strong className="text-sm">{data.metrics[i]===null?(i===1&&data.trainingMinutes!==null?data.trainingMinutes+' min':'+ Log'):Number(data.metrics[i]).toLocaleString('en-CA')+[' h',' min','',' L',' lb',' min'][i]}</strong>
          </a>)}
      </div>
      {data.trainingMinutes!==null && <Link href="/training" className="block text-sm text-muted-foreground">Training log · {data.trainingMinutes} min today ↗</Link>}
      {data.habits[1]>0 && <a href={href+'#habits'} className="block text-sm">Habits · {data.habits[0]} of {data.habits[1]} complete ↗</a>}
      <div className="flex justify-between text-sm"><span>Last 7 days</span><span>{data.logged.filter(Boolean).length} logged</span></div>
      {date && <div className="grid grid-cols-7 gap-1">{[6,5,4,3,2,1,0].map(i=>{
        const d=subDays(date,i);
        return <a key={i} href={href+'&day='+format(d,'yyyy-MM-dd')} aria-label={format(d,'MMMM d')+(data.logged[i]?', logged':', empty')}
          className={'text-center rounded-xl py-2 text-xs '+(data.logged[i]?'bg-primary/25':'bg-muted')+(i===0?' ring-1 ring-primary':'')}>
          {format(d,'EEE')}<b className="block mt-1">{format(d,'d')}</b>
        </a>;
      })}</div>}
      <Link href="/review" className="block text-sm font-medium text-primary">Compare this week with last week →</Link>
      <a href={href+'#tomorrow'} className="block text-sm font-medium text-primary pb-3">Set tomorrow’s priorities →</a>
    </>}
  </section>;
}
