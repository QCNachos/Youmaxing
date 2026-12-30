// Compare both directions including duplicates. Old rows gain two nullable fields.
const records=`
  select 'journal' as kind, to_jsonb(j) as item from public.journals j
  union all select 'workout', '{"session_day":null,"session_details":null}'::jsonb || to_jsonb(t) from public.training_logs t
  union all select 'account', to_jsonb(u.id) from auth.users u`;

export function checkedPatch(patch){
  return `begin isolation level repeatable read;
    set local lock_timeout = '10s';
    create temporary table original_entries on commit drop as ${records};
    ${patch}
    create temporary table updated_entries on commit drop as ${records};
    do $$ begin
      if exists (select * from original_entries except all select * from updated_entries)
        or exists (select * from updated_entries except all select * from original_entries)
      then raise exception 'Account, journal or training data changed. Rolling back.';
      end if;
    end $$;
    notify pgrst, 'reload schema';
    commit;`;
}
