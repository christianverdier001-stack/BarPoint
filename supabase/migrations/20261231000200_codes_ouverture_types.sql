-- Correction de admin_codes_ouverture : sur Supabase, auth.users.email est un varchar et pas un text, la fonction refusait de répondre
-- (« structure of query does not match function result type »). On force le type texte de chaque colonne. Rien d'autre ne change.
create or replace function public.admin_codes_ouverture() returns table (code text, note text, cree_le timestamptz, expire_le timestamptz, etat text, utilise_par text, utilise_le timestamptz, bar text)
language plpgsql stable security definer set search_path = public, auth, pg_temp
as $$
begin
  perform public.exiger_fondateur();
  return query
    select c.code::text, c.note::text, c.cree_le, c.expire_le,
           (case when c.annule then 'annule'
                 when c.etablissement_id is not null then 'bar_cree'
                 when c.utilise_par is not null then 'utilise'
                 when c.expire_le <= now() then 'expire'
                 else 'libre' end)::text,
           coalesce(u.email, '')::text, c.utilise_le, coalesce(e.nom, '')::text
      from public.code_ouverture c
      left join auth.users u on u.id = c.utilise_par
      left join public.etablissement e on e.id = c.etablissement_id
     order by c.cree_le desc
     limit 300;
end $$;
revoke all on function public.admin_codes_ouverture() from public, anon;
grant execute on function public.admin_codes_ouverture() to authenticated;
