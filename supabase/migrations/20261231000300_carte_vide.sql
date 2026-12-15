-- Un bar créé à partir de maintenant démarre avec une carte VIDE : c'est le promoteur qui enregistre lui-même ses boissons et ses plats.
-- Les bars qui existent déjà gardent leur carte de départ (leur état est reconstruit à partir d'elle : la retirer casserait leurs ventes).
-- Additif : une colonne, rien n'est supprimé ni modifié.
alter table public.etablissement add column if not exists carte_vide boolean not null default false;
alter table public.etablissement alter column carte_vide set default true;
