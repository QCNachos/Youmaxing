'use client';

import { useEffect, useMemo, useState } from 'react';
import { startOfDay, addDays, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { CalendarEvent } from '@/lib/unifiedCalendar';
import { aspects } from '@/lib/aspects';
import { useTrips } from '@/hooks/useTravel';
import { tripsToCalendarEvents } from '@/lib/tripsToCalendar';

export function useCalendarEvents(month: Date) {
  const { user } = useAuth();
  const userId=user?.id;
  const {trips}=useTrips();
  const [rows,setRows]=useState<CalendarEvent[]>([]);
  const [history,setHistory]=useState<CalendarEvent[]>([]);
  const [historyError,setHistoryError]=useState(false);
  const [version,refresh]=useState(0);
  const [saving,setSaving]=useState(false);
  const [issue,setIssue]=useState('');
  const start=startOfWeek(startOfMonth(month)).toISOString();
  const end=startOfDay(addDays(endOfWeek(endOfMonth(month)),1)).toISOString();
  useEffect(()=>{
    if(!userId)return;
    let cancelled=false;
    const reload=()=>refresh(v=>v+1);
    async function load(owner:string){
      const {data,error}=await createClient().from('calendar_events')
        .select('id,title,description,start_date,aspect,type,priority,status,all_day')
        .eq('user_id',owner).gte('start_date',start).lt('start_date',end).order('start_date');
      if(cancelled)return;
      setIssue(error?'Could not load calendar events.':'');
      setRows((data||[]).map((row):CalendarEvent=>{
        const date=parseISO(row.start_date);
        return {
          id:row.id,title:row.title,description:row.description||'',date,
          aspect:aspects.find(a=>a.id===row.aspect)?.id||'events',
          time:row.all_day?'':format(date,'HH:mm'),type:row.type==='job'?'job':'personal',
          priority:row.priority==='low'||row.priority==='high'?row.priority:'medium',
          status:row.status==='completed'||row.status==='cancelled'?row.status:'scheduled',source:'manual'
        };
      }));
    }
    load(userId);
    const until=format(addDays(parseISO(start),41),'yyyy-MM-dd');
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    const controller=new AbortController();
    fetch('/api/review?scope=calendar&day='+until+'&zone='+encodeURIComponent(zone),{signal:controller.signal,cache:'no-store'})
      .then(async res=>{
        if(!res.ok)throw Error();
        const data=await res.json();
        if(cancelled)return;
        const results:CalendarEvent[]=[];
        for(const row of data.days){
          const record={date:parseISO(row.date),type:'personal',priority:'low',status:'completed'} as const;
          if(row.minutes!=null||row.workouts)results.push({...record,id:'movement-'+row.date,aspect:'training',source:'training',
            title:(row.workouts?row.workouts+' workout(s)':'Activity')+(row.minutes!=null?' · '+row.minutes+' min':'')});
          if(row.meals)results.push({...record,id:'nutrition-'+row.date,aspect:'food',source:'food',title:row.meals+' meals logged'});
          if(row.logged)results.push({...record,id:'journal-'+row.date,aspect:'events',source:'events',title:'Journal check-in'});
        }
        setHistory(results);setHistoryError(false);
      }).catch(()=>{if(!cancelled){setHistory([]);setHistoryError(true)}});

    window.addEventListener('focus',reload);
    window.addEventListener('youmaxing:events',reload);
    return ()=>{cancelled=true;controller.abort();window.removeEventListener('focus',reload);window.removeEventListener('youmaxing:events',reload)};
  },[userId,start,end,version]);

  async function saveEvent(event:CalendarEvent, remove=false) {
    if(!userId || saving)return false;
    setSaving(true);
    try {
      const startDate=new Date(event.date);
      const [hour,minute]=(event.time||'12:00').split(':').map(Number);
      startDate.setHours(hour,minute,0,0);
      const table=createClient().from('calendar_events');
      const result=remove
        ? await table.delete().eq('id',event.id).eq('user_id',userId).select('id').single()
        : await table.insert({title:event.title.trim(),description:event.description,aspect:event.aspect,
            user_id:userId,type:event.type,priority:event.priority,all_day:!event.time,
            start_date:startDate.toISOString(),status:'scheduled'}).select('id').single();
      if(result.error)throw result.error;
      window.dispatchEvent(new Event('youmaxing:events'));
      return true;
    } catch {
      setIssue('Calendar change failed. Please retry.');
      return false;
    } finally {setSaving(false)}
  }

  const events=useMemo(()=>[...rows,...tripsToCalendarEvents(trips),...history]
    .sort((a,b)=>(a.time||'').localeCompare(b.time||'')),[rows,trips,history]);
  return {events,saveEvent,saving,issue:issue||(historyError?'Linked activity unavailable.':''),ready:Boolean(userId)};
}
