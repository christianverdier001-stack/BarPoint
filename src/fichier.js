// Propose un fichier au téléphone. Dans la page publiée sur claude.ai, c'est la plateforme qui le propose ;
// dans le fichier BarPoint.html, c'est le navigateur. Résultat : 'ok', 'annule' ou une erreur lancée.
export async function proposerFichier(nom, contenu, mime = 'text/plain;charset=utf-8') {
  try {
    const dl = window.claude?.use ? await window.claude.use('downloads') : null
    if (dl) {
      await dl.save({ filename: nom, data: contenu })
      return 'ok'
    }
    const url = URL.createObjectURL(new Blob([contenu], { type: mime }))
    const a = document.createElement('a')
    a.href = url
    a.download = nom
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return 'ok'
  } catch (e) {
    if (e?.code === 'declined') return 'annule'
    throw e
  }
}
