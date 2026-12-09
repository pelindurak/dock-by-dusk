import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  dailyBoard,
  playableDays,
  puzzleNumber,
  shareText,
  tutorial,
  weekStart,
} from './daily.ts'
import type {Board, Move, Passenger, Shore} from './puzzle.ts'
import {adjacent, preferenceMet, replay, sail, shores, start} from './puzzle.ts'

const rider: Passenger = {
  id: 0,
  name: 'Pia',
  from: 'A',
  to: 'C',
  preference: 'Kiosk',
  portrait: 0,
}
const depart = (to: Shore, ...deck: Move['deck']): Move => ({
  to,
  deck: Array.from({length: 6}, (_, i) => deck[i] ?? null),
})

test('seats satisfy the right preference and adjacency excludes diagonals', () => {
  const deck = depart('B', 0, 1).deck
  assert.equal(adjacent(0, 1), true)
  assert.equal(adjacent(0, 2), true)
  assert.equal(adjacent(0, 3), false)
  assert.equal(adjacent(1, 2), false)
  assert.equal(preferenceMet({...rider, preference: 'Window'}, 2, deck), true)
  assert.equal(preferenceMet({...rider, preference: 'Window'}, 3, deck), false)
  assert.equal(preferenceMet({...rider, preference: 'Aisle'}, 3, deck), true)
  assert.equal(preferenceMet({...rider, preference: 'Aisle'}, 2, deck), false)
  assert.equal(preferenceMet(rider, 0, deck), true)
  assert.equal(preferenceMet(rider, 1, deck), true)
  assert.equal(preferenceMet(rider, 4, deck), false)
  assert.equal(
    preferenceMet({...rider, preference: 'Friend', friend: 1}, 0, deck),
    true,
  )
  assert.equal(
    preferenceMet({...rider, preference: 'Friend', friend: 2}, 0, deck),
    false,
  )
})

test('a preference can be met later and remains met after moving again', () => {
  const board: Board = {
    start: 'A',
    departures: 3,
    passengers: [rider],
    waves: [[[0]]],
  }
  const first = sail(
    board,
    start(board),
    depart('B', null, null, null, null, null, 0),
  )
  assert.deepEqual(first.deck[5], {id: 0, met: false})
  const second = sail(board, first, depart('A', null, 0))
  assert.deepEqual(second.deck[1], {id: 0, met: true})
  const last = sail(board, second, depart('C', null, null, null, null, null, 0))
  assert.equal(last.sailed, board.departures)
  assert.throws(() => sail(board, last, depart('A')), /Invalid crossing/)
  assert.equal(last.coins, 8)
  assert.equal(last.tips, 3)
  assert.equal(
    sail(board, start(board), depart('C', null, null, null, null, null, 0))
      .coins,
    5,
  )
})

test('friends qualify at departure even when they get off at different shores', () => {
  const board: Board = {
    start: 'A',
    departures: 2,
    passengers: [
      {...rider, preference: 'Friend', friend: 1},
      {...rider, id: 1, to: 'B'},
    ],
    waves: [[[0, 1]]],
  }
  const first = sail(board, start(board), depart('B', 0, 1))
  assert.equal(first.coins, 8)
  assert.deepEqual(first.deck[0], {id: 0, met: true})
  assert.equal(sail(board, first, depart('C', null, null, 0)).coins, 16)
})

test('boarding clears room before arrivals, and an overflowing pair stays together', () => {
  const passengers = Array.from({length: 12}, (_, id) => ({...rider, id}))
  const initial = passengers.slice(0, 10).map(({id}) => [id])
  const board: Board = {
    start: 'A',
    departures: 1,
    passengers,
    waves: [initial, [[10, 11]]],
  }
  assert.deepEqual(
    sail(board, start(board), depart('B', 0)).queues.A,
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
  )
  const last = sail(board, start(board), depart('B', 0, 1))
  assert.deepEqual(last.queues.A, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  assert.equal(last.coins, 0)
  assert.throws(() => sail(board, last, depart('C', 0, 1)))
})

test('replay accepts a full tutorial trip and rejects illegal manifests', () => {
  const moves = [
    depart('B', 0),
    depart('C', 1),
    depart('A', 2),
    depart('B', 3, 4),
  ]
  assert.equal(replay(tutorial, moves).coins, 37)
  assert.throws(() => replay(tutorial, moves.slice(1)))
  const initial = start(tutorial)
  assert.throws(() => sail(tutorial, initial, depart('A', 0)))
  assert.throws(() => sail(tutorial, initial, depart('B', 0, 0)))
  assert.throws(() => sail(tutorial, initial, depart('B', 1)))
  const carrying = sail(tutorial, initial, depart('C', 0))
  assert.throws(() => sail(tutorial, carrying, depart('B')))
  assert.deepEqual(
    replay(tutorial, moves),
    moves.reduce((round, move) => sail(tutorial, round, move), initial),
  )
})

test('daily content is reproducible, bounded and balanced across 366 seeds', () => {
  for (let offset = 0; offset < 366; offset++) {
    const day = new Date(Date.UTC(2026, 11, 8 + offset))
      .toISOString()
      .slice(0, 10)
    const board = dailyBoard(day)
    assert.equal(board.departures, 12)
    assert.equal(board.waves.length, board.departures + 1)
    assert.deepEqual(dailyBoard(day), board)
    const initial = start(board)
    assert.deepEqual(
      shores.map(shore => initial.queues[shore].length),
      [8, 8, 8],
    )
    for (const wave of board.waves.slice(1))
      assert.ok([6, 7].includes(wave.flat().length))
    assert.equal(
      new Set(board.passengers.map(passenger => passenger.name)).size,
      board.passengers.length,
    )
    for (const passenger of board.passengers) {
      assert.notEqual(passenger.from, passenger.to)
      const friend = passenger.friend
      if (friend !== undefined) {
        assert.ok(
          board.waves.some(wave =>
            wave.some(
              group => group.includes(passenger.id) && group.includes(friend),
            ),
          ),
        )
        assert.equal(board.passengers[friend]?.from, passenger.from)
        assert.notEqual(board.passengers[friend]?.preference, 'Friend')
      }
    }
    const counts = shores.map(
      shore =>
        board.passengers.filter(passenger => passenger.from === shore).length,
    )
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 3)
    let round = initial
    while (round.sailed < board.departures) {
      round = sail(board, round, depart(round.shore === 'A' ? 'B' : 'A'))
      assert.ok(shores.every(shore => round.queues[shore].length <= 10))
    }
  }
  assert.notDeepEqual(dailyBoard('2026-12-08'), dailyBoard('2026-12-09'))
})

test('catch-up days begin at launch and reset on UTC Mondays', () => {
  assert.equal(puzzleNumber('2026-12-08'), 1)
  assert.equal(shareText('2026-12-08', 74), 'Dock by Dusk #1 · $74')
  assert.equal(weekStart('2026-12-13'), '2026-12-07')
  assert.equal(playableDays('2026-12-13').length, 6)
  assert.deepEqual(playableDays('2026-12-14'), ['2026-12-14'])
})
