// LE dépôt de l'application : le seul endroit où l'on choisit d'où viennent et où vont les données.
// Les écrans ne le voient pas : ils passent par useStore() et dispatch().
//
// Ce qu'un dépôt doit offrir (le contrat) :
//   nom                  texte court, pour les messages
//   charger()            -> { etat, enregistre } | null     relire ce qui est gardé
//   enregistrer(etat)    écrire ; LÈVE une erreur si l'écriture échoue
//   effacer()            retour à la démo
//   executer(etat, geste)-> nouvel état                      appliquer UN geste (il porte déjà son opId et sa date)
//   tester()             -> { ok, durable, dansAppli, adresse }   ce stockage garde-t-il vraiment ?
//
// Aujourd'hui : depotLocal (le téléphone). Un dépôt base de données serait un deuxième fichier à côté,
// avec ce même contrat. IL N'EXISTE PAS ENCORE : ni connexion, ni compte, ni synchronisation, ni file d'attente.
// Quand il existera, `executer` ne sera plus immédiat (réponse du serveur) : ce passage n'est pas fait,
// il demande de revoir comment le composant reçoit le nouvel état (phase 2 et 3 du plan).
import { depotLocal } from './depotLocal.js'

export const depot = depotLocal
