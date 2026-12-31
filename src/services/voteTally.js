/**
 * Décompte des voix du Tribunal du Village (logique pure, testable).
 *
 * Règles appliquées :
 *  - Le Capitaine compte pour 2 voix (règle officielle p.21).
 *  - Le Corbeau ajoute 2 voix de pénalité sur sa cible désignée.
 *  - En cas d'égalité après décompte, le Capitaine *désigne* la victime parmi les
 *    ex-æquo : cette désignation est un acte manuel géré par l'UI (et non un
 *    bris d'égalité automatique), pour ne pas cumuler deux fois son influence.
 *
 * @param {Record<string,string>} dayVotes  { [voterId]: targetId | '' }
 * @param {{captainId?: string|null, corbeauTargetId?: string|null, aliveIds?: string[]|null}} opts
 *        aliveIds : si fourni, la pénalité du Corbeau est ignorée quand sa cible est déjà morte.
 * @returns {{ tally: Record<string,number>, max: number, victims: string[] }}
 */
export function computeVoteTally(dayVotes, { captainId = null, corbeauTargetId = null, aliveIds = null } = {}) {
  const tally = {}

  // Voix de pénalité du Corbeau
  if (corbeauTargetId && (!aliveIds || aliveIds.includes(corbeauTargetId))) {
    tally[corbeauTargetId] = (tally[corbeauTargetId] || 0) + 2
  }

  Object.entries(dayVotes).forEach(([voterId, targetId]) => {
    if (!targetId) return
    const weight = voterId === captainId ? 2 : 1
    tally[targetId] = (tally[targetId] || 0) + weight
  })

  let max = 0
  let victims = []
  Object.entries(tally).forEach(([id, count]) => {
    if (count > max) {
      max = count
      victims = [id]
    } else if (count === max) {
      victims.push(id)
    }
  })

  return { tally, max, victims }
}

/**
 * État d'avancement du vote. Une clé absente = pas encore voté ; une valeur
 * vide ('') = abstention explicite. Les votes de joueurs morts entre-temps sont
 * écartés, et un vote visant un mort est à refaire : sans cela, le nombre de
 * votes ne correspondait plus au nombre de vivants et le Tribunal restait bloqué.
 *
 * @param {Record<string,string>} dayVotes
 * @param {{id: string}[]} alivePlayers
 */
export function getVoteStatus(dayVotes, alivePlayers) {
  const aliveIds = new Set(alivePlayers.map(p => p.id))
  const validVotes = Object.fromEntries(
    Object.entries(dayVotes).filter(([voterId, targetId]) =>
      aliveIds.has(voterId) && (!targetId || aliveIds.has(targetId)))
  )
  const missingIds = alivePlayers.map(p => p.id).filter(id => !(id in validVotes))
  return { validVotes, missingIds, isComplete: missingIds.length === 0 }
}

/** Prochain votant n'ayant pas voté, à partir du votant courant (en boucle), ou null. */
export function nextVoterId(voterIds, missingIds, currentId) {
  const start = voterIds.indexOf(currentId) + 1
  const ordered = [...voterIds.slice(start), ...voterIds.slice(0, start)]
  return ordered.find(id => missingIds.includes(id)) ?? null
}
