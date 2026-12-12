-- LE NOM DU BAR : quand le promoteur change le nom dans les paramètres (geste NOM_BAR), seul l'état de l'app changeait.
-- Le nom gardé dans la base (celui que lisent la console du fondateur, les invitations et le choix du bar) restait l'ancien.
-- Additif : un déclencheur recopie le nouveau nom dans la base, et on rattrape les bars déjà renommés (le dernier nom noté dans le journal).

create function public.operation_nom_du_bar() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_nom text;
begin
  v_nom := left(btrim(coalesce(new.charge ->> 'nom', '')), 40);
  if length(v_nom) >= 1 then
    update public.etablissement set nom = v_nom where id = new.etablissement_id and nom is distinct from v_nom;
  end if;
  return new;
end;
$$;
revoke all on function public.operation_nom_du_bar() from public, anon, authenticated;
create trigger operation_nom_du_bar after insert on public.operation
  for each row when (new.type = 'NOM_BAR') execute function public.operation_nom_du_bar();

-- rattrapage : le dernier nom noté pour chaque bar
update public.etablissement e
   set nom = d.nom
  from (
    select distinct on (o.etablissement_id) o.etablissement_id, left(btrim(o.charge ->> 'nom'), 40) as nom
      from public.operation o
     where o.type = 'NOM_BAR' and length(btrim(coalesce(o.charge ->> 'nom', ''))) >= 1
     order by o.etablissement_id, o.seq desc
  ) d
 where e.id = d.etablissement_id and e.nom is distinct from d.nom;
