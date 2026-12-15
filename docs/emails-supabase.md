# E-mails de Supabase : en français, avec un code, envoyés depuis barpoiint@gmail.com

Rien de tout ça ne se règle dans le code de l'app : c'est dans le tableau de bord Supabase (projet BarPoint). Le service d'e-mails par défaut de Supabase n'envoie qu'aux membres de l'équipe et très peu par heure : sans le point 1, un vrai promoteur ne reçoit rien.

## 1. Envoyer depuis barpoiint@gmail.com (SMTP personnalisé)
1. Compte Google barpoiint@gmail.com : activer la validation en 2 étapes, puis créer un « mot de passe d'application » (myaccount.google.com, Sécurité, Mots de passe des applications). Google donne 16 lettres. **Ne jamais écrire ce mot de passe dans une conversation ni dans le code** : on le tape seulement dans Supabase.
2. Supabase, Project Settings, Authentication, SMTP Settings, « Enable custom SMTP » :
   - Sender email : `barpoiint@gmail.com`
   - Sender name : `BarPoint`
   - Host : `smtp.gmail.com`
   - Port : `465`
   - Username : `barpoiint@gmail.com`
   - Password : le mot de passe d'application (16 lettres, sans espaces)
   Enregistrer.
3. Authentication, Rate Limits : « Rate limit for sending emails » à 30 par heure ou plus.
4. Limites de Gmail : environ 500 e-mails par jour, et certains messages peuvent finir dans les courriers indésirables. C'est suffisant pour démarrer. Plus tard, un vrai nom de domaine avec Resend ou Brevo est plus sûr.

## 2. Longueur du code
Authentication, Sign In / Providers (ou Providers), Email : « Email OTP Length » = **6**, « Email OTP Expiration » = 3600 (une heure).

## 3. Les modèles (Authentication, Email Templates)
Pour chaque modèle : champ « Subject heading » (l'objet) et « Message body » (le contenu, en mode source HTML). Mets le code `{{ .Token }}` et **aucun lien** (`{{ .ConfirmationURL }}`) dans « Reset Password » et « Magic Link » : l'app demande un code.

### Reset Password (mot de passe oublié)
Objet : `Ton code BarPoint pour changer ton mot de passe`
```html
<h2>Change ton mot de passe</h2>
<p>Tu as demandé à changer ton mot de passe BarPoint. Voici ton code :</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;">{{ .Token }}</p>
<p>Écris-le dans l’application. Il est valable une heure.</p>
<p>Si ce n’est pas toi, ignore ce message : ton mot de passe ne change pas.</p>
```

### Magic Link (vérifier l'adresse e-mail ajoutée à un compte par numéro)
Objet : `Ton code de vérification BarPoint`
```html
<h2>Vérifie ton adresse e-mail</h2>
<p>Voici ton code de vérification BarPoint :</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;">{{ .Token }}</p>
<p>Écris-le dans l’application. Il est valable une heure.</p>
<p>Si ce n’est pas toi, ignore ce message.</p>
```

### Confirm sign up (confirmation d'un nouveau compte, si elle est activée un jour)
Ici on garde un **lien**, pas un code : l'app n'a pas d'écran pour taper un code à l'inscription (le code ne sert qu'au mot de passe oublié et à la vérification de l'adresse ajoutée dans Paramètres). Vérifie aussi, dans Authentication, URL Configuration, que le « Site URL » est `https://bar-poiint.vercel.app`.
Objet : `Confirme ton adresse e-mail BarPoint`
```html
<h2>Confirme ton adresse e-mail</h2>
<p>Bienvenue sur BarPoint. Touche le lien ci-dessous pour confirmer cette adresse et terminer ton inscription.</p>
<p><a href="{{ .ConfirmationURL }}">Confirmer mon adresse e-mail</a></p>
<p>Si ce n’est pas toi, ignore ce message.</p>
```

### Change Email Address
BarPoint ne l'utilise pas (l'adresse ajoutée à un compte par numéro est enregistrée directement par la base). On garde un **lien**, comme dans le modèle par défaut.
Objet : `Confirme ta nouvelle adresse e-mail BarPoint`
```html
<h2>Confirme ta nouvelle adresse e-mail</h2>
<p>Touche le lien ci-dessous pour confirmer {{ .NewEmail }} comme nouvelle adresse e-mail de ton compte BarPoint.</p>
<p><a href="{{ .ConfirmationURL }}">Confirmer ma nouvelle adresse</a></p>
<p>Si tu n’as pas demandé ce changement, ignore ce message.</p>
```

### Reauthentication
Objet : `Ton code de sécurité BarPoint`
```html
<h2>Code de sécurité</h2>
<p>Voici ton code :</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;">{{ .Token }}</p>
```

### Invite user (BarPoint n'utilise pas ce modèle : les invitations passent par un code WhatsApp)
Objet : `Tu es invité sur BarPoint`
```html
<h2>Tu es invité sur BarPoint</h2>
<p>Touche le lien pour créer ton compte :</p>
<p><a href="{{ .ConfirmationURL }}">Créer mon compte</a></p>
```

### Notifications de sécurité (s'il y en a : mot de passe changé, adresse changée…)
Les traduire de la même façon, par exemple objet `Ton mot de passe BarPoint a été changé` et texte `Le mot de passe de ton compte BarPoint vient d’être changé. Si ce n’est pas toi, écris-nous tout de suite sur WhatsApp.`

## 4. Vérifier
Depuis l'app : « Se connecter », « Mot de passe oublié » avec ta propre adresse. L'e-mail doit arriver de « BarPoint », en français, avec un code et sans lien.
