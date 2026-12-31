import { describe, it, expect } from 'vitest'
import { computeVoteTally, getVoteStatus, nextVoterId } from './voteTally'

describe('computeVoteTally (T2.1)', () => {
  it('compte une voix par votant normal', () => {
    const { tally, max, victims } = computeVoteTally(
      { a: 'x', b: 'x', c: 'y' },
      {}
    )
    expect(tally).toEqual({ x: 2, y: 1 })
    expect(max).toBe(2)
    expect(victims).toEqual(['x'])
  })

  it('le Capitaine compte pour 2 voix', () => {
    // Sans la règle, ce serait une égalité x:1 / y:1.
    // Le Capitaine 'cap' vote y → y l'emporte avec 2 voix.
    const { tally, victims } = computeVoteTally(
      { a: 'x', cap: 'y' },
      { captainId: 'cap' }
    )
    expect(tally).toEqual({ x: 1, y: 2 })
    expect(victims).toEqual(['y'])
  })

  it('la voix double du Capitaine peut créer une égalité', () => {
    // a,b votent x (2 voix) ; le Capitaine vote y (2 voix) → égalité.
    const { victims, max } = computeVoteTally(
      { a: 'x', b: 'x', cap: 'y' },
      { captainId: 'cap' }
    )
    expect(max).toBe(2)
    expect(victims.sort()).toEqual(['x', 'y'])
  })

  it('le Corbeau ajoute 2 voix sur sa cible', () => {
    const { tally, victims } = computeVoteTally(
      { a: 'y' },
      { corbeauTargetId: 'x' }
    )
    expect(tally).toEqual({ x: 2, y: 1 })
    expect(victims).toEqual(['x'])
  })

  it('ignore les abstentions (cible vide)', () => {
    const { tally } = computeVoteTally({ a: '', b: 'x' }, {})
    expect(tally).toEqual({ x: 1 })
  })

  it('égalité simple entre deux cibles', () => {
    const { victims, max } = computeVoteTally({ a: 'x', b: 'y' }, {})
    expect(max).toBe(1)
    expect(victims.sort()).toEqual(['x', 'y'])
  })
})

describe('getVoteStatus — suivi des votes au Tribunal', () => {
  const alive = [{ id: 'h-0' }, { id: 'h-1' }, { id: 'p-0' }]

  it('distingue « pas encore voté » d’une abstention explicite', () => {
    const { validVotes, missingIds, isComplete } = getVoteStatus({ 'h-0': '' }, alive)
    expect(validVotes).toEqual({ 'h-0': '' })
    expect(missingIds).toEqual(['h-1', 'p-0'])
    expect(isComplete).toBe(false)
  })

  it('est complet quand chacun a voté ou s’est abstenu', () => {
    expect(getVoteStatus({ 'h-0': 'p-0', 'h-1': '', 'p-0': 'h-0' }, alive).isComplete).toBe(true)
  })

  it('ignore le vote d’un joueur mort pendant le Tribunal (ne bloque plus le dépouillement)', () => {
    const status = getVoteStatus({ 'h-0': 'p-0', 'h-1': '', 'p-0': 'h-0', mort: 'h-0' }, alive)
    expect(status.validVotes).not.toHaveProperty('mort')
    expect(status.isComplete).toBe(true)
  })

  it('redemande son vote à qui visait un joueur mort depuis', () => {
    expect(getVoteStatus({ 'h-0': 'mort', 'h-1': '', 'p-0': '' }, alive).missingIds).toEqual(['h-0'])
  })
})

describe('nextVoterId — passage automatique au votant suivant', () => {
  const ids = ['a', 'b', 'c']
  it('avance au prochain qui n’a pas voté', () => expect(nextVoterId(ids, ['b', 'c'], 'a')).toBe('b'))
  it('reboucle au début de la liste', () => expect(nextVoterId(ids, ['a'], 'c')).toBe('a'))
  it('renvoie null quand tous ont voté', () => expect(nextVoterId(ids, [], 'c')).toBeNull())
  it('commence au premier manquant sans votant courant', () => expect(nextVoterId(ids, ['b'], null)).toBe('b'))
})

describe('Corbeau et cible morte', () => {
  it('n’attribue pas les 2 voix du Corbeau à un joueur déjà mort', () => {
    expect(computeVoteTally({ a: '' }, { corbeauTargetId: 'mort', aliveIds: ['a'] }).max).toBe(0)
  })
})
