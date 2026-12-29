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

export async function GET() {
  if (isDemoMode) return reply({ demo: true });
  const { db, user } = await account();
  if (!user) return reply({}, 401);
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
