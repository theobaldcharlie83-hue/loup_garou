import { describe, it, expect, beforeEach } from 'vitest'
import { useGameStore, ROLE_CATALOG } from './useGameStore'

/* ─── Helpers ──────────────────────────────────────────────── */
const makePlayer = (id, roleId, overrides = {}) => ({
  id,
  name: id,
  isPlush: false,
  roleId,
  isAlive: true,
  isInfected: false,
  isCaptain: false,
  couplePartnerId: null,
  isBearSuspected: false,
  ...overrides,
})

/** Réinitialise le store puis applique un scénario. */
const setupScenario = (patch) => {
  useGameStore.getState().resetGame()
  useGameStore.setState(patch)
}

const winnerOf = (patch) => {
  setupScenario(patch)
  useGameStore.getState().checkGameOver()
  return useGameStore.getState().winner
}

beforeEach(() => {
  useGameStore.getState().resetGame()
})

/* ─── Smoke ────────────────────────────────────────────────── */
describe('catalogue', () => {
  it('contient les rôles clés (Best Of maison)', () => {
    const ids = ROLE_CATALOG.map((r) => r.id)
    expect(ids).toContain('loup-simple')
    expect(ids).toContain('villageois')
    expect(ids).toContain('corbeau') // ajout maison assumé
    expect(ids).not.toContain('ange') // retiré volontairement
  })
})

/* ─── Conditions de victoire ───────────────────────────────── */
describe('checkGameOver — conditions de victoire', () => {
  it('Village gagne quand tous les loups sont morts', () => {
    expect(
      winnerOf({
        players: [
          makePlayer('v1', 'villageois'),
          makePlayer('w1', 'loup-simple', { isAlive: false }),
        ],
      })
    ).toBe('village')
  })

  it('Loups gagnent quand tous les villageois sont morts', () => {
    expect(
      winnerOf({
        players: [
          makePlayer('w1', 'loup-simple'),
          makePlayer('v1', 'villageois', { isAlive: false }),
        ],
      })
    ).toBe('loups')
  })

  it('Joueur de Flûte gagne quand tous les autres sont charmés', () => {
    expect(
      winnerOf({
        players: [
          makePlayer('f1', 'joueur-flute'),
          makePlayer('v1', 'villageois'),
        ],
        charmedIds: ['v1'],
      })
    ).toBe('joueur-flute')
  })

  it('Loup Blanc gagne seul survivant', () => {
    expect(
      winnerOf({
        players: [
          makePlayer('lb', 'loup-blanc'),
          makePlayer('v1', 'villageois', { isAlive: false }),
        ],
      })
    ).toBe('loup-blanc')
  })

  it('Amoureux gagnent comme deux derniers survivants', () => {
    expect(
      winnerOf({
        players: [
          makePlayer('a', 'villageois'),
          makePlayer('b', 'loup-simple'),
        ],
        lovers: ['a', 'b'],
      })
    ).toBe('amoureux')
  })

  it('Match nul (aucun) quand tout le monde est mort', () => {
    expect(
      winnerOf({
        players: [
          makePlayer('v1', 'villageois', { isAlive: false }),
          makePlayer('w1', 'loup-simple', { isAlive: false }),
        ],
      })
    ).toBe('aucun')
  })

  it('partie en cours : aucun camp gagnant', () => {
    expect(
      winnerOf({
        players: [
          makePlayer('v1', 'villageois'),
          makePlayer('w1', 'loup-simple'),
        ],
      })
    ).toBeNull()
  })

  /* T1.4 — cas « ambigu » : actuellement BUGGÉ (déclare une victoire des Loups
     alors qu'un Enfant Sauvage non muté, aligné Village, est encore en vie). */
  it("ne déclare PAS la victoire des Loups si un Enfant Sauvage non muté est vivant", () => {
    expect(
      winnerOf({
        players: [
          makePlayer('w1', 'loup-simple'),
          makePlayer('es', 'enfant-sauvage'),
        ],
        wildChildModelId: null, // modèle non désigné → reste villageois
      })
    ).toBeNull()
  })
})

/* ─── T1.1 — Pipeline unique des morts en chaîne ───────────── */
describe('eliminatePlayer — morts en chaîne (T1.1)', () => {
  const alive = (id) => useGameStore.getState().players.find((p) => p.id === id)?.isAlive

  it("le partenaire amoureux meurt de chagrin", () => {
    setupScenario({
      players: [
        makePlayer('a', 'villageois'),
        makePlayer('b', 'villageois'),
        makePlayer('w', 'loup-simple'),
      ],
      lovers: ['a', 'b'],
    })
    useGameStore.getState().eliminatePlayer('a', 'wolves')
    expect(alive('a')).toBe(false)
    expect(alive('b')).toBe(false) // mort par chagrin via le pipeline
  })

  it("la mort en chaîne d'un Capitaine déclenche bien la succession", () => {
    setupScenario({
      players: [
        makePlayer('cap', 'villageois', { isCaptain: true }),
        makePlayer('b', 'villageois'),
        makePlayer('c', 'villageois'),
        makePlayer('w', 'loup-simple'),
      ],
      lovers: ['cap', 'b'],
      captainId: 'cap',
    })
    // On tue l'amoureux 'b' : le Capitaine 'cap' meurt de chagrin et doit ouvrir une succession
    useGameStore.getState().eliminatePlayer('b', 'wolves')
    expect(alive('cap')).toBe(false)
    const queue = useGameStore.getState().pendingInteractions
    expect(queue.some((i) => i.type === 'succession' && i.playerId === 'cap')).toBe(true)
  })

  it("la mort d'une Sœur entraîne l'autre", () => {
    setupScenario({
      players: [
        makePlayer('s1', 'soeurs'),
        makePlayer('s2', 'soeurs'),
        makePlayer('w', 'loup-simple'),
      ],
    })
    useGameStore.getState().eliminatePlayer('s1', 'vote')
    expect(alive('s1')).toBe(false)
    expect(alive('s2')).toBe(false)
  })

  /* T1.6c — Non-régression du bug réel signalé :
     Capitaine dévoré la nuit + Chasseur (amoureux du Capitaine) mort de chagrin,
     puis le Chasseur abat le nouveau Capitaine → une 2ᵉ succession doit pouvoir
     se faire. Auparavant l'enchaînement se bloquait. */
  it("enchaîne succession → tir du Chasseur → nouvelle succession sans blocage", () => {
    const store = () => useGameStore.getState()
    setupScenario({
      players: [
        makePlayer('cap', 'villageois', { isCaptain: true }),
        makePlayer('hunter', 'chasseur'),
        makePlayer('x', 'villageois'),
        makePlayer('y', 'villageois'),
        makePlayer('w', 'loup-simple'),
      ],
      lovers: ['cap', 'hunter'],
      captainId: 'cap',
    })

    // Nuit : les loups dévorent le Capitaine → le Chasseur (amoureux) meurt de chagrin.
    store().eliminatePlayer('cap', 'wolves')

    let queue = store().pendingInteractions
    expect(queue.map((i) => i.type)).toEqual(['succession', 'hunter'])
    expect(store().winner).toBeNull() // pas de victoire tant que la file n'est pas vidée

    // 1) Succession du Capitaine défunt → 'x' devient Capitaine.
    store().transferCaptaincy('x')
    expect(store().captainId).toBe('x')
    expect(store().pendingInteractions.map((i) => i.type)).toEqual(['hunter'])

    // 2) Le Chasseur tire sur le nouveau Capitaine 'x' → ouvre une 2ᵉ succession.
    store().resolveHunterShot('x')
    expect(alive('x')).toBe(false)
    expect(store().pendingInteractions.map((i) => i.type)).toEqual(['succession'])

    // 3) La 2ᵉ succession aboutit → 'y' devient Capitaine, la file est vide.
    store().transferCaptaincy('y')
    expect(store().captainId).toBe('y')
    expect(store().pendingInteractions).toHaveLength(0)
  })

  it("un Ancien mort par chagrin ne déclenche PAS la malédiction (les pouvoirs sont conservés)", () => {
    setupScenario({
      players: [
        makePlayer('anc', 'ancien'),
        makePlayer('luv', 'villageois'),
        makePlayer('voy', 'voyante'),
        makePlayer('w', 'loup-simple'),
      ],
      lovers: ['anc', 'luv'],
      ancienLives: 2,
    })
    // 'luv' tué par vote → 'anc' (Ancien) meurt de chagrin → pas de malédiction
    useGameStore.getState().eliminatePlayer('luv', 'vote')
    expect(alive('anc')).toBe(false)
    expect(useGameStore.getState().players.find((p) => p.id === 'voy')?.roleId).toBe('voyante')
  })
})

/* ─── T4.1 / T4.2 — Sauvegarde : versioning, fusion, pastStates ─ */
describe('save / load (T4.1, T4.2)', () => {
  beforeEach(() => {
    const store = {}
    globalThis.localStorage = {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = v },
      removeItem: (k) => { delete store[k] },
    }
  })

  it("la sauvegarde inclut un schemaVersion et exclut pastStates", () => {
    setupScenario({
      players: [makePlayer('a', 'villageois')],
      dayNumber: 2,
      pastStates: [{ foo: 'bar' }],
    })
    useGameStore.getState().saveGameToLocalStorage()
    const saved = JSON.parse(globalThis.localStorage.getItem('loup_garou_saved_game'))
    expect(saved.schemaVersion).toBe(1)
    expect('pastStates' in saved).toBe(false)
  })

  it("le chargement fusionne avec l'état initial (champs manquants → valeurs par défaut) et vide pastStates", () => {
    // Sauvegarde « ancienne » sans pendingInteractions ni pastStates.
    const legacy = { players: [makePlayer('a', 'villageois')], dayNumber: 3 }
    globalThis.localStorage.setItem('loup_garou_saved_game', JSON.stringify(legacy))

    const ok = useGameStore.getState().loadGameFromLocalStorage()
    expect(ok).toBe(true)
    expect(useGameStore.getState().dayNumber).toBe(3)
    expect(useGameStore.getState().pendingInteractions).toEqual([]) // défaut d'initialState
    expect(useGameStore.getState().pastStates).toEqual([])
  })
})

describe('suppression des parties', () => {
  let store
  const get = () => useGameStore.getState()
  beforeEach(() => {
    store = {}
    globalThis.localStorage = {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = v },
      removeItem: (k) => { delete store[k] },
    }
  })

  it('supprimer la dernière sauvegarde efface aussi la copie de l’ancien format', () => {
    store.loup_garou_saved_games = JSON.stringify([{ id: 1, name: 'x', timestamp: 1, state: {} }])
    store.loup_garou_saved_game = JSON.stringify({ players: [] }) // sans activeSaveId
    get().deleteSavedGameFromLocalStorage(1)
    expect(store.loup_garou_saved_game).toBeUndefined()
  })

  it('supprimer une sauvegarde laisse les autres', () => {
    store.loup_garou_saved_games = JSON.stringify([{ id: 1, state: {} }, { id: 2, state: {} }])
    get().deleteSavedGameFromLocalStorage(1)
    expect(JSON.parse(store.loup_garou_saved_games).map((s) => s.id)).toEqual([2])
  })

  it('tout supprimer efface toutes les sauvegardes', () => {
    store.loup_garou_saved_games = '[{"id":1}]'
    store.loup_garou_saved_game = '{}'
    get().deleteAllSavedGames()
    expect(store.loup_garou_saved_games).toBeUndefined()
    expect(store.loup_garou_saved_game).toBeUndefined()
  })

  it('une nouvelle partie a sa propre sauvegarde, sans écraser la précédente', () => {
    const saves = () => JSON.parse(store.loup_garou_saved_games)
    setupScenario({ humanCount: 1, humanNames: ['Léa'], roleSelection: { villageois: 1 } })
    get().startGame()
    get().saveGameToLocalStorage()
    // Sauvegarde datée d'hier : les identifiants viennent de l'horloge.
    const old = { ...saves()[0], id: 1 }
    store.loup_garou_saved_games = JSON.stringify([old])
    get().loadGameFromLocalStorage(1)

    get().startGame()
    get().saveGameToLocalStorage()
    expect(saves()).toHaveLength(2)
    expect(saves()[0]).toEqual(old)

    // Resauvegarder la même partie met à jour sa sauvegarde, sans doublon.
    get().saveGameToLocalStorage()
    expect(saves()).toHaveLength(2)
  })

  it('abandonner la partie en cours garde les joueurs préparés', () => {
    setupScenario({ phase: 'day', activeSaveId: 5, players: [makePlayer('a', 'villageois')], humanCount: 1, humanNames: ['Léa'], roleSelection: { villageois: 1 } })
    get().discardCurrentGame()
    expect(get()).toMatchObject({ phase: 'setup', activeSaveId: null, players: [], humanCount: 1, humanNames: ['Léa'], roleSelection: { villageois: 1 } })
  })
})

/* ─── T2.2 — Ancien soigné par la Sorcière ─────────────────── */
describe('commitWitchLife — Ancien (T2.2)', () => {
  const alive = (id) => useGameStore.getState().players.find((p) => p.id === id)?.isAlive

  it("l'Ancien soigné ne récupère qu'une seule vie", () => {
    setupScenario({
      players: [makePlayer('anc', 'ancien'), makePlayer('w', 'loup-simple')],
      ancienLives: 2,
    })
    useGameStore.getState().commitWitchLife('anc')
    expect(useGameStore.getState().ancienLives).toBe(1)
  })

  it("après avoir été soigné, l'Ancien meurt à la prochaine attaque des loups", () => {
    setupScenario({
      players: [
        makePlayer('anc', 'ancien'),
        makePlayer('v', 'villageois'),
        makePlayer('w', 'loup-simple'),
      ],
      ancienLives: 2,
    })
    useGameStore.getState().commitWitchLife('anc') // ancienLives → 1
    useGameStore.getState().eliminatePlayer('anc', 'wolves')
    expect(alive('anc')).toBe(false) // plus de résistance spéciale
  })
})

/* ─── Chevalier à l'Épée Rouillée ──────────────────────────── */
describe('Chevalier — mort du loup contaminé', () => {
  const contaminated = (wolfPatch = {}) => setupScenario({
    phase: 'day',
    dayNumber: 2,
    chevalierContaminatedWolfId: 'loup',
    chevalierContaminationDay: 2,
    players: [
      makePlayer('chevalier', 'chevalier', { isAlive: false }),
      makePlayer('loup', 'loup-simple', wolfPatch),
      makePlayer('loup2', 'loup-simple'),
      makePlayer('v1', 'villageois', { isGroaning: true }),
      makePlayer('v2', 'villageois'),
      makePlayer('v3', 'villageois'),
    ],
  })
  const get = () => useGameStore.getState()
  const player = (id) => get().players.find((p) => p.id === id)

  it('le loup contaminé meurt réellement à la tombée de la nuit suivante', () => {
    contaminated()
    get().setPhase('night')
    expect(player('loup').isAlive).toBe(false)
    expect(get().journal.some((j) => j.text.includes('loup (Simple Loup-Garou) a été éliminé'))).toBe(true)
    expect(get()).toMatchObject({ phase: 'night', dayNumber: 3, nightStepIndex: -1, chevalierContaminatedWolfId: null })
    expect(player('v1').isGroaning).toBe(false)
  })

  it('reste mort au réveil, avec une seule annonce', () => {
    contaminated()
    get().setPhase('night')
    get().wakeUpVillage()
    expect(player('loup').isAlive).toBe(false)
    expect(get().journal.filter((j) => j.text.includes('a succombé à la maladie'))).toHaveLength(1)
    expect(get().chevalierDeadWolfRevealId).toBeNull()
  })

  it('déclenche les morts et pouvoirs liés (amoureux, succession du Capitaine)', () => {
    contaminated({ isCaptain: true })
    useGameStore.setState({ captainId: 'loup', lovers: ['loup', 'v1'] })
    get().setPhase('night')
    expect(player('v1').isAlive).toBe(false)
    expect(get().pendingInteractions).toMatchObject([{ type: 'succession', playerId: 'loup' }])
  })

  it('donne la victoire au Village si c’était le dernier loup', () => {
    contaminated()
    useGameStore.setState((s) => ({ players: s.players.filter((p) => p.id !== 'loup2') }))
    get().setPhase('night')
    expect(get().winner).toBe(winnerOf({ players: [makePlayer('l', 'loup-simple', { isAlive: false }), makePlayer('v', 'villageois')] }))
    expect(get().winner).toBeTruthy()
  })

  it('n’annonce rien si le loup contaminé est déjà mort (exécuté au tribunal)', () => {
    contaminated({ isAlive: false })
    get().setPhase('night')
    expect(get().chevalierDeadWolfRevealId).toBeNull()
    expect(get().chevalierContaminatedWolfId).toBeNull()
  })
})

/* ─── Échange de rôle en préparation ───────────────────────── */
describe('swapRoleSwap — peluches', () => {
  it('une peluche échange son rôle avec un humain ou une autre peluche', () => {
    setupScenario({
      phase: 'preparation',
      players: [
        makePlayer('h', 'voyante'),
        makePlayer('p1', 'villageois', { isPlush: true }),
        makePlayer('p2', 'loup-simple', { isPlush: true }),
      ],
    })
    const roles = () => useGameStore.getState().players.map((p) => p.roleId)
    useGameStore.getState().swapRoleSwap('p1', 'loup-simple')
    expect(roles()).toEqual(['voyante', 'loup-simple', 'villageois'])
    useGameStore.getState().swapRoleSwap('p1', 'voyante')
    expect(roles()).toEqual(['loup-simple', 'voyante', 'villageois'])
  })
})
