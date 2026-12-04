# Base de données (Supabase / PostgreSQL)

Les fichiers de `migrations/` se jouent dans l'ordre de leur nom. Ils créent les tables, les droits et les règles d'accès du journal d'opérations.

| Fichier | Rôle |
|---|---|
| `20261203000000_base.sql` | tables, règles d'accès (RLS), gardien, journal non modifiable, création d'un bar |
| `20261203000100_droits.sql` | table des 54 gestes réservés au gérant. **Générée** : ne pas modifier à la main, voir `npm run base:generer` |

Ne jamais modifier une migration déjà jouée : en ajouter une nouvelle.

## Avant de s'en servir
- Authentication, Providers, Email : désactiver « Confirm email » pour les essais.
- Seule la clé publique (`anon`) peut aller dans l'application. La clé `service_role` ne va **jamais** dans le code ni dans GitHub.

## Ce qui est prouvé, et ce qui ne l'est pas
Ces fichiers ont été testés sur un PostgreSQL local (voir `tests/` et `docs/phase2-rapport.md`). Ils n'avaient jamais été joués sur un vrai projet Supabase avant leur déploiement.

_Les migrations sont déployées par l'intégration GitHub de Supabase quand `main` reçoit un changement._
