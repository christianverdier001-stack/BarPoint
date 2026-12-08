# Base de données (Supabase / PostgreSQL)

Les fichiers de `migrations/` se jouent dans l'ordre de leur nom. Ils créent les tables, les droits et les règles d'accès du journal d'opérations.

| Fichier | Rôle |
|---|---|
| `20261203000000_base.sql` | tables, règles d'accès (RLS), gardien, journal non modifiable, création d'un bar |
| `20261203000100_droits.sql` | table des 54 premiers gestes réservés au gérant. **Générée** : ne pas modifier à la main, voir `npm run base:generer` |

| `20261205000000_droits_charges.sql` | les 4 gestes des charges du mois (`CHARGE_SAUVER`, `CHARGE_SUPPRIMER`, `CHARGE_PAYER`, `CHARGE_ANNULER_PAIEMENT`). **Générée** aussi : un geste ajouté plus tard va dans un nouveau fichier (voir `LOTS` dans `scripts/generer-droits-sql.mjs`) |
| `20261206000000_droits_imprevus.sql` | les 2 gestes des imprévus du mois (`IMPREVU_AJOUTER`, `IMPREVU_ANNULER`). **Générée** aussi (dernier lot de `LOTS`) |
| `20261207000000_droits_logo.sql` | le geste du logo du bar (`LOGO_BAR`). **Générée** aussi (dernier lot de `LOTS`) |
| `20261209000000_notifications_push.sql` | notifications sur téléphone fermé : tables `appareil_push` et `notification_envoyee` + 4 fonctions (`enregistrer_appareil_push`, `retirer_appareil_push`, `destinataires_push`, `oublier_appareils_push`). Ne fait qu'**ajouter**. Voir `docs/notifications.md` |
| `20261210000000_notifications_push_paiements.sql` | remplace `destinataires_push` pour connaître deux types de plus (`remise_serveur`, `paiement_momo`). Aucune table touchée |
| `20261211000000_notifications_push_paiement_serveur.sql` | remplace `destinataires_push` : type `paiement_serveur` (droit caisse). Aucune table touchée |
| `20261212000000_notifications_push_retour_boisson.sql` | remplace `destinataires_push` : type `retour_boisson` (droit caisse). Aucune table touchée |
| `20261213000000_notifications_push_meme_compte.sql` | remplace `destinataires_push` (paramètre facultatif `p_exclure`) : un 2e téléphone du même compte reçoit aussi. Aucune table touchée |
| `20261214000000_un_bar_par_compte.sql` | `creer_etablissement` : un compte = un bar (un bar = un abonnement). Aucune table ni donnée touchée : un compte qui avait déjà plusieurs bars les garde, il ne peut plus en créer d'autre. Être invité dans un bar ne compte pas |
| `20261215000000_notifications_push_test.sql` | nouvelle fonction `destinataires_test` : le vrai test de notification passe par le serveur, vers les téléphones de la personne qui le demande. Aucune table ni fonction existante touchée |
| `20261216000000_notifications_push_aussi_expediteur.sql` | `destinataires_push` : le téléphone qui fait le geste reçoit aussi la notification (avant, il était écarté). Même signature, `p_exclure` ignoré. Aucune table touchée |
| `20261217000000_notifications_push_promoteur_seul.sql` | `destinataires_push` : seul le promoteur (rôle `gerant`) reçoit les notifications push, jamais un invité (caissier, gérant adjoint). Même signature. Aucune table touchée |
| `20261218000000_notifications_push_ardoise.sql` | `destinataires_push` accepte deux types de plus : `ardoise_prise` et `ardoise_remboursee`. Même signature, même règle (promoteur seul). Aucune table touchée |
| `20261219000000_droits_releve.sql` et `20261219000100_droits_par_geste_releve.sql` | deux nouveaux gestes : `RELEVE` et `RELEVE_ANNULER` (changement d'équipe), droit « point », refusés une fois la journée clôturée, jamais pour un serveur. Générés par `npm run base:generer`. Aucune table touchée |

Ne jamais modifier une migration déjà jouée : en ajouter une nouvelle.

## Avant de s'en servir
- Authentication, Providers, Email : désactiver « Confirm email » pour les essais.
- Seule la clé publique (`anon`) peut aller dans l'application. La clé `service_role` ne va **jamais** dans le code ni dans GitHub.

## Ce qui est prouvé, et ce qui ne l'est pas
Ces fichiers ont été testés sur un PostgreSQL local (voir `tests/` et `docs/phase2-rapport.md`). Ils n'avaient jamais été joués sur un vrai projet Supabase avant leur déploiement.

_Les migrations sont déployées par l'intégration GitHub de Supabase quand `main` reçoit un changement._
