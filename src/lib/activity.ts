import type { createClient } from '@/lib/supabase/server';
import { combine, shift } from './life';

type Client=Awaited<ReturnType<typeof createClient>>;
export function timezone(zone:string|null){
  try { return new Intl.DateTimeFormat('en',{timeZone:zone||'America/Toronto'}).resolvedOptions().timeZone }
  catch { return 'America/Toronto' }
}
// Keep timestamp boundaries outside the local day. combine() groups in the device timezone.
export async function loadDays(db:Client,owner:string,book:Record<string,unknown>,end:string,length:number,zone:string){
  const dates=Array.from({length},(_,i)=>shift(end,i-length+1));
  const start=dates[0],lo=shift(start,-1)+'T00:00:00Z',hi=shift(end,2)+'T00:00:00Z';
  async function pages<T>(query:(offset:number)=>PromiseLike<{data:T[]|null;error:unknown}>){
    const rows:T[]=[];
    for(let offset=0;offset<50000;offset+=500){
      const {data,error}=await query(offset);
      if(error||!data)throw Error('Activity query failed');
      rows.push(...data);
      if(data.length<500)return rows;
    }
    throw Error('Range too large');
  }
  const [sessions,meals,tasks,events]=await Promise.all([
    pages(i=>db.from('training_logs').select('session_day,completed_at,duration_minutes,session_details').eq('user_id',owner)
      .or('and(session_day.gte.'+start+',session_day.lte.'+end+'),and(session_day.is.null,completed_at.gte.'+lo+',completed_at.lt.'+hi+')').order('id').range(i,i+499)),
    pages(i=>db.from('meals').select('logged_at,calories,protein').eq('user_id',owner).gte('logged_at',lo).lt('logged_at',hi).order('id').range(i,i+499)),
    pages(i=>db.from('daily_tasks').select('target_date,status').eq('user_id',owner).gte('target_date',start).lte('target_date',end).order('id').range(i,i+499)),
    pages(i=>db.from('calendar_events').select('start_date,status').eq('user_id',owner).gte('start_date',lo).lt('start_date',hi).order('id').range(i,i+499))
  ]);
  return combine(book,dates,{sessions,meals,tasks,events},zone);
}
