# Mise en service de BarPoint

Ce que le code fait déjà : voir `docs/phase3-rapport.md`. Ici : ce qu'il faut faire, une fois, **depuis un navigateur**, pour que des bars l'utilisent.

## 1. Mettre l'application en ligne (Netlify, environ 10 minutes)

Netlify construit et publie l'app **tout seul** à chaque envoi sur GitHub (branche `main`). Le fichier `netlify.toml` du dépôt contient déjà les réglages.

1. Va sur **app.netlify.com**, ouvre ton site **bar-point**.
   Il sert aujourd'hui une ancienne version envoyée à la main : il n'est pas relié au dépôt.
2. **Site configuration**, puis **Build & deploy**, puis **Continuous deployment**, puis **Link repository** (ou « Link site to Git »). Choisis **GitHub**, le dépôt **BarPoint**, la branche **main**.
   Si Netlify ne propose pas de lier un site envoyé à la main : **Add new project**, **Import an existing project**, **GitHub**, dépôt **BarPoint**. Tu auras une nouvelle adresse (tu pourras la renommer dans Site configuration).
3. Les réglages de construction se remplissent seuls (commande `npm run build`, dossier `dist`). Ne change rien.
4. **Environment variables**, ajoute ces deux variables (pour « Builds ») :
   - `VITE_SUPABASE_URL` = `https://pjugenjfdrsdnwdflcch.supabase.co`
   - `VITE_SUPABASE_KEY` = ta clé **publishable** (celle qui commence par `sb_publishable_`). Elle est faite pour être publique.
   - **Jamais** la clé « secret » ou « service_role » : elle donnerait tous les droits sur tes données.
5. Lance un déploiement (**Deploys**, **Trigger deploy**, **Clear cache and deploy site**).
6. Dis-moi quand c'est fait : je vérifie l'adresse de l'extérieur (en-têtes de sécurité, installation, ouverture sans réseau).

## 2. Réglages Supabase

- **Authentication, URL Configuration** : mets **Site URL** = l'adresse de ton site Netlify. Elle servira dès qu'un e-mail contiendra un lien.
- **Plan** : le plan gratuit **met le projet en pause après environ une semaine sans activité** et n'a **pas de sauvegarde automatique**. Pour un vrai bar, passe en **Pro** (environ 25 $ par mois : pas de pause, sauvegardes quotidiennes). À faire **avant** le premier bar réel.
- **« Confirm email »** : il est **désactivé** aujourd'hui. Conséquence : n'importe qui peut créer un compte avec n'importe quelle adresse, sans la prouver. L'activer est inutile tant qu'il n'y a pas un service d'envoi d'e-mails à toi (le service intégré à Supabase n'envoie qu'aux membres de ton équipe Supabase). Quand tu auras un domaine et un service d'envoi (Resend, Brevo...), on branchera les e-mails, puis on activera la confirmation.
- **Mot de passe oublié** : pas de réinitialisation automatique pour la même raison. En attendant, tu le fais à la main : **Authentication, Users**, ouvre le compte, **Send password recovery** ou change le mot de passe.

## 3. Données de test

Les tests créent de vrais comptes (`test-barpoint-…@gmail.com`) et de vrais bars. Pour tout nettoyer, dans **SQL Editor** de Supabase :

```sql
select public.nettoyer_donnees_de_test();
```

Elle ne supprime que les comptes dont l'adresse commence par `test-barpoint-` et qui finit par `@gmail.com`, et les bars dont **tous** les membres sont de tels comptes. Un vrai bar n'est jamais touché. (Elle a déjà tourné une fois automatiquement.)

## 4. Recette sur un vrai téléphone Android (30 minutes, à faire avant le premier bar)

Aucun de mes tests n'a tourné sur un vrai téléphone. Fais cette liste sur le téléphone du gérant, avec **Chrome**, en ouvrant l'adresse Netlify (jamais un fichier reçu sur WhatsApp).

1. Ouvre l'adresse. Menu de Chrome, **Installer l'application** (ou **Ajouter à l'écran d'accueil**). L'icône BarPoint apparaît.
2. Ouvre BarPoint depuis l'icône. Il s'ouvre en plein écran, sans barre d'adresse.
3. **Menu, Compte et synchronisation** : crée ton compte (e-mail et mot de passe d'au moins 6 caractères), puis **Créer ce bar en ligne**. La pastille en haut passe à **Synchronisé**.
4. **Équipe** : ajoute un serveur. **Stock** : ajoute des casiers. **Caisse** : fais une prise, puis encaisse-la. La pastille reste « Synchronisé ».
5. **Mets le téléphone en mode avion.** Fais deux prises. La pastille dit « à envoyer » ou « Hors ligne », mais tu peux continuer.
6. **Ferme complètement l'app** (retire-la des applications récentes), rouvre-la, toujours en mode avion : elle s'ouvre, tes deux prises sont là.
7. **Désactive le mode avion.** En quelques secondes, la pastille repasse à **Synchronisé**.
8. Essaie de **clôturer** pendant une coupure (mode avion, une prise, puis Point du Soir) : l'app refuse et explique.
9. Sur **un deuxième téléphone** (ou un ordinateur), connecte-toi avec le même compte, **Mes bars**, ouvre le bar : tout est là.
10. Laisse une prise **non payée** à la fin de la soirée et vérifie le lendemain après 6 h : le bandeau « clôturée automatiquement à 6 h » apparaît.

Si une étape échoue, note laquelle, l'heure, le modèle du téléphone et envoie-moi une capture : je corrige.

## 5. Ce qui n'existe pas encore (à savoir avant de vendre)

- **Pas de compte pour les serveurs** (décision D1 : ils restent des fiches ; le gérant ou la personne au comptoir note pour eux).
- **Un bar déjà noté sur un téléphone n'est pas importé** dans un bar en ligne (décision D16 : on repart propre). Le bar en ligne démarre vide.
- **Pas de réinitialisation de mot de passe par e-mail** ni de confirmation d'e-mail (voir plus haut).
- **Pas d'intégration Mobile Money automatique** : le gérant vérifie lui-même sur son téléphone (écran Mobile Money).
- **Pas testé sur un vrai réseau mobile instable** : les coupures sont simulées.
- Une action refusée par la base (par exemple une soirée clôturée depuis un autre téléphone) est perdue : la raison s'affiche et l'écran se recale sur la base.

## 6. Relancer les tests (pour un développeur)

Dossier `tests/` : `lancer.sh` (règles métier), `lancer-base.sh` (base PostgreSQL locale, 5 fichiers de tests), `lancer-ui.sh` (navigateur), `lancer-ui-pwa.sh` (installation et hors ligne), `lancer-ui-nuage.sh` (contre le vrai projet Supabase : **crée des données de test**, variable `SUPABASE_KEY` requise). Les scripts `sabotage-*.sh` cassent volontairement le code pour prouver que les tests savent échouer.
