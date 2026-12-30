import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { z } from 'zod';
import type { Database } from '@/types/database';

type Row = Database['public']['Tables']['training_logs']['Row'];
const amount=z.number().nonnegative().finite().nullable().optional();
const details=z.object({
  duration_seconds:z.number().int().min(0).max(604800).nullable().optional(),
  body_parts:z.array(z.string().max(40)).max(32).optional(),
  distance_km:amount,calories_burned:amount,heart_rate_avg:amount,heart_rate_max:amount,
  exercises:z.array(z.object({
    exercise_name:z.string().trim().min(1).max(300),sets:amount,reps:amount,weight_kg:amount
  })).max(200).optional()
});
const workout=details.extend({
  title:z.string().trim().min(1).max(300),
  type:z.string().min(1).max(50),intensity:z.enum(['low','medium','high']).default('medium'),
  notes:z.string().max(50000).nullish(),workout_date:z.iso.date(),
  duration_minutes:z.number().nonnegative().int().nullish()
});

function present(row:Row) {
  // Legacy records only have a timestamp. Keep them visible without inventing exercises.
  const {session_day,session_details,...base}=row;
  const extra=details.safeParse(session_details).data;
  return {...base, ...extra,workout_date:session_day || (row.completed_at||row.created_at||'').slice(0,10),
    exercises:extra?.exercises||[],body_parts:extra?.body_parts||[]};
}

export async function GET(request: NextRequest) {
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
  const p=new URL(request.url).searchParams;
  const start=p.get('startDate'),end=p.get('endDate'),type=p.get('type');
  if([start,end].some(d=>d!==null&&!z.iso.date().safeParse(d).success))
    return NextResponse.json({error:'Invalid date'},{status:400});
  const limit=Math.max(1,Math.min(500,Number.parseInt(p.get('limit')||'')||(start&&end?500:50)));
  const offset=Math.max(0,Number.parseInt(p.get('offset')||'')||0);
  let query=db.from('training_logs').select('*').eq('user_id',user.id);
  if(type)query=query.eq('type',type);
  if(start)query=query.or('session_day.gte.'+start+',and(session_day.is.null,completed_at.gte.'+start+'T00:00:00Z)');
  if(end)query=query.or('session_day.lte.'+end+',and(session_day.is.null,completed_at.lte.'+end+'T23:59:59.999999Z)');
  const {data,error}=await query.order('session_day',{ascending:false,nullsFirst:false})
    .order('created_at',{ascending:false}).range(offset,offset+limit-1);
  if(error)return NextResponse.json({error:'Could not load workouts'},{status:500});
  return NextResponse.json({logs:data.map(present)});
}

async function save(request:NextRequest,edit:boolean){
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
  const body=await request.json().catch(()=>null);
  let existing={};
  if(edit){
    if(!z.uuid().safeParse(body?.id).success)return NextResponse.json({error:'Invalid workout ID'},{status:400});
    const previous=await db.from('training_logs').select('*').eq('user_id',user.id).eq('id',body.id).maybeSingle();
    if(!previous.data)return NextResponse.json({error:'Workout unavailable'},{status:404});
    existing=present(previous.data);
  }
  const parsed=workout.safeParse({...existing,...body});
  if(!parsed.success)
    return NextResponse.json({error:'Check the date, workout and exercise values.'},{status:400});
  const {title,type,intensity,workout_date,notes,duration_minutes,...session_details}=parsed.data;
  const fields={title,type,intensity,notes:notes||null,session_day:workout_date,session_details,
    duration_minutes:session_details.duration_seconds==null ? duration_minutes??null : Math.round(session_details.duration_seconds/60)};
  const table=db.from('training_logs');
  const query=edit ? table.update(fields).eq('id',body.id).eq('user_id',user.id)
    : table.insert({...fields,user_id:user.id,completed_at:new Date().toISOString()});
  const {data,error}=await query.select('*').single();
  if(error)return NextResponse.json({error:'Could not save workout'},{status:500});
  return NextResponse.json({log:present(data)});
}
export const POST=(request:NextRequest)=>save(request,false);
export const PUT=(request:NextRequest)=>save(request,true);

// DELETE - Delete a training log
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Log ID is required' }, { status: 400 });
    }

    // Exercises are stored with their session.
    const { error } = await supabase
      .from('training_logs')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      console.error('Error deleting training log:', error);
      return NextResponse.json({ error: 'Failed to delete training log' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Training logs DELETE error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

