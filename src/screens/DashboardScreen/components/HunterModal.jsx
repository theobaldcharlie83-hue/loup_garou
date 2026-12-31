import { useRef } from 'react'
import { useGameStore } from '../../../store/useGameStore'
import RoleToken from '../../../components/RoleToken/RoleToken'
import { useFocusTrap } from '../../../hooks/useFocusTrap'

/** Modale de tir du Chasseur — se déclenche automatiquement à sa mort (interaction 'hunter' en tête de pendingInteractions). */
export default function HunterModal({ chasseurPendingId, alive, hunter }) {
  const modalRef = useRef(null)
  useFocusTrap(modalRef, !!chasseurPendingId)

  if (!chasseurPendingId) return null

  // Peluche : le tir est automatique. Aucun bouton, sinon un toucher pendant
  // l'animation résolvait aussi l'interaction suivante (ex. succession).
  if (hunter?.isPlush) {
    return (
      <div className="qa-modal-overlay">
        <div className="qa-modal-content" ref={modalRef} role="status" style={{ textAlign: 'center', padding: '30px 40px' }}>
          <div style={{ fontSize: '3rem' }}>🏹</div>
          <h2>Le Chasseur tire !</h2>
          <p>🧸 {hunter.name} choisit sa cible…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="qa-modal-overlay">
      <div className="qa-modal-content" ref={modalRef} role="dialog" aria-modal="true" style={{ width: 640, textAlign: 'center' }}>
        <h2>🔫 Le Chasseur tire !</h2>
        <p style={{ opacity: 0.8 }}>Avant de tomber, {hunter?.name ?? 'le Chasseur'} doit désigner sa cible...</p>
        <div className="witch-targets hunter-targets">
          {alive.map(p => (
            <button
              key={p.id}
              className="witch-target"
              onClick={() => {
                useGameStore.getState().saveHistory();
                useGameStore.getState().pushToJournal(`🔫 Le Chasseur tire et emporte ${p.name} dans la mort !`, 'death');
                useGameStore.getState().resolveHunterShot(p.id);
              }}>
              <span className="witch-target__token"><RoleToken roleId={p.roleId} variant="medallion" alt="" /></span>
              <span className="witch-target__name">{p.name}</span>
            </button>
          ))}
        </div>
        <button className="header-btn" style={{ alignSelf: 'center', opacity: 0.6 }} onClick={() => useGameStore.getState().resolveHunterShot(null)}>
          (Passer — le Chasseur rate sa cible)
        </button>
      </div>
    </div>
  )
}
