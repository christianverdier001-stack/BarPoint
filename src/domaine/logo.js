// Le logo du bar : une petite image gardée dans le bar lui-même (texte « data: »), pour s'afficher en haut de l'application.
// Pur : aucune dépendance. L'écran réduit l'image avant de l'envoyer ici ; cette règle ne fait que refuser ce qui est trop gros ou pas une image.
export const LOGO_MAX = 120000 // caractères (environ 90 Ko) : assez pour un logo net, trop peu pour alourdir la synchro
export const logoValide = (s) => s === '' || (typeof s === 'string' && s.length <= LOGO_MAX && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s))
