import { useEffect, useRef, useState } from 'react'
import { useGameStore, ROLE_BY_ID } from '../../../store/useGameStore'
import { computeVoteTally, getVoteStatus, nextVoterId } from '../../../services/voteTally'
import { useFocusTrap } from '../../../hooks/useFocusTrap'
import './TribunalVote.css'

// Hors composant pour rester compatible avec la règle react-hooks/purity :
// un tirage aléatoire n'est déclenché que depuis un gestionnaire onClick.
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

/* Le votant suivant est sélectionné automatiquement : un double toucher
   involontaire ne doit pas enregistrer aussi le vote de ce dernier. */
const DOUBLE_TAP_GUARD_MS = 350

/**
 * Tribunal plein écran, pensé pour le MJ qui tient la tablette :
 * à gauche les votants, à droite un gros bouton par joueur. Un toucher par
 * vote, puis passage automatique au votant suivant. Le verdict reste toujours
 * visible en bas. (Remplace les listes déroulantes, dont « Abstention »,
 * affichée par défaut, n'était jamais enregistrée.)
 */
export default function TribunalVote({ alive, isAiVotingLoading, handlePlushiesVote, setQaModalPlushId, onClose }) {
  const {
    players, dayVotes, captainId, corbeauTargetId, qaScoringData,
    setDayVotes, setIsVoting, setTribunalLocked, saveHistory, pushToJournal, eliminatePlayer,
  } = useGameStore()

  const humans = alive.filter(p => !p.isPlush)
  const plushies = alive.filter(p => p.isPlush)
  const humanIds = humans.map(p => p.id)

  const { validVotes, missingIds, isComplete } = getVoteStatus(dayVotes, alive)
  const { tally, max, victims } = computeVoteTally(validVotes, {
    captainId, corbeauTargetId, aliveIds: alive.map(p => p.id),
  })

  // Votant choisi à la main (correction) ; sinon le premier qui n'a pas voté.
  const [pickedVoterId, setPickedVoterId] = useState(null)
  const voterId = humanIds.includes(pickedVoterId) ? pickedVoterId : nextVoterId(humanIds, missingIds, null)
  const voter = humans.find(p => p.id === voterId) ?? null

  const [tieBreakId, setTieBreakId] = useState(null) // égalité en cours d'arbitrage par le Capitaine IA
  const tieTimerRef = useRef(null)
  useEffect(() => () => clearTimeout(tieTimerRef.current), [])

  const lastVoteAtRef = useRef(0)
  const panelRef = useRef(null)
  const activeVoterRef = useRef(null)
  useFocusTrap(panelRef, true, tieBreakId ? undefined : onClose)
  useEffect(() => { activeVoterRef.current?.scrollIntoView({ block: 'nearest' }) }, [voterId])

  const nameOf = (id) => players.find(p => p.id === id)?.name ?? '?'
  const humansMissing = humanIds.filter(id => missingIds.includes(id)).length
  const plushMissing = plushies.some(p => missingIds.includes(p.id))
  const captain = alive.find(p => p.id === captainId) ?? null

  const castVote = (targetId, e) => {
    if (!voter || tieBreakId) return
    if (e.timeStamp - lastVoteAtRef.current < DOUBLE_TAP_GUARD_MS) return
    lastVoteAtRef.current = e.timeStamp
    setDayVotes({ ...validVotes, [voter.id]: targetId })
    setPickedVoterId(nextVoterId(humanIds, missingIds.filter(id => id !== voter.id), voter.id))
  }

  const closeTribunal = () => {
    setIsVoting(false)
    setTribunalLocked(true)
  }

  const condemn = (targetId, message) => {
    saveHistory()
    eliminatePlayer(targetId, 'vote')
    pushToJournal(message, 'death')
    closeTribunal()
  }

  const handleExecute = () => {
    const target = players.find(p => p.id === victims[0])
    condemn(victims[0], `Le village s'est réuni au tribunal et a éliminé ${target?.name} (${ROLE_BY_ID[target?.roleId]?.name}).`)
  }

  const handleNoExecution = () => {
    saveHistory()
    pushToJournal(`Le village n'est pas parvenu à s'accorder. Personne n'est exécuté ce jour.`, 'phase')
    closeTribunal()
  }

  const handleAiTieBreak = () => {
    const others = victims.filter(id => id !== captainId)
    const chosen = pickRandom(others.length > 0 ? others : victims)
    setTieBreakId(chosen)
    tieTimerRef.current = setTimeout(() => {
      condemn(chosen, `⚖️ Égalité au vote : Le Capitaine IA (${captain?.name}) a tranché pour éliminer ${nameOf(chosen)}.`)
    }, 2000)
  }

  const renderVoter = (p) => {
    const hasVoted = p.id in validVotes
    const targetId = validVotes[p.id]
    const choice = !hasVoted ? 'À voter' : targetId ? `→ ${nameOf(targetId)}` : "S'abstient"
    const content = (
      <>
        <span className="tribunal-voter__name">
          {p.isPlush && <span aria-hidden="true">🧸 </span>}{p.name}
          {p.id === captainId && <span title="Capitaine : 2 voix"> 🎖️×2</span>}
        </span>
        <span className={`tribunal-voter__choice${hasVoted ? ' done' : ''}`}>{choice}</span>
      </>
    )
    if (p.isPlush) {
      return (
        <div key={p.id} className="tribunal-voter plush">
          {content}
          {hasVoted && qaScoringData[p.id] && (
            <button className="tribunal-audit" onClick={() => setQaModalPlushId(p.id)} aria-label={`Audit du vote de ${p.name}`}>📊</button>
          )}
        </div>
      )
    }
    const isActive = p.id === voterId
    return (
      <button
        key={p.id}
        ref={isActive ? activeVoterRef : undefined}
        type="button"
        className={`tribunal-voter${isActive ? ' active' : ''}`}
        aria-pressed={isActive}
        onClick={() => setPickedVoterId(p.id)}
      >
        {content}
      </button>
    )
  }

  const renderVerdict = () => {
    if (tieBreakId) return <p>🤖 Le Capitaine {captain?.name} désigne <strong>{nameOf(tieBreakId)}</strong>…</p>
    if (!isComplete) {
      return <p role="status">{alive.length - missingIds.length} / {alive.length} votes enregistrés</p>
    }
    if (max === 0) {
      return (
        <>
          <p>Le village s'est entièrement abstenu.</p>
          <button className="btn-ink" onClick={handleNoExecution}>⚖️ Aucune exécution</button>
        </>
      )
    }
    if (victims.length === 1) {
      return (
        <>
          <p><strong>{nameOf(victims[0])}</strong> est condamné(e) avec {max} voix.</p>
          <button className="btn-ink" onClick={handleExecute}>🪓 Exécuter</button>
        </>
      )
    }
    if (!captain) {
      return (
        <>
          <p>⚖️ Égalité : <strong>{victims.map(nameOf).join(', ')}</strong>. Aucun Capitaine pour trancher : corrigez un vote ou renoncez.</p>
          <button className="btn-ink" onClick={handleNoExecution}>Aucune exécution</button>
        </>
      )
    }
    return (
      <>
        <p>⚖️ Égalité : le Capitaine <strong>{captain.name}</strong> tranche.</p>
        {victims.map(id => (
          <button key={id} className="btn-ink" onClick={() => condemn(id, `Le Capitaine a tranché l'égalité : ${nameOf(id)} est condamné(e).`)}>
            🪓 {nameOf(id)}
          </button>
        ))}
        {captain.isPlush && <button className="btn-ghost" onClick={handleAiTieBreak}>🤖 Décision IA</button>}
      </>
    )
  }

  return (
    <div className="tribunal-overlay">
      <div className="tribunal parchment-panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="tribunal-title">
        <header className="tribunal-header">
          <h2 id="tribunal-title">⚖️ Tribunal du Village</h2>
          <button className="btn-ghost" onClick={onClose} disabled={!!tieBreakId}>↩ Retour au débat</button>
        </header>

        <div className="tribunal-body">
          <div className="tribunal-voters" role="group" aria-label="Votants">
            {humans.map(renderVoter)}
            {plushies.map(renderVoter)}
          </div>

          <div className="tribunal-ballot">
            <p className="tribunal-prompt" aria-live="polite">
              {voter
                ? <>Pour qui vote <strong>{voter.name}</strong> ?</>
                : 'Votes enregistrés. Touchez un votant pour corriger.'}
            </p>
            <div className="tribunal-targets" role="group" aria-label="Choix du vote">
              {alive.map(p => {
                const isChoice = !!voter && validVotes[voter.id] === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`tribunal-target${isChoice ? ' on' : ''}`}
                    disabled={!voter || p.id === voter.id || !!tieBreakId}
                    aria-pressed={isChoice}
                    onClick={(e) => castVote(p.id, e)}
                  >
                    <span className="tribunal-target__name">
                      {p.name}{p.id === corbeauTargetId && <span title="Marque du Corbeau : 2 voix"> 🐦</span>}
                    </span>
                    {tally[p.id] > 0 && <span className="tribunal-target__count" aria-label={`${tally[p.id]} voix`}>{tally[p.id]}</span>}
                  </button>
                )
              })}
              <button
                type="button"
                className={`tribunal-target abstain${voter && validVotes[voter.id] === '' ? ' on' : ''}`}
                disabled={!voter || !!tieBreakId}
                onClick={(e) => castVote('', e)}
              >
                🤐 S'abstient
              </button>
            </div>
          </div>
        </div>

        <footer className={`tribunal-footer${isComplete ? ' complete' : ''}`}>
          {renderVerdict()}
          {plushMissing && (
            <button className={humansMissing === 0 ? 'btn-ink' : 'btn-ghost'} disabled={isAiVotingLoading} onClick={handlePlushiesVote}>
              🤖 Faire voter les doudous
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
