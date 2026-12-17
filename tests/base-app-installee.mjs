// « App installée » : la base se souvient qu'un compte a installé BarPoint (par genre d'appareil), pour lui dire de l'ouvrir depuis l'icône.
// Sur un vrai PostgreSQL local.
import { admin, req, T, bilan, creerUtilisateur } from './base-lib.mjs'

const A = await creerUtilisateur('install-a'), B = await creerUtilisateur('install-b')
const connue = async (u, p) => (await req(u, 'select public.app_installee_connue($1) as v', [p])).rows?.[0]?.v

T('AI1', 'Avant toute ouverture de l’app installée : rien n’est connu', 'false', String(await connue(A, 'ios')), (await connue(A, 'ios')) === false)
const s = await req(A, 'select public.signaler_app_installee($1)', ['ios'])
T('AI2', 'L’app installée sur iPhone signale son ouverture : le compte la connaît ensuite sur iOS', 'true', `${s.error ? s.error.message : 'ok'} ${await connue(A, 'ios')}`, !s.error && (await connue(A, 'ios')) === true)
T('AI3', 'Mais pas sur un autre genre d’appareil (Android, ordinateur) : pas de fausse alerte', 'false, false', `${await connue(A, 'android')}, ${await connue(A, 'pc')}`, (await connue(A, 'android')) === false && (await connue(A, 'pc')) === false)
T('AI4', 'Un autre compte ne voit pas celui d’un voisin', 'false', String(await connue(B, 'ios')), (await connue(B, 'ios')) === false)
await req(A, 'select public.signaler_app_installee($1)', ['ios'])
const n = Number((await admin('select count(*) n from public.app_installee where utilisateur = $1', [A])).rows[0].n)
T('AI5', 'Signaler deux fois ne fait qu’une seule ligne (pas de doublon)', '1', String(n), n === 1)
await admin("update public.app_installee set vu_le = now() - interval '91 days' where utilisateur = $1", [A])
T('AI6', 'Une app non ouverte depuis plus de 90 jours est oubliée (désinstallée, sans doute)', 'false', String(await connue(A, 'ios')), (await connue(A, 'ios')) === false)
await req(A, 'select public.signaler_app_installee($1)', ['ios'])
await req(A, 'select public.oublier_app_installee($1)', ['ios'])
T('AI7', '« Je ne l’ai plus » : la ligne est effacée', 'false', String(await connue(A, 'ios')), (await connue(A, 'ios')) === false)
const mauvais = await req(A, 'select public.signaler_app_installee($1)', ['windows-phone'])
T('AI8', 'Un genre d’appareil inventé est refusé', 'refus', mauvais.error ? 'refus' : 'accepté', !!mauvais.error)
const anon = await req(null, 'select public.signaler_app_installee($1)', ['ios'])
const anon2 = await req(null, 'select public.app_installee_connue($1)', ['ios'])
T('AI9', 'Sans compte connecté : refusé (signaler et lire)', 'refus, refus', `${anon.error ? 'refus' : 'accepté'}, ${anon2.error ? 'refus' : 'accepté'}`, !!anon.error && !!anon2.error)
const direct = await req(A, 'select * from public.app_installee')
const ecriture = await req(A, "insert into public.app_installee (utilisateur, plateforme) values ($1, 'pc')", [B])
T('AI10', 'La table est fermée : ni lecture ni écriture directe (même pour son propre compte)', 'refus, refus', `${direct.error ? 'refus' : 'accepté'}, ${ecriture.error ? 'refus' : 'accepté'}`, !!direct.error && !!ecriture.error)
await req(B, 'select public.signaler_app_installee($1)', ['pc'])
await admin('delete from auth.users where id = $1', [B])
const reste = Number((await admin('select count(*) n from public.app_installee where utilisateur = $1', [B])).rows[0].n)
T('AI11', 'Supprimer un compte efface aussi sa ligne', '0', String(reste), reste === 0)
bilan('base-app-installee')
