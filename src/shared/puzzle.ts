export const shores = ['A', 'B', 'C'] as const
export type Shore = (typeof shores)[number]
export const seats = ['R1W', 'R1A', 'R2W', 'R2A', 'R3W', 'R3A'] as const
export const crossings = 12
export const queueCap = 10

export type Preference = 'Window' | 'Aisle' | 'Kiosk' | 'Friend'
export type Passenger = {
  id: number
  name: string
  from: Shore
  to: Shore
  preference: Preference
  friend?: number
  portrait: number
}
export type Board = {
  start: Shore
  departures: number
  passengers: Passenger[]
  waves: number[][][]
}
type Rider = {id: number; met: boolean}
export type Round = {
  shore: Shore
  sailed: number
  coins: number
  tips: number
  delivered: number
  queues: Record<Shore, number[]>
  deck: (Rider | null)[]
}
export type Move = {to: Shore; deck: (number | null)[]}

export function passengerAt(board: Board, id: number | undefined) {
  const passenger = id === undefined ? undefined : board.passengers[id]
  if (!passenger) throw new Error('Unknown passenger')
  return passenger
}

export function adjacent(left: number, right: number) {
  return (
    Boolean(seats[left] && seats[right]) &&
    Math.abs(Math.floor(left / 2) - Math.floor(right / 2)) +
      Math.abs((left % 2) - (right % 2)) ===
      1
  )
}

export function preferenceMet(
  passenger: Passenger,
  seat: number,
  deck: Move['deck'],
) {
  switch (passenger.preference) {
    case 'Window':
      return seat % 2 === 0
    case 'Aisle':
      return seat % 2 === 1
    case 'Kiosk':
      return seat < 2
    case 'Friend':
      return passenger.friend !== undefined && deck.includes(passenger.friend)
  }
}

export function arrive(board: Board, queues: Round['queues'], wave: number) {
  for (const group of board.waves[wave] ?? []) {
    const queue = queues[passengerAt(board, group[0]).from]
    if (queue.length + group.length <= queueCap) queue.push(...group)
  }
}

export function start(board: Board): Round {
  const queues = {A: [], B: [], C: []}
  arrive(board, queues, 0)
  return {
    shore: board.start,
    sailed: 0,
    coins: 0,
    tips: 0,
    delivered: 0,
    queues,
    deck: Array<Rider | null>(seats.length).fill(null),
  }
}

export function sail(board: Board, round: Round, move: Move): Round {
  if (
    round.sailed >= board.departures ||
    !shores.includes(move.to) ||
    move.to === round.shore ||
    !Array.isArray(move.deck) ||
    move.deck.length !== seats.length
  ) {
    throw new Error('Invalid crossing')
  }
  const aboard = new Map(
    round.deck.flatMap(rider => (rider ? [[rider.id, rider]] : [])),
  )
  const boarding = move.deck.filter(id => id !== null)
  if (
    new Set(boarding).size !== boarding.length ||
    [...aboard.keys()].some(id => !boarding.includes(id)) ||
    boarding.some(
      id => !aboard.has(id) && !round.queues[round.shore].includes(id),
    )
  ) {
    throw new Error('Invalid passenger manifest')
  }

  const next: Round = {
    ...round,
    shore: move.to,
    sailed: round.sailed + 1,
    queues: {
      A: [...round.queues.A],
      B: [...round.queues.B],
      C: [...round.queues.C],
    },
  }
  next.queues[round.shore] = next.queues[round.shore].filter(
    id => !boarding.includes(id),
  )
  next.deck = move.deck.map((id, seat) => {
    if (id === null) return null
    const passenger = passengerAt(board, id)
    const met =
      Boolean(aboard.get(id)?.met) || preferenceMet(passenger, seat, move.deck)
    if (passenger.to !== move.to) return {id, met}
    next.delivered++
    next.coins += met ? 8 : 5
    if (met) next.tips += 3
    return null
  })
  arrive(board, next.queues, next.sailed)
  return next
}

export function replay(board: Board, moves: Move[]) {
  if (!Array.isArray(moves) || moves.length !== board.departures)
    throw new Error('Incomplete trip')
  return moves.reduce((round, move) => sail(board, round, move), start(board))
}
