import { combine,shift } from '@/lib/life';
import { timezone } from '@/lib/activity';
import { addDays, format, isValid, parseISO } from 'date-fns';
import { createClient } from '@/lib/supabase/server';
import { isDemoMode } from '@/lib/env';

export const dynamic = 'force-dynamic';

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function account() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  return { db, user };
}

export async function GET(request: Request) {
  if (isDemoMode) return reply({ demo: true });
  const { db, user } = await account();
  if (!user) return reply({}, 401);
  const day = new URL(request.url).searchParams.get('overview');
  if (day !== null) {
    const date = parseISO(day);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !isValid(date)) return reply({}, 400);
    const [journal, tasks, sessions] = await Promise.all([
      db.from('journals').select('book').eq('user_id', user.id).maybeSingle(),
      db.from('daily_tasks').select('title,status,priority').eq('user_id',user.id).eq('target_date',day),
      db.from('training_logs').select('session_day,completed_at,duration_minutes,session_details').eq('user_id',user.id)
        .or('session_day.eq.'+day+',and(session_day.is.null,completed_at.gte.'+shift(day,-1)+'T00:00:00Z,completed_at.lt.'+shift(day,2)+'T00:00:00Z)')
    ]);
    if(journal.error) return reply({},503);
    // Return only the fields displayed on Home. No notes or project logs.
    const book = (journal.data?.book ?? {}) as Record<string, Record<string, unknown>>;
    const days = Array.from({length:7},(_,i)=>format(addDays(date,-i),'yyyy-MM-dd'));
    const entry = book[day] || {};
    const summary=combine(book,[day],{sessions:sessions.data||[],tasks:[],meals:[],events:[]},timezone(new URL(request.url).searchParams.get('zone')))[0];
    const trainingMinutes=summary.trainingMinutes??null;
    const priority = book[days[1]]?.tomorrow;
    const checks = Array.isArray(entry.checks) ? entry.checks : [];
    const habits = Array.isArray(book.habits) ? book.habits : [];
    const weights: Record<string,number> = {high:3,medium:2,low:1};
    const open = tasks.data?.filter(t=>t.status!=='completed' && t.status!=='cancelled')
      .sort((a,b)=>(weights[b.priority]||0)-(weights[a.priority]||0));
    return reply({
      day, logged:days.map(key=>Boolean(book[key])),
      priority: typeof priority==='string'? priority:'',
      trainingMinutes,
      metrics: [summary.sleep,summary.minutes,summary.steps,summary.water,summary.weight,summary.focusMinutes].map(v=>v===undefined?null:String(v)),
      habits: [checks.filter(c=>c?.done===true).length,Array.isArray(entry.checks)?checks.length:habits.length],
      tasks: open ? {remaining:open.length,first:open[0]?.title} : null
    });
  }
  const { data, error } = await db.from('journals').select('*').eq('user_id', user.id).maybeSingle();
  if (error) return reply({}, 503);
  return reply(data ?? { user_id: user.id, revision: 0, book: {} });
}

export async function PUT(request: Request) {
  if (isDemoMode || request.headers.get('content-type') !== 'application/json') return reply({}, 400);
  const { db, user } = await account();
  if (!user) return reply({}, 401);
  const raw = await request.text();
  if (raw.length > 4000000) return reply({}, 413);
  const input = await new Response(raw).json().catch(() => null);
  if (!input || input.user_id !== user.id) return reply({}, 403);
  const { revision, book } = input;
  if (!Number.isSafeInteger(revision) || revision < 0 || !book || typeof book !== 'object' || Array.isArray(book))
    return reply({}, 400);

  // Guard against stale tabs and edits on another device.
  const query = revision === 0
    ? db.from('journals').insert({ user_id: user.id, book })
    : db.from('journals').update({ book, revision: revision + 1 })
        .eq('user_id', user.id).eq('revision', revision);
  const { data, error } = await query.select('revision').maybeSingle();
  if (error && error.code !== '23505') return reply({}, 503);
  return data ? reply(data) : reply({}, 409);
}
