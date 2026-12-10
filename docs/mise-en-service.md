# Mise en service de BarPoint

Ce que le code fait déjà : voir `docs/phase3-rapport.md`. Ici : ce qu'il faut faire, une fois, **depuis un navigateur**, pour que des bars l'utilisent.

## 1. Mettre l'application en ligne (Vercel, environ 10 minutes)

Vercel construit et publie l'app **tout seul** à chaque envoi sur GitHub (branche `main`). Le fichier `vercel.json` du dépôt contient déjà les réglages (commande, dossier, en-têtes de sécurité).

**À savoir avant (plans gratuits conservés, choix du propriétaire)** : le plan Vercel « Hobby » est, dans ses conditions d'utilisation, réservé à un usage **non commercial**. Si BarPoint est vendu à des bars, Vercel peut suspendre le site. Plan de secours : le dépôt se publie à l'identique chez Netlify ou Cloudflare Pages (gratuits, commercial permis, `public/_headers` est déjà prêt) en une dizaine de minutes.

1. Va sur **vercel.com**, connecte-toi avec **GitHub** (**Continue with GitHub**).
2. **Add New**, **Project**, choisis le dépôt **BarPoint** (**Import**). Si le dépôt n'apparaît pas : **Adjust GitHub App Permissions** et donne l'accès à BarPoint.
3. Les réglages se remplissent seuls (Framework **Vite**, commande `npm run build`, dossier `dist`). Ne change rien.
4. Ouvre **Environment Variables** et ajoute ces deux variables (pour Production) :
   - `VITE_SUPABASE_URL` = `https://pjugenjfdrsdnwdflcch.supabase.co`
   - `VITE_SUPABASE_KEY` = ta clé **publishable** (celle qui commence par `sb_publishable_`). Elle est faite pour être publique.
   - **Jamais** la clé « secret » ou « service_role » : elle donnerait tous les droits sur tes données.
5. **Deploy**. Au bout d'une minute, Vercel te donne une adresse en `….vercel.app`.
6. Dis-moi cette adresse : je vérifie le site de l'extérieur (en-têtes de sécurité, installation, ouverture sans réseau).

Plus tard, pour une adresse à toi (ex. `app.tonbar.bj`) : **Settings**, **Domains**.

## Publier une mise à jour (et ce que voient les gérants)

Tu pousses sur `main` : Vercel reconstruit et publie tout seul. Chaque construction reçoit un identifiant unique, écrit dans l'app et dans le fichier `/version.json` du site. Les téléphones et ordinateurs qui ont BarPoint ouvert (ou installé) redemandent ce fichier peu après l'ouverture, chaque minute tant que l'app est visible, et à chaque retour dans l'app. Si l'identifiant a changé, un bandeau **« Nouvelle version disponible »** apparaît en haut de l'écran, avec **Mettre à jour maintenant** ou **Plus tard** (il revient 10 minutes plus tard). Au clic, l'app récupère la nouvelle version complète puis se relance ; les données ne sont pas touchées (elles sont gardées sur le téléphone et dans le nuage). Ça marche pareil sur Android, iPhone et ordinateur. Sans réseau, rien ne s'affiche. La présentation de la première visite masque le bandeau pour ne pas cacher le bouton « Passer ». Limite : un téléphone qui a une version d'avant cette fonction ne peut pas être prévenu une première fois ; il se met à jour normalement à une ouverture suivante, puis les suivantes seront annoncées.

## 2. Réglages Supabase

- **Authentication, URL Configuration** : mets **Site URL** = l'adresse de ton site Vercel. Elle servira dès qu'un e-mail contiendra un lien.
- **Plan gratuit conservé (choix du propriétaire).** Deux conséquences :
  - **Mise en pause.** Supabase met un projet gratuit en pause après environ une semaine sans activité. Un bar qui sert chaque jour n'est pas concerné : ses requêtes comptent comme de l'activité. Le risque existe en cas de fermeture d'une semaine ou plus, ou pendant les essais. Si le projet est en pause : Supabase, **Restore project** (les données sont conservées 90 jours). Pour l'éviter sans payer, Vercel appelle `/api/ping` une fois par jour vers 5 h 17 UTC (`crons` dans `vercel.json`, code dans `api/ping.js`) : une seule requête à la base, sans rien lire ni écrire, avec la clé publique uniquement. Ça dépend du site Vercel (s'il est suspendu, l'appel s'arrête) et je n'ai pas de confirmation écrite de Supabase que cette requête compte comme activité : en cas de doute, ouvre l'app et connecte-toi au moins une fois par semaine. Pour vérifier qu'il tourne : Vercel, ton projet, **Settings, Cron Jobs** (il s'affiche après le prochain déploiement).
  - **Pas de sauvegarde automatique côté serveur.** Ce qui la remplace (Menu, Paramètres, Sauvegarde et copies, « Copie automatique » : chaque jour, chaque semaine, chaque mois ou jamais ; semaine par défaut) : (1) chaque téléphone garde une copie complète du bar, et, pour un bar non synchronisé, les 5 dernières copies automatiques (elles sauvent d'une fausse manœuvre, pas d'un téléphone perdu), (2) **Menu, Sauvegarde** exporte un fichier que le gérant range ailleurs (l'app le rappelle selon la fréquence choisie ; un site web ne peut pas ranger un fichier tout seul ailleurs), (3) le journal en base ne s'efface jamais. Ce n'est **pas** une vraie sauvegarde : si le projet Supabase était supprimé ou corrompu, seules ces copies sauvent les données. Acceptable pour des essais ; pour un bar qui dépend de BarPoint, le plan **Pro** (environ 25 $ par mois) devient le bon réflexe.
- **« Confirm email »** : il est **désactivé** aujourd'hui. Conséquence : n'importe qui peut créer un compte avec n'importe quelle adresse, sans la prouver. L'activer est inutile tant qu'il n'y a pas un service d'envoi d'e-mails à toi (le service intégré à Supabase n'envoie qu'aux membres de ton équipe Supabase). Quand tu auras un domaine et un service d'envoi (Resend, Brevo...), on branchera les e-mails, puis on activera la confirmation.
- **Mot de passe oublié** : pas de réinitialisation automatique pour la même raison. En attendant, tu le fais à la main : **Authentication, Users**, ouvre le compte, **Send password recovery** ou change le mot de passe.

## Charges du mois (loyer, électricité, eau, internet)

Menu, **Charges du mois**. Le gérant y met ses charges fixes (nom, montant habituel, jour de paiement facultatif) et marque chacune « payée » avec le vrai montant (l'électricité change chaque mois). L'accueil prévient 3 jours avant l'échéance, et **Rapports**, sur la page d'un mois, donne le résultat **après charges**. Ces charges ne touchent ni le tiroir ni le bénéfice du soir.

**Pour un bar en ligne, la base doit connaître les 4 nouveaux gestes** : la migration `20261205000000_droits_charges.sql` est jouée par l'intégration GitHub de Supabase quand `main` reçoit le changement. Vérification : Supabase, **Database, Migrations** doit lister `20261205000000`. Tant qu'elle n'est pas jouée, un bar en ligne voit ses ajouts de charges refusés (message « la base a refusé une action ») ; un bar sur un seul téléphone n'est pas concerné.

**Imprévus du mois** (une dépense d'un seul mois : panne, réparation, amende) : même principe, avec la migration `20261206000000_droits_imprevus.sql` (2 gestes : `IMPREVU_AJOUTER`, `IMPREVU_ANNULER`). Vérification : Database, Migrations doit lister `20261206000000`. Les imprévus se saisissent dans Menu, Charges du mois, rubrique « Imprévus du mois », et sont retirés du bénéfice du mois dans Rapports.

**Logo du bar** (Paramètres, « Logo du bar ») : migration `20261207000000_droits_logo.sql` (1 geste : `LOGO_BAR`). Vérification : Database, Migrations doit lister `20261207000000`. Tant qu'elle n'est pas jouée, un bar en ligne voit son logo refusé par la base ; le logo reste alors seulement sur ce téléphone. L'image est réduite sur le téléphone (320 pixels au plus, moins de 120 000 caractères) avant d'être gardée.

## 3. Données de test

Les tests créent de vrais comptes (`test-barpoint-…@gmail.com`) et de vrais bars. Pour tout nettoyer, dans **SQL Editor** de Supabase :

```sql
select public.nettoyer_donnees_de_test();
```

Elle ne supprime que les comptes dont l'adresse commence par `test-barpoint-` et qui finit par `@gmail.com`, et les bars dont **tous** les membres sont de tels comptes. Un vrai bar n'est jamais touché. (Elle a déjà tourné une fois automatiquement.)

**Nettoyage automatique des tests réels.** `tests/lancer-ui-nuage.sh` supprime lui-même les bars et comptes de test à la fin de chaque suite, par la fonction `admin_nettoyer_tests()` (fondateur seulement, elle couvre aussi les invitations, les appareils de notification et les adresses `@example.com`). Elle a besoin du mot de passe du compte fondateur dans l'environnement de la commande (`FOND_MDP='…' bash tests/lancer-ui-nuage.sh …`). Il n'est jamais écrit dans un fichier. Sans lui, le script le dit (« NETTOYAGE NON FAIT ») et les bars de test restent.

## 4. Recette sur un vrai téléphone Android (30 minutes, à faire avant le premier bar)

Aucun de mes tests n'a tourné sur un vrai téléphone. Fais cette liste sur le téléphone du gérant, avec **Chrome**, en ouvrant l'adresse Vercel (jamais un fichier reçu sur WhatsApp).

1. Ouvre l'adresse. Menu de Chrome, **Installer l'application** (ou **Ajouter à l'écran d'accueil**). L'icône BarPoint apparaît.
2. Ouvre BarPoint depuis l'icône. Il s'ouvre en plein écran, sans barre d'adresse.
3. **Menu, Paramètres, Compte et synchronisation** : crée ton compte (e-mail et mot de passe d'au moins 6 caractères), puis **Créer ce bar en ligne**. La pastille en haut passe à **Synchronisé**.
4. **Équipe** : ajoute un serveur. **Stock** : ajoute des casiers. **Caisse** : fais une prise, puis encaisse-la. La pastille reste « Synchronisé ».
5. **Mets le téléphone en mode avion.** Fais deux prises. La pastille dit « à envoyer » ou « Hors ligne », mais tu peux continuer.
6. **Ferme complètement l'app** (retire-la des applications récentes), rouvre-la, toujours en mode avion : elle s'ouvre, tes deux prises sont là.
7. **Désactive le mode avion.** En quelques secondes, la pastille repasse à **Synchronisé**.
8. Essaie de **clôturer** pendant une coupure (mode avion, une prise, puis Le Point) : l'app refuse et explique.
9. Sur **un deuxième téléphone** (ou un ordinateur), connecte-toi avec le même compte, **Mes bars**, ouvre le bar : tout est là.
10. Laisse la journée **ouverte** (ne clôture pas) et regarde le lendemain après 6 h : rien ne se clôture tout seul. Tu fais le point quand tu veux (Le Point, « Clôturer la journée »), puis « Nouvelle journée ».

Si une étape échoue, note laquelle, l'heure, le modèle du téléphone et envoie-moi une capture : je corrige.

## 5. Ce qui n'existe pas encore (à savoir avant de vendre)

- **Pas de compte pour les serveurs** (décision D1 : ils restent des fiches ; le gérant ou la personne au comptoir note pour eux).
- **Un bar déjà noté sur un téléphone n'est pas importé** dans un bar en ligne (décision D16 : on repart propre). Le bar en ligne démarre vide.
- **Pas de réinitialisation de mot de passe par e-mail** ni de confirmation d'e-mail (voir plus haut).
- **Pas d'intégration Mobile Money automatique** : le gérant vérifie lui-même sur son téléphone (écran Mobile Money).
- **Pas testé sur un vrai réseau mobile instable** : les coupures sont simulées.
- Une action refusée par la base (par exemple une journée clôturée depuis un autre téléphone) est perdue : la raison s'affiche et l'écran se recale sur la base.

## 6. Relancer les tests (pour un développeur)

Dossier `tests/` : `lancer.sh` (règles métier), `lancer-base.sh` (base PostgreSQL locale, 5 fichiers de tests), `lancer-ui.sh` (navigateur), `lancer-ui-pwa.sh` (installation et hors ligne), `lancer-ui-nuage.sh` (contre le vrai projet Supabase : **crée des données de test**, variable `SUPABASE_KEY` requise). Les scripts `sabotage-*.sh` cassent volontairement le code pour prouver que les tests savent échouer.
