import { useGameStore } from '../../../store/useGameStore'
import TribunalVote from './TribunalVote'

/**
 * Gouvernance de la phase de Jour : ouverture du Tribunal, vote plein écran
 * (TribunalVote) puis annonce du verdict.
 */
export default function TribunalPanel({
  alive, isAiVotingLoading, handlePlushiesVote, setQaModalPlushId, handlePhaseToggle,
}) {
  const {
    phase, players, pendingInteractions, isVoting, setIsVoting,
    tribunalLocked, dayVotes, condemnedPlayerId,
  } = useGameStore()
  // Succession du Capitaine / tir du Chasseur en attente : leur modale passe d'abord.
  const hasPendingInteraction = pendingInteractions?.length > 0
  const hasVotes = Object.keys(dayVotes).length > 0
  const condemned = players.find(p => p.id === condemnedPlayerId)

  return (
    <>
      {/* La succession du Capitaine a sa propre modale plein écran
          (SuccessionModal) — pas de carte redondante ici. */}
      {phase === 'day' && !isVoting && !tribunalLocked && !hasPendingInteraction && (
        <div className="night-step-card end-night">
          <h3>Phase de Jour ☀️ </h3>
          <p>Écoutez les plaidoyers puis préparez-vous au Tribunal.</p>
          <button className="header-btn" style={{ marginTop: 15, alignSelf: 'center' }} onClick={() => setIsVoting(true)}>
            ⚖️ {hasVotes ? 'Reprendre le vote' : 'Ouvrir le Tribunal du Village'}
          </button>
        </div>
      )}

      {/* ── Tribunal Verrouillé ──────────────────────────── */}
      {phase === 'day' && tribunalLocked && (
        <div className="tribunal-locked-panel">
          <div style={{ fontSize: '2.5rem' }}>{condemned ? '🪓' : '⚖️'}</div>
          <h3>{condemned ? 'Sentence prononcée' : 'Aucune exécution'}</h3>
          {condemned && <div className="condemned-name-display">{condemned.name}</div>}
          <p>Le village a rendu son verdict. La nuit tombe sur le Grimoire...</p>
          <button
            className="header-btn primary-action"
            style={{ marginTop: 8, fontSize: '1rem', padding: '10px 22px' }}
            onClick={handlePhaseToggle}
          >
            🌙 Endormir le Village
          </button>
        </div>
      )}

      {phase === 'day' && isVoting && !tribunalLocked && !hasPendingInteraction && (
        <TribunalVote
          alive={alive}
          isAiVotingLoading={isAiVotingLoading}
          handlePlushiesVote={handlePlushiesVote}
          setQaModalPlushId={setQaModalPlushId}
          onClose={() => setIsVoting(false)}
        />
      )}
    </>
  )
}
