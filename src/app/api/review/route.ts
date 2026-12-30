import { z } from 'zod';
import { differenceInCalendarDays,parseISO } from 'date-fns';
import { createClient } from '@/lib/supabase/server';
import { isDemoMode } from '@/lib/env';
import { loadDays,timezone } from '@/lib/activity';
import { numberOf,goalKinds,progress,shift } from '@/lib/life';
import type { Json } from '@/types/database';

const goals=z.array(z.object({
  name:z.string().trim().min(1).max(100),
  kind:z.enum(Object.keys(goalKinds) as [keyof typeof goalKinds,...(keyof typeof goalKinds)[]]),
  start:z.iso.date(),due:z.iso.date(),completed:z.boolean(),target:z.number().positive().max(1e9)
}).refine(g=>g.start<=g.due&&differenceInCalendarDays(parseISO(g.due),parseISO(g.start))<=1826)).max(20);
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
async function account(){
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  return {user,db};
}

export async function GET(request:Request){
  if(isDemoMode)return reply({},401);
  const {db,user}=await account();
  if(!user)return reply({},401);
  const p=new URL(request.url).searchParams;
  const day=z.iso.date().safeParse(p.get('day'));
  if(!day.success)return reply({},400);
  const calendar=p.get('scope')==='calendar';
  const short=calendar||p.get('scope')==='journal';
  const {data,error}=await db.from('journals').select('revision,book').eq('user_id',user.id).maybeSingle();
  if(error)return reply({},503);
  const book=(data?.book||{}) as Record<string,unknown>;
  if(p.get('scope')==='body'){
    const items=Object.keys(book).filter(k=>/^\d{4}-\d\d-\d\d$/.test(k)&&k<=day.data).sort().reverse().flatMap(date=>{
      const row=book[date] as Record<string,unknown>|null;
      const weight=numberOf(row?.weight),height=numberOf(row?.height);
      const bodyNotes=typeof row?.bodyNotes==='string'?row.bodyNotes:'';
      return weight||height||bodyNotes?[{date,weight,height,bodyNotes}]:[];
    });
    return reply({items});
  }
  const plans=goals.safeParse(book.longGoals??[]);
  if(!plans.success&&!short)return reply({error:'Check saved goals'},422);
  const items=plans.data||[];
  const first=items.reduce((a,g)=>g.start<a?g.start:a,shift(day.data,-89));
  const length=calendar?42:short?14:differenceInCalendarDays(parseISO(day.data),parseISO(first))+1;
  if(length>3653)return reply({error:'Goal history too long'},422);
  try {
    const history=await loadDays(db,user.id,book,day.data,length,timezone(p.get('zone')));
    if(calendar)return reply({days:history.map(({date,workouts,meals,minutes,logged})=>({date,workouts,meals,minutes,logged}))});
    if(short)return reply({days:history,userId:user.id});
    return reply({userId:user.id,revision:data?.revision??0,days:history.slice(-90),goals:items,
      results:items.map(g=>progress(g,history))});
  } catch {return reply({},503)}
}

export async function PUT(request:Request){
  if(isDemoMode||request.headers.get('content-type')!=='application/json')return reply({},400);
  const {db,user}=await account();
  if(!user)return reply({},401);
  const parsed=z.object({userId:z.string(),revision:z.number().int().nonnegative(),goals}).safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return reply({},400);
  if(parsed.data.userId!==user.id)return reply({},403);
  const {revision}=parsed.data;
  const {data:row,error}=await db.from('journals').select('book,revision').eq('user_id',user.id).maybeSingle();
  if(error)return reply({},503);
  if((row?.revision??0)!==revision)return reply({},409);
  const book={...(row?.book as Record<string,Json>||{}),longGoals:parsed.data.goals};
  const query=revision===0?db.from('journals').insert({user_id:user.id,book}):
    db.from('journals').update({book,revision:revision+1}).eq('user_id',user.id).eq('revision',revision);
  const saved=await query.select('revision').maybeSingle();
  if(saved.error&&saved.error.code!=='23505')return reply({},503);
  return saved.data?reply(saved.data):reply({},409);
}
